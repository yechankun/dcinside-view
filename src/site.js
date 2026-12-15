import { gallerySearch, highlights, keywords, matches, postURL, rulesFor } from './reading.js';

import { compactPost, control, element, icon, listURL, mountLayout, mountNavigation } from './layout.js';
import { galleryRows, replaceRows } from './gallery-rows.js';
import { homePages, isReaderFrame, portals, whenBodyReady } from './shared.js';
import { createReader, frameControls, ordinaryClick, reportArticle } from './reader.js';
import { holdFirstPaint, suspendNightMode } from './theme.js';
import { listContext } from './reader-nav.js';
import { pageNumber, pageURL as listPage, readPages } from './reader-pages.js';
import { beforeInsert, onPull } from './list-scroll.js';
import { watchStickerPacks } from './stickers.js';
import { feedSource, fetchPosts, pageEarlyRecommendations, readPost, selectPosts } from './post-list.js';

let unmount;
let unmountNavigation;
let waitingForHome;
let cancelBodyWait;
let reader;
let restoreNight;
let stopStickers;
let releasePaint;
const pageURL = location.href;
const embedded = isReaderFrame();
const portal = portals.get(location.origin);
const home = (location.pathname === '/' && homePages.has(location.origin)) ||
  (location.hostname === 'gall.dcinside.com' && /^\/[mnp]\/?$/.test(location.pathname));
const inMall = (portal === 'dccon' || portal === 'mall') && window !== top &&
  [...location.ancestorOrigins].every(origin => origin === 'https://mall.dcinside.com');
const composing = location.hostname === 'gall.dcinside.com' &&
  /^\/(?:(?:mgallery|mini|person)\/)?board\/(?:write|modify|edit)\/?$/.test(location.pathname);
let reported;
let previousList;
let listScope;
const listSelector = 'table.gall_list > tbody, .sch_result_list';
const articleSelector = '.view_content_wrap .gallview_head .title_subject';
const controllers = new Map();
const systemDark = matchMedia('(prefers-color-scheme: dark)');
let settings;
let saved = new Set();
let article;
let toast;
let toastTimer;
let revision = 0;
let scheduled = 0;
function notify(message) {
  toast?.remove();
  toast = element('div', message);
  toast.dataset.dcrToast = '';
  toast.setAttribute('role', 'status');
  document.body.append(toast);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.remove(), 2300);
}

function markSaved(button, url) {
  const on = saved.has(url);
  button.setAttribute('aria-pressed', String(on));
  button.title = on ? '저장 해제' : '이 글 저장';
  button.setAttribute('aria-label', button.title);
}

function bookmark(post, parent, kind) {
  const button = element('button');
  button.type = 'button';
  button.dataset.dcrBookmark = kind;
  button.innerHTML = icon('saved');
  markSaved(button, post.url);
  button.addEventListener('click', async event => {
    event.preventDefault();
    event.stopPropagation();
    if (!event.isTrusted || button.disabled) return;
    const save = !saved.has(post.url);
    button.disabled = true;
    try {
      const result = await chrome.runtime.sendMessage({ type: 'SAVE_POST', url: post.url, title: post.title, save });
      if (!result.ok) throw new Error(result.error);
      if (settings.enabled) notify(save ? '저장한 글에 추가했습니다.' : '저장을 해제했습니다.');
    } catch (error) { notify(error.message || '저장하지 못했습니다. 페이지를 새로고침해 주세요.'); }
    finally { button.disabled = false; }
  });
  parent.append(button);
  return button;
}

// Move only post rows. Pinned rows, polls and native controls stay in their
// slots, and the site's actual nodes retain their listeners and form state.
function placeRows(container, posts) {
  const wanted = posts.map(post => post.row).filter(row => row.parentElement === container);
  const rows = new Set(wanted);
  const current = [...container.children].filter(row => rows.has(row));
  const slots = current.map((row, index) => {
    if (row === wanted[index]) return null;
    const slot = document.createComment('dc-reading');
    row.replaceWith(slot);
    return slot;
  });
  slots.forEach((slot, index) => slot?.replaceWith(wanted[index]));
}

