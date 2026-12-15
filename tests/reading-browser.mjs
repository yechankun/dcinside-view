import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { homePages } from '../src/shared.js';

const directory = fileURLToPath(new URL(process.argv.includes('--webstore') ? '../artifacts/webstore/extension' : '../extension', import.meta.url));
const executablePath = process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() :
  process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const context = await chromium.launchPersistentContext('', {
  executablePath, headless: true,
  args: ['--disable-extensions-except=' + directory, '--load-extension=' + directory],
});
context.setDefaultTimeout(6000);
const broken = [];
context.on('page', page => page.on('pageerror', e => broken.push(e.message)));
const base = 'https://gall.dcinside.com/mgallery/board/';
const link = no => base + 'view/?id=tech&no=' + no;
const row = (no, title, votes, views, replies, tag = '일반',
  writer = `<span class="nickname in"><em>글쓴이${no}</em></span>`) =>
  '<tr data-no="' + no + '"><td class="gall_num">' + no + '</td><td class="gall_subject">' + tag +
  '</td><td class="gall_tit"><a href="' + link(no) + '&page=2">' + title +
  '</a><a class="reply_numbox" href="' + link(no) + '&t=cv"><span class="reply_num">[' + replies +
  ']</span></a></td><td class="gall_writer ub-writer">' + writer + '</td><td class="gall_date">20:53</td>' +
  '<td class="gall_count">' + views + '</td><td class="gall_recommend">' + votes + '</td></tr>';
const navigation = '<header class="dcheader"><div class="dchead"><div class="area_links"></div></div></header>' +
  '<div class="gnb_bar"><nav class="gnb"><ul class="gnb_list">' +
  ['갤러리', '마이너갤', '미니갤', '인물갤', '갤로그'].map(label => '<li><a href="/">' + label + '</a></li>').join('') +
  '</ul></nav></div><div class="visit_bookmark"></div>';
const board = '<main id="container" class="listwrap"><section class="left_content">' +
  '<div class="page_head"><div class="fl"><h2>테스트</h2></div></div><div class="issue_wrap"><div class="issuebox">갤러리 안내</div></div>' +
  '<div class="gall_listwrap"><table class="gall_list"><tbody>' +
  row(91, '공지사항', 100, 2000, 200, '공지') + '<tr id="survey"><td>설문</td></tr>' +
  row(4, '키보드 질문', 1, 301, 2, '질문',
    '<span class="nickname">ㅇㅇ</span><span class="ip">(192.0)</span><span class="memo">개인 메모</span>') +
  row(3, '사용기', 11, 107, 0) +
  row(2, '스포 주의', 5, 95, 13) + row(1, '키보드 가이드', 9, '1,030', 4, '정보') +
  row(9, '사이트에서 숨긴 글', 300, 6000, 29).replace('<tr ', '<tr hidden ') +
  '</tbody></table></div></section><section class="right_content"><div class="login_box"></div></section></main>';
const article = '<div class="view_content_wrap"><div class="gallview_head"><h3 class="title"><span class="title_subject">키보드 가이드</span></h3></div>' +
  '<div class="write_div"><p>가이드 본문</p></div></div><div class="cmt_write_box"><div class="cmt_txt_cont"><div class="cmt_write">' +
  '<textarea id="memo_123">작성 중</textarea></div><div class="dccon_guidebox"></div><button class="repley_add">등록</button></div></div>';
const search = '<ul class="sch_result_list"><li><a class="tit_txt" href="' + link(1) +
  '" target="_blank">키보드 가이드</a><p class="link_dsc_txt">설치 방법</p></li><li><a class="tit_txt" href="' +
  link(4) + '">다른 글</a></li></ul>';
const feed = '<div class="main_content"><div class="rtb10"><button class="c-tab on">실시간 베스트</button>' +
  '<div class="rtb-page">' + [1, 4].map(n => '<a class="row" href="' + link(n) +
  '"><span class="tit"><span>제목 ' + n + '</span></span></a>').join('') + '</div></div></div>';
const darkCss = 'https://nstatic.dcinside.com/dc/w/css/dark.css?v=1';
const night = '<link rel="stylesheet" href="' + darkCss + '">';
const pane = page => page.frameLocator('.dcr-pane-body > iframe');
const ready = async (page, id) => {
  await page.waitForSelector('[data-dcr-pane-shell]:not([aria-busy])');
  await pane(page).locator('.comment_wrap[data-post="' + id + '"]').waitFor();
  assert.equal(await pane(page).locator('.write_div p').textContent(), '본문 ' + id);
  assert.equal(await pane(page).locator('.comment_wrap').textContent(), '댓글 ' + id);
  assert.equal(await pane(page).locator('[data-dcr-rail], [data-dcr-index]').count(), 0);
};
async function open(url) {
  const page = await context.newPage();
  await page.goto(url);
  return page;
}
// Stop the parser after DC has emitted the native header and table, then
// hold a deferred script separately. This exposes the flash a final DOM
// snapshot would miss, both on the first visit and a cache-free reload.
async function checkFirstPaint(enabled) {
  const page = await context.newPage();
  const url = base + 'lists/?id=paint';
  const early = base + 'pause.js', late = base + 'deferred.js';
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8',
    body:'<!doctype html><html><head><script defer src="' + late + '"></script></head>' +
      '<body><div class="dcwrap" id="top">' + navigation + board + '<script src="' + early + '"></script></div></body></html>' }));
  await page.addInitScript(() => {
    window.nativeFrames = 0;
    const check = () => {
      if (document.querySelector('#top > .dcheader') && getComputedStyle(document.body).opacity !== '0') window.nativeFrames++;
      if (document.readyState !== 'complete') requestAnimationFrame(check);
    };
    requestAnimationFrame(check);
  });
  for (const reload of enabled ? [false, true] : [false]) {
    const parser = Promise.withResolvers(), deferred = Promise.withResolvers();
    const pause = promise => async route => {
      await promise;
      await route.fulfill({ contentType:'application/javascript', body:'void 0;' });
    };
    await page.route(early, pause(parser.promise), { times:1 });
    await page.route(late, pause(deferred.promise), { times:1 });
    try {
      if (reload) await page.reload({ waitUntil:'commit' });
      else await page.goto(url, { waitUntil:'commit' });
      await page.waitForFunction(on => document.querySelector('#top > .dcheader') && (on ?
        document.documentElement.dataset.dcrTheme === 'dark' : !document.documentElement.hasAttribute('data-dcr-boot')),
      enabled, { polling:20 });
      assert.deepEqual(await page.evaluate(() => [document.readyState, getComputedStyle(document.body).opacity]),
        ['loading', enabled ? '0' : '1']);
      parser.resolve();
      await page.waitForFunction(() => document.readyState === 'interactive', null, { polling:20 });
      assert.deepEqual(await page.evaluate(() => [
        getComputedStyle(document.body).opacity, !!document.querySelector('[data-dcr-rail]'),
        !!document.querySelector('[data-dcr-tools]'), !!document.querySelector('[data-dcr-boot], link[rel=expect]'),
      ]), ['1', enabled, enabled, false]);
      deferred.resolve();
      await page.waitForLoadState('load');
      if (enabled) assert.equal(await page.evaluate(() => window.nativeFrames), 0);
    } finally {
      parser.resolve();
      deferred.resolve();
    }
  }
  await page.close();
}

async function pull(page, area) {
  await area.evaluate(el => {
    const scroll = el.matches('.dcr-entries') ? el : document.scrollingElement;
    scroll.scrollTop = 0;
  });
  const rect = await area.boundingBox();
  await page.mouse.move(rect.x + rect.width / 2, rect.y + Math.min(60, rect.height / 2));
  await page.mouse.wheel(0, -125);
}

