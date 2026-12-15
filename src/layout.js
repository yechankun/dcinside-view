import { postURL, thumbnailURL } from './reading.js';
import { homePages } from './shared.js';

const glyphs = {
  grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  stack:'m12 3 10 5-10 5L2 8l10-5Zm-10 9 10 5 10-5M2 16l10 5 10-5',
  mini:'M4 5h16v14H4zM8 10h4m-4 4h8',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0Zm-12 13a8 7 0 0 1 16 0',
  saved:'M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z',
  down:'m6 9 6 6 6-6',
  up:'m6 15 6-6 6 6',
  comment:'M4 4h16v13H9l-5 4z',
  open:'M13 4h7v7M10 14 20 4M9 5H4v15h15v-5',
  back:'m11 5-7 7 7 7M4 12h16',
  columns:'M3 4h18v16H3zM10 4v16',
  refresh:'M20 5v6h-6M20 11a8 8 0 1 0-1.6 6',
  list:'M8 6h13M8 12h13M8 18h13M3 6h.5M3 12h.5M3 18h.5',
  menu:'M3 6h18M3 12h18M3 18h18',
  search:'M17.5 10.5a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 5 5',
  close:'m6 6 12 12M18 6 6 18',
  edit:'m15 5 4 4M4 20l4.5-1 12-12a1.5 1.5 0 0 0 0-2l-1.5-1.5a1.5 1.5 0 0 0-2 0l-12 12z',
};
export function icon(name) {
  return '<svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="' + glyphs[name] + '"/></svg>';
}
export function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function control(name, title, className) {
  const button = element('button', '', className);
  button.type = 'button';
  button.title = title;
  button.setAttribute('aria-label', title);
  button.innerHTML = icon(name);
  return button;
}

// Relocate the native controls intact, including the site's listeners and
// autocomplete state. Retain their precise places for the off switch.
function move(node, parent, undo) {
  if (!node) return;
  const slot = document.createComment('dc-layout');
  node.before(slot);
  parent.append(node);
  undo.push(() => slot.replaceWith(node));
}

function navigation(root, undo, notify) {
  const header = root.querySelector(':scope > .dcheader');
  if (!header) return;
  const rail = element('aside');
  rail.id = 'dcr-rail';
  rail.dataset.dcrRail = '';
  rail.setAttribute('aria-label', '디시인사이드 탐색');
  root.prepend(rail);
  undo.push(() => rail.remove());
  move(header, rail, undo);
  const nativeNav = root.querySelector(':scope > .gnb_bar');
  const search = location.hostname === 'search.dcinside.com';
  let nav;
  if (!search && nativeNav) {
    move(nativeNav, rail, undo);
    nav = nativeNav.querySelector('.gnb_list');
  } else {
    nav = element('ul', '', 'gnb_list');
    const routes = [['갤러리', '/'], ['마이너갤', '/m'], ['미니갤', '/n'], ['인물갤', '/p']];
    for (const [name, route] of routes) {
      const li = element('li'), link = element('a', name, 'link_gnb');
      link.href = 'https://gall.dcinside.com' + route;
      li.append(link);
      nav.append(li);
    }
    rail.append(nav);
  }
  const secondary = element('div', '', 'dcr-secondary');
  const glyph = ['grid','stack','mini','person'];
  if (nav) {
    [...nav.children].forEach((li, i) => {
      const link = li.querySelector(':scope > a');
      if (!link) return;
      if (i < glyph.length) {
        const symbol = element('span', '', 'dcr-symbol');
        symbol.innerHTML = icon(glyph[i]);
        link.prepend(symbol);
        undo.push(() => symbol.remove());
      } else move(link, secondary, undo);
    });
  }
  const saved = control('saved', '저장한 글 열기', 'dcr-open-saved');
  saved.append('저장한 글');
  saved.onclick = async event => {
    if (!event.isTrusted) return;
    if (root.hasAttribute('data-dcr-menu')) open(false);
    const result = await chrome.runtime.sendMessage({ type:'OPEN_SAVED' }).catch(() => null);
    if (!result?.ok) notify('팝업을 열 수 없습니다. 디시뷰 확장 아이콘에서 저장한 글을 선택해 주세요.');
  };
  rail.append(saved);
  move(header.querySelector('.btn_visit'), rail, undo);
  move(root.querySelector(':scope > .visit_bookmark'), rail, undo);
  // The account menu can open the same editor while the rail is hidden.
  // DC checks the editor's position (absolute vs fixed) to toggle it.
  const favorite = rail.querySelector('#my_favorite');
  if (favorite) {
    const host = element('div', '', 'dcr-favorite-host');
    root.append(host);
    undo.push(() => host.remove());
    move(favorite, host, undo);
  }
  const bottom = element('div', '', 'dcr-rail-end');
  bottom.append(secondary);
  move(header.querySelector('.area_links'), bottom, undo);
  rail.append(bottom);

  const mast = element('div', '', 'dcr-shortbar');
  const menu = control('menu', '탐색 메뉴 열기', 'dcr-menu');
  const home = element('a', '디시인사이드', 'dcr-home');
  home.href = 'https://www.dcinside.com/';
  const logo = header.querySelector('.logo_img');
  if (logo && getComputedStyle(logo).backgroundImage !== 'none') {
    const style = getComputedStyle(logo);
    home.style.backgroundImage = style.backgroundImage;
    home.style.backgroundSize = style.backgroundSize;
    home.style.backgroundPosition = style.backgroundPosition;
    home.setAttribute('data-wordmark', '');
  }
  const quickSave = control('saved', '저장한 글 열기', 'dcr-quick-saved');
  for (const button of [saved, quickSave]) button.setAttribute('aria-haspopup', 'dialog');
  quickSave.onclick = saved.onclick;
  mast.append(menu, home, quickSave);
  const close = control('close', '탐색 메뉴 닫기', 'dcr-close-nav');
  const veil = element('div', '', 'dcr-veil');
  root.prepend(mast, veil);
  rail.prepend(close);
  const open = value => {
    root.toggleAttribute('data-dcr-menu', value);
    menu.setAttribute('aria-expanded', String(value));
    if (value) close.focus();
    else menu.focus();
  };
  menu.onclick = () => open(true);
  close.onclick = veil.onclick = () => open(false);
  const escape = event => { if (event.key === 'Escape' && root.hasAttribute('data-dcr-menu')) open(false); };
  document.addEventListener('keydown', escape);
  undo.push(() => {
    mast.remove();
    veil.remove();
    root.removeAttribute('data-dcr-menu');
    document.removeEventListener('keydown', escape);
  });
}