class Explorer {
  constructor(container) {
    this.container = container;
    this.search = container.matches('.sch_result_list');
    this.anchor = this.search ? container : container.closest('.gall_listwrap') || container.closest('table');
    this.options = this.anchor.previousElementSibling?.matches('.list_array_option') ? this.anchor.previousElementSibling : null;
    this.scope = 'all';
    this.fold = settings.fold;
    this.showExcluded = false;
    this.posts = [];
    this.extra = new Map();
    this.basePage = pageNumber(pageURL);
    this.firstPage = this.basePage;
    const bar = this.bar = element('div');
    bar.dataset.dcrTools = this.search ? 'search' : 'board';
    // Only static templates and bundled icons go through innerHTML.
    bar.innerHTML =
      '<div class="dcr-line"><div class="dcr-tabs" role="group" aria-label="이 페이지에서 글 찾기">' +
      '<button type="button" data-scope="all">전체 <b></b></button>' +
      '<button type="button" data-scope="info" title="이 페이지의 제목과 말머리에서 정보·후기 찾기">정보·후기<b></b></button>' +
      '<button type="button" data-scope="interest" title="제목에 관심 키워드가 있는 글">관심글<b></b></button></div>' +
      '<label class="dcr-search">' + icon('search') + '<input type="search" maxlength="100" autocomplete="off" aria-label="현재 페이지에서 찾기" placeholder="목록에서 찾기"></label>' +
      '<button type="button" class="dcr-reset" title="필터 초기화" aria-label="필터 초기화">' + icon('close') + '</button></div>' +
      '<div class="dcr-order"><button type="button" class="dcr-pin"><span></span>' + icon('down') + '</button>' +
      '<select aria-label="현재 페이지 정렬"><option value="default">기본순</option><option value="votes">추천순</option><option value="replies">댓글순</option><option value="views">조회순</option></select></div>' +
      '<div class="dcr-status"><span role="status"></span><button type="button" class="dcr-excluded"></button><a>갤러리 전체 검색 ↗</a></div>';
    const find = selector => bar.querySelector(selector);
    this.query = find('input');
    const gallery = !this.search && location.hostname === 'gall.dcinside.com' && /\/board\/lists\/?$/.test(location.pathname);
    if (gallery) {
      const refresh = this.refreshButton = control('refresh', '목록 새로고침', 'dcr-list-refresh');
      refresh.onclick = event => { if (event.isTrusted) this.refresh(); };
      find('.dcr-search').before(refresh);
    }
    if (gallery || (this.search && location.pathname.startsWith('/post/'))) {
      const area = this.anchor.closest('.left_content, .center_content') || this.anchor;
      this.stopPull = onPull(area, document.scrollingElement, () => {
        if (this.posts.length && this.listIndex() === 0 && !document.documentElement.hasAttribute('data-dcr-split')) {
          this.refresh(true);
        }
      });
    }
    this.sort = find('select');
    this.sort.hidden = this.search;
    this.pin = find('.dcr-pin');
    this.status = find('.dcr-status');
    this.excluded = find('.dcr-excluded');
    this.tabs = bar.querySelectorAll('[data-scope]');
    for (const tab of this.tabs) tab.onclick = () => {
      this.selectScope(this.scope === tab.dataset.scope ? 'all' : tab.dataset.scope);
      this.render();
    };
    this.sort.onchange = () => this.render();
    this.pin.onclick = () => { this.fold = !this.fold; this.render(); };
    this.excluded.onclick = () => { this.showExcluded = !this.showExcluded; this.render(); };
    this.query.oninput = () => this.render();
    this.query.onkeydown = event => {
      if (event.key === 'Enter') event.preventDefault();
    };
    find('.dcr-reset').onclick = () => {
      this.selectScope('all');
      this.query.value = '';
      this.sort.value = 'default';
      this.showExcluded = false;
      this.fold = settings.fold;
      this.render();
    };
    if (this.options) find('[data-scope=all]').hidden = true;
    const activeList = listURL(pageURL);
    const returning = previousList && previousList.list === activeList &&
      (previousList.to === activeList || performance.getEntriesByType('navigation')[0]?.type === 'back_forward');
    if (!this.search && !postURL(pageURL) && returning && previousList.state && !controllers.size) {
      const { scope, query, sort, fold, showExcluded, y } = previousList.state;
      Object.assign(this, { scope, fold, showExcluded });
      this.query.value = query;
      this.sort.value = sort;
      requestAnimationFrame(() => { if (settings.enabled) window.scrollTo(0, y); });
    }
    if (!this.search && this.listIndex() === 0 && listScope) this.scope = listScope;
    this.scan();
  }