async function checkPull() {
  const page = await context.newPage();
  const address = base + 'lists/?id=tech&exception_mode=recommend&search_head=10&s_keyword=test&page=';
  const thumb = 'https://dccdn11.dcinside.co.kr/viewimage.php?id=demo';
  const requests = [];
  await page.route(thumb, route => route.fulfill({ contentType:'image/svg+xml',
    body:'<svg xmlns="http://www.w3.org/2000/svg" width="120" height="240"><rect width="120" height="240"/></svg>' }));
  const item = n => row(n, '키보드 사진 ' + n, 1, 300 - n, 3, '정보')
    .replace('>키보드 사진', '><div class="thumimg"><img src="' + thumb + '"></div>키보드 사진');
  const wait = Promise.withResolvers();
  await page.route(base + 'lists/**', async route => {
    const url = route.request().url();
    requests.push(url);
    const n = Number(new URL(url).searchParams.get('page'));
    if (requests.length === 2) await wait.promise;
    if (requests.length === 4) return route.fulfill({ status:503, body:'' });
    const rows = Array.from({ length:21 }, (_, i) => item((n - 1) * 20 + i + 1)).join('');
    await route.fulfill({ contentType:'text/html; charset=utf-8', body:
      '<!doctype html><style>.thumimg{position:absolute;left:0;top:0;width:53px;height:28px}.thumimg img{width:53px}</style>' +
      '<div class="dcwrap" id="top">' + navigation + '<main id="container" class="listwrap"><section class="left_content">' +
      '<div class="gall_listwrap"><table class="gall_list"><tbody>' + (requests.length >= 5 ? item(0) : '') + rows +
      '</tbody></table></div><div class="bottom_paging_box"><em>' + n + '</em><a href="' + address + '5">끝</a></div></section></main></div>' });
  });
  await page.goto(address + 3);
  const table = page.locator('table.gall_list');
  const first = page.locator('tr[data-no="41"]');
  await page.waitForSelector('.dcr-list-refresh');
  await page.fill('.dcr-search input', '키보드');
  await page.selectOption('[data-dcr-tools] select', 'views');
  const verifyImage = async (root, image, text) => {
    const picture = root.locator(image);
    await picture.waitFor();
    assert.ok(await picture.evaluate(img => img.naturalWidth && getComputedStyle(img).objectFit === 'cover'));
    const rect = await picture.boundingBox();
    for (const selector of text) assert.ok((await root.locator(selector).boundingBox()).x > rect.x + rect.width);
  };
  await verifyImage(first, '.thumimg img', ['.gall_tit', '.gall_writer']);
  await first.evaluate(n => { window.oldRow = n; });
  const oldY = (await first.boundingBox()).y;
  await pull(page, table);
  await page.waitForSelector('.dcr-list-refresh:disabled');
  await page.mouse.wheel(0, -120);
  wait.resolve();
  await page.waitForSelector('tr[data-no="21"]');
  assert.ok(await first.evaluate(n => n === window.oldRow));
  assert.equal(await table.locator('tr').count(), 41);
  assert.equal(page.url(), address + 3);
  assert.equal(await page.inputValue('.dcr-search input'), '키보드');
  assert.equal(await page.inputValue('[data-dcr-tools] select'), 'views');
  const shift = (await first.boundingBox()).y - oldY;
  assert.ok(shift > 0 && shift <= 2 * (await first.boundingBox()).height + 2, 'Reveal a couple of rows, not a whole page');
  await verifyImage(table.locator('tr').first(), '.thumimg img', ['.gall_tit', '.gall_writer']);
  await first.locator('.gall_tit a:first-child').click();
  await ready(page, 41);
  await pane(page).locator('textarea').fill('목록 위로 이동 중');
  const entries = page.locator('.dcr-entries');
  const active = entries.locator('[aria-current]');
  await active.evaluate(n => { window.oldLink = n; });
  await pull(page, entries);
  await entries.locator('a').nth(60).waitFor();
  assert.equal(await page.inputValue('.dcr-pager input'), '1');
  assert.equal(await entries.locator('a').count(), 61);
  assert.equal(await entries.locator('a').first().getAttribute('href'), link(1) + '&exception_mode=recommend&search_head=10');
  await verifyImage(active, '.dcr-thumbnail', ['strong', 'small']);
  await page.waitForTimeout(950);
  await pull(page, entries);
  await page.getByText('페이지를 불러오지 못했습니다.', { exact:false }).waitFor();
  assert.equal(await entries.locator('a').count(), 61);
  await page.emulateMedia({ reducedMotion:'reduce' });
  await page.waitForTimeout(950);
  await pull(page, entries);
  const newest = entries.locator('a').first();
  await page.waitForFunction(() => document.querySelector('.dcr-entries a')?.href.includes('no=0&'));
  assert.equal(await newest.evaluate(n => n.getAnimations().length), 0);
  assert.equal(await entries.locator('a').count(), 62);
  assert.equal(await entries.evaluate(n => n.scrollTop), 0);
  assert.ok(await active.evaluate(n => n === window.oldLink));
  assert.deepEqual(requests, [3, 2, 1, 1, 1].map(n => address + n));
  assert.equal(await pane(page).locator('textarea').inputValue(), '목록 위로 이동 중');
  await page.close();
}