function galleryIntro(root, undo) {
  const heading = root.querySelector('.left_content .page_head h2');
  const intro = root.querySelector('.left_content .issue_wrap');
  if (!heading || !intro?.querySelector('.issuebox')) return;
  // These header actions have their layers inside the collapsible intro.
  // Keep the native nodes and handlers available in both states.
  for (const layer of intro.querySelectorAll('#relation_popup, #user_block')) {
    move(layer, heading.closest('.page_head'), undo);
  }
  const button = control('down', '갤러리 소개 펼치기', 'dcr-about');
  heading.after(button);
  const summary = intro.querySelector('.mintro_txt')?.textContent.trim();
  const description = element('p', summary, 'dcr-description');
  if (summary) heading.parentElement.append(description);
  const cover = intro.querySelector('.mintro_imgbox.in_img .cover');
  const thumb = element('span', '', 'dcr-cover');
  if (cover) {
    thumb.style.backgroundImage = cover.style.backgroundImage;
    heading.parentElement.prepend(thumb);
  }
  const disclose = show => {
    intro.toggleAttribute('data-dcr-closed', !show);
    button.title = show ? '갤러리 소개 접기' : '갤러리 소개 펼치기';
    button.setAttribute('aria-expanded', String(show));
    button.setAttribute('aria-label', button.title);
    description.hidden = show;
    thumb.hidden = show;
  };
  disclose(false);
  button.onclick = () => disclose(intro.hasAttribute('data-dcr-closed'));
  undo.push(() => {
    intro.removeAttribute('data-dcr-closed');
    button.remove();
    description.remove();
    thumb.remove();
  });
}

function categoryMenu(root, undo) {
  const main = root.querySelector('#container');
  if (!main || location.pathname !== '/' || !homePages.has(location.origin)) return;
  const nav = element('nav', '', 'dcr-categories');
  nav.setAttribute('aria-label', '갤러리 카테고리');
  for (const [origin, name] of homePages) {
    const link = element('a', name);
    link.href = origin + '/';
    if (origin === location.origin) link.setAttribute('aria-current', 'page');
    nav.append(link);
  }
  main.prepend(nav);
  undo.push(() => nav.remove());
}

