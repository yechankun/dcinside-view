import { compactPost } from './layout.js';
import { pageNumber, readPages } from './reader-pages.js';
import { matches, ordered, postURL, rulesFor } from './reading.js';
import { categories } from './shared.js';

function address(link, base) {
  try { return postURL(base ? new URL(link.getAttribute('href'), base).href : link.href); }
  catch { return null; }
}

export function readPost(row, search, base) {
  const cell = search ? row : row.querySelector('.gall_tit');
  const link = cell?.querySelector(search ? 'a.tit_txt[href]' : 'a[href*="/board/view"]:not(.reply_numbox)');
  const url = link && address(link, base);
  if (!url || !link.textContent.trim()) return null;
  const text = selector => row.querySelector(selector)?.textContent.trim() || '';
  const count = selector => Number(text(selector).replace(/\D/g, '')) || 0;
  const subject = search ? '' : text('.gall_subject');
  return {
    row, cell, url, subject, title: link.textContent.trim(),
    snippet: search ? text('.link_dsc_txt:not(.dsc_sub)') : '',
    notice: !search && (row.dataset.type === 'icon_notice' || !!cell.querySelector('.icon_notice') || subject === '공지' || text('.gall_num') === '공지'),
    votes: count('.gall_recommend'), views: count('.gall_count'), replies: count('.reply_num'),
  };
}

// The main page has its own live feed rather than a gallery table. Only
// collect the visible page, not the other slides or duplicate thumbnails.
export function feedSource(link) {
  const feed = link.closest('.rtb-page, .tab_container, .left_content');
  if (!feed || !link.closest('.main_content, #container')) return;
  const selector = feed.matches('.rtb-page') ? '.rtb-page' : feed.matches('.tab_container') ? '.tab_container' : '.left_content';
  const category = categories.get(location.origin);
  return {
    list: location.href, label: category ? category + ' 개념글' : feed.closest('.rtb10')?.querySelector('.c-tab.on')?.textContent.trim() || '게시글',
    feed: { selector, index: [...document.querySelectorAll(selector)].indexOf(feed) },
    ...(category ? categoryPosts(feed) : { posts: feedPosts(feed) }),
  };
}

// Category recommendations use two parallel slides (photos and text).
// Keep the two lists from one response together. Fetching each slide
// separately could mix different rotations of the recommendations.
function categoryPosts(feed, base, requested) {
  const last = Number(feed.querySelector('#recomTotal')?.textContent) || 1;
  const page = requested || Number(feed.querySelector('#recomNum')?.textContent) || 1;
  const slides = [];
  for (const group of feed.querySelectorAll('.recomImg, .recomTxt')) {
    const rows = [...group.querySelectorAll(':scope > li')];
    const size = Math.ceil(rows.length / last);
    for (const [i, row] of rows.entries()) {
      const link = row.querySelector('a[href*="/board/view"]');
      const url = link && address(link, base);
      if (!url) continue;
      const [gallery, time] = link.querySelectorAll('.info > span');
      const tag = link.querySelector(':scope > strong')?.textContent.trim() || '';
      const title = link.querySelector('.tit')?.textContent || link.textContent.trim().slice(tag.length);
      if (!title.trim()) continue;
      const posts = slides[Math.floor(i / size)] ??= [];
      posts.push({ url, title: title.trim().slice(0, 180), date: time?.textContent.trim() || '',
        subject: gallery?.textContent.trim() || tag.replace(/^\[|\]$/g, '') });
    }
  }
  return { posts: slides[page - 1] || [], slides, pages: last > 1 ? { page, last } : undefined };
}

function feedPosts(feed, base) {
  const items = new Map();
  for (const anchor of feed.querySelectorAll('a[href*="/board/view"]')) {
    const url = address(anchor, base);
    if (!url || items.has(url) || anchor.hidden || anchor.style.display === 'none' ||
        (!base && !anchor.getClientRects().length)) continue;
    const text = selector => anchor.querySelector(selector)?.textContent.trim() || '';
    const title = text('.tit > span, .th-tit, .tit_txt') || anchor.innerText.trim().split('\n')[0];
    if (!title) continue;
    items.set(url, { title: title.slice(0, 180), url, subject: text('.m-gall'), date: text('.m-time'),
      replies: Number(text('.cmt').replace(/\D/g, '')) || 0 });
    if (items.size === 100) break;
  }
  return [...items.values()];
}

// Keep notices in their original slots, even when sorting by a counter.
export function selectPosts(posts, { scope = 'all', query = '', sort, fold, showExcluded }) {
  const notices = posts.filter(post => post.notice);
  const canFold = notices.length > 0 && notices.length < posts.length;
  const collapsed = canFold && fold && !query;
  const excluded = posts.filter(post => post.excluded && !post.notice).length;
  const available = posts.filter(post => post.notice ? !collapsed : !post.excluded || showExcluded);
  const sorted = ordered(posts.filter(post => !post.notice), sort);
  const wanted = new Set(available.filter(post => matches(post, scope, query)));
  let i = 0;
  const visible = posts.map(post => post.notice ? post : sorted[i++]).filter(post => wanted.has(post));
  return { notices, canFold, collapsed, excluded, available, sorted, visible };
}

// Fetch the original listing, not the article now shown in the address bar.
// Keep the response detached. Only text, counts and validated post URLs
// reach the reader. Never mount server markup, handlers or frames.
export async function fetchPosts(source, settings, signal) {
  const list = new URL(source.list);
  if (list.origin !== location.origin || postURL(list.href)) throw new Error('Invalid list address');
  const response = await fetch(list, {
    mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!response.ok) throw new Error('List request failed');
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  if (source.feed) {
    const feed = doc.querySelectorAll(source.feed.selector)[source.feed.index];
    if (feed && categories.has(list.origin)) {
      const result = categoryPosts(feed, list, source.requestedPage);
      if (!result.posts.length) throw new Error('Missing recommendations');
      return result;
    }
    const posts = feed && feedPosts(feed, list);
    if (!posts?.length) throw new Error('Missing feed');
    return { posts };
  }
  const search = list.hostname === 'search.dcinside.com';
  const container = doc.querySelectorAll(search ? '.sch_result_list' : 'table.gall_list > tbody')[source.listIndex || 0];
  if (!container) throw new Error('Missing list');
  const classify = rulesFor(settings);
  const posts = [];
  for (const row of container.children) {
    if (!row.matches(search ? 'li' : 'tr') || row.hidden || row.style.display === 'none') continue;
    const post = readPost(row, search, list);
    if (post) posts.push(Object.assign(post, classify(post)));
  }
  if (!posts.length) throw new Error('No readable posts');
  const { visible } = selectPosts(posts, source.state || { fold: settings.fold });
  const pages = readPages(doc, list);
  if (pages && pages.page !== pageNumber(list)) throw new Error('Unexpected page');
  return { posts: visible.slice(0, 100).map(compactPost), pages };
}