async function checkSearchPull() {
  const page = await context.newPage();
  const query = 'https://search.dcinside.com/post/';
  const path = 'q/test?sort=latest';
  const requests = [];
  await page.route(query + '**', route => {
    const url = route.request().url();
    requests.push(url);
    const n = Number(url.match(/\/p\/(\d+)\//)?.[1] || 1);
    return route.fulfill({ contentType:'text/html; charset=utf-8', body:
      '<!doctype html><div class="dcwrap" id="top">' + navigation +
      '<main id="container"><ul class="sch_result_list"><li><a class="tit_txt" href="' + link(n) +
      '">검색 ' + n + '</a><p class="link_dsc_txt">요약</p></li></ul></main></div>' });
  });
  await page.goto(query + 'p/3/' + path);
  await page.waitForSelector('[data-dcr-tools]');
  await pull(page, page.locator('.sch_result_list'));
  await page.locator('.sch_result_list li').nth(1).waitFor();
  await page.locator('.sch_result_list a.tit_txt').first().click();
  await ready(page, 2);
  await pull(page, page.locator('.dcr-entries'));
  await page.locator('.dcr-entries a').nth(2).waitFor();
  assert.deepEqual(await page.locator('.dcr-entries strong').allTextContents(), ['검색 1', '검색 2', '검색 3']);
  assert.equal(await page.inputValue('.dcr-pager input'), '1');
  assert.deepEqual(requests, ['p/3/', 'p/2/', ''].map(p => query + p + path));
  await page.close();
}

async function checkRanking() {
  const page = await context.newPage();
  const home = 'https://www.dcinside.com/';
  const url = no => 'https://gall.dcinside.com/board/view/?id=dcbest&no=' + no;
  const block = (metric, rank, hidden = '') =>
    `<ol class="rk-list" data-rk="${metric}" ${hidden}><li><a class="rk-row" href="${url(rank)}">
      <span class="rk-no"><b>${rank}</b><span>995</span></span>
      <span class="rk-tit"><span class="ell2">화면 제목 ${rank}</span><em class="rk-cmt">[7]</em></span>
      <span class="rk-meta"><span class="ell">테스트</span><span class="num">12-13</span></span>
    </a></li></ol>`;
  const body = `<!doctype html><div class="dcwrap" id="top">${navigation}
    <main class="main_content"><section class="left_content">
      <section id="rtb10"><div class="rk-seg"><button class="on" data-rk="recom">최다 추천</button></div>
        ${block('recom', 1)}${block('recom', 3, 'hidden')}${block('hit', 99, 'hidden')}</section>
      <section id="rtb10-more">${block('recom', 2)}</section>
      <a href="${url(999)}">아래 다른 목록</a>
    </section></main></div>`;
  await page.route(home, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  const items = n => Array.from({ length:n }, (_, i) => ({ no:String(i + 1), rank:i + 1,
    subject:'&quot;추천&quot; ' + (i + 1), total_comment:11, gall_name:'테스트', conv_copy_date:'12-14' }));
  let snapshot = items(7);
  const wait = Promise.withResolvers();
  await page.route(home + 'main/realtime_best_rank**', async route => {
    await wait.promise;
    if (!snapshot) return route.fulfill({ status:503, body:'' });
    await route.fulfill({ json:{ ranks:[{ rank_type:'hit', items:items(1) }, { rank_type:'recom',
      items:[...snapshot].reverse().concat([snapshot[0], {no:'bad',subject:'오류'}]) }] } });
  });
  await page.goto(home);
  await page.waitForSelector('[data-dcr-rail]');
  await page.click('#rtb10-more a');
  await ready(page, 2);
  const links = page.locator('.dcr-entries > a');
  assert.equal(await page.innerText('.dcr-context b'), '실시간 랭킹 · 최다 추천');
  assert.deepEqual(await links.locator('strong').allTextContents(), [1,2,3].map(n => '화면 제목 ' + n + ' [7]'));
  const draft = pane(page).locator('textarea');
  await draft.fill('랭킹이 바뀌어도 그대로');
  wait.resolve();
  await page.waitForSelector('.dcr-refresh:enabled');
  assert.equal(await links.count(), snapshot.length);
  assert.equal(await links.first().locator('strong').innerText(), '"추천" 1 [11]');
  assert.equal(await links.last().locator('.dcr-rank').innerText(), snapshot.length + '위');
  assert.equal(await page.innerText('.dcr-position'), '2 / ' + snapshot.length);
  snapshot = items(113);
  await pull(page, page.locator('.dcr-entries'));
  await links.nth(snapshot.length - 1).waitFor();
  assert.equal(await links.count(), snapshot.length);
  assert.equal(await links.last().getAttribute('href'), url(snapshot.length));
  snapshot = items(1);
  await page.click('.dcr-refresh');
  await page.waitForSelector('.dcr-refresh:enabled');
  assert.equal(await page.innerText('.dcr-position'), '목록 밖 / 1');
  assert.equal(await links.locator('.dcr-rank').count(), snapshot.length);
  snapshot = null;
  await page.click('.dcr-refresh');
  await page.waitForSelector('.dcr-refresh:enabled');
  assert.equal(await links.count(), 2);
  assert.equal(await draft.inputValue(), '랭킹이 바뀌어도 그대로');
  await page.close();
}

async function checkNotices() {
  const layer = '<div class="pop_wrap alarm alarm_layer" style="position:fixed;right:30px;bottom:30px;z-index:4001">' +
    '<ul class="alarm_layer_list">' +
    '<li class="one_noticewrap"><a class="one_notice_txt">[댓글] 새 글</a><button class="removeAlarm">닫기</button></li></ul></div>';
  const inject = (doc, markup) => doc.locator('body').evaluate((el, html) => el.insertAdjacentHTML('beforeend', html), markup);
  const list = await open(base + 'lists/?id=tech');
  await list.waitForSelector('[data-dcr-tools]');
  await inject(list, layer + '<div class="rtbAlarmPopup">실베</div>');
  await list.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(list, 1);
  await inject(pane(list), layer + '<div class="rtbAlarmPopup">실베</div>');
  assert.equal(await list.locator('.alarm_layer:visible, .rtbAlarmPopup:visible').count(), 2);
  assert.equal(await pane(list).locator('.alarm_layer:visible, .rtbAlarmPopup:visible').count(), 0);
  await list.locator('.removeAlarm').evaluate(b => { b.onclick = () => b.closest('.alarm_layer').remove(); });
  await list.click('.removeAlarm');
  assert.equal(await list.locator('.alarm_layer').count(), 0);
  assert.equal(await pane(list).locator('.alarm_layer:visible').count(), 0);
  await list.close();
  const results = await open('https://search.dcinside.com/post/q/test');
  await results.waitForSelector('[data-dcr-tools]');
  await results.locator('.tit_txt').first().click();
  await ready(results, 1);
  await inject(pane(results), layer);
  await pane(results).locator('.alarm_layer').waitFor();
  await results.close();
  const main = await context.newPage();
  await main.route('https://www.dcinside.com/', route => route.fulfill({ contentType:'text/html',
    body:'<!doctype html><style>.fixed{position:fixed;right:30px;bottom:30px}</style><body>' +
      '<div class="dcwrap" id="top">' + navigation + '</div><script type="text/template" id="alarm-popup-tmpl"></script>' }));
  await main.goto('https://www.dcinside.com/');
  await main.waitForSelector('[data-dcr-rail]');
  const popup = '<div class="pop_wrap type1 alarmPopup fixed"><div class="pop_content one_noticewrap">새 댓글</div></div>';
  await inject(main, popup.repeat(4));
  const boxes = main.locator('.dcr-notices .alarmPopup');
  await boxes.last().waitFor();
  const positions = await boxes.evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect()));
  assert.equal(positions.length, 4);
  assert.ok(positions.every((r, i) => !i || r.top >= positions[i - 1].bottom));
  await main.close();
}

async function checkRealtimeBest() {
  const page = await context.newPage();
  const home = 'https://www.dcinside.com/';
  const best = no => 'https://gall.dcinside.com/board/view/?id=dcbest&no=' + no;
  const item = no => '<a class="row" href="' + best(no) + '"><span class="tit"><span>글 ' + no + '</span></span></a>';
  const rows = start => '<div class="rtb-list"><div class="rtb-page" data-page="1" style="display:none">' +
    item(999) + '</div><div class="rtb-page" data-page="2">' + Array.from({ length:10 }, (_, i) =>
      item(start + i)).join('') + '</div></div>';
  const body = '<!doctype html><div class="dcwrap" id="top">' + navigation + '<main class="main_content">' +
    '<section class="rtb10" id="rtb10"><button class="c-tab on">실시간 베스트</button>' +
    '<b class="rtb-now">2</b><span class="rtb-total">5</span><div class="c-filter rtb-seg-new">' +
    '<input type="checkbox" value="life" checked><input type="checkbox" value="tech"></div>' + rows(1) + '</section>' +
    '<section class="rtb10 rtb10-more" id="rtb10-more">' + rows(11) + '</section></main></div>';
  await page.route(home, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  const requests = [];
  await page.route(home + 'main/realtime_best_page**', route => {
    const request = route.request(), params = new URL(request.url()).searchParams;
    const n = Number(params.get('page'));
    requests.push([n, params.get('_dcbest'), params.get('tf'), request.headers()['x-requested-with']]);
    return route.fulfill({ json:{ page:n, total_pages:5, cards:[{ no:'1', subject:'고정글' }],
      items:Array.from({ length:16 }, (_, i) => ({ no:String(n * 100 + i), subject:'새 글 ' + i,
        total_comment:i + 1, gall_name:'갤러리', conv_copy_date:'12:24' })) } });
  });
  await page.goto(home);
  await page.waitForSelector('[data-dcr-rail]');
  await page.locator('#rtb10-more .row:visible').first().click();
  await ready(page, 11);
  const entries = page.locator('.dcr-entries'), links = entries.locator('a');
  assert.equal(await page.textContent('.dcr-context b'), '실시간 베스트');
  assert.equal(await links.count(), 20);
  assert.equal(await links.first().getAttribute('href'), best(1));
  assert.equal(await page.inputValue('.dcr-pager input'), '2');
  await pane(page).locator('textarea').fill('실베 댓글 작성 중');
  await entries.evaluate(node => { node.scrollTop = node.scrollHeight; });
  await links.nth(35).waitFor();
  assert.equal(await links.count(), 36);
  assert.equal(await links.nth(20).getAttribute('href'), best(300));
  assert.equal(await links.nth(20).locator('small').textContent(), '갤러리 · 12:24');
  assert.equal(await links.nth(20).locator('strong').textContent(), '새 글 0 [1]');
  await pull(page, entries);
  await links.nth(51).waitFor();
  assert.equal(await links.first().getAttribute('href'), best(100));
  assert.equal(await page.inputValue('.dcr-pager input'), '1');
  await page.fill('.dcr-pager input', '5');
  await page.press('.dcr-pager input', 'Enter');
  await page.waitForSelector('.dcr-entries a[href$="no=500"]');
  assert.ok(await page.isDisabled('.dcr-page-next'));
  await page.click('.dcr-refresh');
  await page.waitForSelector('.dcr-refresh:enabled');
  assert.deepEqual(requests, [3, 1, 5, 5].map(n => [n, '10', 'tech', 'XMLHttpRequest']));
  assert.equal(await pane(page).locator('textarea').inputValue(), '실베 댓글 작성 중');
  assert.equal(await page.getAttribute('.dcr-back', 'href'), home);
  await links.nth(1).click();
  await ready(page, 500);
  assert.equal(page.url(), home);
  await page.click('.dcr-back');
  await page.locator('#rtb10 .row:visible').first().click();
  await ready(page, 1);
  assert.equal(await links.count(), 20);
  await page.close();
}

async function checkBoardRefresh() {
  const address = base + 'lists/?id=tech&exception_mode=recommend&search_head=10&page=2';
  const page = await open(address);
  const button = page.locator('.dcr-list-refresh');
  await button.waitFor();
  const query = page.locator('.dcr-search input');
  const rows = () => page.locator('tr[data-no]:visible').evaluateAll(items => items.map(n => n.dataset.no));
  assert.ok(await button.evaluate(b => b.nextElementSibling.matches('.dcr-search') &&
    b.getBoundingClientRect().right <= b.nextElementSibling.getBoundingClientRect().left));
  await page.click('[data-scope=interest]');
  await page.selectOption('[data-dcr-tools] select', 'views');
  await query.fill('키보드');
  await page.evaluate(() => {
    window.retained = ['[data-dcr-rail]', '.dcr-search input', '.gall_list tbody', '#survey',
      'tr[data-no="1"] .gall_writer'].map(s => document.querySelector(s));
  });
  const wait = Promise.withResolvers();
  let count = 0;
  const next = row(91, '공지사항', 1, 45, 0, '공지') + row(6, '키보드 새 글', 20, 320, 7, '정보')
    .replace('키보드 새 글', '키보드 새 글<script>throw Error("unexpected")</script><img src="https://example.org/p" onerror="throw Error()">')
    .replace('<tr ', '<tr onclick="throw Error()" ') +
    row(1, '키보드 가이드 수정', 10, 1600, 8, '정보') + row(7, '일반 글', 4, 82, 0);
  await page.route(address, async route => {
    count++;
    if (count === 1) await wait.promise;
    await route.fulfill({ contentType:'text/html; charset=utf-8', status:count === 2 ? 503 : 200,
      body:'<table class="gall_list"><tbody>' + (count === 3 ? '' : next) + '</tbody></table>' });
  });
  await button.click();
  await page.waitForSelector('.dcr-list-refresh:disabled');
  assert.equal(await button.getAttribute('aria-busy'), 'true');
  await button.evaluate(b => b.click());
  assert.deepEqual(await rows(), ['1', '4']);
  wait.resolve();
  await page.waitForSelector('.dcr-list-refresh:enabled');
  assert.equal(count, 1);
  assert.equal(page.url(), address);
  assert.equal(await page.evaluate(() => window.retained.every(n => n?.isConnected)), true);
  assert.equal(await query.inputValue(), '키보드');
  assert.equal(await page.inputValue('[data-dcr-tools] select'), 'views');
  assert.equal(await page.getAttribute('[data-scope=interest]', 'aria-pressed'), 'true');
  assert.deepEqual(await rows(), ['1', '6']);
  assert.equal(await page.locator('tr[data-no="1"] .reply_num').textContent(), '[8]');
  assert.equal(await page.locator('tr[data-no="6"] :is(script, img, [onerror]), tr[onclick]').count(), 0);
  assert.equal(await page.locator('tr[data-no="6"] [data-dcr-bookmark]').count(), 1);
  assert.equal(await page.locator('[data-dcr-picks] a[href*="no=6"]').count(), 1);
  for (let i = 0; i < 2; i++) {
    await button.click();
    await page.waitForSelector('.dcr-list-refresh:enabled');
    await page.getByText('목록을 갱신하지 못했습니다.', { exact:false }).waitFor();
    assert.deepEqual(await rows(), ['1', '6']);
  }
  await page.click('.dcr-reset');
  assert.deepEqual(await rows(), ['6', '1', '7']);
  await page.click('tr[data-no="6"] .gall_tit a:first-child');
  await ready(page, 6);
  assert.equal(await button.isVisible(), false);
  assert.equal(await page.locator('.dcr-entries a').count(), 3);
  assert.equal(await page.locator('.dcr-entries a[aria-current] .dcr-author').textContent(), '글쓴이6');
  await page.close();
}

async function checkPagination() {
  const page = await context.newPage();
  const filters = '&exception_mode=recommend&search_head=10';
  const address = base + 'lists/?id=tech' + filters + '&s_keyword=test';
  const requests = [];
  let failOnce = true;
  await page.route(base + 'lists/**', async route => {
    const url = new URL(route.request().url());
    const n = Number(url.searchParams.get('page') || 1);
    requests.push(url.href);
    if (n === 3 && failOnce) {
      failOnce = false;
      return route.fulfill({ status:503, body:'' });
    }
    // Each page starts with the final row of the preceding page.
    const first = (n - 1) * 49 + 1;
    const rows = Array.from({ length:n === 5 ? 4 : 50 }, (_, i) =>
      row(first + i, '게시글 ' + (first + i), 4, 123, 1, '정보')).join('');
    const paging = '<div class="bottom_paging_box"><em>' + n + '</em><a href="' +
      address + '">1</a><a class="page_end" href="' + address + '&page=5">끝</a></div>';
    return route.fulfill({ contentType:'text/html; charset=utf-8', body:
      '<!doctype html><div class="dcwrap" id="top">' + navigation + '<main id="container" class="listwrap">' +
      '<section class="left_content"><div class="gall_listwrap"><table class="gall_list"><tbody>' + rows +
      '</tbody></table></div>' + paging + '</section></main></div>' });
  });
  await page.goto(address);
  await page.waitForSelector('[data-dcr-tools]');
  await page.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(page, 1);
  const entries = page.locator('.dcr-entries');
  const links = entries.locator('a');
  const input = page.getByRole('textbox', { name:'페이지 번호' });
  const bottom = () => entries.evaluate(node => { node.scrollTop = node.scrollHeight; });
  const hasCount = n => page.waitForFunction(n => document.querySelectorAll('.dcr-entries a').length === n, n);
  const atPage = n => page.waitForFunction(n => document.querySelector('.dcr-pager[aria-busy=false] input')?.value === String(n), n);
  await pane(page).locator('textarea').fill('목록 이동 중 작성한 댓글');
  await page.evaluate(() => {
    window.firstRow = document.querySelector('.dcr-entries a');
    window.articleFrame = document.querySelector('.dcr-pane-body iframe');
  });
  await atPage(1);
  assert.ok(await page.isDisabled('.dcr-page-prev'));
  await bottom();
  await hasCount(99);
  assert.ok(await page.evaluate(() => window.firstRow === document.querySelector('.dcr-entries a')));
  assert.equal(await links.nth(50).getAttribute('href'), link(51) + filters + '&page=2');
  await bottom();
  await page.getByRole('button', { name:'다시 시도', exact:true }).waitFor();
  assert.equal(await links.count(), 99);
  await page.click('.dcr-load-more');
  await hasCount(148);
  await page.click('.dcr-page-next');
  await atPage(3);
  assert.deepEqual(requests, [address, address + '&page=2', address + '&page=3', address + '&page=3']);
  await input.fill('6');
  await input.press('Enter');
  assert.equal(await input.evaluate(node => node.validity.valid), false);
  await input.fill('5');
  await input.press('Enter');
  await atPage(5);
  assert.ok(await page.isDisabled('.dcr-page-next'));
  assert.ok(await page.isHidden('.dcr-load-more'));
  assert.equal(await links.count(), 5);
  await page.click('.dcr-page-prev');
  await atPage(4);
  await bottom();
  await hasCount(54); // 50 + 3 new rows and the original open post outside the list.
  await bottom();
  await atPage(5);
  await page.click('.dcr-refresh');
  await page.waitForSelector('.dcr-refresh:enabled');
  assert.deepEqual(requests.slice(4), [5, 4, 5, 5].map(n => address + '&page=' + n));
  assert.equal(await pane(page).locator('textarea').inputValue(), '목록 이동 중 작성한 댓글');
  assert.ok(await page.evaluate(() => window.articleFrame === document.querySelector('.dcr-pane-body iframe')));
  await links.nth(50).click();
  await ready(page, 198);
  assert.equal(page.url(), link(198) + filters + '&page=5');
  await page.goBack({ waitUntil:'commit' });
  await ready(page, 1);
  await page.close();
}

// A cancelled or interrupted navigation can finish parsing without a body.
// Restore it after load to catch both a null observer target and a silent
// early return that never initializes the reader or the comment controls.
async function checkLateBody() {
  const page = await context.newPage();
  const url = link(1);
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8',
    body:'<!doctype html><body><div class="dcwrap" id="top">' + navigation +
      article.replace('가이드 본문', '본문 1') + '<div class="comment_wrap" data-post="1">댓글 1</div></div>' +
      '<script>const detached = document.body; detached.remove();' +
      'window.restoreBody = () => document.documentElement.append(detached);</script></body>' }));
  async function restore(frame) {
    await frame.waitForLoadState('load');
    await frame.waitForFunction(() => document.documentElement.hasAttribute('data-dcr-theme'), null, { polling:20 });
    assert.equal(await frame.evaluate(() => document.body === null), true);
    await frame.evaluate(() => window.restoreBody());
    for (const selector of ['[data-dcr-bookmark=article]', '[data-dc-voice-button]']) {
      await frame.locator(selector).waitFor({ state:'attached' });
      assert.equal(await frame.locator(selector).count(), 1);
    }
    assert.equal(await frame.inputValue('#memo_123'), '작성 중');
  }
  await page.goto(url);
  await restore(page.mainFrame());
  await page.waitForSelector('[data-dcr-rail]');
  await page.goto(base + 'lists/?id=tech');
  await page.waitForSelector('[data-dcr-tools]');
  const frame = page.waitForEvent('framenavigated', f => f.parentFrame() === page.mainFrame() && f.url() === url);
  await page.click('tr[data-no="1"] .gall_tit a:first-child');
  await restore(await frame);
  await ready(page, 1);
  await page.close();
}