  selectScope(scope) {
    this.scope = scope;
    if (this.search || this.listIndex() !== 0) return;
    listScope = scope;
    chrome.runtime.sendMessage({ type:'KEEP_SCOPE', scope }).catch(() => {});
  }

  listIndex() {
    return [...document.querySelectorAll(this.search ? '.sch_result_list' : 'table.gall_list > tbody')].indexOf(this.container);
  }

  async refresh(pull = false) {
    if (this.pending) return;
    const request = this.pending = new AbortController();
    const button = this.refreshButton;
    if (button) button.disabled = true;
    (button || this.bar).setAttribute('aria-busy', 'true');
    try {
      const page = pull ? Math.max(1, this.firstPage - 1) : this.basePage;
      const list = listPage(listURL(pageURL), page);
      const result = await fetchPosts({ list, listIndex: this.listIndex(), fullList: true }, settings, request.signal);
      const body = document.body;
      if (request.signal.aborted || !body?.contains(this.container) || document.documentElement.hasAttribute('data-dcr-split')) return;
      const rows = galleryRows(result.rows, list);
      // Apply the complete page in one pass. The active controls and table
      // stay mounted and the observer need not rescan our own writes.
      observer.disconnect();
      try {
        if (pull) {
          this.prepend(rows, page, result.pages);
          return;
        }
        const current = this.posts;
        this.clearPosts();
        replaceRows(this.container, current, rows);
        this.extra.clear();
        this.firstPage = this.basePage;
        this.pages = result.pages;
        this.scan();
      } finally {
        observer.observe(body, { childList: true, subtree: true });
      }
      notify('목록을 새로고침했습니다.');
    } catch {
      if (!request.signal.aborted) notify('목록을 갱신하지 못했습니다. 잠시 후 다시 시도하세요.');
    } finally {
      this.pending = null;
      if (button) button.disabled = false;
      (button || this.bar).removeAttribute('aria-busy');
    }
  }

  prepend(rows, page, pages) {
    const previous = page < this.firstPage;
    this.firstPage = page;
    const paging = pages || this.pages || readPages(document, listURL(pageURL));
    if (paging || this.basePage > 1) this.pages = {
      first:page, page:this.basePage, last:Math.max(this.basePage, paging?.last || 1),
    };
    for (const post of this.posts) rows.delete(post.url);
    if (rows.size) {
      const anchor = this.visible.find(post => !post.notice)?.row;
      const reveal = beforeInsert(document.scrollingElement, anchor, previous);
      // Restore the unsorted slots before inserting. Leave the native survey,
      // pinned posts, writer menus and the filter controls where they are.
      const start = this.posts.find(post => !post.notice)?.row;
      this.clearPosts();
      const fragment = document.createDocumentFragment();
      for (const row of rows.values()) {
        this.extra.set(row, page);
        fragment.append(row);
      }
      this.container.insertBefore(fragment, start || null);
      this.scan();
      const added = this.visible.filter(post => rows.has(post.url));
      reveal(added.map(post => post.row));
      if (added.length) return;
    }
    notify(previous ? '이 페이지에 새로 표시할 글이 없습니다.' : '새 글이 없습니다.');
  }

