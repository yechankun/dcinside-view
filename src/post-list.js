import { compactPost } from './layout.js';
import { pageNumber, readPages } from './reader-pages.js';
import { matches, ordered, postURL, rulesFor, thumbnailURL } from './reading.js';
import { homePages } from './shared.js';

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

// The home page splits one real-time best page across two sections and
// keeps previous pages hidden. A click in either half opens the same list.
function realtimeSource(feed) {
  const main = document.getElementById('rtb10');
  const page = Number(feed.dataset.page || main?.querySelector('.rtb-now')?.textContent);
  const last = Number(main?.querySelector('.rtb-total')?.textContent);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(last) || last < page) return;
  const sections = document.querySelectorAll('#rtb10 .rtb-list .rtb-page, #rtb10-more .rtb-list .rtb-page');
  const posts = [...sections].filter(node => Number(node.dataset.page) === page).flatMap(node => feedPosts(node));
  if (!posts.length) return;
  const excluded = [...main.querySelectorAll('.c-filter.rtb-seg-new input[type=checkbox]:not(:checked)')]
    .map(input => input.value).filter(value => /^[a-z]{1,24}$/.test(value));
  return { list: location.href, label: '실시간 베스트', feed: { realtime: true, excluded }, posts, pages: { page, last } };
}

// The home page splits one ranking into upper/lower blocks and mounts
// additional pages lazily. A cached block from another metric is not part
// of this ranking, even if the same post appears in both.
function rankingSource(link) {
  const main = document.getElementById('rtb10');
  if (!main) return;
  const type = link.closest('.rk-list')?.dataset.rk ||
    main.querySelector('.rk-seg [aria-pressed=true], .rk-seg .on')?.dataset.rk;
  if (!type) return;
  const control = [...main.querySelectorAll('.rk-seg [data-rk]')].find(el => el.dataset.rk === type);
  const metric = control?.textContent.trim();
  const posts = [];
  for (const block of document.querySelectorAll(':is(#rtb10,#rtb10-more) .rk-list')) {
    if (block.dataset.rk ? block.dataset.rk !== type : !block.getClientRects().length) continue;
    for (const row of block.querySelectorAll('a.rk-row[href]')) {
      const url = address(row);
      const title = row.querySelector('.rk-tit')?.cloneNode(true);
      title?.querySelector('.rk-cmt')?.remove();
      if (!url || !title?.textContent.trim()) continue;
      const text = selector => row.querySelector(selector)?.textContent.trim() || '';
      const rank = Number(text('.rk-no b'));
      posts.push({ url, title:feedText(title.textContent), subject:text('.rk-meta .ell'), date:text('.rk-meta .num'),
        rank:Number.isSafeInteger(rank) && rank > 0 ? rank : undefined,
        replies:Number(text('.rk-cmt').replace(/\D/g, '')) || 0,
        thumbnail:thumbnailURL(row.querySelector('.rk-img img')?.src) });
    }
  }
  return { list:location.href, label:['실시간 랭킹', metric].filter(Boolean).join(' · '),
    feed:{ ranking:type }, posts:posts.sort(byRank) };
}

function byRank(a, b) {
  return (a.rank ?? Number.MAX_SAFE_INTEGER) - (b.rank ?? Number.MAX_SAFE_INTEGER);
}