async function checkDirectoryPaint() {
  const page = await context.newPage();
  const geometry = new Map();
  for (const host of ['gall', 'www', 'game']) {
    const url = 'https://' + host + '.dcinside.com/';
    const main = host === 'www';
    const wait = Promise.withResolvers();
    const script = url + 'sidebar.js';
    const content = '<section class="left_content">목록</section><section class="right_content">로그인</section>';
    await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8',
      body:'<!doctype html><style>.left_content{width:728px;float:left}.right_content{width:' +
        (main ? '250' : '300') + 'px;float:right}</style><div class="dcwrap" id="top">' + navigation + '<main id="container">' +
        (main ? '<div class="main_content">' + content + '</div>' : '<article class="clear">' + content + '</article>') +
        '<script src="' + script + '"></script></main></div><div id="alarm-popup-tmpl"></div>' }));
    await page.route(script, async route => {
      await wait.promise;
      await route.abort('blockedbyclient');
    });
    try {
      await page.goto(url, { waitUntil:'commit' });
      await page.waitForFunction(() => document.querySelector('#dcr-rail') &&
        document.querySelector('.left_content') && getComputedStyle(document.body).opacity === '1');
      assert.deepEqual(await page.evaluate(() => [
        document.readyState, !!document.querySelector('#top > .dcheader, [data-dcr-boot], link[rel=expect]'),
        document.querySelector('.dcr-categories a[aria-current]')?.href,
      ]), ['loading', false, url]);
      for (const width of [1920, 1290]) {
        await page.setViewportSize({ width, height:900 });
        const positions = await page.evaluate(() =>
          ['.gnb_list', '.dcr-categories', '.left_content', '.right_content'].map(selector => {
            const { x, y, width } = document.querySelector(selector).getBoundingClientRect();
            return [x, y, width];
          }));
        assert.equal(positions[2][0], positions[1][0]);
        assert.equal(positions[2][1], positions[3][1]);
        assert.ok(positions[2][0] + positions[2][2] < positions[3][0]);
        if (!geometry.has(width)) geometry.set(width, positions);
        assert.deepEqual(positions, geometry.get(width));
      }
    } finally { wait.resolve(); }
    await page.waitForLoadState('load');
    assert.equal(await page.locator('#dcr-rail').count(), 1);
    assert.equal(await page.locator('.dcr-categories').count(), 1);
    await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div class="alarmPopup fixed">댓글</div>'));
    await page.waitForSelector('.dcr-notices .alarmPopup');
  }
  await page.close();
}

// The ranking request and the site's synchronous column measurements
// start together. Hold the former independently of the parser and check
// actual clicks in both phases, without a wall-clock performance limit.
async function checkDirectoryControls() {
  const page = await context.newPage();
  const url = 'https://gall.dcinside.com/';
  const parser = Promise.withResolvers(), ranking = Promise.withResolvers();
  const rows = [1, 2, 3].map(n => '<li' + (n === 1 ? '' : ' style="display:none"') +
    '><a href="' + link(n) + '">글 ' + n + '</a></li>').join('');
  const body = `<!doctype html><div class="dcwrap" id="top">${navigation}<main id="container">
    <article class="clear"><section class="left_content">
      <div class="pageing_box"><b id="recomNum">1</b>/<span id="recomTotal">3</span>
        <button id="recom_prev">이전</button><button id="recom_next"><em>다음</em></button></div>
      <ul class="recomImg">${rows}</ul><ul class="recomTxt">${rows}</ul>
      <div class="cate_box" id="other">인기 갤러리</div><div id="ranking"></div>
    </section></article>
    <script src="/sidebar.js"></script>
    <article class="category_listwrap"><section class="cate_gall_box"><div class="cate_wrap" id="categ_listwrap">
      <div class="cate_bind"><div class="cate_box block_line" id="underList">
        <div class="section_cate"><div class="cate p_1">첫 페이지</div>
          <div class="cate p_2" style="display:none"><a href="#gallery">두 번째 갤러리</a></div>
          <div class="under_paging"><button id="changePage">다음</button></div>
        </div>
      </div></div><div class="cate_box"><div class="section_cate"><div class="cate">기타</div></div></div>
    </div></section></article></main></div>
    <script>
      document.addEventListener('DOMContentLoaded', () => {
        const script = document.createElement('script');
        script.src = '/slow-ranking.js';
        document.head.append(script);
        const columns = document.querySelectorAll('.category_listwrap .cate_box .cate');
        document.body.dataset.measured = columns.length;
        document.getElementById('recom_next').onclick = () => document.getElementById('recomNum').textContent = '원본';
        document.getElementById('changePage').onclick = () => {
          document.querySelector('.p_1').style.display = 'none';
          document.querySelector('.p_2').style.display = '';
        };
      });
    </script>`;
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.route(url + 'sidebar.js', async route => { await parser.promise; await route.abort('blockedbyclient'); });
  await page.route(url + 'slow-ranking.js', async route => {
    await ranking.promise;
    await route.fulfill({ contentType:'text/javascript', body:'document.getElementById("ranking").textContent = "순위";' });
  });
  try {
    await page.goto(url, { waitUntil:'commit' });
    await page.waitForSelector('.dcr-categories');
    await page.click('#recom_prev');
    assert.equal(await page.textContent('#recomNum'), '3');
    await page.click('#recom_next em');
    assert.deepEqual(await page.locator('.recomImg li:visible, .recomTxt li:visible').allTextContents(), ['글 1', '글 1']);
    parser.resolve();
    await page.waitForLoadState('domcontentloaded');
    assert.equal(await page.getAttribute('body', 'data-measured'), '0');
    assert.equal(await page.getAttribute('#other', 'class'), 'cate_box');
    await page.click('.recomImg li:first-child a');
    await ready(page, 1);
    await page.click('.dcr-back');
    await page.click('#recom_next');
    assert.equal(await page.textContent('#recomNum'), '원본');
    await page.click('#changePage');
    await page.click('.p_2 a');
    assert.equal(page.url(), url + '#gallery');
    assert.equal(await page.textContent('#ranking'), '');
  } finally { parser.resolve(); ranking.resolve(); }
  await page.waitForLoadState('load');
  assert.equal(await page.textContent('#ranking'), '순위');
  return page;
}

