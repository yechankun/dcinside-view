import { limitedFetch } from './network.js';
import { LIMITS, parseUploadResponse } from './shared.js';

export async function uploadVoice({ file, target, downloadable, authenticate, signal }) {
  if (!(file instanceof Blob) || !file.size || file.size > LIMITS.uploadBytes || file.type !== 'audio/mp4') throw new Error('변환된 M4A 파일이 올바르지 않습니다.');
  let appId = await authenticate(false);
  for (let attempt = 0; attempt < 2; attempt++) {
    const form = new FormData();
    form.set('gall_id', target.uploadId);
    form.set('upfile', file.slice(0, file.size, 'audio/m4a'), 'voice-reply.m4a');
    form.set('name', encodeURIComponent(target.nickname || 'ㅇㅇ').replace(/%20/g, '+'));
    form.set('app_id', appId);
    form.set('down_chk', downloadable ? '1' : '0');
    const response = await limitedFetch('https://upload.dcinside.com/_app_vr_board.php', { method: 'POST', body: form, signal: signal ?? AbortSignal.timeout(25000) });
    if (!response.ok) throw new Error(`음성 업로드에 실패했습니다. (HTTP ${response.status})`);
    let json;
    try { json = await response.json(); } catch { throw new Error('디시인사이드의 업로드 응답을 읽지 못했습니다. 잠시 후 다시 시도해 주세요.'); }
    const result = parseUploadResponse(json);
    if (!result.expired) return result.markup;
    if (attempt === 0) appId = await authenticate(true);
  }
  throw new Error('디시인사이드의 앱 인증을 완료하지 못했습니다. 잠시 후 다시 시도해 주세요.');
}
