import { listContext, navigation, postAddress } from './reader-nav.js';
import { postURL } from './reading.js';
import { readingOrigins } from './shared.js';
import { compactPost, element, icon, listURL, remember } from './layout.js';

function galleryName() {
  const heading = document.querySelector('.page_head h2')?.cloneNode(true);
  heading?.querySelectorAll('.pagehead_titicon, .blind').forEach(node => node.remove());
  return heading?.textContent.trim();
}

export function ordinaryClick(event) {
  return event.isTrusted && !event.defaultPrevented && !event.button &&
    !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey;
}

// The main page has its own live feed rather than a gallery table. Only
// collect the visible page, not the other slides or duplicate thumbnails.
export function feedSource(link) {
  const feed = link.closest('.rtb-page, .tab_container, .left_content');
  if (!feed || !link.closest('.main_content, #container')) return;
  const items = new Map();
  for (const anchor of feed.querySelectorAll('a[href*="/board/view"]')) {
    const url = postURL(anchor.href);
    if (!url || items.has(url) || !anchor.getClientRects().length) continue;
    const text = selector => anchor.querySelector(selector)?.textContent.trim() || '';
    const title = text('.tit > span, .th-tit, .tit_txt') || anchor.innerText.trim().split('\n')[0];
    if (!title) continue;
    items.set(url, { title: title.slice(0, 180), url, subject: text('.m-gall'), date: text('.m-time'),
      replies: Number(text('.cmt').replace(/\D/g, '')) || 0 });
    if (items.size === 100) break;
  }
  return { list: location.href, label: feed.closest('.rtb10')?.querySelector('.c-tab.on')?.textContent.trim() || '게시글', posts: [...items.values()] };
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
    posts.unshift({ title: article.title, url: article.url, subject: '읽는 중' });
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
  for (const post of source.posts) {
    if (links.has(post.url)) continue;
    const link = element('a');
    link.href = postAddress(source, post.url);
    const title = element('strong', post.title);
    if (post.replies) title.append(element('em', ' [' + post.replies + ']'));
    const subject = post.subject === source.section?.category ? '' : post.subject;
    link.append(title, element('small', [subject, post.date].filter(Boolean).join('   ·   ')));
    link.onclick = event => {
      if (!ordinaryClick(event)) return;
      event.preventDefault();
      choose(post.url);
    };
    links.set(post.url, link);
    entries.append(link);
  }
  document.body.append(index);
  entries.scrollTop = source.offset || 0;
  return {
    element: index, entries,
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
export function createReader() {
  const root = document.documentElement;
  const original = { url: location.href, state: history.state, title: document.title };
  const native = postURL(original.url);
  const groups = new Map();
  let source, index, selected, pane, direct, nav, group;
  const nativeLabel = galleryName();
  const closePane = () => {
    pane?.destroy();
    pane = null;
    root.removeAttribute('data-dcr-pane');

    document.title = original.title;
  };
  const reset = () => {
    if (index) source.offset = index.entries.scrollTop;
    nav?.destroy();
    nav = null;
    index?.element.remove();
    index = source = selected = group = null;
    root.removeAttribute('data-dcr-split');
    root.removeAttribute('data-dcr-reading');
    closePane();
  };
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
    if (!next?.posts.some(post => post.url === url)) return false;
    if (source !== next) {
      if (index) reset();
      source = next;
      group = next.group ||= crypto.randomUUID();
      groups.set(group, next);
      if (groups.size > 12) groups.delete(groups.keys().next().value);
      root.setAttribute('data-dcr-split', '');
      index = createIndex(next, select, backToList);
      nav = navigation(next, index, select, backToList, () => {
        if (pane) pane.comments();
        else scrollToComments();
      });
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