async function checkDirectorySizing() {
  const page = await context.newPage();
  const column = '<div class="cate"><ul><li><a href="#open">첫 갤러리</a></li></ul></div>';
  const directory = type => '<article class="category_listwrap"><section class="' + type +
    '"><div class="cate_wrap" id="categ_listwrap"><div class="cate_box"><div class="section_cate">' +
    column + column + '</div></div></div></section></article>';
  for (const minor of [false, true]) {
    const url = minor ? 'https://gall.dcinside.com/m' : 'https://enter.dcinside.com/';
    // The category home repeats the directory ID. /m uses a different
    // selector to measure every column on ready and again on resize.
    const body = '<!doctype html><div class="dcwrap" id="top">' + navigation + '<main id="container"><script src="/sidebar.js"></script>' +
      (minor ? '' : directory('cate_gall_box')) + directory('cate_mgall_box') + '</main></div>' +
      '<script>document.addEventListener("DOMContentLoaded", () => document.body.dataset.measured = ' +
      'document.querySelectorAll("' + (minor ? '.cate ul' : '.cate_box .cate') + '").length)</script>';
    await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
    const parser = Promise.withResolvers();
    await page.route(new URL('/sidebar.js', url).href, async route => {
      await parser.promise;
      await route.fulfill({ contentType:'text/javascript', body:'' });
    });
    try {
      await page.goto(url, { waitUntil:'commit' });
      await page.waitForSelector('[data-dcr-rail]');
    } finally { parser.resolve(); }
    await page.waitForLoadState('domcontentloaded');
    assert.equal(await page.getAttribute('body', 'data-measured'), '0');
    assert.equal(await page.locator(minor ? '.dcr-directory-column' : '.dcr-directory-row').count(), 2);
    await page.locator('.cate_mgall_box a').last().click();
    assert.equal(page.url(), url + '#open');
  }
  return page;
}

async function checkCategories() {
  const page = await context.newPage();
  const item = (n, image, hidden) => '<li' + (hidden ? ' style="display:none"' : '') + '><a href="' + link(n) + '">' +
    (image ? '<strong class="tit">사진 ' + n + '</strong><div class="info"><span>갤러리</span><span>16:00</span></div>' :
      '<strong>[갤] </strong>글 ' + n) + '</a></li>';
  const portal = '<!doctype html>' + night + '<div class="dcwrap" id="top">' + navigation +
    '<main id="container"><article class="clear"><section class="left_content">' +
    '<strong id="recomNum">1</strong>/<span id="recomTotal">2</span>' +
    '<ul class="recomImg">' + item(1, true) + item(3, true, true) + '</ul>' +
    '<ul class="recomTxt">' + item(2, false) + item(4, false, true) + '</ul>' +
    '</section></article></main></div>';
  for (const [origin, name] of homePages) {
    if (origin === 'https://www.dcinside.com') continue;
    const url = origin + '/';
    await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body:portal }));
    await page.goto(url);
    await page.waitForSelector('[data-dcr-rail]');
    assert.equal(await page.textContent('.dcr-categories a[aria-current]'), name);
    assert.deepEqual(await page.locator('.dcr-categories a').evaluateAll(links => links.map(a => a.origin)), [...homePages.keys()]);
    assert.equal(await page.getAttribute('link', 'media'), 'not all');
    if (!['전체 갤러리', '게임', '연예/방송'].includes(name)) continue;
    await page.locator('.recomImg a').first().click();
    await ready(page, 1);
    assert.equal(page.url(), origin === 'https://gall.dcinside.com' ? link(1) : url);
    assert.equal(await page.textContent('.dcr-context b'), name + ' 개념글');
    const titles = page.locator('.dcr-entries strong');
    assert.deepEqual(await titles.allTextContents(), ['사진 1', '글 2']);
    assert.deepEqual(await page.locator('.dcr-entries small').allTextContents(), ['갤러리 · 16:00', '갤']);
    if (name === '게임') {
      await page.click('.dcr-page-next');
      await page.locator('.dcr-page-next:disabled').waitFor();
      await pull(page, page.locator('.dcr-entries'));
    } else await page.click('.dcr-load-more');
    await titles.nth(3).waitFor();
    assert.deepEqual(await titles.allTextContents(), ['사진 1', '글 2', '사진 3', '글 4']);
    await titles.nth(3).click();
    await ready(page, 4);
    await page.click('.dcr-back');
    await page.waitForSelector('.dcr-categories');
  }
  await page.close();
}

