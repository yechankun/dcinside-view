import { galleryContext } from './shared.js';

export const MAX_SAVED = 200;
export const pageScales = [70, 75, 80, 85, 90, 95, 100, 110, 125, 150];
export const defaults = {
  enabled: false, theme: 'light', pageScale: 0, size: 'normal', compact: false, fold: true, interest: '', exclude: '',
};

export function preferences(raw = {}) {
  return {
    enabled: raw?.enabled === true,
    theme: ['dark', 'auto'].includes(raw?.theme) ? raw.theme : 'light',
    pageScale: pageScales.includes(raw?.pageScale) ? raw.pageScale : defaults.pageScale,
    size: ['small', 'large'].includes(raw?.size) ? raw.size : 'normal',
    compact: raw?.compact === true,
    fold: raw?.fold !== false,
    interest: typeof raw?.interest === 'string' ? raw.interest.slice(0, 300) : '',
    exclude: typeof raw?.exclude === 'string' ? raw.exclude.slice(0, 300) : '',
  };
}

export function postURL(href) {
  try {
    const { url } = galleryContext(href);
    return url.replace('/board/view?', '/board/view/?');
  } catch { return null; }
}

// Thumbnail URLs can come from a detached page, the home feed, or tab history.
export function thumbnailURL(value, base) {
  if (typeof value !== 'string' || !value.trim() || value.length > 2048) return;
  const url = URL.parse(value, base);
  if (url?.protocol === 'https:' && !url.username && !url.password &&
      /(^|\.)dcinside\.(com|co\.kr)$/.test(url.hostname)) return url.href;
}

export function editSaved(saved, request) {
  const url = postURL(request.url);
  if (!url) throw new Error('디시인사이드 게시글만 저장할 수 있습니다.');
  const list = saved.filter(item => item.url !== url);
  if (request.save === false) return list;
  const title = String(request.title ?? '').replace(/\s+/g, ' ').trim().slice(0, 180);
  if (request.save !== true || !title) throw new Error('제목을 확인할 수 없습니다.');
  if (list.length >= MAX_SAVED) throw new Error('저장한 글이 200개입니다. 기존 글을 지운 뒤 다시 시도해 주세요.');
  list.unshift({ url, title, date: Date.now() });
  return list;
}

export function gallerySearch(address, query) {
  const url = new URL(address);
  const id = url.searchParams.get('id');
  if (url.origin !== 'https://gall.dcinside.com' || !/^\/(?:(?:mgallery|mini|person)\/)?board\/(?:view|lists)\/?$/.test(url.pathname)
      || !/^[\w-]{1,100}$/.test(id ?? '') || !query.trim()) return null;
  url.pathname = url.pathname.replace(/(?:view|lists)\/?$/, 'lists/');
  url.search = new URLSearchParams({ id, s_type: 'search_subject_memo', s_keyword: query.trim() }).toString();
  url.hash = '';
  return url.href;
}

const foldCase = text => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
export const keywords = value => [...new Set(value.split(/[,\n，]/).map(foldCase).filter(Boolean))];

// A content-type hint, not a quality rating. Keep the reason visible in the UI.
export function infoLabel(subject, title) {
  const tag = foldCase(subject);
  const text = foldCase(title);
  if (/질문|요청|알려주|있나요|추천좀|없나|어디서|[?？]$/.test(tag + text)) return '';
  const match = (tag + ' ' + text).match(/사용기|후기|리뷰|가이드|공략|강좌|튜토리얼|해결법|사용법|설정법|하는법|고르는법|입문서|입문용|꿀팁|팁모음|정보글|정보모음|총정리|비교기|분석|레시피|자료모음|정리글|모음집/);
  if (match) return match[0];
  if (/정보|팁|노하우|비교|자료|지식|정리/.test(tag)) return '정보';
  return title.match(/(?:^|[\s[(【])(정보|팁|노하우|정리|비교|자료|모음)(?=$|[\s\])】.:])/u)?.[1] || '';
}

export function rulesFor(settings) {
  const interest = keywords(settings.interest);
  const exclude = keywords(settings.exclude);
  return post => {
    const title = foldCase(post.title);
    return {
      text: title + ' ' + foldCase(post.subject) + ' ' + foldCase(post.snippet || ''),
      interest: interest.some(word => title.includes(word)),
      excluded: exclude.some(word => title.includes(word)),
      info: infoLabel(post.subject, post.title),
    };
  };
}

export function matches(post, scope, query) {
  return (scope === 'all' || Boolean(post[scope])) &&
    query.trim().split(/\s+/).every(term => post.text.includes(foldCase(term)));
}

export function ordered(posts, sort) {
  if (!['votes', 'replies', 'views'].includes(sort)) return posts;
  return [...posts].sort((a, b) => b[sort] - a[sort]);
}

export function highlights(posts) {
  const rank = post => (post.info ? 2 : 0) + (post.interest ? 1 : 0);
  return posts.filter(post => !post.notice && !post.excluded && (rank(post) || post.votes || post.replies))
    .sort((a, b) => rank(b) - rank(a) || b.votes - a.votes || b.replies - a.replies)
    .slice(0, 3);
}
