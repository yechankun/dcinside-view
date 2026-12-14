import { formatTime, LIMITS } from './shared.js';
import { uploadVoice } from './upload.js';

const $ = id => document.getElementById(id);
const ticket = new URLSearchParams(location.search).get('ticket');
const canvas = $('waveform');
const paint = canvas.getContext('2d');
let target;
let state = 'loading';
let prepared;
let sourceName = '';
let playbackUrl;
let markup;
let recorder;
let stream;
let liveContext;
let analyser;
let animation;
let timer;
let startedAt;
let worker;
let disposed = false;
let recordingGeneration = 0;
const uploadAbort = new AbortController();

async function message(type, extra = {}) {
  const result = await chrome.runtime.sendMessage({ type, ticket, ...extra });
  if (!result?.ok) throw new Error(result?.error || '확장프로그램에 연결하지 못했습니다. 창을 다시 열어 주세요.');
  return result;
}

function status(text, kind = '') {
  $('status').textContent = text;
  $('status').className = 'status' + (kind ? ' ' + kind : '');
}

function setState(next) {
  state = next;
  const locked = ['loading', 'requesting', 'processing', 'uploading', 'attached', 'error'].includes(state);
  $('record').disabled = locked;
  $('record').classList.toggle('recording', state === 'recording');
  $('record-label').textContent = state === 'recording' ? '녹음 마치기' : prepared ? '새로 녹음' : '녹음 시작';
  $('file').disabled = locked || state === 'recording';
  $('dropzone').classList.toggle('disabled', $('file').disabled);
  $('attach').disabled = state !== 'ready';
  $('reset').hidden = !prepared || state !== 'ready';
  $('downloadable').disabled = state === 'uploading' || Boolean(markup);
  $('attach-label').textContent = state === 'uploading' ? '업로드하고 있습니다…' : state === 'attached' ? '댓글창에 첨부했어요' : markup ? '댓글창에 다시 첨부' : '댓글에 음성 첨부';
  const labels = { loading: '확인 중', idle: '대기 중', requesting: '마이크 확인', recording: '녹음 중', processing: '변환 중', ready: '준비 완료', uploading: '업로드 중', attached: '첨부 완료', error: '확인 필요' };
  $('state-badge').textContent = labels[state];
  $('state-badge').className = 'state-badge' + (state === 'recording' ? ' recording' : ['ready', 'attached'].includes(state) ? ' ready' : '');
  $('studio-title').textContent = state === 'recording' ? '지금 목소리를 담고 있어요' : prepared ? '첨부 전에 들어보세요' : '이야기할 준비가 됐나요?';
}

function drawWave(samples) {
  paint.clearRect(0, 0, canvas.width, canvas.height);
  const bars = 80;
  const stride = samples ? Math.max(1, Math.floor(samples.length / bars)) : 0;
  for (let i = 0; i < bars; i++) {
    let peak = 0;
    if (samples) for (let j = i * stride; j < Math.min((i + 1) * stride, samples.length); j++) peak = Math.max(peak, Math.abs(samples[j]));
    const height = Math.max(4, Math.min(110, peak * 160));
    paint.fillStyle = samples ? '#7788c5' : '#dfe4f2';
    paint.beginPath();
    paint.roundRect(i * (canvas.width / bars) + 2, (canvas.height - height) / 2, 4, height, 2);
    paint.fill();
  }
}

function animate() {
  if (!analyser || state !== 'recording') return;
  const samples = new Float32Array(analyser.fftSize);
  analyser.getFloatTimeDomainData(samples);
  drawWave(samples);
  const seconds = (performance.now() - startedAt) / 1000;
  $('elapsed').textContent = formatTime(Math.min(LIMITS.seconds, seconds));
  if (seconds >= LIMITS.seconds) { stopRecording(); return; }
  animation = requestAnimationFrame(animate);
}

function releaseMicrophone() {
  clearTimeout(timer);
  cancelAnimationFrame(animation);
  stream?.getTracks().forEach(track => track.stop());
  stream = undefined;
  analyser = undefined;
  if (liveContext) void liveContext.close().catch(() => {});
  liveContext = undefined;
}