async function checkListRefresh() {
  const filters = '&exception_mode=recommend&search_head=10&page=2';
  const address = base + 'lists/?id=tech' + filters;
  const page = await open(address);
  await page.click('[data-scope=interest]');
  await page.fill('.dcr-search input', '키보드');
  await page.selectOption('[data-dcr-tools] select', 'views');
  await page.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(page, 1);
  const refresh = page.getByRole('button', { name:'목록 새로고침' });
  const entries = page.locator('.dcr-entries');
  const draft = pane(page).locator('textarea');
  await draft.fill('그대로 남아야 하는 댓글');
  const before = await page.evaluate(() => {
    window.frameBefore = document.querySelector('.dcr-pane-body iframe');
    window.indexBefore = document.querySelector('.dcr-entries');
    return [location.href, history.length, document.title];
  });
  const requests = [];
  let reply;
  await page.route(address, route => {
    requests.push([route.request().resourceType(), route.request().method()]);
    return new Promise(resolve => { reply = resolve; }).then(data => route.fulfill(data));
  });
  async function startRefresh() {
    const request = page.waitForRequest(address);
    await refresh.click();
    await request;
    assert.ok(await refresh.isDisabled());
  }
  async function finishRefresh(rows, status = 200) {
    reply({ status, contentType:'text/html; charset=utf-8',
      body:'<table class="gall_list"><tbody>' + rows + '</tbody></table>' });
    await page.waitForSelector('.dcr-refresh:enabled');
  }
  await startRefresh();
  const longName = '아주긴닉네임'.repeat(6);
  await finishRefresh(
    row(1, '키보드 제목 수정', 5, 970, 12, '정보', '<span class="nickname"><em>새 이름</em></span>') +
    row(7, '키보드 새 글', 0, 2030, 1, '일반', `<span class="nickname"><em>${longName}</em></span>`).replaceAll(base, '/mgallery/board/') +
    row(8, '스포 키보드', 15, 5500, 20) + row(9, '다른 글', 5, 6000, 1) +
    row(10, '키보드 숨김', 1, 55, 4).replace('<tr ', '<tr hidden ')
  );
  assert.deepEqual(requests, [['fetch', 'GET']]);
  assert.deepEqual(await page.evaluate(() => [location.href, history.length, document.title]), before);
  assert.ok(await page.evaluate(() => window.frameBefore === document.querySelector('.dcr-pane-body iframe') &&
    window.indexBefore === document.querySelector('.dcr-entries')));
  assert.equal(await draft.inputValue(), '그대로 남아야 하는 댓글');
  assert.deepEqual(await entries.locator('strong').allTextContents(), ['키보드 새 글 [1]', '키보드 제목 수정 [12]']);
  assert.deepEqual(await entries.locator('.dcr-author').allTextContents(), [longName, '새 이름']);
  assert.equal(await entries.locator('.dcr-author').first().getAttribute('title'), longName);
  assert.ok(await entries.locator('small').first().evaluate(el => el.scrollWidth <= el.clientWidth));
  assert.equal(await entries.locator('a[aria-current]').getAttribute('href'), link(1) + filters);
  assert.equal(await page.innerText('.dcr-position'), '2 / 2');
  const previous = await entries.innerHTML();
  await startRefresh();
  await finishRefresh('', 503);
  assert.equal(await entries.innerHTML(), previous);
  await startRefresh();
  await finishRefresh('<tr><td>잘못된 응답</td></tr>');
  assert.equal(await entries.innerHTML(), previous);
  assert.equal(await draft.inputValue(), '그대로 남아야 하는 댓글');

  // While loading a new list, the reader can still switch posts.
  await startRefresh();
  await page.click('.dcr-prev');
  await ready(page, 7);
  await draft.fill('새 댓글');
  await finishRefresh(row(11, '키보드 다음 글', 8, 92, 0, '일반', ''));
  assert.equal(await draft.inputValue(), '새 댓글');
  assert.equal(await entries.locator('small').first().textContent(), '일반 · 20:53');
  assert.equal(await entries.locator('[aria-current] .dcr-author').textContent(), longName);
  assert.match(await entries.locator('[aria-current]').innerText(), /키보드 새 글.*\n목록 밖/);
  await page.goBack({waitUntil:'commit'});
  await ready(page, 1);
  await page.click('.dcr-prev');
  await ready(page, 11);
  // Keep the same row at the same screen position as new rows arrive above it.
  const longList = Array.from({ length:24 }, (_, i) => row(i + 11, '키보드 ' + i, 1, 90 - i, 1)).join('');
  await startRefresh();
  await finishRefresh(longList);
  const anchor = entries.locator('a').nth(6);
  await anchor.evaluate(link => { link.parentElement.scrollTop = link.offsetTop + 5; });
  const anchorY = (await anchor.boundingBox()).y;
  await startRefresh();
  await finishRefresh(row(35, '키보드 최신 글', 1, 100, 1) + longList);
  // Fractional line heights are rounded when assigning scrollTop.
  assert.ok(Math.abs((await entries.locator('a').nth(7).boundingBox()).y - anchorY) <= 1);
  assert.equal(await entries.locator('a').nth(7).getAttribute('href'), link(17) + filters);
  await ready(page, 11);
  await page.close();
}
async function checkGalleryLayers(panel) {
  const page = await context.newPage();
  const url = base + 'lists/?id=layers';
  const body = `<!doctype html><style>
    .pop_wrap { position:absolute; border:1px solid; background:white }
    .pop_info, .minor_ranking_box { background:#f3f3f3 }
    .favorite_list { width:418px } .empty_box { height:190px }
    .pop_hot_mgall { width:950px }
    </style><div class="dcwrap" id="top">${navigation.replace('<div class="visit_bookmark"></div>', `
      <div class="visit_bookmark"><div class="newvisit_history">
        <div id="my_favorite" class="pop_wrap" style="right:-1px;top:79px;display:none">
          <div class="pop_content favorite_list"><div class="pop_info"><p>즐겨찾기 안내</p></div>
            <div class="empty_box">등록된 갤러리가 없습니다.</div>
            <button class="btn_apply" onclick="this.closest('.pop_wrap').style.display='none'">저장</button>
          </div>
        </div>
      </div></div>`)}
      <main id="container" class="listwrap"><section class="left_content">
        <div class="page_head"><div class="fl"><h2>갤러리</h2><button class="favorite">별</button></div>
          <div class="fr gall_issuebox"><button class="relate" onclick="document.getElementById('relation_popup').style.display='block'">연관 갤러리</button></div>
        </div>
        <div class="issue_wrap"><div class="issuebox">
          <div id="relation_popup" class="pop_wrap" style="display:none"><div class="relation_wrap" style="width:419px">
            <div class="inner"><div class="pop_info"><p>추천 갤러리</p></div>
            <button onclick="this.closest('.pop_wrap').style.display='none'">닫기</button></div>
          </div></div>
          <div class="issue_contentbox"><div class="minor_intro_box">
            <div class="mintro_imgbox in_img"><span class="cover"></span></div><div class="mintro_txt">소개</div>
          </div><div class="minor_ranking_box">순위
            <div id="hot_rank_pop2" class="pop_wrap" style="right:0"><div class="pop_hot_mgall">전체 순위</div></div>
          </div></div>
        </div></div>
        <button id="edit" onclick="document.getElementById('my_favorite').style.display='block'">즐겨찾기</button>
      </section></main></div>`;
  await page.route(url, route => route.fulfill({ contentType:'text/html; charset=utf-8', body }));
  await page.goto(url);
  await page.waitForSelector('.dcr-about');
  const inside = async selector => {
    const { x, y, width, height } = await page.locator(selector).boundingBox();
    assert.ok(x >= 0 && y >= 0 && x + width <= page.viewportSize().width && y + height <= page.viewportSize().height, selector);
  };
  const surface = selector => page.locator(selector).evaluate(node => getComputedStyle(node).backgroundColor);
  for (const [width, theme, color] of [[1440, 'light', 'rgb(246, 247, 248)'], [960, 'dark', 'rgb(20, 21, 24)']]) {
    await page.setViewportSize({ width, height:520 });
    await panel.click('input[value=' + theme + ']');
    await page.waitForSelector('html[data-dcr-theme=' + theme + ']');
    await page.click('#edit');
    await inside('#my_favorite');
    assert.equal(await surface('#my_favorite .pop_info'), color);
    await page.click('#my_favorite .btn_apply');
    assert.equal(await page.isVisible('#my_favorite'), false);
    for (const expanded of [false, true]) {
      assert.equal(await page.isVisible('.issue_wrap'), expanded);
      const title = await page.locator('h2').boundingBox();
      const star = await page.locator('.favorite').boundingBox();
      assert.ok(star.y < title.y + title.height);
      await page.click('button.relate');
      await inside('#relation_popup');
      assert.equal(await surface('#relation_popup .pop_info'), color);
      await page.click('#relation_popup button');
      if (expanded) {
        assert.equal(await surface('.minor_ranking_box'), color);
        await inside('#hot_rank_pop2');
      }
      await page.click('.dcr-about');
    }
  }
  await panel.click('input[value=light]');
  await page.close();
}

async function checkArticleActions(panel) {
  const page = await context.newPage();
  const edit = base + 'modify/?id=tech&no=1';
  const buttons = `<div class="view_bottom_btnbox clear"><div class="fl"><button>전체글</button></div>
    <div class="fr"><button class="btn_grey modify" onclick="location.href='${edit}'">수정</button>
    <button class="btn_grey cancle">삭제</button><button class="btn_blue write">글쓰기</button></div></div>`;
  const lower = '<article><div id="bottom_listwrap"><div class="gall_listwrap"><table class="gall_list"><tbody>' +
    row(1, '키보드 가이드', 9, 1030, 4) + row(4, '키보드 질문', 1, 301, 2) + '</tbody></table></div></div></article>';
  await page.route(base + 'view/**', route => route.fulfill({ contentType:'text/html; charset=utf-8',
    body:'<!doctype html><div class="dcwrap view_wrap" id="top">' + navigation + '<main id="container"><section><article>' +
      article.replace('가이드 본문','본문 1') + '<div class="comment_wrap" data-post="1">댓글 1</div>' +
      buttons + '</article>' + lower + '</section></main></div>' }));
  await page.route(base + 'modify/**', route => route.fulfill({ contentType:'text/html', body:'<p>mock editor</p>' }));
  await panel.selectOption('#pageScale', '90');
  await page.goto(base + 'lists/?id=tech');
  await page.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(page, 1);
  const check = async root => {
    assert.equal(await root.locator('.view_bottom_btnbox .fr button:visible').count(), 3);
    assert.ok(await root.locator('#bottom_listwrap').isHidden());
    assert.ok(await page.locator('.dcr-entries').isVisible());
  };
  await check(pane(page));
  assert.equal(await pane(page).locator('html').evaluate(el => getComputedStyle(el).zoom), '1');
  await page.reload();
  await page.waitForSelector('[data-dcr-split] .dcr-entries');
  await check(page);
  await page.goto(base + 'lists/?id=tech');
  await page.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(page, 1);
  // The child frame reports unscaled CSS pixels. Hit the visible center in
  // the parent viewport, checking that zoom hasn't shifted the click target.
  const frame = await page.locator('.dcr-pane-body > iframe').boundingBox();
  const point = await pane(page).locator('.view_bottom_btnbox .modify').evaluate(button => {
    const r = button.getBoundingClientRect();
    return [(r.x + r.width / 2) / innerWidth, (r.y + r.height / 2) / innerHeight];
  });
  await page.mouse.click(frame.x + frame.width * point[0], frame.y + frame.height * point[1]);
  await page.waitForURL(edit);
  assert.equal(await page.textContent('p'), 'mock editor');
  await page.close();
  await panel.selectOption('#pageScale', '0');
}

async function checkPagedFilters() {
  const url = base + 'lists/?id=tech';
  const page = await open(url);
  const pressed = scope => page.waitForSelector('[data-scope=' + scope + '][aria-pressed=true]');
  await page.click('[data-scope=info]');
  await page.goto(url + '&page=2');
  await pressed('info');
  assert.equal(await page.locator('tr[data-no]:visible').count(), 2);
  await page.click('[data-scope=interest]');
  await page.goto(url + '&page=3');
  await pressed('interest');
  assert.equal(await page.locator('tr[data-no]:visible').count(), 2);
  const other = await open(url + '&page=4');
  await other.waitForSelector('[data-scope=all][aria-pressed=true]');
  await other.close();
  await page.goto(base + 'lists/?id=other&page=2');
  await pressed('all');
  await page.goto(url);
  await pressed('interest');
  await page.click('.dcr-reset');
  await page.goto(url + '&page=2');
  await pressed('all');
  await page.close();
}

async function checkPageScale(panel) {
  const urls = ['https://enter.dcinside.com/', 'https://event.dcinside.com/', 'https://enter.dcinside.com/other'];
  const pages = await Promise.all(urls.map(open));
  const ids = await panel.evaluate(async urls => {
    const tabs = await chrome.tabs.query({});
    return urls.map(url => tabs.find(tab => tab.url === url).id);
  }, urls);
  const expectZoom = async (target, native = [0.8, 1, 0.8]) => {
    for (const [i, page] of pages.entries()) {
      const factor = target && i !== 2 ? target / native[i] : 1;
      // The settings popup and the other test tabs can leave this one in
      // the background, where requestAnimationFrame may be suspended.
      await page.waitForFunction(k => Math.abs(parseFloat(getComputedStyle(document.documentElement).zoom) - k) < .001,
        factor, { polling:75 });
    }
    const browser = await panel.evaluate(ids => Promise.all(ids.map(async id => [
      (await chrome.tabs.getZoomSettings(id)).scope, await chrome.tabs.getZoom(id),
    ])), ids);
    browser.forEach(([scope, factor], i) => {
      assert.equal(scope, 'per-origin');
      assert.ok(Math.abs(factor - native[i]) < .001);
    });
  };
  // Only one origin has a saved zoom in this disposable test profile.
  await panel.evaluate(id => chrome.tabs.setZoom(id, 0.8), ids[0]);
  assert.equal(await panel.inputValue('#pageScale'), '0');
  await panel.click('#enabled');
  await pages[0].waitForSelector('[data-dcr-theme]');
  await expectZoom(0);
  await panel.selectOption('#pageScale', '90');
  await expectZoom(.9);
  await pages[0].reload();
  await expectZoom(.9);
  await panel.selectOption('#pageScale', '0');
  await expectZoom(0);
  await panel.selectOption('#pageScale', '110');
  await expectZoom(1.1);
  await panel.click('#enabled');
  await expectZoom(0);
  await panel.evaluate(id => chrome.tabs.setZoom(id, 0), ids[0]);
  await panel.click('#enabled');
  await panel.selectOption('#pageScale', '0');
  await expectZoom(0, [1, 1, 1]);
  await panel.click('#enabled');
  await Promise.all(pages.map(page => page.close()));
}