// gall_main measures every .cate_box (including hidden pages). Category
// tabs have two directories, sometimes with the same ID. On /m the site
// instead registers .cate ul with matchHeight on ready, load and resize.
// Opt out before ready, retaining the original nodes and paging selectors.
function sizeDirectories(root, undo) {
  const minor = location.hostname === 'gall.dcinside.com' && /^\/m\/?$/.test(location.pathname);
  if (!minor && !(location.pathname === '/' && homePages.has(location.origin))) return;
  const selector = minor
    ? '.cate_mgall_box .cate_box > .section_cate > .cate'
    : ':is(.cate_wrap,.cate_bind) > .cate_box';
  const nodes = root.querySelectorAll('#container > .category_listwrap ' + selector);
  if (!nodes.length) return;
  const original = minor ? 'cate' : 'cate_box';
  const replacement = minor ? 'dcr-directory-column' : 'dcr-directory-row';
  for (const node of nodes) node.classList.replace(original, replacement);
  undo.push(() => {
    for (const node of nodes) node.classList.replace(replacement, original);
  });
}

// Posters use fixed pixel coordinates for the participation links. Resizing
// the image does not resize its HTML map in Chrome.
function fitEventLinks(main, undo) {
  for (const poster of main.querySelectorAll('.event_viewimg img[usemap^="#"]')) {
    const name = poster.getAttribute('usemap').slice(1);
    const map = [...main.querySelectorAll('map')].find(el => el.name === name || el.id === name);
    if (!name || !map) continue;
    const areas = [...map.querySelectorAll('area[coords]')].map(area => ({
      area, original:area.coords, points:area.coords.trim().split(/[\s,]+/).map(Number),
    })).filter(item => item.points.length >= 3 && item.points.every(Number.isFinite));
    const fit = () => {
      if (!poster.naturalWidth || !poster.clientWidth) return;
      const scale = poster.clientWidth / poster.naturalWidth;
      for (const { area, original, points } of areas) {
        area.coords = scale === 1 ? original : points.map(value => Math.round(value * scale)).join(',');
      }
    };
    const observer = new ResizeObserver(fit);
    observer.observe(poster);
    poster.addEventListener('load', fit);
    fit();
    undo.push(() => {
      observer.disconnect();
      poster.removeEventListener('load', fit);
      for (const { area, original } of areas) area.coords = original;
    });
  }
}

function portalHeader(root, undo) {
  const main = root.querySelector('#container.event, #container.dccon');
  if (!main) return;
  const event = main.matches('.event');
  const head = element('header', '', 'dcr-portal-head');
  const title = element('h1');
  const home = element('a', event ? '이벤트' : '디시콘');
  home.href = '/';
  title.append(home);
  head.append(title);
  main.prepend(head);
  undo.push(() => head.remove());

  if (event) {
    fitEventLinks(main, undo);
    const items = [...main.querySelectorAll('.card_list .event_cont')];
    if (!items.length) {
      move(root.querySelector('.gnb_depth2_box a[href*="id=event_winner"]'), head, undo);
      return;
    }
    const tabs = element('div', '', 'dcr-event-tabs');
    tabs.setAttribute('role', 'group');
    tabs.setAttribute('aria-label', '현재 페이지 이벤트 필터');
    for (const [label, selector] of [['전체', '*'], ['진행 중', ':not(:has(.btn_eventend))'], ['발표 완료', ':has(.btn_wingo)']]) {
      const matches = items.filter(item => item.matches(selector));
      const tab = element('button', label);
      tab.type = 'button';
      tab.disabled = !matches.length;
      tab.append(element('span', String(matches.length)));
      tab.setAttribute('aria-pressed', String(selector === '*'));
      tab.onclick = () => {
        for (const other of tabs.children) other.setAttribute('aria-pressed', String(tab === other));
        for (const item of items) item.toggleAttribute('data-dcr-hidden', !matches.includes(item));
      };
      tabs.append(tab);
    }
    head.append(tabs);
    undo.push(() => items.forEach(item => item.removeAttribute('data-dcr-hidden')));
    return;
  }

  // Keep the native account and creator links, but give the catalog the
  // entire column. Moving the menus also preserves any login handlers.
  const search = main.querySelector('.dccon_search input.in_keyword:not([placeholder])');
  if (search) {
    search.placeholder = '디시콘 검색';
    undo.push(() => search.removeAttribute('placeholder'));
  }
  const menu = main.querySelector('.dccon_menu');
  if (!menu) return;
  for (const group of menu.querySelectorAll(':scope > li')) {
    const links = group.querySelector('.dccon_depth2');
    if (!links) continue;
    const details = element('details');
    details.name = 'dcr-dccon-menu';
    const summary = element('summary', group.querySelector('a, strong')?.textContent.trim());
    summary.insertAdjacentHTML('beforeend', icon('down'));
    details.append(summary);
    move(links, details, undo);
    head.append(details);
  }
  if (!head.querySelector('details')) return;
  menu.setAttribute('data-dcr-hidden', '');
  const close = e => {
    const opened = head.querySelector('details[open]');
    if (!opened) return;
    if (e.type === 'keydown' && e.key === 'Escape') {
      opened.open = false;
      opened.querySelector('summary').focus();
    } else if (e.type === 'pointerdown' && !opened.contains(e.target)) opened.open = false;
  };
  document.addEventListener('pointerdown', close);
  document.addEventListener('keydown', close);
  undo.push(() => {
    menu.removeAttribute('data-dcr-hidden');
    document.removeEventListener('pointerdown', close);
    document.removeEventListener('keydown', close);
  });
}