function encode(samples) {
  return new Promise((resolve, reject) => {
    worker = new Worker(chrome.runtime.getURL('encoder.js'));
    const currentWorker = worker;
    const timeout = setTimeout(() => finish(new Error('음성 변환 시간이 초과되었습니다. 파일을 다시 선택해 주세요.')), 45000);
    function finish(error, bytes) {
      clearTimeout(timeout);
      currentWorker.terminate();
      if (worker === currentWorker) worker = undefined;
      if (error) reject(error); else resolve(bytes);
    }
    currentWorker.onmessage = ({ data }) => {
      if (data.error) finish(new Error(data.error));
      else if (data.bytes) finish(null, data.bytes);
      else if (data.progress !== undefined) status(`M4A로 변환하고 있습니다… ${data.progress}%`);
    };
    currentWorker.onerror = () => finish(new Error('M4A 변환기를 실행하지 못했습니다. 확장프로그램을 다시 로드해 주세요.'));
    currentWorker.postMessage({ samples }, [samples.buffer]);
  });
}

async function prepare(blob, name, fromRecording = false) {
  if (disposed) return;
  setState('processing');
  status('음성 파일을 확인하고 있습니다…');
  let context;
  try {
    if (!blob.size || blob.size > LIMITS.inputBytes) throw new Error('비어 있지 않은 20MB 이하의 음성 파일을 선택해 주세요.');
    context = new AudioContext();
    let audio;
    const input = await blob.arrayBuffer();
    try { audio = await context.decodeAudioData(input.slice(0)); }
    catch { throw new Error('재생할 수 없는 파일입니다. MP3, M4A, WAV, OGG 또는 WebM 음성을 선택해 주세요.'); }
    if (!audio.length || !Number.isFinite(audio.duration)) throw new Error('음성 파일의 길이를 확인하지 못했습니다.');
    // MediaRecorder can include a small final chunk past the stop deadline.
    if (audio.duration > LIMITS.seconds + (fromRecording ? 2 : 0.05)) throw new Error('60초 이하의 음성만 첨부할 수 있습니다. 파일의 길이를 줄여 주세요.');
    const length = Math.min(Math.round(audio.duration * LIMITS.sampleRate), LIMITS.seconds * LIMITS.sampleRate);
    const offline = new OfflineAudioContext(1, length, LIMITS.sampleRate);
    const source = offline.createBufferSource();
    source.buffer = audio;
    source.connect(offline.destination);
    source.start();
    const mono = await offline.startRendering();
    const samples = mono.getChannelData(0).slice();
    drawWave(samples);
    // Compatible M4A imports also work on systems without a native AAC encoder.
    const alreadyM4a = /\.m4a$/i.test(name) && blob.size <= LIMITS.uploadBytes && new TextDecoder().decode(input.slice(4, 8)) === 'ftyp';
    const bytes = alreadyM4a ? new Uint8Array(input) : await encode(samples);
    if (disposed) return;
    const next = new Blob([bytes], { type: 'audio/mp4' });
    if (!next.size || next.size > LIMITS.uploadBytes) throw new Error('변환된 음성 파일의 크기가 올바르지 않습니다.');
    $('audio').pause();
    if (playbackUrl) URL.revokeObjectURL(playbackUrl);
    playbackUrl = URL.createObjectURL(next);
    prepared = next;
    sourceName = name;
    markup = undefined;
    $('copy').hidden = true;
    $('audio').src = playbackUrl;
    $('preview').hidden = false;
    $('filename').textContent = name;
    $('file-info').textContent = `M4A · ${Math.ceil(next.size / 1024)}KB`;
    $('elapsed').textContent = formatTime(mono.duration);
    setState('ready');
    status('미리 들어보고 댓글에 첨부해 주세요.');
  } catch (error) {
    setState(prepared ? 'ready' : 'idle');
    status(error.message || '음성 파일을 준비하지 못했습니다.', 'error');
    if (!prepared) { $('elapsed').textContent = '00:00'; drawWave(); }
  } finally { if (context) await context.close().catch(() => {}); }
}

