import { Muxer, ArrayBufferTarget } from 'mp4-muxer';

self.onmessage = async ({ data }) => {
  let encoder;
  try {
    const samples = data.samples;
    if (!(samples instanceof Float32Array) || samples.length < 1 || samples.length > 44100 * 60) throw new Error('변환할 음성의 길이가 올바르지 않습니다.');
    const config = { codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 1, bitrate: 128000 };
    if (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(config)).supported) {
      throw new Error('이 브라우저에서는 M4A 변환을 지원하지 않습니다. Chrome을 최신 버전으로 업데이트하거나 2MB 이하의 M4A 파일을 선택해 주세요.');
    }
    const target = new ArrayBufferTarget();
    const muxer = new Muxer({ target, audio: { codec: 'aac', numberOfChannels: 1, sampleRate: 44100 }, fastStart: 'in-memory', firstTimestampBehavior: 'offset' });
    let failure;
    encoder = new AudioEncoder({ output: (chunk, metadata) => muxer.addAudioChunk(chunk, metadata), error: error => { failure = error; } });
    encoder.configure(config);
    for (let offset = 0; offset < samples.length; offset += 1024) {
      if (failure) throw failure;
      const part = samples.subarray(offset, offset + 1024);
      const audio = new AudioData({ format: 'f32-planar', sampleRate: 44100, numberOfFrames: part.length, numberOfChannels: 1, timestamp: Math.round(offset / 44100 * 1000000), data: part });
      encoder.encode(audio);
      audio.close();
      if (offset % (1024 * 100) === 0) self.postMessage({ progress: Math.floor(offset / samples.length * 100) });
    }
    await encoder.flush();
    if (failure) throw failure;
    muxer.finalize();
    const bytes = new Uint8Array(target.buffer);
    self.postMessage({ bytes }, [bytes.buffer]);
  } catch (error) { self.postMessage({ error: error.message || 'M4A 변환에 실패했습니다.' }); }
  finally { if (encoder && encoder.state !== 'closed') encoder.close(); }
};