// The home page appends one fixed popup per reply, all at the same
// coordinates. Keep the original links, animations and close handlers.
function stackNotices(body, undo) {
  if (!body.querySelector(':scope > #alarm-popup-tmpl, :scope > .alarmPopup.fixed')) return;
  const stack = element('div', '', 'dcr-notices');
  function collect() {
    for (const popup of document.querySelectorAll('body > .alarmPopup.fixed')) {
      if (!stack.isConnected) popup.before(stack);
      stack.append(popup);
    }
  }
  const observer = new MutationObserver(collect);
  observer.observe(body, { childList:true });
  collect();
  undo.push(() => {
    observer.disconnect();
    stack.replaceWith(...stack.childNodes);
  });
}

export function mountNavigation(notify) {
  const root = document.querySelector('.dcwrap');
  if (!root) return;
  const undo = [];
  navigation(root, undo, notify);
  categoryMenu(root, undo);
  return () => { for (const restore of undo.reverse()) restore(); };
}

export function mountLayout(body) {
  const undo = [];
  stackNotices(body, undo);
  const root = document.querySelector('.dcwrap');
  if (root) {
    sizeDirectories(root, undo);
    portalHeader(root, undo);
    galleryIntro(root, undo);
    // DC clears the guest password label after DOMContentLoaded.
    const password = root.querySelector('#write_wrap > form > .clear > fieldset .input_infotxt > #password[type=password]:not([placeholder])');
    if (password) {
      const hint = password.parentElement.querySelector('label')?.textContent.trim() || '비밀번호';
      password.placeholder = hint;
      undo.push(() => {
        if (password.placeholder === hint) password.removeAttribute('placeholder');
      });
    }
  }
  return () => { for (const restore of undo.reverse()) restore(); };
}

export function remember(context) {
  chrome.runtime.sendMessage({ type: 'KEEP_LIST', context: { ...context, time: Date.now() } }).catch(() => {});
}

// The writer cell also hosts IPs, private memos and the user menu. Copy
// only the displayed nickname, including the site's anonymous aliases.
export function postAuthor(container) {
  const writer = container?.querySelector('.gall_writer');
  if (!writer) return '';
  const nickname = writer.querySelector('.nickname em') || writer.querySelector('.nickname');
  const label = nickname || writer.querySelector(':scope > b') || writer;
  const text = [...label.childNodes].filter(node => node.nodeType === Node.TEXT_NODE)
    .map(node => node.textContent).join('').trim();
  return (text || writer.dataset.nick || '').replace(/\s+/g, ' ').trim().slice(0, 64);
}

export function compactPost(post) {
  return { title: post.title.slice(0, 180), url: post.url, subject: post.subject.slice(0, 30),
    thumbnail: thumbnailURL(post.row.querySelector('.gall_tit .thumimg img')?.getAttribute('src'), post.url),
    author: postAuthor(post.row), replies: post.replies, notice: post.notice,
    date: post.row.querySelector('.gall_date')?.textContent.trim().slice(0, 18) || '' };
}

export function listURL(address) {
  const url = new URL(address);
  url.hash = '';
  if (postURL(address)) {
    url.pathname = url.pathname.replace(/view\/?$/, 'lists/');
    url.searchParams.delete('no');
    url.searchParams.delete('t');
  }
  return url.href;
}