  source(url) {
    const posts = this.extra.size ? [...this.visible] : this.visible.slice(0, 100);
    if (!posts.some(post => post.url === url)) {
      const extra = this.posts.find(post => post.url === url);
      if (extra) posts.unshift(extra);
    }
    const state = { scope: this.scope, query: this.query.value, sort: this.sort.value, fold: this.fold,
      showExcluded: this.showExcluded, y: postURL(pageURL) ? 0 : scrollY };
    const compact = posts.map(post => {
      const entry = compactPost(post);
      if (this.pages) entry.page = post.page;
      return entry;
    });
    return { list: listURL(pageURL), posts: compact, state,
      section: listContext(listURL(pageURL), this.scope, this.options),
      listIndex: this.listIndex(), pages: this.pages && { ...this.pages },
      label: this.search ? '검색 결과' : undefined };
  }

  scan() {
    this.clearPosts();
    for (const row of this.container.children) {
      if (!row.matches(this.search ? 'li' : 'tr') || row.hidden || getComputedStyle(row).display === 'none') continue;
      const post = readPost(row, this.search);
      if (post) {
        post.page = post.notice ? this.firstPage : this.extra.get(row) ?? this.basePage;
        this.posts.push(post);
      }
    }
    for (const post of this.posts) {
      post.button = bookmark(post, post.cell, this.search ? 'search' : 'row');
      const img = post.cell.querySelector('.thumimg img');
      if (img) {
        img.addEventListener('error', thumbnailState);
        img.addEventListener('load', thumbnailState);
        img.toggleAttribute('data-dcr-broken', img.complete && !img.naturalWidth);
      }
    }
    if (!this.bar.isConnected && this.posts.length) {
      if (this.options) this.options.append(this.bar);
      else this.anchor.before(this.bar);
    }
    this.bar.hidden = !this.posts.length;
    this.update();
  }

  update() {
    const classify = rulesFor(settings);
    for (const post of this.posts) {
      Object.assign(post, classify(post));
      markSaved(post.button, post.url);
      post.row.toggleAttribute('data-dcr-interest', post.interest);
      post.row.toggleAttribute('data-dcr-info', !!post.info);
      post.row.toggleAttribute('data-dcr-notice', post.notice);
      post.row.toggleAttribute('data-dcr-voted', post.votes > 0);
    }
    this.render();
    this.picks();
  }

  render() {
    const query = this.query.value.trim();
    const { notices, canFold, collapsed, excluded, available, sorted, visible } = selectPosts(this.posts, {
      scope: this.scope, query, sort: this.sort.value, fold: this.fold, showExcluded: this.showExcluded,
    });
    const shown = new Set(visible);
    for (const post of this.posts) post.row.toggleAttribute('data-dcr-hidden', !shown.has(post));
    placeRows(this.container, sorted);
    this.visible = visible;
    this.bar.querySelector('.dcr-reset').hidden = this.scope === 'all' && !query && this.sort.value === 'default' && !this.showExcluded;
    for (const tab of this.tabs) {
      tab.setAttribute('aria-pressed', String(tab.dataset.scope === this.scope));
      const count = available.filter(post => matches(post, tab.dataset.scope, query)).length;
      tab.querySelector('b').textContent = count || '';
    }
    this.pin.hidden = !canFold || query !== '';
    this.pin.title = collapsed ? '공지 펼치기' : '공지 접기';
    this.pin.setAttribute('aria-expanded', String(!collapsed));
    this.pin.querySelector('span').textContent = collapsed ? '공지 ' + notices.length + '개' : '공지 접기';
    this.excluded.hidden = !excluded;
    this.excluded.textContent = this.showExcluded ? '다시 숨기기' : '숨긴 글 ' + excluded + '개 보기';
    const link = this.status.querySelector('a');
    const full = gallerySearch(pageURL, query);
    link.hidden = !full;
    if (full) link.href = full;
    else link.removeAttribute('href');
    let note = '';
    if (this.scope === 'interest' && !keywords(settings.interest).length) note = '확장 아이콘 → 화면 설정에서 관심 키워드를 입력하세요.';
    else if (!visible.length) note = '이 페이지에 조건에 맞는 글이 없습니다.';
    else if (query) note = visible.length + '개 일치';
    this.status.querySelector('span').textContent = note;
    this.status.hidden = !note && !excluded && !full;
  }