try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const panelURL = 'chrome-extension://' + new URL(worker.url()).hostname + '/panel.html';
  let delay, release;
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.href === darkCss) return route.fulfill({ contentType: 'text/css',
      body: 'body {background:rgb(21,21,21)} .c-tab {color:white!important} .dclogo {filter:invert(1)}' });
    const id = url.searchParams.get('no');
    const home = url.hostname === 'www.dcinside.com';
    const inArticle = url.pathname.includes('view');
    const contents = home ? feed : url.hostname === 'search.dcinside.com' ? search : inArticle ?
      article.replace('가이드 본문', '본문 ' + id) + '<div class="comment_wrap" data-post="' + id + '">댓글 ' + id + '</div>' : board;
    const respond = () => route.fulfill({ contentType: 'text/html; charset=utf-8', body:
      '<!doctype html><html lang="ko" class="darkmode' + (home ? ' rtb-dark' : '') + '"><meta charset="utf-8"><title>테스트</title>' +
      '<style>body{background:white}table{width:840px}td{height:24px}.rtb-dark .c-tab{color:white!important}</style>' +
      (home || inArticle ? night : '') + '<div class="dcwrap" id="top">' + navigation + contents + '</div></html>' });
    if (delay && id === '4') {
      delay();
      return new Promise(resolve => { release = resolve; }).then(respond);
    }
    return respond();
  });
  const panel = await open(panelURL);
  await checkPageScale(panel);
  await panel.click('#enabled');
  await checkArticleActions(panel);
  await checkGalleryLayers(panel);
  await panel.click('#enabled');
  const list = await open(base + 'lists/?id=tech');
  const view = await open(link(1));
  const results = await open('https://search.dcinside.com/post/q/test');
  const home = await open('https://www.dcinside.com/');
  await view.waitForSelector('[data-dc-voice-button]');
  const initial = await list.evaluate(() => document.body.innerHTML);
  const rows = () => list.locator('tr[data-no]:visible').evaluateAll(nodes => nodes.map(n => Number(n.dataset.no)));
  const bg = () => list.evaluate(() => getComputedStyle(document.body).backgroundColor);
  assert.equal(await bg(), 'rgb(255, 255, 255)');
  assert.equal(await panel.isChecked('#enabled'), false);
  await checkFirstPaint(false);
  const nativeTheme = () => home.evaluate(() => [getComputedStyle(document.body).backgroundColor,
    document.documentElement.classList.contains('rtb-dark'), document.querySelector('link').getAttribute('media')]);
  assert.deepEqual(await nativeTheme(), ['rgb(21, 21, 21)', true, null]);
  await panel.click('#enabled');
  await list.waitForSelector('[data-dcr-tools]');
  await view.waitForSelector('[data-dcr-bookmark=article]');
  await results.waitForSelector('[data-dcr-tools=search]');
  await home.waitForSelector('[data-dcr-rail]');
  assert.deepEqual(await nativeTheme(), ['rgb(255, 255, 255)', false, 'not all']);
  assert.equal(await home.locator('.c-tab').evaluate(n => getComputedStyle(n).color), 'rgb(25, 28, 32)');
  // Native dark mode can also be toggled after launch. Preserve existing
  // media attributes and handle replacement links without changing cookies.
  await list.evaluate(href => {
    const css = document.createElement('link');
    css.id = 'css-darkmode';
    css.rel = 'stylesheet';
    css.media = 'screen';
    css.href = href;
    document.head.append(css);
    css.replaceWith(css.cloneNode(true));
  }, darkCss);
  await list.waitForFunction(() => document.querySelector('#css-darkmode').media === 'not all');
  assert.equal(await list.locator('[data-dcr-rail]').evaluate(el => getComputedStyle(el).position), 'fixed');
  assert.equal(await list.locator('[data-dcr-rail] .gnb_list a').count(), 4);
  assert.equal(await list.locator('.issue_wrap').isVisible(), false);
  await list.click('.dcr-about');
  assert.equal(await list.locator('.issue_wrap').isVisible(), true);
  await list.click('.dcr-about');
  assert.deepEqual(await rows(), [4, 3, 2, 1]);
  assert.equal(await list.locator('[data-dcr-picks] > a').count(), 3);
  assert.doesNotMatch(await list.innerText('[data-dcr-picks]'), /사이트에서 숨긴 글/);
  assert.equal(await list.locator('.dcr-topics a').count(), 4);
  await list.click('.dcr-pin');
  assert.deepEqual(await rows(), [91, 4, 3, 2, 1]);
  await list.click('.dcr-pin');
  await list.click('[data-scope=info]');
  assert.deepEqual(await rows(), [3, 1]);
  await list.click('[data-scope=interest]');
  assert.match(await list.innerText('.dcr-status'), /키워드/);
  await panel.fill('#interest', '키 보 드, ABC');
  await list.waitForSelector('tr[data-dcr-interest]');
  assert.deepEqual(await rows(), [4, 1]);
  await checkPagedFilters();
  await list.click('[data-scope=all]');
  await panel.fill('#exclude', '스포');
  await list.waitForSelector('.dcr-excluded');
  assert.deepEqual(await rows(), [4, 3, 1]);
  await list.click('.dcr-excluded');
  assert.deepEqual(await rows(), [4, 3, 2, 1]);
  await list.selectOption('[data-dcr-tools] select', 'votes');
  assert.deepEqual(await rows(), [3, 1, 2, 4]);
  await list.selectOption('[data-dcr-tools] select', 'views');
  assert.deepEqual(await rows(), [1, 4, 3, 2]);
  await list.selectOption('[data-dcr-tools] select', 'replies');
  assert.deepEqual(await rows(), [2, 1, 4, 3]);
  assert.equal(await list.locator('tr:nth-child(2)').getAttribute('id'), 'survey');
  await list.fill('.dcr-search input', '가이드');
  assert.deepEqual(await rows(), [1]);
  assert.equal(new URL(await list.getAttribute('.dcr-status a', 'href')).searchParams.get('s_keyword'), '가이드');
  await results.fill('.dcr-search input', '설치');
  assert.equal(await results.locator('.sch_result_list > li:visible').count(), 1);
  await list.click('tr[data-no="1"] [data-dcr-bookmark]');
  await view.waitForSelector('[data-dcr-bookmark][aria-pressed=true]');
  await results.waitForSelector('[data-dcr-bookmark][aria-pressed=true]');
  await panel.click('#savedTab');
  await panel.waitForSelector('#saved a');
  assert.equal(await panel.getAttribute('#saved a', 'href'), link(1));
  await panel.fill('#find', '없는글');
  assert.equal(await panel.isVisible('#empty'), true);
  await panel.fill('#find', 'tech');
  await panel.click('#saved button');
  await view.waitForSelector('[data-dcr-bookmark][aria-pressed=false]');
  await view.click('[data-dcr-bookmark]');
  await panel.waitForSelector('#saved a');
  await panel.click('#settingsTab');
  await panel.click('input[value=dark]');
  await list.waitForSelector('html[data-dcr-theme=dark]');
  await checkFirstPaint(true);
  await view.waitForSelector('html[data-dcr-theme=dark]');
  assert.equal(await bg(), 'rgb(25, 26, 29)');
  await panel.click('input[value=auto]');
  await list.emulateMedia({ colorScheme: 'light' });
  await list.waitForSelector('html[data-dcr-theme=light]');
  await list.emulateMedia({ colorScheme: 'dark' });
  await list.waitForSelector('html[data-dcr-theme=dark]');
  await panel.click('input[value=large]');
  await panel.check('input[name=compact]');
  await list.waitForSelector('html[data-dcr-size=large][data-dcr-compact]');
  assert.equal(await view.locator('.write_div p').evaluate(p => getComputedStyle(p).fontSize), '18px');
  await panel.click('#enabled');
  await list.waitForSelector('[data-dcr-tools]', { state: 'detached' });
  await home.waitForSelector('[data-dcr-rail]', { state: 'detached' });
  assert.deepEqual(await nativeTheme(), ['rgb(21, 21, 21)', true, null]);
  assert.equal(await list.getAttribute('#css-darkmode', 'media'), 'screen');
  await list.evaluate(() => document.querySelector('#css-darkmode').remove());
  assert.equal(await bg(), 'rgb(255, 255, 255)');
  assert.equal(await list.evaluate(() => document.body.innerHTML), initial, 'restore the original table and surrounding DOM');
  assert.equal(await view.locator('[data-dc-voice-button]').count(), 1);
  assert.equal(await view.inputValue('textarea'), '작성 중');
  await panel.reload();
  await panel.waitForFunction(() => document.getElementById('count').textContent === '1');
  assert.equal(await panel.inputValue('#interest'), '키 보 드, ABC');
  await panel.click('#enabled');
  await list.waitForSelector('tr[data-no="1"] [aria-pressed=true]');
  await list.evaluate(html => document.querySelector('tbody').insertAdjacentHTML('afterbegin', html), row(6, '최신 정보', 14, 5, 3));
  await list.waitForSelector('tr[data-no="6"] [data-dcr-bookmark]');
  assert.equal(await list.locator('tr[data-no="1"] [data-dcr-bookmark]').count(), 1);
  await list.evaluate(html => { document.querySelector('tbody').outerHTML = '<tbody>' + html + '</tbody>'; }, row(7, '새 공지', 100, 33, 2, '공지'));
  await list.waitForSelector('tr[data-no="7"] [data-dcr-bookmark]');
  assert.equal(await list.locator('[data-dcr-tools]').count(), 1);
  assert.deepEqual(await rows(), [7], 'notice-only pages must remain visible');

  // The original document, table, navigation and index must survive all
  // selections, including Back, Forward and a deliberately delayed response.
  await list.reload();
  await list.click('[data-scope=interest]');
  await list.selectOption('[data-dcr-tools] select', 'views');
  assert.deepEqual(await rows(), [1, 4]);
  const navigations = [];
  list.on('request', request => {
    if (request.isNavigationRequest() && request.frame() === list.mainFrame()) navigations.push(request.url());
  });
  await list.evaluate(() => {
    window.oldTable = document.querySelector('tbody');
    window.oldRail = document.querySelector('[data-dcr-rail]');
  });
  await list.click('tr[data-no="1"] .gall_tit a:first-child');
  await list.waitForSelector('[data-dcr-index] [aria-current=page]');
  await ready(list, 1);
  await list.evaluate(() => { window.oldEntries = document.querySelector('.dcr-entries'); });
  assert.equal(list.url(), link(1));
  assert.deepEqual(await list.locator('.dcr-entries a').evaluateAll(items => items.map(a => a.href)), [link(1), link(4)]);
  assert.equal(await list.getAttribute('.dcr-entries [aria-current]', 'href'), link(1));
  assert.deepEqual(await list.locator('.dcr-entries small').allTextContents(), ['정보 · 글쓴이1 · 20:53', '질문 · ㅇㅇ · 20:53']);
  await pane(list).locator('textarea').fill('쓰던 댓글');
  assert.equal(await list.locator('.dcr-context').count(), 1);
  assert.match(await list.innerText('.dcr-context b'), /관심글/);
  await list.click('.dcr-rail-toggle');
  assert.equal(await list.isVisible('[data-dcr-rail]'), false);
  assert.equal(await list.isVisible('[data-dcr-index]'), true);
  await list.click('.dcr-focus');
  assert.equal(await list.isVisible('[data-dcr-index]'), false);
  assert.ok(await list.isVisible('.dcr-pane-bar .dcr-context'));
  assert.equal(await list.locator('.dcr-context').count(), 1);
  await list.click('.dcr-focus');
  assert.ok(await list.isVisible('[data-dcr-index] .dcr-context'));
  await list.click('.dcr-rail-toggle');
  assert.ok(await list.isVisible('[data-dcr-rail]'));
  assert.equal(await pane(list).locator('textarea').inputValue(), '쓰던 댓글');
  assert.equal(await pane(list).locator('[data-dc-voice-button]').count(), 1);
  await panel.click('input[value=dark]');
  await pane(list).locator('html[data-dcr-theme=dark]').waitFor();
  await panel.click('input[value=light]');
  await pane(list).locator('html[data-dcr-theme=light]').waitFor();
  assert.equal(await pane(list).locator('link').getAttribute('media'), 'not all');
  assert.equal(await pane(list).locator('textarea').inputValue(), '쓰던 댓글');
  await pane(list).locator('[data-dcr-bookmark=article]').click();
  await list.waitForSelector('tr[data-no="1"] [aria-pressed=false]', { state: 'attached' });
  await pane(list).locator('[data-dcr-bookmark=article][aria-pressed=false]').click();
  await list.waitForSelector('tr[data-no="1"] [aria-pressed=true]', { state: 'attached' });
  await list.locator('.dcr-entries a').nth(1).click();
  await ready(list, 4);
  assert.ok(await list.locator('.dcr-next').isDisabled());
  await list.click('.dcr-prev');
  await ready(list, 1);
  assert.ok(await list.locator('.dcr-prev').isDisabled());
  await list.click('.dcr-next');
  await ready(list, 4);
  assert.equal(await list.innerText('.dcr-position'), '2 / 2');
  assert.equal(list.url(), link(4));
  assert.equal(await pane(list).locator('textarea').inputValue(), '작성 중');
  await list.waitForSelector('.dcr-entries a:nth-child(2)[aria-current]');
  assert.equal(await list.getAttribute('.dcr-entries [aria-current]', 'href'), link(4));
  await list.goBack({waitUntil: 'commit'});
  await ready(list, 1);
  assert.equal(await list.locator('.dcr-entries [aria-current] .dcr-author').textContent(), '글쓴이1');
  await list.goForward({waitUntil: 'commit'});
  await ready(list, 4);
  assert.equal(await list.evaluate(() => window.oldTable === document.querySelector('tbody') &&
    window.oldRail === document.querySelector('[data-dcr-rail]') && window.oldEntries === document.querySelector('.dcr-entries')), true);
  await list.locator('.dcr-entries a').first().click();
  await ready(list, 1);
  const delayed = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Missing delayed article request')), 6000);
    delay = () => { clearTimeout(timeout); resolve(); };
  });
  await list.locator('.dcr-entries a').nth(1).click();
  await delayed;
  await list.locator('.dcr-entries a').first().click();
  await ready(list, 1);
  delay = null;
  release();
  await list.waitForTimeout(120);
  assert.equal(await list.locator('.dcr-pane-body iframe').count(), 1);
  assert.equal(await pane(list).locator('.comment_wrap').textContent(), '댓글 1');
  await list.click('.dcr-back');
  await list.waitForSelector('[data-scope=interest][aria-pressed=true]');
  assert.deepEqual(await rows(), [1, 4]);
  assert.equal(await list.inputValue('[data-dcr-tools] select'), 'views');
  assert.equal(list.url(), base + 'lists/?id=tech');
  await list.click('tr[data-no="1"] .reply_numbox');
  await ready(list, 1);
  assert.equal(await list.getAttribute('.dcr-pane-body iframe', 'src'), link(1) + '&t=cv');
  await list.goBack({ waitUntil: 'commit' });
  await list.waitForSelector('[data-dcr-pane-shell]', { state: 'detached' });
  assert.deepEqual(navigations, []);
  await checkListRefresh();
  await checkBoardRefresh();
  await checkPagination();
  await checkPull();
  await checkSearchPull();
  await checkLateBody();
  await checkDirectoryPaint();
  const directoryPage = await checkDirectoryControls();
  const minorPage = await checkDirectorySizing();
  await checkRanking();
  await checkNotices();
  await checkRealtimeBest();
  await checkCategories();
  for (const page of [results, home]) {
    const start = page.url();
    await page.locator(page === home ? '.rtb-page a.row' : '.sch_result_list a.tit_txt').first().click();
    await ready(page, 1);
    assert.equal(page.url(), start);
    await page.click('.dcr-refresh');
    await page.waitForSelector('.dcr-refresh:enabled');
    assert.match(await page.innerText('[data-dcr-toast]'), /새로고침했습니다/);
    await ready(page, 1);
    await page.setViewportSize({width: 860, height: 820});
    await page.click('.dcr-pane-back');
    await page.waitForSelector('[data-dcr-pane-shell]', {state:'detached'});
  }
  await list.setViewportSize({width: 1100, height: 800});
  assert.equal(await list.isVisible('[data-dcr-rail]'), false);
  await list.click('.dcr-menu');
  assert.equal(await list.isVisible('[data-dcr-rail]'), true);
  await list.keyboard.press('Escape');
  assert.equal(await list.isVisible('[data-dcr-rail]'), false);
  await list.click('.dcr-menu');
  const tabsBefore = context.pages().length;
  await list.bringToFront();
  await list.click('.dcr-open-saved');
  await panel.waitForFunction(async url => {
    const popups = await chrome.runtime.getContexts({ contextTypes:['POPUP'] });
    const [tab] = await chrome.tabs.query({ active:true, currentWindow:true });
    return popups.some(p => p.documentUrl === url + '#saved') &&
      await chrome.action.getPopup({ tabId:tab.id }) === url;
  }, panelURL, { polling:75 });
  assert.equal(context.pages().length, tabsBefore);
  await panel.bringToFront();
  await panel.click('#savedTab');
  await panel.click('#saved button');
  await panel.waitForFunction(() => document.getElementById('count').textContent === '0');
  await panel.click('#settingsTab');
  await list.bringToFront();
  assert.equal(await list.isVisible('[data-dcr-rail]'), false);
  // Disabling the reader while a post is open restores both the list URL
  // and the exact original DOM instead of leaving a stale post on screen.
  await list.click('tr[data-no="1"] .gall_tit a:first-child');
  await ready(list, 1);
  await panel.click('#enabled');
  await list.waitForSelector('[data-dcr-rail]', { state: 'detached' });
  await directoryPage.waitForSelector('#underList.cate_box.block_line');
  assert.equal(await directoryPage.locator('.category_listwrap .cate_box .cate').count(), 3);
  await directoryPage.close();
  await minorPage.waitForSelector('.cate_mgall_box .cate ul');
  assert.equal(await minorPage.locator('.dcr-directory-column').count(), 0);
  await minorPage.close();
  assert.equal(list.url(), base + 'lists/?id=tech');
  assert.deepEqual(navigations, []);
  assert.equal(await list.evaluate(() => document.body.innerHTML), initial);
  assert.equal(await worker.evaluate(async () =>
    Object.keys(await chrome.storage.session.get(null)).some(key => key.startsWith('readingTab:'))), false);
  assert.deepEqual(broken, []);
  console.log('Reading checks passed: native night mode, list refresh, no document reload, index identity, comments, history, rapid selection, bookmarks, filters, rollback and voice.');
} finally { await context.close(); }
