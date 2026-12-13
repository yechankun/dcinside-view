import { download, downloadOrigins, latest, newer, releases, showUpdate } from './release.js';
import { install, unpack, verifyFolder } from './install.js';

const byId = id => document.getElementById(id);
const apply = byId('apply'), check = byId('check'), forget = byId('forget');
const current = chrome.runtime.getManifest().version;
const permissions = { origins: downloadOrigins };
let release, folder, allowed, busy = false;
byId('version').textContent = '현재 버전 ' + current;

function message(title, text) {
  byId('heading').textContent = title;
  byId('status').textContent = text;
}

// Store only a browser-managed handle. Chrome can revoke access at any time.
function directory(action, handle) {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('dcview-update', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('installation');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('installation', action === 'get' ? 'readonly' : 'readwrite');
      const store = tx.objectStore('installation');
      const operation = action === 'put' ? store.put(handle, 'folder') : store[action]('folder');
      tx.oncomplete = () => { db.close(); resolve(operation.result); };
      tx.onabort = () => { db.close(); reject(tx.error); };
    };
  });
}

function ready() {
  forget.hidden = !folder;
  apply.hidden = !release;
  if (!release) return;
  apply.textContent = !allowed ? 'GitHub 다운로드 허용' : folder ? '지금 업데이트' : '설치 폴더 선택 후 업데이트';
  message('새 버전이 있습니다 · 디시뷰 ' + release.version,
    (!allowed ? 'GitHub API와 파일 서버에서 설치 ZIP을 받을 권한이 필요합니다. ' :
      folder ? '저장된 설치 폴더에 적용합니다. ' : 'Chrome에 등록한 설치 폴더를 선택하고 쓰기를 허용하세요. ') +
    '작성 중인 글과 녹음을 먼저 저장하세요. 개발자 모드를 켜 둔 상태에서 업데이트하면 디시뷰가 다시 로드됩니다. 이후 열어 둔 디시 탭을 새로고침하세요.');
}

function setBusy(value) {
  busy = value;
  for (const button of [apply, check, forget, byId('reload')]) button.disabled = value;
}
function failed(e) {
  const blocked = ['SecurityError', 'NotAllowedError', 'NoModificationAllowedError'].includes(e.name);
  message('업데이트를 완료하지 못했습니다', blocked ?
    'Chrome이 폴더에 쓰기를 허용하지 않았습니다. 설치 폴더 권한을 확인하거나 아래의 직접 업데이트를 이용하세요.' :
    e instanceof TypeError ? '네트워크와 GitHub 다운로드 권한을 확인하고 다시 시도하세요.' : e.message);
  byId('manual').open = true;
}
async function refresh() {
  setBusy(true);
  release = null;
  apply.hidden = true;
  message('새 버전을 확인하고 있습니다', '');
  try {
    if ((await chrome.management.getSelf()).installType !== 'development') {
      message('Chrome에서 관리하는 설치본입니다', 'Chrome의 기본 업데이트를 이용하세요.');
      return;
    }
    allowed = await chrome.permissions.contains(permissions);
    const info = await latest();
    await showUpdate(info.version);
    if (newer(info.version, current)) {
      release = info;
      byId('notes').href = releases + 'tag/v' + info.version;
    } else {
      message('최신 버전을 사용하고 있습니다', 'GitHub에 공개된 정식 릴리즈를 확인했습니다.');
    }
    ready();
  } catch (e) { failed(e); }
  finally { setBusy(false); }
}

async function ensureIdle() {
  const recorder = chrome.runtime.getURL('recorder.html');
  if ((await chrome.runtime.getContexts({})).some(c => c.documentUrl?.split('?')[0] === recorder)) {
    throw new Error('보이스리플 창을 닫고 다시 시도하세요. 녹음 중이라면 먼저 저장하세요.');
  }
}

async function update() {
  if (!release || busy) return;
  setBusy(true);
  try {
    if (!allowed) {
      allowed = await chrome.permissions.request(permissions);
      if (!allowed) throw new Error('GitHub 다운로드 권한이 필요합니다. 직접 설치할 수도 있습니다.');
      ready();
      return;
    }
    if (!folder && !window.showDirectoryPicker) throw new Error('이 브라우저에서는 설치 폴더를 선택할 수 없습니다. 아래에서 설치 ZIP을 받으세요.');
    const selected = folder || await window.showDirectoryPicker({ id: 'dcview', mode: 'readwrite' });
    if (folder && await selected.requestPermission({ mode:'readwrite' }) !== 'granted') {
      throw new Error('설치 폴더에 쓰기 권한이 필요합니다.');
    }
    await navigator.locks.request('dcview-install', { ifAvailable:true }, async lock => {
      if (!lock) throw new Error('다른 탭에서 업데이트가 진행 중입니다.');
      await ensureIdle();
      const manifest = await (await fetch(chrome.runtime.getURL('manifest.json'), { cache:'no-store' })).json();
      if (manifest.version !== current) throw new Error('이미 설치 파일이 변경되었습니다. 디시뷰를 다시 불러오세요.');
      message('설치 파일을 확인하고 있습니다', '버전과 SHA-256 체크섬을 확인하는 동안 이 탭을 열어 두세요.');
      await verifyFolder(selected, manifest);
      const info = await latest();
      if (info.digest !== release.digest || info.version !== release.version) throw new Error('릴리즈가 변경되었습니다. 다시 확인하세요.');
      const files = await unpack(await download(info), info.version, manifest);
      await ensureIdle();
      await directory('put', selected);
      folder = selected;
      forget.hidden = false;
      message('디시뷰를 업데이트하고 있습니다', '업데이트가 끝날 때까지 이 탭을 닫지 마세요.');
      await install(folder, files, (n, count) => {
        byId('status').textContent = '설치 파일 확인 중  ' + n + ' / ' + count;
      });
      message('설치 완료', '디시뷰를 다시 불러옵니다. 열어 둔 디시 탭은 한 번 새로고침하세요.');
      release = null;
      apply.hidden = true;
      chrome.runtime.reload();
    });
  } catch (e) {
    if (e.name === 'AbortError') ready();
    else failed(e);
  } finally { setBusy(false); }
}
window.addEventListener('beforeunload', e => {
  if (busy && release) { e.preventDefault(); e.returnValue = ''; }
});
apply.onclick = update;
check.onclick = refresh;
forget.onclick = async () => {
  await directory('delete');
  folder = undefined;
  ready();
};
byId('reload').onclick = async () => {
  try { await ensureIdle(); chrome.runtime.reload(); } catch (e) { failed(e); }
};
byId('auto').onchange = () => chrome.storage.local.set({ disableChecks: !byId('auto').checked });
chrome.storage.local.get(['reading', 'disableChecks']).then(prefs => {
  document.documentElement.dataset.theme = prefs.reading?.enabled ? prefs.reading.theme : 'light';
  byId('auto').checked = !prefs.disableChecks;
});
directory('get').catch(() => undefined).then(stored => { folder = stored; return refresh(); });
