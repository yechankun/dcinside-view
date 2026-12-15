import { listContext, navigation, postAddress } from './reader-nav.js';
import { postURL, thumbnailURL } from './reading.js';
import { readingOrigins } from './shared.js';
import { compactPost, element, icon, listURL, postAuthor, remember } from './layout.js';
import { createPager, pageNumber, pageURL, readPages } from './reader-pages.js';
import { beforeInsert, onPull } from './list-scroll.js';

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
  return [...new Map(posts.map(post => [post.url, post])).values()];
}

// A busy gallery can push a post off the page while it is still being read.
function includeCurrent(posts, current) {
  if (posts.some(post => post.url === current.url)) return posts;
  const fresh = posts.filter(post => !post.outside);
  return [...fresh, { ...current, outside: true }];
}

function directSource(article, context, fallback) {
  if (context?.posts.some(post => post.url === article.url)) {
    const from = new URL(context.list), current = new URL(location.href);
    const matches = ['exception_mode', 'search_head', 'page'].every(key =>
      !current.searchParams.has(key) || from.searchParams.get(key) === current.searchParams.get(key));
    if (matches || (context.to === article.url && context.posts.some(post => post.outside && post.url === article.url))) return context;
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
  const starts = new Map();
  let active;
  function append(posts, selected, before = null) {
    const rows = document.createDocumentFragment();
    for (const post of posts) {
      const link = element('a');
      link.href = postAddress(source, post.url, post.page);
      if (post.page && !post.outside && !starts.has(post.page)) starts.set(post.page, link);
      const thumbnail = thumbnailURL(post.thumbnail);
      if (thumbnail) {
        const image = element('img', '', 'dcr-thumbnail');
        image.alt = '';
        image.loading = 'lazy';
        image.decoding = 'async';
        image.onerror = () => image.remove();
        image.src = thumbnail;
        link.append(image);
      }
      const title = element('strong', post.title);
      if (post.replies) title.append(element('em', ' [' + post.replies + ']'));
      const subject = post.outside ? '목록 밖' : post.subject === source.section?.category ? '' : post.subject;
      link.append(title);
      const meta = element('small');
      const rank = !post.outside && post.rank ? post.rank + '위' : '';
      for (const [kind, value] of [['rank', rank], ['subject', subject], ['author', post.author], ['date', post.date]]) {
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
    entries.insertBefore(rows, before);
  }
  function prepend(posts, selected, previous) {
    const first = source.posts.find(post => !post.notice && !post.outside);
    const anchor = links.get(first?.url);
    const reveal = beforeInsert(entries, anchor, previous);
    // Keep the active link and existing rows mounted. A post marked "outside"
    // may have reappeared in the page we just loaded.
    const returning = posts.find(post => links.has(post.url));
    if (returning) links.get(returning.url).remove();
    const at = first ? source.posts.indexOf(first) : source.posts.findIndex(post => post.outside);
    if (previous) for (const post of source.posts) {
      if (!post.notice || post.outside) break;
      post.page = posts[0].page;
      links.get(post.url).href = postAddress(source, post.url, post.page);
    }
    source.posts.splice(at < 0 ? source.posts.length : at, 0, ...posts);
    if (returning) source.posts = source.posts.filter(post => !post.outside);
    append(posts, selected, anchor || entries.querySelector('a[aria-current], .dcr-load-more'));
    starts.clear();
    for (const post of source.posts) {
      if (post.page && !post.outside && !starts.has(post.page)) starts.set(post.page, links.get(post.url));
    }
    reveal(posts.map(post => links.get(post.url)));
  }
  function populate(selected, reset = false) {
    const offset = reset ? 0 : entries.scrollTop;
    const anchor = offset && [...links].find(([, a]) => a.offsetTop <= offset && a.offsetTop + a.offsetHeight > offset);
    const delta = anchor ? offset - anchor[1].offsetTop : 0;
    links.clear();
    starts.clear();
    active = null;
    entries.replaceChildren();
    append(source.posts, selected);
    const kept = anchor && links.get(anchor[0]);
    entries.scrollTop = kept ? kept.offsetTop + delta : offset;
  }
  populate();
  document.body.append(index);
  entries.scrollTop = source.offset || 0;
  return {
    element: index, entries, back, starts, populate, append, prepend,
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
    // DC renders the same fixed notification in both documents. Let
    // the frame show only the kinds the outer page cannot display
    // (e.g. search has no notification UI). Share no message contents.
    frame.contentWindow.postMessage({
      type:'DCR_NOTICE_HOST',
      replies:!!document.querySelector('.alarm_layer, .alarmPopup, #alarm-layer-tmpl, #alarm-popup-tmpl'),
      best:!!document.querySelector('.rtbAlarmPopup, #rtb-alarm-tmpl'),
    }, readingOrigins[0]);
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
  let source, index, selected, pane, direct, nav, group, pending, pager;
  const nativeLabel = galleryName();
  const closePane = () => {
    pane?.destroy();
    pane = null;
    root.removeAttribute('data-dcr-pane');

    document.title = original.title;
  };
  const reset = () => {
    pending?.abort();
    pending = pager = null;
    if (index) source.offset = index.entries.scrollTop;
    nav?.destroy();
    nav = null;
    index?.element.remove();
    index = source = selected = group = null;
    root.removeAttribute('data-dcr-split');
    root.removeAttribute('data-dcr-reading');
    closePane();
  };
  // Long reading sessions can span many pages. Keep only the selected
  // page and a relative scroll offset in the existing 100-post tab cache.
  function saveList(to) {
    if (location.origin !== readingOrigins[0]) return;
    const current = source.posts.find(post => post.url === to);
    const page = current && !current.outside ? current.page : pager?.visible();
    const list = page ? pageURL(source.list, page) : source.list;
    const start = index.starts.get(page)?.offsetTop || 0;
    let posts = page ? source.posts.filter(post => post.page === page) : source.posts;
    if (current?.outside && !posts.includes(current)) posts.push(current);
    if (posts.length > 100) {
      posts = posts.slice(0, 100);
      if (current && !posts.includes(current)) posts[99] = current;
    }
    remember({ ...source, list, posts, to: current ? to : list,
      pages: source.pages && { page, last:source.pages.last }, offset: Math.max(0, index.entries.scrollTop - start) });
  }

  async function loadList(mode, page) {
    if (pending) return;
    const controller = new AbortController();
    pending = controller;
    const refresh = index.element.querySelector('.dcr-refresh');
    refresh.disabled = true;
    pager?.update(true);
    let retry = false;
    try {
      const list = page ? pageURL(source.list, page) : source.list;
      const first = source.pages?.first ?? source.pages?.page;
      const previous = mode === 'prepend' && page < first;
      const slide = (previous || mode === 'append' || mode === 'jump') && source.slides?.[page - 1];
      const result = slide ? { posts: slide, pages: source.pages } :
        await loadPosts({ ...source, list, requestedPage: page }, controller.signal);
      if (controller.signal.aborted) return;
      if (result.slides) source.slides = result.slides;
      const current = source.posts.find(post => post.url === selected);
      const fresh = uniquePosts(result.posts);
      if (page) for (const post of fresh) post.page = page;
      if (source.feed?.ranking) {
        // A ranking is one snapshot: ranks move and posts can drop out.
        // Replace it as a unit, keeping the open article and its draft.
        source.posts = includeCurrent(fresh, current);
        index.populate(selected);
        if (mode === 'ranking') index.reveal();
      } else if (mode === 'prepend') {
        const seen = new Set(source.posts.filter(post => !post.outside).map(post => post.url));
        const added = fresh.filter(post => !seen.has(post.url));
        if (added.length) index.prepend(added, selected, previous);
        else notify(previous ? '이 페이지에 새로 표시할 글이 없습니다.' : '새 글이 없습니다.');
      } else if (mode === 'append') {
        // The same notice or an article displaced by a new post can appear
        // on consecutive pages. Keep the first occurrence and its DOM node.
        const kept = source.posts.filter(post => !post.outside);
        const seen = new Set(kept.map(post => post.url));
        const added = fresh.filter(post => !seen.has(post.url));
        if (kept.length === source.posts.length) {
          source.posts.push(...added);
          index.append(added, selected);
        } else {
          source.posts = includeCurrent(kept.concat(added), current);
          index.populate(selected);
        }
        if (!added.length) notify('이 페이지에 새로 표시할 글이 없습니다.');
      } else if (mode === 'refresh' && page) {
        const others = source.posts.filter(post => !post.outside && post.page !== page);
        const urls = new Set(others.map(post => post.url));
        const rows = [...others.filter(post => post.page < page), ...fresh.filter(post => !urls.has(post.url)),
          ...others.filter(post => post.page > page)];
        source.posts = includeCurrent(rows, current);
        index.populate(selected);
      } else {
        source.list = list;
        source.posts = includeCurrent(fresh, current);
        index.populate(selected, mode === 'jump');
      }
      if (page) {
        const end = mode === 'refresh' || mode === 'prepend' ? source.pages.page : page;
        source.pages = { first:mode === 'jump' || previous ? page : first, page:end,
          last:Math.max(end, result.pages?.last || source.pages.last) };
      }
      nav.select(selected);
      if (mode !== 'append') saveList(selected);
      if (mode === 'refresh' || (mode === 'jump' && !fresh.length)) {
        notify(fresh.length ? '목록을 새로고침했습니다.' : '현재 조건에 맞는 글이 없습니다.');
      }
    } catch {
      if (!controller.signal.aborted) {
        retry = mode === 'append';
        if (mode === 'ranking') notify('전체 랭킹을 불러오지 못해 화면에 있던 순위만 표시합니다.');
        else notify(mode === 'refresh' ? '목록을 갱신하지 못했습니다. 잠시 후 다시 시도하세요.' : '페이지를 불러오지 못했습니다. 다시 시도하세요.');
      }
    } finally {
      if (pending === controller) {
        pending = null;
        refresh.disabled = false;
        pager?.update(false, retry);
      }
    }
  }
  function backToList(event) {
    if (!ordinaryClick(event)) return;
    if (native) {
      if (source?.list) saveList(source.list);
      // A direct link has no original gallery list in this document.
      if (event.currentTarget.tagName === 'BUTTON') location.assign(index.back.href);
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
      const address = location.origin === readingOrigins[0] ? postAddress(source, url, post.page) + (comments ? '&t=cv' : '') : original.url;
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
    if (source.state || pager) saveList(url);
  }
  function open(next, url, comments = false, push = true) {
    if (!next) return false;
    if (!next.posts.some(post => post.url === url)) {
      // History may refer to an article dropped by a later refresh.
      if (push || !visited.has(url)) return false;
      next.posts = includeCurrent(next.posts, visited.get(url));
      if (source === next) {
        index.populate();
        pager?.update(Boolean(pending));
      }
    }
    const entering = source !== next;
    if (entering) {
      if (index) reset();
      source = next;
      source.posts = uniquePosts(source.posts);
      if (!source.feed) source.pages ??= readPages(document, source.list);
      if (!source.feed && !source.pages && pageNumber(source.list) > 1) {
        const page = pageNumber(source.list);
        source.pages = { page, last:page };
      }
      if (source.pages) {
        for (const post of source.posts) post.page ??= source.pages.page;
      }
      group = next.group ||= crypto.randomUUID();
      groups.set(group, next);
      if (groups.size > 12) groups.delete(groups.keys().next().value);
      root.setAttribute('data-dcr-split', '');
      index = createIndex(next, select, backToList);
      nav = navigation(next, index, select, backToList, () => {
        if (pane) pane.comments();
        else scrollToComments();
      }, () => loadList('refresh', pager?.visible()));
      if (source.pages) pager = createPager(source, index, loadList);
      onPull(index.entries, index.entries, () => {
        const first = source.pages?.first ?? source.pages?.page;
        loadList('prepend', first && Math.max(1, first - 1));
      });
    }
    select(url, comments, push);
    if (entering && source.feed?.ranking) loadList('ranking');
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

// Let DC run its own author checks and button handlers. When they navigate
// synchronously, open the resulting board page outside the article frame.
function followBoardAction() {
  const here = new URL(location.href);
  const board = here.pathname.replace(/view\/?$/, '');
  const follow = event => {
    if (!event.cancelable || !event.canIntercept || event.formData || event.downloadRequest != null) return;
    const to = new URL(event.destination.url);
    if (to.origin !== here.origin || !to.pathname.startsWith(board) ||
        to.searchParams.get('id') !== here.searchParams.get('id')) return;
    const action = to.pathname.slice(board.length).replace(/\/$/, '');
    if (!['write','lists','modify','delete'].includes(action)) return;
    if (['modify','delete'].includes(action) && to.searchParams.get('no') !== here.searchParams.get('no')) return;
    top.location.href = to.href;
    event.preventDefault();
  };
  window.navigation.addEventListener('navigate', follow, { once:true });
  setTimeout(() => window.navigation.removeEventListener('navigate', follow), 0);
}

export function frameControls() {
  window.addEventListener('message', event => {
    if (event.source !== parent || event.origin !== location.ancestorOrigins[0]) return;
    if (event.data?.type === 'DCR_TOP') window.scrollTo(0, 0);
    if (event.data?.type === 'DCR_COMMENTS') scrollToComments();
    if (event.data?.type === 'DCR_NOTICE_HOST') {
      const root = document.documentElement;
      root.toggleAttribute('data-dcr-local-replies', !event.data.replies);
      root.toggleAttribute('data-dcr-local-best', !event.data.best);
    }
  });
  // Ordinary outgoing links should not replace the embedded post and leave
  // the visible selection, URL and voice target out of sync.
  document.addEventListener('click', event => {
    if (ordinaryClick(event) && event.target.closest?.('.view_bottom_btnbox button')) {
      followBoardAction();
      return;
    }
    const a = event.target.closest?.('a[href]');
    if (!a || a.target || !ordinaryClick(event) || !/^https?:$/.test(a.protocol)) return;
    if (a.href.split('#')[0] === location.href.split('#')[0] || a.hasAttribute('onclick')) return;
    a.target = '_blank';
    a.relList.add('noopener');
  }, true);
}
