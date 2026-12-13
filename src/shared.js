export const LIMITS = Object.freeze({ seconds: 60, inputBytes: 20 * 1024 * 1024, uploadBytes: 2 * 1024 * 1024, sampleRate: 44100 });

export const categories = new Map([
  ['https://game.dcinside.com', '게임'],
  ['https://enter.dcinside.com', '연예/방송'],
  ['https://sports.dcinside.com', '스포츠'],
  ['https://edu.dcinside.com', '교육/금융/IT'],
  ['https://travel.dcinside.com', '여행/음식/생물'],
  ['https://hobby.dcinside.com', '취미/생활'],
]);
export const homePages = new Map([
  ['https://www.dcinside.com', '홈'],
  ['https://gall.dcinside.com', '전체 갤러리'],
  ...categories,
]);
export const readingOrigins = [
  'https://gall.dcinside.com', 'https://www.dcinside.com', 'https://search.dcinside.com', ...categories.keys(),
];
// These pages use the common navigation and themes, never the post reader.
export const portals = new Map([
  ['https://event.dcinside.com', 'event'],
  ['https://mall.dcinside.com', 'mall'],
  ['https://dccon.dcinside.com', 'dccon'],
]);

// A post may be embedded by the reader, never by an unrelated site or ad.
export function isReaderFrame() {
  return window !== top && parent === top && location.origin === readingOrigins[0] &&
    readingOrigins.includes(location.ancestorOrigins[0]) && /^dcr-article-[a-f0-9-]{36}$/.test(window.name);
}

// An interrupted post navigation can reach interactive or even idle with
// no body. Watch the document only until a real body is available.
export function whenBodyReady(start) {
  if (document.body) {
    start(document.body);
    return;
  }
  const waiting = new MutationObserver(() => {
    const body = document.body;
    if (!body) return;
    cancel();
    start(body);
  });
  function cancel() {
    waiting.disconnect();
    window.removeEventListener('pagehide', leave);
  }
  function leave(event) {
    if (!event.persisted) cancel();
  }
  waiting.observe(document, { childList:true, subtree:true });
  window.addEventListener('pagehide', leave);
  return cancel;
}

export function galleryContext(address) {
  const url = new URL(address);
  const match = url.pathname.match(/^\/(?:(mgallery|mini|person)\/)?board\/view\/?$/);
  const id = url.searchParams.get('id');
  const post = url.searchParams.get('no');
  if (url.origin !== 'https://gall.dcinside.com' || !match || !/^[\w-]{1,100}$/.test(id ?? '') || !/^\d+$/.test(post ?? '')) {
    throw new Error('디시인사이드 PC 게시글에서 열어 주세요.');
  }
  const prefix = match[1] === 'mini' ? 'mi$' : match[1] === 'person' ? 'pr$' : '';
  return { id, post, uploadId: prefix + id, url: url.origin + url.pathname + '?id=' + encodeURIComponent(id) + '&no=' + post };
}

export function samePost(first, second) {
  try { return galleryContext(first).url === galleryContext(second).url; } catch { return false; }
}

// Reconstruct the known player instead of placing server-supplied HTML in the page.
export function voiceMarkup(value) {
  if (typeof value !== 'string' || value.length > 20000) throw new Error('보이스리플 응답 형식이 올바르지 않습니다.');
  const src = value.match(/<iframe\b[^>]*\bsrc\s*=\s*(["'])(.*?)\1/i)?.[2];
  if (!src) throw new Error('서버 응답에서 보이스리플을 찾지 못했습니다.');
  const url = new URL(src.replaceAll('&amp;', '&'), 'https://m.dcinside.com');
  if (!['https:', 'http:'].includes(url.protocol) || url.hostname !== 'm.dcinside.com' || url.port || url.username || url.password || !/^\/voice\/player(?:\.php)?$/.test(url.pathname)) {
    throw new Error('허용되지 않은 보이스리플 주소입니다.');
  }
  const key = url.searchParams.get('vr');
  if (!key || key.length > 1024 || /[\s<>"'&]/.test(key)) throw new Error('보이스리플 식별자가 올바르지 않습니다.');
  const player = 'https://m.dcinside.com/voice/player?vr=' + encodeURIComponent(key);
  return `<iframe width="280" height="54" src="${player}" frameborder="0" scrolling="no"></iframe>`;
}

export function parseUploadResponse(payload) {
  const result = Array.isArray(payload) ? payload[0] : payload;
  if (!result || typeof result !== 'object') throw new Error('음성 업로드 응답을 읽지 못했습니다.');
  if (result.cause === 'certification' || String(result.refresh_join) === 'true') return { expired: true };
  if (![true, 'true', 1, '1'].includes(result.result)) {
    const message = typeof result.cause === 'string' ? result.cause.replace(/<[^>]*>/g, '').slice(0, 240) : '';
    throw new Error(message || '디시인사이드가 음성 업로드를 거절했습니다.');
  }
  return { markup: voiceMarkup(result.cause) };
}

export function appendVoice(current, markup, maxLength = 400) {
  const safe = voiceMarkup(markup);
  if (current.includes(safe)) return current;
  const next = current ? current + '\n' + safe : safe;
  if (maxLength > 0 && next.length > maxLength) throw new Error(`음성을 첨부하면 댓글의 ${maxLength}자 제한을 넘습니다. 댓글 내용을 조금 줄여 주세요.`);
  return next;
}

export function formatTime(seconds) {
  const whole = Math.max(0, Math.floor(seconds));
  return String(Math.floor(whole / 60)).padStart(2, '0') + ':' + String(whole % 60).padStart(2, '0');
}
