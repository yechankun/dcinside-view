import { control, element, icon } from './layout.js';
import { readingOrigins } from './shared.js';

// Keep the source of the list separate from the subject of the selected post.
export function listContext(list, scope, options = document.querySelector('.list_array_option')) {
  const url = new URL(list);
  if (url.origin !== readingOrigins[0]) return;
  const head = url.searchParams.get('search_head');
  const mode = url.searchParams.get('exception_mode');
  const active = options?.querySelector('.array_tab .on')?.textContent.trim();
  const modes = { recommend:'개념글', notice:'공지', movie:'동영상' };
  const label = Object.hasOwn(modes, mode) ? modes[mode] : active || '전체글';
  const heads = new Map();
  for (const link of options?.querySelectorAll('a[onclick*="listSearchHead"]') || []) {
    const id = link.getAttribute('onclick').match(/listSearchHead\(\s*['"]?(\d+)['"]?\s*\)/)?.[1];
    const name = link.textContent.trim().slice(0, 30);
    if (id != null && name) heads.set(id, name);
  }
  const activeHead = options?.querySelector('.center_box a.on, .subject_morelist a.on')?.textContent.trim();
  const category = heads.get(head) || (activeHead !== '전체' && activeHead) ||
    (head && head !== 'all' ? '말머리 ' + head : '');
  const filter = scope === 'interest' ? '관심글' : scope === 'info' ? '정보·후기' : '';
  const names = [category, filter].filter(Boolean);
  if (!names.length || label !== '전체글') names.unshift(label);
  return { title: [...new Set(names)].join(' · '), category, heads: [...heads] };
}

export function postAddress(source, url, page) {
  const list = new URL(source.list), post = new URL(url);
  if (list.origin === post.origin && list.searchParams.get('id') === post.searchParams.get('id')) {
    for (const key of ['exception_mode', 'search_head', 'page']) {
      const value = key === 'page' && page ? String(page) : list.searchParams.get(key);
      if (value && (key !== 'page' || Number(value) > 1)) post.searchParams.set(key, value);
    }
  }
  return post.href;
}

function sectionMenu(source) {
  const context = source.section;
  const label = context?.title || source.label || '게시글';
  const current = element('span', '', 'dcr-context');
  current.append(element('b', label));
  current.title = label;
  const url = new URL(source.list);
  if (!context || url.origin !== readingOrigins[0]) return current;
  const select = element('select');
  select.setAttribute('aria-label', '다른 목록으로 이동');
  select.add(new Option(label, '', true, true));
  select.options[0].hidden = true;
  const destination = (key, id) => {
    const to = new URL(url.pathname, url.origin);
    to.searchParams.set('id', url.searchParams.get('id'));
    if (id !== '') to.searchParams.set(key, id);
    return to.href;
  };
  for (const [name, id] of [['전체글',''], ['개념글','recommend'], ['공지','notice']]) {
    select.add(new Option(name, destination('exception_mode', id)));
  }
  if (context.heads.length) {
    const group = element('optgroup');
    group.label = '말머리';
    for (const [id, name] of context.heads) group.append(new Option(name, destination('search_head', id)));
    select.append(group);
  }
  select.onchange = () => { if (select.value) location.assign(select.value); };
  current.insertAdjacentHTML('beforeend', icon('down'));
  current.append(select);
  return current;
}

export function navigation(source, index, choose, backToList, comments, refreshList) {
  const root = document.documentElement;
  const narrow = matchMedia('(max-width:900px)');
  const heading = index.element.querySelector('.dcr-index-bar');
  const rail = control('columns', '메뉴 접기', 'dcr-rail-toggle');
  const refresh = control('refresh', '목록 새로고침', 'dcr-refresh');
  heading.append(refresh, rail);
  refresh.onclick = async () => {
    if (refresh.disabled) return;
    refresh.disabled = true;
    refresh.setAttribute('aria-busy', 'true');
    try { await refreshList(); }
    finally {
      refresh.disabled = false;
      refresh.removeAttribute('aria-busy');
    }
  };
  const context = sectionMenu(source);
  const bar = element('div', '', 'dcr-pane-bar');
  const back = control('back', '목록으로', 'dcr-pane-back');
  back.onclick = backToList;
  const focus = control('list', '목록 접기', 'dcr-focus');
  const label = element('strong');
  const previous = control('up', '이전 글', 'dcr-prev');
  const next = control('down', '다음 글', 'dcr-next');
  const position = element('span', '', 'dcr-position');
  position.setAttribute('aria-live', 'polite');
  const jump = control('comment', '댓글로 이동', 'dcr-comments');
  jump.onclick = comments;
  const full = element('a', '', 'dcr-open-tab');
  full.innerHTML = icon('open');
  full.title = '새 탭에서 열기';
  full.setAttribute('aria-label', full.title);
  full.target = '_blank';
  full.rel = 'noopener';
  bar.append(back, focus, label, previous, position, next, jump, full);

  let foldMenu = false, foldIndex = false;
  try {
    const mode = sessionStorage.getItem('dcview.layout');
    foldMenu = mode === 'list' || mode === 'read-list';
    foldIndex = mode === 'read' || mode === 'read-list';
  } catch {}
  function layout() {
    root.toggleAttribute('data-dcr-no-rail', foldMenu || foldIndex);
    root.toggleAttribute('data-dcr-reading', foldIndex);
    const hidden = foldIndex || narrow.matches;
    if (hidden) label.before(context);
    else refresh.before(context);
    for (const [button, open, title] of [[rail, !foldMenu, foldMenu ? '메뉴 펼치기' : '메뉴 접기'],
      [focus, !foldIndex, foldIndex ? '목록 펼치기' : '목록 접기']]) {
      button.title = title;
      button.setAttribute('aria-label', title);
      button.setAttribute('aria-expanded', String(open));
    }
    if (!hidden) index.reveal();
  }
  function save() {
    layout();
    try { sessionStorage.setItem('dcview.layout', foldIndex ? (foldMenu ? 'read-list' : 'read') : foldMenu ? 'list' : 'all'); } catch {}
  }
  rail.onclick = () => { foldMenu = !foldMenu; save(); };
  focus.onclick = () => { foldIndex = !foldIndex; save(); };
  narrow.addEventListener('change', layout);
  layout();
  let at;
  previous.onclick = () => { if (at > 0) choose(source.posts[at - 1].url); };
  next.onclick = () => { if (at < source.posts.length - 1) choose(source.posts[at + 1].url); };
  return {
    bar, label,
    select(url) {
      const { posts } = source;
      at = posts.findIndex(post => post.url === url);
      // The current article can drop out of a live ranking while it is
      // being read. Its pinned link isn't another place in the ranking.
      const ranked = source.feed?.ranking && posts.at(-1)?.outside;
      const count = ranked ? posts.length - 1 : posts.length;
      position.textContent = (ranked && posts[at]?.outside ? '목록 밖' : at + 1) + ' / ' + count;
      full.href = postAddress(source, url, posts[at]?.page);
      for (const [button, post, name] of [[previous, posts[at - 1], '이전 글'], [next, posts[at + 1], '다음 글']]) {
        button.disabled = !post;
        button.title = post ? name + ' · ' + post.title : name;
      }
    },
    destroy() {
      narrow.removeEventListener('change', layout);
      bar.remove();
      root.removeAttribute('data-dcr-no-rail');
      root.removeAttribute('data-dcr-reading');
    },
  };
}