  picks() {
    if (this.search) return;
    const sidebar = this.container.closest('.listwrap')?.querySelector('.right_content');
    const posts = highlights(this.posts);
    this.aside?.remove();
    if (!sidebar || sidebar.querySelector('[data-dcr-picks]')) return;
    const aside = this.aside = element('aside');
    aside.dataset.dcrPicks = '';
    if (posts.length) aside.innerHTML = '<h3>주요 글<small>현재 목록</small></h3>';
    for (const post of posts) {
      const link = element('a');
      link.href = post.url;
      const reason = post.info || (post.interest ? '관심글' : post.subject);
      const meta = element('span', [reason, post.votes ? '추천 ' + post.votes : '', post.replies ? '댓글 ' + post.replies : ''].filter(Boolean).join('   ·   '));
      link.append(element('strong', post.title), meta);
      aside.append(link);
    }
    const shortcuts = element('div', '', 'dcr-topics');
    shortcuts.append(element('h4', '갤러리 전체 검색'));
    for (const word of ['가이드', '정리', '후기', '비교']) {
      const link = element('a', word);
      const url = gallerySearch(pageURL, word);
      if (!url) continue;
      link.href = url;
      link.title = '제목과 내용에서 ‘' + word + '’ 검색';
      shortcuts.append(link);
    }
    if (shortcuts.childElementCount > 1) aside.append(shortcuts);
    if (!aside.childElementCount) return;
    const login = sidebar.querySelector('.login_box');
    if (login) login.after(aside);
    else sidebar.prepend(aside);
  }

  clearPosts() {
    placeRows(this.container, this.posts.filter(post => !post.notice));
    for (const post of this.posts) {
      post.button.remove();
      const img = post.cell.querySelector('.thumimg img');
      if (img) {
        img.removeEventListener('error', thumbnailState);
        img.removeEventListener('load', thumbnailState);
        img.removeAttribute('data-dcr-broken');
      }
      for (const key of ['hidden', 'interest', 'info', 'notice', 'voted']) post.row.removeAttribute('data-dcr-' + key);
    }
    this.posts = [];
  }

  destroy() {
    this.stopPull?.();
    this.pending?.abort();
    this.clearPosts();
    for (const row of this.extra.keys()) row.remove();
    this.extra.clear();
    this.bar.remove();
    this.aside?.remove();
  }
}

function thumbnailState(event) {
  event.currentTarget.toggleAttribute('data-dcr-broken', event.type === 'error');
}

function scanPage() {
  scheduled = 0;
  if (!settings?.enabled) return;
  for (const [container, controller] of controllers) {
    if (!container.isConnected) { controller.destroy(); controllers.delete(container); }
  }
  for (const container of embedded ? [] : document.querySelectorAll(listSelector)) {
    if (container.closest('.write_div,.comment_wrap')) continue;
    const current = controllers.get(container);
    if (!current) controllers.set(container, new Explorer(container));
    else if (current.dirty || (current.posts.length && !current.bar.isConnected)) {
      current.dirty = false;
      current.scan();
    }
  }
  const heading = document.querySelector(articleSelector);
  const url = postURL(pageURL);
  if (heading && url && (!article?.button.isConnected || article.url !== url)) {
    article?.button.remove();
    const title = heading.textContent.trim();
    article = { url, title, button: bookmark({ title, url }, heading.parentElement, 'article') };
  }
  if (embedded && reported !== Boolean(heading)) {
    reported = Boolean(heading);
    reportArticle(url, reported);
  }
  if (article && reader) {
    const bottom = [...controllers.values()].find(item => !item.search);
    reader.attach(article, previousList, bottom?.visible || []);
  }
}