async function startRecording() {
  if (!['idle', 'ready'].includes(state)) return;
  if (!navigator.mediaDevices?.getUserMedia || !globalThis.MediaRecorder) { status('이 브라우저에서는 녹음할 수 없습니다. 음성 파일을 선택해 주세요.', 'error'); return; }
  $('audio').pause();
  setState('requesting');
  status('마이크 사용을 허용해 주세요.');
  const generation = ++recordingGeneration;
  try {
    const acquired = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true }, video: false });
    if (disposed || generation !== recordingGeneration) { acquired.getTracks().forEach(track => track.stop()); return; }
    stream = acquired;
    liveContext = new AudioContext();
    await liveContext.resume();
    analyser = liveContext.createAnalyser();
    analyser.fftSize = 512;
    liveContext.createMediaStreamSource(stream).connect(analyser);
    const type = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find(value => MediaRecorder.isTypeSupported(value));
    const current = new MediaRecorder(stream, type ? { mimeType: type } : {});
    recorder = current;
    const chunks = [];
    let recordingError = false;
    current.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    current.onerror = () => {
      recordingError = true;
      releaseMicrophone();
      setState(prepared ? 'ready' : 'idle');
      status('녹음을 계속하지 못했습니다. 마이크를 확인하고 다시 시도해 주세요.', 'error');
    };
    current.onstop = () => {
      releaseMicrophone();
      if (!recordingError && !disposed && generation === recordingGeneration) void prepare(new Blob(chunks, { type: current.mimeType }), '녹음한 음성', true);
    };
    stream.getAudioTracks()[0]?.addEventListener('ended', () => { if (current.state === 'recording') stopRecording(); }, { once: true });
    current.start(200);
    startedAt = performance.now();
    setState('recording');
    status('녹음 중입니다. 마치기 버튼을 누르면 미리 들을 수 있어요.');
    timer = setTimeout(stopRecording, LIMITS.seconds * 1000);
    animate();
  } catch (error) {
    releaseMicrophone();
    setState(prepared ? 'ready' : 'idle');
    const errors = { NotAllowedError: '마이크 권한이 차단되어 있습니다. 주소창의 마이크 설정에서 허용하거나 음성 파일을 선택해 주세요.', NotFoundError: '연결된 마이크를 찾지 못했습니다. 마이크를 연결하거나 음성 파일을 선택해 주세요.', NotReadableError: '마이크를 사용할 수 없습니다. 다른 앱의 마이크 사용을 확인해 주세요.' };
    status(errors[error.name] || '녹음을 시작하지 못했습니다. 음성 파일 선택도 이용할 수 있어요.', 'error');
  }
}

function stopRecording() {
  if (recorder?.state !== 'recording') return;
  setState('processing');
  status('녹음을 마무리하고 있습니다…');
  clearTimeout(timer);
  cancelAnimationFrame(animation);
  recorder.stop();
  // Stop devices immediately; dataavailable/stop still deliver the final data.
  releaseMicrophone();
}

$('record').addEventListener('click', () => { if (state === 'recording') stopRecording(); else void startRecording(); });
$('file').addEventListener('change', () => {
  const file = $('file').files[0];
  $('file').value = '';
  if (file && ['idle', 'ready'].includes(state)) void prepare(file, file.name);
});

for (const event of ['dragenter', 'dragover', 'dragleave', 'drop']) {
  $('dropzone').addEventListener(event, e => {
    e.preventDefault();
    if (!['idle', 'ready'].includes(state)) return;
    $('dropzone').classList.toggle('dragging', event === 'dragenter' || event === 'dragover');
    if (event === 'drop') {
      const files = e.dataTransfer.files;
      if (files.length !== 1) { status('음성 파일을 한 개씩 선택해 주세요.', 'error'); return; }
      void prepare(files[0], files[0].name);
    }
  });
}
// Prevent dropping elsewhere from navigating away and losing the recording.
document.addEventListener('dragover', event => event.preventDefault());
document.addEventListener('drop', event => event.preventDefault());

$('reset').addEventListener('click', () => {
  if (state !== 'ready') return;
  prepared = undefined;
  markup = undefined;
  $('audio').pause();
  $('audio').removeAttribute('src');
  $('audio').load();
  if (playbackUrl) URL.revokeObjectURL(playbackUrl);
  playbackUrl = undefined;
  $('preview').hidden = true;
  $('copy').hidden = true;
  $('elapsed').textContent = '00:00';
  drawWave();
  setState('idle');
  status('녹음하거나 음성 파일을 선택해 주세요.');
});

