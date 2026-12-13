import { listContext, navigation, postAddress } from './reader-nav.js';
import { postURL } from './reading.js';
import { readingOrigins } from './shared.js';
import { compactPost, element, icon, listURL, postAuthor, remember } from './layout.js';

function galleryName() {
  const heading = document.querySelector('.page_head h2')?.cloneNode(true);
  heading?.querySelectorAll('.pagehead_titicon, .blind').forEach(node => node.remove());
  return heading?.textContent.trim();
}

export function ordinaryClick(event) {
  return event.isTrusted && !event.defaultPrevented && !event.button &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

function uniquePosts(posts) {
  return [...new Map(posts.map(post => [post.url, post])).values()].slice(0, 100);
}

// A busy gallery can push a post off the page while it is still being read.
function includeCurrent(posts, current) {
  if (posts.some(post => post.url === current.url)) return posts;
  const fresh = posts.filter(post => !post.outside).slice(0, 99);
  return [...fresh, { ...current, outside: true }];
}

function directSource(article, context, fallback) {
  if (context?.posts.some(post => post.url === article.url)) {
    const from = new URL(context.list), current = new URL(location.href);
    const matches = ['exception_mode', 'search_head', 'page'].every(key =>
      !current.searchParams.has(key) || from.searchParams.get(key) === current.searchParams.get(key));
    if (matches) return context;
  }
  if (!fallback.length) return;
  const posts = fallback.slice(0, 100).map(compactPost);
  if (!posts.some(post => post.url === article.url)) {
    posts.unshift({ title: article.title, url: article.url, subject: '읽는 중',
      author: postAuthor(article.button.closest('.gallview_head')) });
    posts.length = Math.min(posts.length, 100);
  }
  const list = listURL(location.href);
  return { list, posts, section: listContext(list) };
}

// Mount once for the whole reading session. Only the selection changes when
// choosing another post. In particular, never rebuild the scrolling element.
function createIndex(source, choose, backToList) {
  const index = element('aside');
  index.dataset.dcrIndex = '';
  index.setAttribute('aria-label', '게시글 목록');
  const back = element('a', '', 'dcr-back');
  back.innerHTML = icon('back');
  back.title = '목록으로';
  back.setAttribute('aria-label', back.title);
  back.href = source.list;
  back.onclick = backToList;
  const entries = element('div', '', 'dcr-entries');
  const heading = element('div', '', 'dcr-index-bar');
  heading.append(back);
  index.append(heading, entries);
  const links = new Map();
  let active;
  function populate(selected) {
    const offset = entries.scrollTop;
    const anchor = offset && [...links].find(([, a]) => a.offsetTop + a.offsetHeight > offset);
    const delta = anchor ? offset - anchor[1].offsetTop : 0;
    const rows = document.createDocumentFragment();
    links.clear();
    active = null;
    for (const post of source.posts) {
      const link = element('a');
      link.href = postAddress(source, post.url);
      const title = element('strong', post.title);
      if (post.replies) title.append(element('em', ' [' + post.replies + ']'));
      const subject = post.outside ? '목록 밖' : post.subject === source.section?.category ? '' : post.subject;
      link.append(title);
      const meta = element('small');
      for (const [kind, value] of [['subject', subject], ['author', post.author], ['date', post.date]]) {
        if (!value) continue;
        if (meta.childElementCount) meta.append(' · ');
        const part = element('span', value, 'dcr-' + kind);
        part.title = value;
        meta.append(part);
      }
      if (meta.childElementCount) link.append(meta);
      link.onclick = event => {
        if (!ordinaryClick(event)) return;
        event.preventDefault();
        choose(post.url);
      };
      if (post.url === selected) {
        active = link;
        active.setAttribute('aria-current', 'page');
      }
      links.set(post.url, link);
      rows.append(link);
    }
    entries.replaceChildren(rows);
    const kept = anchor && links.get(anchor[0]);
    entries.scrollTop = kept ? kept.offsetTop + delta : offset;
  }
  populate();
  document.body.append(index);
  entries.scrollTop = source.offset || 0;
  return {
    element: index, entries, populate,
    select(url) {
      const next = links.get(url);
      if (!next || next === active) return;
      active?.removeAttribute('aria-current');
      active = next;
      active.setAttribute('aria-current', 'page');
      this.reveal();
    },
    reveal() {
      if (!active) return;
      // Don't move a partially visible item that the user just clicked.
      if (entries.clientHeight && (active.offsetTop + active.offsetHeight <= entries.scrollTop ||
          active.offsetTop >= entries.scrollTop + entries.clientHeight)) {
        entries.scrollTop = active.offsetTop - entries.clientHeight / 3;
      }
    },
  };
}

// The native page keeps its own comment handlers, challenge UI and media.
// A fresh browsing context avoids an extra iframe entry in Back/Forward and
// makes a late response to an earlier click incapable of replacing the post.
function createPane(nav) {
  const shell = element('section');
  shell.dataset.dcrPaneShell = '';
  shell.setAttribute('aria-label', '본문과 댓글');
  const { bar: header, label } = nav;
  const body = element('div', '', 'dcr-pane-body');
  const status = element('div', '', 'dcr-pane-status');
  status.setAttribute('role', 'status');
  const message = element('span');
  const retry = element('button', '다시 시도');
  retry.type = 'button';
  status.append(message, retry);
  shell.append(header, body, status);
  document.body.append(shell);
  let frame, timer, current;
  const fail = () => {
    clearTimeout(timer);
    shell.removeAttribute('aria-busy');
    message.textContent = '글을 불러오지 못했습니다. 새 탭에서 원문을 확인할 수 있습니다.';
    retry.hidden = status.hidden = false;
  };
  const ready = event => {
    if (event.origin !== readingOrigins[0] || event.source !== frame?.contentWindow ||
        event.data?.type !== 'DCR_ARTICLE' || event.data.url !== current) return;
    if (!event.data.found) return fail();
    clearTimeout(timer);
    shell.removeAttribute('aria-busy');
    status.hidden = true;
    frame.style.visibility = 'visible';
    if (typeof event.data.gallery === 'string' && event.data.gallery) label.textContent = event.data.gallery.slice(0, 90);
  };
  window.addEventListener('message', ready);
  function load(post, comments, name) {
    current = post.url;
    clearTimeout(timer);
    label.textContent = name || '';
    shell.setAttribute('aria-busy', 'true');
    retry.hidden = status.hidden = true;
    frame = element('iframe');
    frame.name = 'dcr-article-' + crypto.randomUUID();
    frame.title = post.title + ' 본문과 댓글';
    frame.allowFullscreen = true;
    frame.style.visibility = 'hidden';
    frame.src = post.url + (comments ? '&t=cv' : '');
    body.replaceChildren(frame);
    retry.onclick = () => load(post, comments, name);
    timer = setTimeout(() => {
      message.textContent = '글을 불러오는 중…';
      status.hidden = false;
      timer = setTimeout(fail, 15000);
    }, 450);
  }
  return {
    load,
    comments() { frame?.contentWindow?.postMessage({ type: 'DCR_COMMENTS' }, readingOrigins[0]); },
    scrollTop() { frame?.contentWindow?.postMessage({ type: 'DCR_TOP' }, readingOrigins[0]); },
    destroy() {
      clearTimeout(timer);
      window.removeEventListener('message', ready);
      shell.remove();
    },
  };
}

// Keep the outer document alive even on the first click. Addresses on the
// gallery origin can reflect the active post. Other DC hosts keep their URL.
export function createReader(loadPosts, notify) {
  const root = document.documentElement;
  const original = { url: location.href, state: history.state, title: document.title };
  const native = postURL(original.url);
  const groups = new Map();
  const visited = new Map();
  let source, index, selected, pane, direct, nav, group, pending;
  const nativeLabel = galleryName();
  const closePane = () => {
    pane?.destroy();
    pane = null;
    root.removeAttribute('data-dcr-pane');

    document.title = original.title;
  };
  const reset = () => {
    pending?.abort();
    if (index) source.offset = index.entries.scrollTop;
    nav?.destroy();
    nav = null;
    index?.element.remove();
    index = source = selected = group = null;
    root.removeAttribute('data-dcr-split');
    root.removeAttribute('data-dcr-reading');
    closePane();
  };
  async function refreshList() {
    const controller = new AbortController();
    pending = controller;
    try {
      const fresh = uniquePosts(await loadPosts(source, controller.signal));
      if (controller.signal.aborted) return;
      // Selection may have changed while the network request was in flight.
      const current = source.posts.find(post => post.url === selected);
      source.posts = includeCurrent(fresh, current);
      index.populate(selected);
      nav.select(selected);
      if (location.origin === readingOrigins[0]) {
        remember({ ...source, to: selected, offset: index.entries.scrollTop });
      }
      notify(fresh.length ? '목록을 새로고침했습니다.' : '현재 조건에 맞는 글이 없습니다.');
    } catch {
      if (!controller.signal.aborted) notify('목록을 갱신하지 못했습니다. 잠시 후 다시 시도하세요.');
    } finally {
      if (pending === controller) pending = null;
    }
  }
  function backToList(event) {
    if (!ordinaryClick(event)) return;
    if (native) {
      if (source?.list) remember({ ...source, to: source.list, offset: index.entries.scrollTop });
      // A direct link has no original gallery list in this document.
      if (event.currentTarget.tagName === 'BUTTON') location.assign(source.list);
      return;
    }
    event.preventDefault();
    history.pushState(original.state, '', original.url);
    reset();
  }
  function select(url, comments = false, push = true) {
    const post = source.posts.find(item => item.url === url);
    if (!post) return;
    if (selected === url) {
      if (pane) pane.scrollTop();
      else window.scrollTo(0, 0);
      return;
    }
    selected = url;
    visited.set(url, post);
    index.select(url);
    nav.select(url);
    if (push) {
      const address = location.origin === readingOrigins[0] ? postAddress(source, url) + (comments ? '&t=cv' : '') : original.url;
      history.pushState({ dcrGroup: group, url, comments }, '', address);
    }
    if (url === native) {
      closePane();
      nav.label.textContent = '';
      document.body.append(nav.bar);
      return;
    }
    if (!pane) {
      for (const media of document.querySelectorAll('.write_div :is(audio,video)')) media.pause();
      root.setAttribute('data-dcr-pane', '');
      pane = createPane(nav);
    }
    document.title = post.title + ' - ' + (source.label || nativeLabel || '디시인사이드');
    pane.load(post, comments, nativeLabel);
    if (source.state && !native && location.origin === readingOrigins[0]) {
      remember({ ...source, to: url, offset: index.entries.scrollTop });
    }
  }
  function open(next, url, comments = false, push = true) {
    if (!next) return false;
    if (!next.posts.some(post => post.url === url)) {
      // History may refer to an article dropped by a later refresh.
      if (push || !visited.has(url)) return false;
      next.posts = includeCurrent(next.posts, visited.get(url));
      if (source === next) index.populate();
    }
    if (source !== next) {
      if (index) reset();
      source = next;
      source.posts = uniquePosts(source.posts);
      group = next.group ||= crypto.randomUUID();
      groups.set(group, next);
      if (groups.size > 12) groups.delete(groups.keys().next().value);
      root.setAttribute('data-dcr-split', '');
      index = createIndex(next, select, backToList);
      nav = navigation(next, index, select, backToList, () => {
        if (pane) pane.comments();
        else scrollToComments();
      }, refreshList);
    }
    select(url, comments, push);
    return true;
  }
  const restore = event => {
    const state = event.state;
    const next = groups.get(state?.dcrGroup);
    if (next && open(next, state.url, state.comments, false)) return;
    if (direct) open(direct, native, false, false);
    else if (source) reset();
  };
  window.addEventListener('popstate', restore);
  return {
    open,
    attach(article, context, fallback) {
      if (!native || direct || !article.button.isConnected) return;
      direct = directSource(article, context, fallback);
      if (!direct) return;
      if (!source) open(direct, native, false, false);
    },
    destroy() {
      window.removeEventListener('popstate', restore);
      if (groups.has(history.state?.dcrGroup)) history.replaceState(original.state, '', original.url);
      if (source) reset();
      groups.clear();
      visited.clear();
    },
  };
}

export function reportArticle(url, found) {
  const gallery = galleryName();
  parent.postMessage({ type: 'DCR_ARTICLE', url, gallery, found }, location.ancestorOrigins[0]);
}

function scrollToComments() {
  document.querySelector('#focus_cmt, .view_comment, .comment_wrap, .cmt_write_box')?.scrollIntoView({ block: 'start' });
}

export function frameControls() {
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.ancestorOrigins[0]) return;
    if (event.data?.type === 'DCR_TOP') window.scrollTo(0, 0);
    if (event.data?.type === 'DCR_COMMENTS') scrollToComments();
  });
  // Ordinary outgoing links should not replace the embedded post and leave
  // the visible selection, URL and voice target out of sync.
  document.addEventListener('click', event => {
    const a = event.target.closest?.('a[href]');
    if (!a || a.target || !ordinaryClick(event) || !/^https?:$/.test(a.protocol)) return;
    if (a.href.split('#')[0] === location.href.split('#')[0] || a.hasAttribute('onclick')) return;
    a.target = '_blank';
    a.relList.add('noopener');
  }, true);
}