function trackLink(event) {
  if (!reader || !ordinaryClick(event)) return;
  if (home && document.readyState !== 'complete' && pageEarlyRecommendations(event.target)) {
    event.preventDefault();
    event.stopImmediatePropagation();
    return;
  }
  const link = event.target.closest?.('a[href]');
  if (!link || link.hasAttribute('download') || link.closest('[data-dcr-index], [data-dcr-pane-shell], .write_div, .view_comment')) return;
  const url = postURL(link.href);
  if (!url) return;
  let source;
  for (const controller of controllers.values()) {
    if (controller.container.contains(link) || controller.aside?.contains(link)) {
      source = controller.source(url);
      break;
    }
  }
  source ||= feedSource(link);
  const comments = link.matches('.reply_numbox') || new URL(link.href).searchParams.get('t') === 'cv';
  if (reader.open(source, url, comments)) {
    event.preventDefault();
    event.stopImmediatePropagation();
  }
}

const observer = new MutationObserver(records => {
  let rescan = false;
  for (const record of records) {
    const container = record.target.closest?.(listSelector);
    const current = controllers.get(container);
    if (current) {
      // Ignore our own row sorting and bookmark insertions.
      const nodes = [...record.addedNodes, ...record.removedNodes];
      if (nodes.some(node => node.nodeType !== Node.COMMENT_NODE && !node.matches?.('[data-dcr-bookmark]') &&
        !(node.matches?.('tr,li') && current.posts.some(post => post.row === node && node.parentElement === container)))) {
        current.dirty = true;
        rescan = true;
      }
    } else if ([...record.addedNodes, ...record.removedNodes].some(node =>
      node.nodeType === Node.ELEMENT_NODE && (node.matches(listSelector + ', .title_subject') || node.querySelector(listSelector + ', .title_subject')))) {
      rescan = true;
    }
  }
  if (rescan && !scheduled) scheduled = requestAnimationFrame(scanPage);
});

function theme() {
  const root = document.documentElement;
  if (!root || !settings?.enabled) return;
  restoreNight ||= suspendNightMode();
  if (embedded) root.setAttribute('data-dcr-embedded', '');
  if (portal) root.dataset.dcrPortal = portal;
  if (composing) root.dataset.dcrCompose = /\/write\/?$/.test(location.pathname) ? 'write' : 'edit';
  // The reader and nested mall frames already inherit the scaled viewport.
  if (window === top) {
    if (settings.cssZoom) root.style.setProperty('--dcr-zoom', settings.cssZoom);
    else root.style.removeProperty('--dcr-zoom');
  }
  root.dataset.dcrTheme = settings.theme === 'auto' ? (systemDark.matches ? 'dark' : 'light') : settings.theme;
  root.dataset.dcrSize = settings.size;
  root.toggleAttribute('data-dcr-compact', settings.compact);
}

function showPage() {
  waitingForHome?.disconnect();
  waitingForHome = undefined;
  releasePaint?.();
  releasePaint = undefined;
}

function startReader() {
  if (reader) return;
  reader = createReader((source, signal) => fetchPosts(source, settings, signal), notify);
  document.addEventListener('click', trackLink, true);
}

// On the home pages the header is complete when #container starts.
// A synchronous ad script in the sidebar can stall the rest of the HTML.
// Leave footer-dependent controls (including alerts) for interactive.
function showHome() {
  if (!document.getElementById('container')?.matches('.dcwrap > #container')) return;
  try {
    theme();
    unmountNavigation ||= mountNavigation(notify);
    startReader();
  } finally {
    showPage();
  }
}

function apply(next) {
  try {
    updatePage(next);
  } finally {
    if (!next?.settings?.enabled || document.readyState !== 'loading') showPage();
  }
}