// JSON titles sometimes still contain escaped quotes. Decode text only.
const entities = { amp:'&', lt:'<', gt:'>', quot:'"', apos:"'", '#39':"'", '#039':"'", nbsp:' ' };
function feedText(value) {
  return value.trim().replace(/&(amp|lt|gt|quot|apos|#0?39|nbsp);/g, (_, key) => entities[key]);
}

// Only use the post number from the feed to construct a gallery URL.
// Titles and other server-provided text are rendered as text nodes.
function bestPost(item) {
  if (!/^\d+$/.test(item?.no) || typeof item.subject !== 'string' || !item.subject.trim()) return;
  return {
    url: 'https://gall.dcinside.com/board/view/?id=dcbest&no=' + item.no,
    thumbnail: thumbnailURL(item.thumb, 'https://www.dcinside.com/'),
    title: feedText(item.subject).slice(0, 180), subject: String(item.gall_name || '').slice(0, 64),
    date: String(item.conv_copy_date || '').slice(0, 18),
    replies: Number(String(item.total_comment || '').replace(/\D/g, '')) || 0,
  };
}

function rankingPosts(data, type) {
  const group = Array.isArray(data?.ranks) && data.ranks.find(entry => entry?.rank_type === type);
  if (!Array.isArray(group?.items)) throw new Error('Missing ranking');
  const posts = [];
  for (const item of group.items) {
    const post = bestPost(item);
    if (!post) continue;
    const rank = Number(item.rank);
    if (Number.isSafeInteger(rank) && rank > 0) post.rank = rank;
    posts.push(post);
  }
  if (!posts.length) throw new Error('Missing ranked posts');
  return { posts:posts.sort(byRank) };
}

function realtimePage(data, requested) {
  const page = Number(data?.page), last = Number(data?.total_pages);
  if (page !== requested || !Number.isSafeInteger(last) || last < page || !Array.isArray(data.items)) {
    throw new Error('Invalid real-time best page');
  }
  const cards = Array.isArray(data.cards) ? data.cards : [];
  const posts = [];
  for (const item of [...cards, ...data.items]) {
    const post = bestPost(item);
    if (post) posts.push(post);
    if (posts.length === 100) break;
  }
  if (!posts.length) throw new Error('Missing real-time best posts');
  return { posts, pages: { page, last } };
}

export function feedSource(link) {
  if (location.origin === 'https://www.dcinside.com' && link.matches('a.rk-row') &&
      link.closest(':is(#rtb10,#rtb10-more) .rk-list')) return rankingSource(link);
  const feed = link.closest('.rtb-page, .tab_container, .left_content');
  if (!feed || !link.closest('.main_content, #container')) return;
  if (location.origin === 'https://www.dcinside.com' && feed.matches('.rtb-page') && feed.closest('.rtb-list')) {
    const realtime = realtimeSource(feed);
    if (realtime) return realtime;
  }
  const selector = feed.matches('.rtb-page') ? '.rtb-page' : feed.matches('.tab_container') ? '.tab_container' : '.left_content';
  const category = link.closest('.recomImg, .recomTxt') && homePages.get(location.origin);
  return {
    list: location.href, label: category ? category + ' 개념글' : feed.closest('.rtb10')?.querySelector('.c-tab.on')?.textContent.trim() || '게시글',
    feed: { selector, index: [...document.querySelectorAll(selector)].indexOf(feed), recommendations: Boolean(category) },
    ...(category ? categoryPosts(feed) : { posts: feedPosts(feed) }),
  };
}

function recommendationGroups(feed, last) {
  return [...feed.querySelectorAll('.recomImg, .recomTxt')].map(group => {
    const rows = [...group.querySelectorAll(':scope > li')];
    return { rows, size: Math.ceil(rows.length / last) };
  });
}

// The recommendations are already in the HTML, but the site connects
// the arrows on DOM ready. Handle only that gap, never replay a click.
export function pageEarlyRecommendations(target) {
  const button = target.closest?.('#recom_next, #recom_prev');
  if (!button || performance.getEntriesByType('navigation')[0]?.domContentLoadedEventStart !== 0) return false;
  const feed = button.closest('#container .left_content');
  const counter = feed?.querySelector('#recomNum');
  const current = Number(counter?.textContent);
  const last = Number(feed?.querySelector('#recomTotal')?.textContent);
  if (!Number.isInteger(current) || !Number.isInteger(last) || last < 2 || current < 1 || current > last) return false;
  const groups = recommendationGroups(feed, last);
  if (!groups.length || groups.some(group => !group.size)) return false;
  const step = button.id === 'recom_next' ? 1 : -1;
  const page = (current - 1 + step + last) % last;
  for (const { rows, size } of groups) {
    rows.forEach((row, i) => { row.style.display = Math.floor(i / size) === page ? '' : 'none'; });
  }
  counter.textContent = String(page + 1);
  feed.querySelector('#recom_prev')?.classList.toggle('on', page > 0);
  feed.querySelector('#recom_next')?.classList.toggle('on', page < last - 1);
  return true;
}

// Category recommendations use two parallel slides (photos and text).
// Keep the two lists from one response together. Fetching each slide
// separately could mix different rotations of the recommendations.
function categoryPosts(feed, base, requested) {
  const last = Number(feed.querySelector('#recomTotal')?.textContent) || 1;
  const page = requested || Number(feed.querySelector('#recomNum')?.textContent) || 1;
  const slides = [];
  for (const { rows, size } of recommendationGroups(feed, last)) {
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
      thumbnail: thumbnailURL(anchor.querySelector('img')?.getAttribute('src'), base || location.href),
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
  // Counter sorting stays local to each page when earlier pages are prepended.
  if (sort && sort !== 'default' && sorted[0]?.page) sorted.sort((a, b) => a.page - b.page);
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
  const realtime = source.feed?.realtime && list.origin === 'https://www.dcinside.com';
  const ranking = source.feed?.ranking && list.origin === 'https://www.dcinside.com';
  const target = ranking ? new URL('/main/realtime_best_rank?type=all', list) :
    realtime ? new URL('/main/realtime_best_page', list) : list;
  if (realtime) {
    target.searchParams.set('page', source.requestedPage);
    target.searchParams.set('_dcbest', '10');
    if (source.feed.excluded.length) target.searchParams.set('tf', source.feed.excluded.join(','));
  }
  const response = await fetch(target, {
    mode: 'same-origin', credentials: 'same-origin', cache: 'no-store',
    headers: realtime || ranking ? { 'X-Requested-With': 'XMLHttpRequest', Accept: 'application/json' } : undefined,
    signal: AbortSignal.any([signal, AbortSignal.timeout(12000)]),
  });
  if (!response.ok) throw new Error('List request failed');
  if (ranking) return rankingPosts(await response.json(), source.feed.ranking);
  if (realtime) return realtimePage(await response.json(), source.requestedPage);
  const doc = new DOMParser().parseFromString(await response.text(), 'text/html');
  if (source.feed) {
    const feed = doc.querySelectorAll(source.feed.selector)[source.feed.index];
    if (feed && source.feed.recommendations) {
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
  const pages = readPages(doc, list);
  if (pages && pages.page !== pageNumber(list)) throw new Error('Unexpected page');
  // A full gallery refresh re-applies the live controls after the request.
  // Keep even rows currently hidden by a filter so it can be cleared.
  if (source.fullList) return { rows: posts, pages };
  const { visible } = selectPosts(posts, source.state || { fold: settings.fold });
  return { posts: visible.slice(0, 100).map(compactPost), pages };
}
