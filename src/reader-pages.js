import { control, element } from './layout.js';
import { categories } from './shared.js';

const searchPath = /^\/post\/(?:p\/(\d+)\/)?/;

export function pageNumber(list) {
  const url = new URL(list);
  const value = url.hostname === 'search.dcinside.com' ?
    url.pathname.match(searchPath)?.[1] : url.searchParams.get('page');
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? page : 1;
}

// Keep the original filter/search parameters. The site's "next" arrow
// skips an entire group of page numbers, so it cannot be used to append.
export function pageURL(list, page) {
  if (page === pageNumber(list)) return list;
  if (!Number.isSafeInteger(page) || page < 1) throw new RangeError('Invalid page');
  const url = new URL(list);
  if (categories.has(url.origin) || url.origin === 'https://www.dcinside.com') return list;
  if (url.hostname === 'search.dcinside.com') {
    url.pathname = url.pathname.replace(searchPath, page === 1 ? '/post/' : '/post/p/' + page + '/');
  } else {
    url.searchParams.set('page', page);
  }
  return url.href;
}

export function readPages(doc, list) {
  const base = new URL(list);
  const search = base.hostname === 'search.dcinside.com' && searchPath.test(base.pathname);
  if (!search && !(base.hostname === 'gall.dcinside.com' && /\/board\/lists\/?$/.test(base.pathname))) return;
  const page = pageNumber(list);
  for (const box of doc.querySelectorAll('.bottom_paging_box')) {
    if (box.closest('.comment_wrap,.view_comment,.write_div,.dcconlayer,.pop_wrap')) continue;
    let last = 0;
    for (const link of box.querySelectorAll('a[href]')) {
      let target;
      try { target = new URL(link.getAttribute('href'), base); } catch { continue; }
      if (target.origin !== base.origin) continue;
      if (search) {
        if (target.pathname.replace(searchPath, '') !== base.pathname.replace(searchPath, '')) continue;
      } else if (target.pathname.replace(/\/$/, '') !== base.pathname.replace(/\/$/, '') ||
          target.searchParams.get('id') !== base.searchParams.get('id')) continue;
      last = Math.max(last, pageNumber(target));
    }
    if (!last) continue;
    const current = Number(box.querySelector('em:not([class]), strong.now_num')?.textContent.trim());
    return { page: current || page, last: Math.max(current || page, last) };
  }
}

export function createPager(source, index, request) {
  const { entries, starts } = index;
  const bar = element('form', '', 'dcr-pager');
  bar.setAttribute('aria-label', '게시글 목록 페이지 이동');
  const prev = control('back', '이전 페이지', 'dcr-page-prev');
  const next = control('back', '다음 페이지', 'dcr-page-next');
  const number = element('input');
  number.setAttribute('aria-label', '페이지 번호');
  number.title = '페이지 번호 입력 후 Enter';
  number.inputMode = 'numeric';
  number.autocomplete = 'off';
  number.onfocus = () => number.select();
  const total = element('span');
  const go = element('button', '이동', 'dcr-page-go');
  go.type = 'submit';
  const more = element('button', '', 'dcr-load-more');
  more.type = 'button';
  bar.append(prev, number, total, go, next);
  index.element.append(bar);
  let current, loading = false, retry = false;

  function visible() {
    let page = starts.keys().next().value ?? source.pages.page;
    if (entries.scrollHeight <= entries.clientHeight && starts.has(current)) return current;
    if (entries.scrollTop > 0 && entries.scrollHeight - entries.clientHeight - entries.scrollTop <= 1) {
      return source.pages.page;
    }
    for (const [key, link] of starts) {
      if (link.offsetTop > entries.scrollTop + 1) break;
      page = key;
    }
    return page;
  }

  function sync() {
    current = visible();
    const { last, page } = source.pages;
    if (document.activeElement !== number) {
      number.setCustomValidity('');
      number.value = String(current);
    }
    total.textContent = '/ ' + last.toLocaleString('ko-KR');
    prev.disabled = loading || current <= 1;
    next.disabled = loading || current >= last;
    go.disabled = number.disabled = more.disabled = loading;
    more.hidden = !loading && page >= last;
    more.textContent = loading ? '목록 불러오는 중…' : retry ? '다시 시도' : '다음 페이지 더 보기';
    bar.setAttribute('aria-busy', String(loading));
    index.back.href = pageURL(source.list, current);
  }
  function jump(page) {
    if (loading) return;
    if (!Number.isSafeInteger(page) || page < 1 || page > source.pages.last) {
      number.setCustomValidity('1부터 ' + source.pages.last + '까지의 페이지 번호를 입력하세요.');
      number.reportValidity();
      return;
    }
    number.setCustomValidity('');
    number.blur();
    const start = starts.get(page);
    if (start) {
      current = page;
      entries.scrollTop = start.offsetTop;
      sync();
    } else request('jump', page);
  }
  number.oninput = () => number.setCustomValidity('');
  bar.onsubmit = event => {
    event.preventDefault();
    jump(/^\d+$/.test(number.value.trim()) ? Number(number.value) : 0);
  };
  prev.onclick = () => jump(current - 1);
  next.onclick = () => jump(current + 1);
  function appendNext() {
    if (!loading && source.pages.page < source.pages.last) request('append', source.pages.page + 1);
  }
  more.onclick = appendNext;
  let previousTop = 0;
  entries.addEventListener('scroll', () => {
    const down = entries.scrollTop > previousTop;
    previousTop = entries.scrollTop;
    if (visible() !== current) sync();
    if (down && !retry && entries.clientHeight && entries.scrollHeight - entries.clientHeight - entries.scrollTop < 110) {
      appendNext();
    }
  }, { passive:true });
  entries.addEventListener('wheel', event => {
    if (event.deltaY > 0 && !retry && entries.scrollHeight <= entries.clientHeight + entries.scrollTop + 1) appendNext();
  }, { passive:true });

  function update(busy, failed = false) {
    loading = busy;
    retry = failed;
    if (entries.lastElementChild !== more) entries.append(more);
    previousTop = entries.scrollTop;
    if (!busy && previousTop <= 1 && starts.size) current = starts.keys().next().value;
    sync();
  }
  update(false);
  return { update, visible };
}