function updatePage(next) {
  if (!next) return;
  cancelBodyWait?.();
  cancelBodyWait = undefined;
  const previous = settings;
  settings = next.settings;
  saved = new Set(next.urls);
  if (!settings.enabled) {
    if (!previous?.enabled) return;
    observer.disconnect();
    document.removeEventListener('click', trackLink, true);
    reader?.destroy();
    reader = undefined;
    restoreNight?.();
    restoreNight = undefined;
    stopStickers?.();
    stopStickers = undefined;
    unmount?.();
    unmount = undefined;
    unmountNavigation?.();
    unmountNavigation = undefined;
    previousList = null;
    listScope = undefined;
    cancelAnimationFrame(scheduled);
    scheduled = 0;
    for (const controller of controllers.values()) controller.destroy();
    controllers.clear();
    article?.button.remove();
    article = null;
    toast?.remove();
    document.documentElement?.style.removeProperty('--dcr-zoom');
    for (const key of ['theme', 'size', 'compact', 'embedded', 'compose', 'portal', 'local-replies', 'local-best']) {
      document.documentElement?.removeAttribute('data-dcr-' + key);
    }
    return;
  }
  if (next.context) previousList = next.context;
  if (next.scope) listScope = next.scope;
  theme();
  if (document.readyState === 'loading') {
    if (home && !waitingForHome && !unmountNavigation) {
      waitingForHome = new MutationObserver(showHome);
      waitingForHome.observe(document, { childList:true, subtree:true });
      showHome();
    }
    return;
  }
  cancelBodyWait = whenBodyReady(body => mountPage(body, previous));
}

function mountPage(body, previous) {
  cancelBodyWait = undefined;
  if (!restoreNight) theme();
  if (!embedded) {
    unmountNavigation ||= mountNavigation(notify);
    unmount ||= mountLayout(body);
  }
  if (composing || postURL(pageURL)) stopStickers ||= watchStickerPacks();
  // Keep the article reader and row scanner out of the editor.
  // Never interpret a pasted table, a link or a draft as gallery content.
  if (composing || portal) return;
  if (!embedded) startReader();
  // Home feeds are read on click. Their directories and ads never need a
  // board row scan or a document-wide observer.
  if (home) return;
  for (const controller of controllers.values()) {
    if (previous?.fold !== settings.fold) controller.fold = settings.fold;
    if (listScope && !controller.search && controller.listIndex() === 0) controller.scope = listScope;
    controller.update();
  }
  if (article) markSaved(article.button, article.url);
  scanPage();
  observer.observe(body, { childList: true, subtree: true });
}

async function refresh() {
  const current = ++revision;
  let response;
  try { response = await chrome.runtime.sendMessage({ type: 'READING_STATE' }); }
  catch { /* The extension may have been reloaded in another tab. */ }
  if (current !== revision) return;
  apply(response?.ok ? response : null);
}

const supported = home || composing || portal || location.hostname === 'search.dcinside.com' ||
  (location.hostname === 'gall.dcinside.com' && /^\/(?:(?:mgallery|mini|person)\/)?board\/(?:lists|view)\/?$/.test(location.pathname));

if (window === top ? supported : inMall || (embedded && postURL(pageURL))) {
  if (embedded) frameControls();
  else releasePaint = holdFirstPaint();
  chrome.runtime.onMessage.addListener((request, sender) => {
    if (sender.id === chrome.runtime.id && request?.type === 'REFRESH_READING') refresh();
  });
  systemDark.addEventListener('change', theme);
  window.addEventListener('pageshow', event => {
    if (event.persisted) refresh();
  });
  // The parser has finished at interactive. Do not wait for unrelated
  // deferred scripts, ads or images before showing the reader.
  document.addEventListener('readystatechange', () => {
    if (settings?.enabled) apply({ settings, urls: saved });
  }, { once: true });
  refresh();
}