$('download').addEventListener('click', () => {
  if (!playbackUrl) return;
  const link = document.createElement('a');
  link.href = playbackUrl;
  const filename = sourceName === '녹음한 음성' ? 'voice-reply' : sourceName.replace(/\.[^.]+$/, '').replace(/[<>:"/\\|?*\x00-\x1f]/g, '_');
  link.download = filename + '.m4a';
  link.click();
});

$('attach').addEventListener('click', async () => {
  if (state !== 'ready' || !prepared || !target) return;
  $('audio').pause();
  setState('uploading');
  try {
    if (!markup) {
      if (__WEBSTORE__) {
        // Request only the six upload/auth origins, in the original user gesture.
        // No permissions or network calls are needed for recording or preview.
        const origins = chrome.runtime.getManifest().optional_host_permissions;
        if (!await chrome.permissions.request({ origins })) {
          throw new Error('사이트 접근을 허용해야 음성을 첨부할 수 있습니다. 녹음은 그대로 남아 있습니다.');
        }
      }
      status('디시인사이드 업로드 인증을 준비하고 있습니다…');
      markup = await uploadVoice({
        file: prepared,
        target,
        downloadable: $('downloadable').checked,
        signal: AbortSignal.any([uploadAbort.signal, AbortSignal.timeout(90000)]),
        authenticate: async refresh => {
          const response = await message('AUTHENTICATE', { refresh });
          status('음성을 디시인사이드에 업로드하고 있습니다…');
          return response.appId;
        },
      });
      $('copy').hidden = false;
    }
    status('원래 댓글창에 보이스리플을 첨부하고 있습니다…');
    await message('ATTACH_VOICE', { markup });
    setState('attached');
    status('첨부했습니다. 원래 댓글창의 등록 버튼을 눌러 게시해 주세요.', 'success');
  } catch (error) {
    setState('ready');
    let text = error.message || '음성 첨부에 실패했습니다. 다시 시도해 주세요.';
    if (error.name === 'TimeoutError' || error.name === 'AbortError') text = '업로드 응답 시간이 초과되었습니다. 잠시 후 다시 시도해 주세요.';
    else if (text === 'Failed to fetch') text = '서버에 연결하지 못했습니다. 인터넷 연결을 확인하고 잠시 후 다시 시도해 주세요.';
    if (markup) text = '음성 업로드는 완료되었습니다. ' + text;
    status(text, 'error');
  }
});

$('copy').addEventListener('click', async () => {
  if (!markup) return;
  try { await navigator.clipboard.writeText(markup); status('보이스리플 소스를 복사했습니다. 원하는 댓글창에 붙여 넣고 등록해 주세요.', 'success'); }
  catch { status('소스를 자동으로 복사하지 못했습니다. 아래 입력칸에서 복사해 주세요.', 'error'); let input = $('copy-source'); if (!input) { input = document.createElement('textarea'); input.id = 'copy-source'; input.readOnly = true; input.style.cssText = 'width:100%;margin-top:10px;min-height:80px;font:11px/1.6 monospace'; $('copy').after(input); } input.value = markup; input.select(); }
});

window.addEventListener('pagehide', () => {
  disposed = true;
  recordingGeneration++;
  uploadAbort.abort();
  if (recorder?.state === 'recording') recorder.stop();
  releaseMicrophone();
  worker?.terminate();
  if (playbackUrl) URL.revokeObjectURL(playbackUrl);
  void chrome.runtime.sendMessage({ type: 'RELEASE_TARGET', ticket }).catch(() => {});
}, { once: true });

drawWave();
try {
  target = (await message('GET_TARGET')).target;
  $('post-title').textContent = target.title || '디시인사이드 게시글';
  $('post-title').title = target.title;
  $('gallery').textContent = `${target.id} · 글 ${target.post}`;
  setState('idle');
} catch (error) {
  setState('error');
  $('post-title').textContent = '첨부할 게시글을 확인하지 못했습니다.';
  status(error.message, 'error');
}
