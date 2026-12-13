import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const directory = fileURLToPath(new URL('../extension', import.meta.url));
const executablePath = process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() :
  process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const context = await chromium.launchPersistentContext('', {
  executablePath, headless: true, viewport: { width: 1440, height: 950 },
  args: ['--disable-extensions-except=' + directory, '--load-extension=' + directory],
});
context.setDefaultTimeout(6000);
const errors = [];
context.on('page', page => page.on('pageerror', e => errors.push(e.message)));

const home = `
  <section class="right_content"><div id="login" class="login_wrap mandudel">
    <div class="user_info"><span class="user_name">ㅇㅇ님</span><a class="btn_inout logout">로그아웃</a>
      <span class="otp_box"><i class="sp_otp icon_otp"></i></span></div>
    <div class="user_option"><ul><li><span><a>MY갤로그</a></span></li><li><span><a>고정닉정보</a></span></li>
      <li><span>즐겨찾기</span></li><li><span>운영/가입</span></li><li><span>스크랩</span></li><li><span>알림</span></li>
    </ul></div>
  </div></section>
  <section class="left_content">
    <div class="mgall_info"><p class="txt">갤러리 안내</p><a class="mgall_make_go">만들기</a></div>
    <div class="mgall_list_wrap">
      <div class="hot_mgall_box"><header class="box_head">흥한 갤러리</header></div>
      <div class="new_magll_box">신설 갤러리</div><div class="up_mgall_box">승격</div>
    </div>
    <div class="mini_list_wrap"><div class="hot_mini_box"><div class="hot_minigall">순위</div></div></div>
    <div class="allandrank"><button class="btn_lightpurple_round">갤러리 전체보기</button></div>
  </section>
  <article class="category_listwrap"><div class="mini_new"><span class="tit">신설</span></div>
    <div class="section_cate"><div class="btn_box under_paging"><span class="page_num">1/8</span></div></div>
  </article>`;
const actions = both => `
  <div class="view_comment"><div class="cmt_write_box">
    <div class="user_info_input id"><label>ㅇㅇ</label></div>
    <div class="user_info_input nomem_nick"><input value="ㅇㅇ"></div>
  </div></div>
  <div class="gallview_contents">
    <div class="btn_recommend_box ${both ? 'recomuse_y' : 'recomuse_n'}">
      <div class="inner_box">
        <div class="inner"><div class="up_num_box"><p class="up_num">3</p></div>
          <button class="btn_recom_up"><em class="icon_recom_up"></em></button></div>
        ${both ? '<div class="inner"><button class="btn_recom_down"></button></div>' : ''}
      </div>
      <div class="recom_bottom_box"><button class="btn_share">공유</button><button>신고</button></div>
      <aside class="dc-ai-poll-tip">투표 안내</aside>
    </div>
  </div>`;
// DC mixes block images and inline videos on the same page of floated stickers.
const stickers = Array.from({ length: 24 }, (_, i) => {
  const media = [5, 9, 13, 17, 21].includes(i) ? '<video muted playsinline></video>' : '<img alt="">';
  return `<li class="list_li"><button class="img_dccon">${media}</button></li>`;
}).join('');
const picker = `
  <div class="cmt_cont_bottm clear"><div class="dccon_guidebox">
    <button type="button">디시콘</button>
    <div class="pop_wrap" style="left:0;top:38px"><div class="pop_content dcconlayer edit">
      <div class="dccon_list_wrap">
        <div class="doublecon_wrap daewangcon">
          <span class="checkbox"><label>더블콘</label></span>
          <span class="checkbox round blue"><label class="round_label"><em class="inr">즐겨찾기</em></label></span>
        </div>
        <div class="inner"><div class="dccon_tab_btnbox">
          <button class="btn_dccon_prev"></button>
          <ul class="tab_btnlist"><li class="recent_li"></li>
            <li class="li_pack on"><button class="dccon_btn"><span class="frame"></span></button></li>
            ${'<li class="li_pack"><button class="dccon_btn"></button></li>'.repeat(9)}
          </ul>
          <button class="btn_dccon_next"></button>
        </div></div>
        <ul class="dccon_list">${stickers}</ul>
      </div>
    </div></div>
  </div><div class="fr"><button class="repley_add" type="button">등록</button></div></div>`;
const postedSticker = reply => `
  <div class="${reply ? 'reply_info' : 'cmt_info'}"><div class="addbox">
    <div class="cmt_txtbox clear"><div class="comment_dccon clear">
      <div class="coment_dccon_img${reply ? ' bigdccon_wrap' : ''}"></div>
      <div class="coment_dccon_info dccon_over_box" style="display:none">
        <span class="over_alt">${reply ? '아주 긴 디시콘 이름 '.repeat(4) : '짱'}</span>
        <button type="button" class="btn_dccon_infoview">디시콘 보기</button>
      </div>
    </div></div>
  </div></div>`;
const imageComment = (text, reply = false) => {
  const time = '<div class="fr clear"><span class="date_time">12.13 19:11:34</span></div>';
  return `<li><div class="${reply ? 'reply_info' : 'cmt_info'} clear"><div class="addbox">
    <div class="cmt_nickbox"><span class="gall_writer"><span class="nickname">독자<span class="ip">(192.0)</span></span></span></div>
    <div class="clear cmt_txtbox"><p class="usertxt">${text}</p></div>
    ${reply ? '' : time}</div>${reply ? time : ''}</div></li>`;
};
const imageThread = `
  <div class="view_content_wrap"><div class="write_div"><p>사진 설명</p>
    <div class="img_area"><div class="img_comment fold getMoreComment">
      <div class="view_comment image_comment"><div class="comment_wrap show">
        <div class="comment_box img_comment_box"><ul class="cmt_list add">
          ${imageComment('짧은 댓글')}${imageComment('긴댓글'.repeat(50))}
        </ul></div>
      </div></div>
    </div></div>
  </div></div>`;
const form = guest => `
  <section><header><div class="page_head"><div class="fl"><h2>갤러리</h2></div></div></header>
    <div id="write_wrap"><form id="write">
      <div class="clear"><fieldset>
        ${guest ? '<div class="input_infotxt"><label class="txt_placeholder">비밀번호</label><input type="password" id="password"></div>' : ''}
        <div class="write_subject"><ul class="subject_list"><li class="sel">정보</li></ul></div>
        <div class="input_box input_write_tit"><input id="subject"></div>
      </fieldset><div class="write_infobox"><p>안내</p></div></div>
      <div class="temporary_save_box"><button type="button" class="btn_temp_save">임시</button></div>
      <textarea id="memo" hidden></textarea>
      <div class="write_type_box"><button type="button" class="btn_write_type">펌 금지</button></div>
      <div class="btn_box write fr"><button class="btn_grey cancle">취소</button><button class="btn_blue btn_svc write">등록</button></div>
    </form></div>
  </section>`;
const editor = `
  <div class="note-editor note-frame">
    <div class="note-toolbar">
      <div class="note-btn-group note-mybutton"><button type="button" class="note-btn">
        <label><input type="checkbox" id="chk_html">HTML</label>
      </button></div>
      <div class="note-btn-group note-mybutton"><button type="button" class="note-btn" id="format">글꼴</button></div>
      <div class="note-dropdown-menu" hidden>글꼴 선택</div>
    </div>
    <div class="note-editing-area"><div class="note-editable" contenteditable="true">
      <p style="font-family:monospace;color:rgb(0,100,180)">작성 중인 글</p>
      <table class="gall_list"><tbody><tr><td>붙여넣은 표</td></tr></tbody></table>
    </div></div>
    <div class="note-statusbar">크기 조절</div>
  </div>`;
const dark = 'rgb(25, 26, 29)', surface = 'rgb(20, 21, 24)', light = 'rgb(255, 255, 255)';
// Nickname menus are created on demand. The native layer is positioned
// relative to the name, which can put it under the left navigation.
const authorMenu = `
  <div class="gallview_head"><div class="gall_writer"><span class="memo" style="color:#209060">기록</span>
    <div class="user_data add">
      <ul class="user_data_list"><li class="bg_grey"><a>이용자 메모</a></li></ul>
      <div class="pop_wrap type3" style="position:absolute;left:50%;margin-left:-240px;top:44px">
        <div class="pop_content memo_sel">
          <div class="pop_head"><h3><span class="user_name">이용자</span> 메모</h3></div>
          <div class="inner">
            <div class="set_cont"><div class="inr"><h4 class="cont_tit">현재 갤러리</h4>
              <button class="sel_color" style="background:#20a080"></button></div>
              <input class="intxt" maxlength="15" placeholder="메모를 입력해 주세요."></div>
            <div class="set_cont"><h4 class="cont_tit">전체 갤러리</h4><input class="intxt" placeholder="메모를 입력해 주세요."></div>
            <div class="boxc"><p>색상 한 번에 변경</p></div>
          </div>
          <div class="btn_box"><button class="btn_grey">닫기</button><button class="btn_blue">등록</button></div>
        </div>
        <div class="pop_wrap type3" style="display:none"><div class="pop_content txtmark_colorset">
          <div class="sel_color box" style="background:#aa4466"></div></div></div>
      </div>
    </div>
  </div></div>
  <div class="pop_wrap type3" hidden><div class="pop_content tab_contly umome_wrap">
    <div class="tab_menubox"><button class="on">현재 갤러리</button><button>전체 갤러리</button></div>
    <div class="textarea_box"><textarea class="intxt"></textarea></div>
    <ul class="memo_list"><li><span class="mone" style="color:#209060">기록</span></li></ul>
  </div></div>`;
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  await context.route(/^https?:\/\//, route => {
    const url = new URL(route.request().url());
    if (url.pathname.endsWith('dark.css')) return route.fulfill({
      contentType: 'text/css', body: 'body {background:#151515} .note-editor {color:white!important}',
    });
    const markup = url.pathname.includes('/view/') ? actions(url.searchParams.get('no') === '2') :
      url.pathname.includes('/board/') ? form(url.searchParams.has('guest')) : home;
    return route.fulfill({ contentType: 'text/html; charset=utf-8', body: `<!doctype html>
      <html lang="ko"><meta charset="utf-8"><title>테마 검증</title>
      <style>
        .left_content,.mgall_info,.mgall_list_wrap,.hot_mgall_box,.new_magll_box,.up_mgall_box,
        .mini_list_wrap,.hot_mini_box,.hot_minigall,.allandrank,.under_paging,.btn_recommend_box,
        .note-toolbar,.note-editable,.note-statusbar,.note-dropdown-menu {background:white!important}
        .mini_new .tit {background:#beb0d1;color:white}
        .mandudel .user_option li > span,.user_info_input.id label,.user_info_input input[readonly] {background:#f3f3f3;color:#999}
        .user_info_input {width:140px;height:30px;border:1px solid #ccc}
        .user_info_input label,.user_info_input input {display:block;height:28px;padding:1px 7px}
        .cmt_cont_bottm {width:410px}
        .img_comment {width:850px}
        .img_comment ul,.img_comment p {padding:0;margin:0;list-style:none}
        .img_comment .cmt_nickbox {width:152px;margin:3px 33px 0 0;float:left}
        .img_comment .usertxt {width:550px;float:left;overflow:hidden}
        .img_comment.fold .usertxt {white-space:nowrap;text-overflow:ellipsis}
        .img_comment.fold li:last-child .cmt_txtbox {position:relative}
        .img_comment.fold li:last-child .cmt_txtbox::after {content:"";position:absolute;right:0;width:17px;height:17px}
        .cmt_cont_bottm.clear::after {content:"";display:block;clear:both}
        .cmt_cont_bottm > .fr {float:right}
        .cmt_cont_bottm .repley_add {width:85px;height:31px}
        .dccon_guidebox {position:relative;width:250px;float:left;height:31px}
        .dccon_guidebox .pop_wrap {position:absolute}
        .dcconlayer {width:638px}
        .doublecon_wrap label,.round_label em {color:#333}
        .dccon_tab_btnbox,.tab_btnlist,.recent_li,.btn_dccon_prev,.btn_dccon_next {background:white!important}
        .dcconlayer.edit .tab_btnlist {box-sizing:border-box;width:639px;padding:0 39px}
        .tab_btnlist li {width:51px;height:50px}
        .dccon_list {margin:0;padding:0 5px 5px 2px;list-style:none}
        .dccon_list li {float:left;margin:5px 0 0 5px}
        .img_dccon,.img_dccon img {display:block;width:100px;height:100px;padding:0;border:0}
        .comment_dccon,.coment_dccon_img {position:relative;float:left}
        .coment_dccon_img {width:100px;height:100px}
        .coment_dccon_img.bigdccon_wrap {width:150px;height:150px}
        .comment_dccon::after {content:"";display:block;clear:both}
        .coment_dccon_info {position:absolute;margin:20px 0 0 109px;font-size:12px}
        .bigdccon_wrap + .coment_dccon_info {margin-left:159px}
        .over_alt {display:inline-block;overflow:hidden;background:white;color:#333;height:19px}
        .btn_dccon_infoview {display:block;line-height:19px;height:21px;margin-top:3px;background:#3b4890}
        .user_data_list,.user_data_list .bg_grey,.memo_sel .boxc {background:white;color:#333}
        .memo_sel {width:478px;color:#555}
        .memo_sel .intxt,.umome_wrap textarea {background:#3b3b3b;color:#333}
        .memo_sel .cont_tit {color:#555}
        .note-mybutton {display:inline-block;position:relative}
        .note-mybutton:first-child button {position:absolute;left:940px}
        .note-editable {min-height:230px}
      </style><link rel="stylesheet" href="/dark.css" media="screen">
      <div id="top" class="dcwrap"><header class="dcheader"></header>
        <main id="container">${markup}</main><footer class="dcfoot">푸터</footer>
      </div></html>` });
  });
  const panel = await context.newPage();
  await panel.goto('chrome-extension://' + new URL(worker.url()).hostname + '/panel.html');
  await panel.click('#enabled');
  await panel.click('input[value=dark]');
  const page = await context.newPage();
  const bg = selector => page.locator(selector).evaluate(el => getComputedStyle(el).backgroundColor);
  async function open(path) {
    await page.goto('https://gall.dcinside.com/' + path);
    await page.waitForSelector('html[data-dcr-theme=dark] [data-dcr-rail]', { state: 'attached' });
    assert.equal(await page.locator('link').getAttribute('media'), 'not all');
  }
  for (const path of ['', 'm', 'n', 'p']) {
    await open(path);
    for (const sel of ['.mgall_info', '.mgall_list_wrap', '.hot_mgall_box', '.new_magll_box', '.up_mgall_box',
      '.mini_list_wrap', '.hot_mini_box', '.hot_minigall', '.allandrank', '.dcfoot']) {
      assert.equal(await bg(sel), dark, path + ' ' + sel);
    }
    assert.equal(await bg('.under_paging'), surface);
    assert.equal(await bg('.mini_new .tit'), 'rgb(34, 45, 66)');
    assert.equal(await bg('.btn_lightpurple_round'), 'rgb(34, 45, 66)');
    assert.equal(await bg('.btn_inout.logout'), surface);
    assert.equal(await bg('.user_option li:first-child > span'), surface);
    assert.equal(await page.locator('.user_option a').first().evaluate(el => getComputedStyle(el).color), 'rgb(211, 214, 220)');
  }
  for (const n of [1, 2]) {
    await open('board/view/?id=garden&no=' + n);
    assert.equal(await bg('.btn_recommend_box'), dark);
    assert.equal(await page.isVisible('.dc-ai-poll-tip'), false);
    assert.equal(await page.locator('.btn_recom_down').count(), n - 1);
    await page.evaluate(() => {
      document.querySelector('.btn_recom_up').onclick = () => { document.querySelector('.up_num').textContent = '4'; };
    });
    await page.click('.btn_recom_up');
    assert.equal(await page.textContent('.up_num'), '4');
    assert.ok(await page.isVisible('.btn_share'));
    await page.locator('.view_comment').evaluate(el => el.insertAdjacentHTML('beforeend', `
      <div class="comment_wrap"><div class="reply_box"><ul class="reply_list"><li><div class="cmt_write_box small">
        <div class="user_info_input id"><input readonly value="ㅇㅇ"></div>
      </div></li></ul></div></div>`));
    const writer = n === 1 ? '.view_comment > .cmt_write_box' : '.reply_box .cmt_write_box';
    await page.locator(writer).evaluate((el, html) => el.insertAdjacentHTML('beforeend', html), picker);
    await page.locator('.view_comment').evaluate((el, zoom) => { el.style.zoom = zoom; }, n === 1 ? '0.9' : '1');
    for (const sel of ['.user_info_input.id label','.nomem_nick input','.reply_box input']) {
      assert.equal(await bg(sel), 'rgba(0, 0, 0, 0)');
      assert.equal(await bg(sel + ' >> ..'), dark);
      assert.equal(await page.locator(sel).evaluate(el => getComputedStyle(el).color), 'rgb(211, 214, 220)');
      assert.ok(await page.locator(sel).evaluate(el => {
        const field = el.getBoundingClientRect(), box = el.parentElement.getBoundingClientRect();
        return field.top - box.top >= 0.99 && box.bottom - field.bottom >= 0.99;
      }), sel + ' should leave both borders visible');
    }
    for (const sel of ['.dccon_tab_btnbox','.tab_btnlist','.recent_li','.btn_dccon_prev','.btn_dccon_next']) {
      assert.equal(await bg(sel), dark, sel);
    }
    for (const sel of ['.doublecon_wrap .checkbox:first-child label','.round_label .inr']) {
      assert.equal(await page.locator(sel).evaluate(el => getComputedStyle(el).color), 'rgb(211, 214, 220)');
    }
    assert.equal(await page.locator('.tab_btnlist .on .frame').evaluate(el => getComputedStyle(el).borderColor), 'rgb(146, 177, 255)');
    assert.ok(await page.locator('.cmt_cont_bottm').evaluate(el => {
      const right = el.getBoundingClientRect().right;
      const items = [...el.querySelectorAll('.li_pack,.list_li')];
      return items.every(li => li.getBoundingClientRect().right <= right && li.offsetWidth > 0);
    }), 'Pack tabs and stickers should fit the toolbar');
    // The site's verification widget may arrive after the picker opens.
    const popup = page.locator('.dccon_guidebox > .pop_wrap');
    const submit = page.locator('.cmt_cont_bottm .repley_add');
    const bottom = async locator => locator.evaluate(el => el.getBoundingClientRect().bottom);
    assert.ok((await popup.boundingBox()).y >= await bottom(submit));
    await submit.evaluate(button => {
      const widget = document.createElement('div');
      widget.className = 'test-verification';
      widget.style.cssText = 'display:inline-block;width:300px;height:68px;margin-right:6px';
      button.before(widget);
    });
    const verification = page.locator('.test-verification');
    for (const width of [384, 410, 630, 662]) {
      await page.locator('.cmt_cont_bottm').evaluate((el, w) => { el.style.width = w + 'px'; }, width);
      assert.ok((await popup.boundingBox()).y >= Math.max(await bottom(verification), await bottom(submit)),
        `The picker must clear verification and submit in ${writer} at ${width}px`);
      const rows = await page.locator('.dccon_list > .list_li').evaluateAll(items => {
        const counts = new Map();
        for (const item of items) {
          const { top } = item.getBoundingClientRect();
          counts.set(top, (counts.get(top) || 0) + 1);
        }
        return [...counts.values()];
      });
      assert.deepEqual(rows, [6, 6, 6, 6], `Mixed stickers in ${writer} at ${width}px`);
    }
    await verification.evaluate(el => el.remove());
    assert.ok((await popup.boundingBox()).y - await bottom(submit) < 10, 'No leftover verification space');
    // Hover controls open next to a floated sticker, above the reply form.
    await page.locator('.comment_wrap').evaluate((el, html) => el.insertAdjacentHTML('afterbegin', html), postedSticker(n === 2));
    const info = page.locator('.coment_dccon_info');
    assert.equal(await info.isVisible(), false);
    await info.evaluate(el => { el.style.display = 'block'; });
    const details = page.locator('.btn_dccon_infoview');
    assert.ok(await details.evaluate(el => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1),
      'Sticker button must fit on one line');
    const sticker = await page.locator('.coment_dccon_img').boundingBox();
    const button = await details.boundingBox();
    assert.ok(button.x >= sticker.x + sticker.width && button.y + button.height <= sticker.y + sticker.height);
    assert.equal(await bg('.over_alt'), surface);
    assert.equal(await bg('.btn_dccon_infoview'), 'rgb(34, 45, 66)');
    await info.evaluate(el => { el.style.display = 'none'; });
    assert.equal(await info.isVisible(), false);
    await panel.click('input[value=light]');
    await page.waitForSelector('html[data-dcr-theme=light]');
    assert.equal(await bg('.view_comment > .cmt_write_box .user_info_input.id'), light);
    assert.equal(await bg('.tab_btnlist'), light);
    assert.equal(await page.locator('.round_label .inr').evaluate(el => getComputedStyle(el).color), 'rgb(48, 52, 59)');
    await panel.click('input[value=dark]');
    await page.waitForSelector('html[data-dcr-theme=dark]');
  }

  await page.locator('#container').evaluate((el, html) => el.insertAdjacentHTML('beforeend', html), authorMenu);
  const color = selector => page.locator(selector).evaluate(el => getComputedStyle(el).color);
  const field = page.locator('.memo_sel .intxt').first();
  const layer = page.locator('.user_data > .pop_wrap');
  await field.fill('입력한 메모');
  assert.equal(await color('.gall_writer .memo'), 'rgb(32, 144, 96)');
  assert.equal(await bg('.user_data_list'), dark);
  assert.equal(await bg('.memo_sel .boxc'), surface);
  assert.equal(await color('.memo_sel .user_name'), 'rgb(240, 241, 243)');
  for (const input of await page.locator('.memo_sel .intxt').all()) {
    const style = await input.evaluate(el => {
      const s = getComputedStyle(el);
      return [s.color, s.webkitTextFillColor, s.backgroundColor];
    });
    assert.deepEqual(style, ['rgb(240, 241, 243)', 'rgb(240, 241, 243)', surface]);
  }
  const placeholder = page.locator('.memo_sel .intxt:placeholder-shown');
  assert.equal(await placeholder.evaluate(el => getComputedStyle(el, '::placeholder').webkitTextFillColor), 'rgb(164, 169, 178)');
  assert.ok((await layer.boundingBox()).x >= (await page.locator('[data-dcr-rail]').boundingBox()).width);
  await page.setViewportSize({ width:390, height:300 });
  const bounds = await layer.boundingBox();
  assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 390 && bounds.y + bounds.height <= 300);
  assert.equal(await bg('.memo_sel .sel_color'), 'rgb(32, 160, 128)');
  assert.equal(await bg('.txtmark_colorset .sel_color'), 'rgb(170, 68, 102)');
  assert.equal(await page.isVisible('.txtmark_colorset'), false);
  await page.locator('.umome_wrap').evaluate(el => { el.parentElement.hidden = false; });
  assert.equal(await bg('.umome_wrap textarea'), surface);
  assert.equal(await color('.umome_wrap .on'), 'rgb(146, 177, 255)');
  assert.equal(await color('.memo_list .mone'), 'rgb(32, 144, 96)');
  await panel.click('input[value=light]');
  await page.waitForSelector('html[data-dcr-theme=light]');
  assert.equal(await bg('.user_data_list'), light);
  assert.equal(await bg('.memo_sel .sel_color'), 'rgb(32, 160, 128)');
  assert.equal(await color('.memo_list .mone'), 'rgb(32, 144, 96)');
  assert.equal(await field.inputValue(), '입력한 메모');
  assert.equal(await field.evaluate(el => getComputedStyle(el).color), 'rgb(25, 28, 32)');
  await panel.click('#enabled');
  await page.waitForSelector('html:not([data-dcr-theme])');
  assert.equal(await field.inputValue(), '입력한 메모');
  assert.equal(await field.evaluate(el => getComputedStyle(el).color), 'rgb(51, 51, 51)');
  assert.equal(await layer.evaluate(el => getComputedStyle(el).position), 'absolute');
  await page.setViewportSize({ width:1440, height:950 });
  await panel.click('#enabled');
  await panel.click('input[value=dark]');

  // The preview is inside the article, unlike the main comment section.
  await open('board/view/?id=dcbest&no=3');
  await page.locator('#container').evaluate((el, html) => {
    document.documentElement.setAttribute('data-dcr-embedded', '');
    el.insertAdjacentHTML('afterbegin', html);
  }, imageThread);
  const photos = page.locator('.img_area');
  assert.equal(await photos.locator('.view_comment').evaluate(el => getComputedStyle(el).marginBlock), '0px');
  assert.equal(await page.locator('.write_div > p').evaluate(el => getComputedStyle(el).fontSize), '17px');
  for (const width of [840, 380]) {
    await photos.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
    const row = photos.locator('.cmt_info').first();
    const [nick, text, time] = await Promise.all(
      ['.cmt_nickbox', '.usertxt', '.date_time'].map(sel => row.locator(sel).boundingBox())
    );
    assert.ok(Math.abs(nick.y - time.y) < 4 && nick.x + nick.width <= time.x);
    if (width === 840) {
      assert.ok((await row.boundingBox()).height <= 42 && Math.abs(text.y - nick.y) < 4);
      assert.ok(text.x >= nick.x + nick.width && text.x + text.width <= time.x);
    } else {
      assert.ok((await row.boundingBox()).height <= 66 && text.y >= nick.y + nick.height);
    }
    const preview = photos.locator('.usertxt').last();
    assert.ok(await preview.evaluate(el => el.scrollWidth > el.clientWidth &&
      el.getBoundingClientRect().right + 17 <= el.parentElement.getBoundingClientRect().right),
      'Long previews must leave space for the native expand icon');
    assert.ok(await photos.evaluate(el => el.scrollWidth <= el.clientWidth));
  }
  await panel.click('input[value=light]');
  await page.waitForSelector('html[data-dcr-theme=light]');
  await photos.locator('.img_comment').evaluate((el, reply) => {
    el.classList.replace('fold', 'open');
    el.querySelector('.cmt_list').insertAdjacentHTML('beforeend', reply);
  }, imageComment('짧은 답글', true));
  for (const width of [380, 840]) {
    await photos.evaluate((el, w) => { el.style.width = w + 'px'; }, width);
    assert.ok(await photos.locator('.usertxt').nth(1).evaluate(el =>
      el.clientHeight > 40 && el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1));
    assert.ok((await photos.locator('.reply_info').boundingBox()).height <= (width === 840 ? 28 : 50));
    assert.ok(await photos.evaluate(el => el.scrollWidth <= el.clientWidth));
  }
  await panel.click('#enabled');
  await page.waitForSelector('html:not([data-dcr-theme])');
  assert.equal((await photos.locator('.img_comment').boundingBox()).width, 850);
  await panel.click('#enabled');
  await panel.click('input[value=dark]');

  for (const path of ['board/write', 'mini/board/write/', 'person/board/modify/', 'mgallery/board/write/']) {
    const guest = path.startsWith('mgallery/');
    await open(path + '?id=garden' + (guest ? '&guest=1' : ''));
    assert.equal(await page.getAttribute('html', 'data-dcr-compose'), path.includes('modify') ? 'edit' : 'write');
    await page.fill('#subject', '임시 제목');
    // Summernote replaces the plain form after page load.
    const draft = await page.evaluate(html => {
      document.querySelector('#memo').insertAdjacentHTML('afterend', html);
      document.querySelector('#format').onclick = () => { document.querySelector('.note-dropdown-menu').hidden = false; };
      window.originalEditor = document.querySelector('.note-editable');
      return window.originalEditor.innerHTML;
    }, editor);
    await page.click('#format');
    assert.ok(await page.isVisible('.note-dropdown-menu'));
    assert.equal(await bg('.note-dropdown-menu'), dark);
    assert.equal(await bg('.note-toolbar'), surface);
    assert.equal(await bg('.note-editable'), dark);
    assert.equal(await bg('.note-statusbar'), surface);
    assert.equal(await page.locator('.note-editable p').evaluate(el => getComputedStyle(el).fontFamily), 'monospace');
    assert.equal(await page.locator('[data-dcr-tools], [data-dcr-pane-shell]').count(), 0);
    if (guest) assert.equal(await page.getAttribute('#password', 'placeholder'), '비밀번호');
    for (const width of [1440, 880]) {
      await page.setViewportSize({ width, height: 940 });
      const [toolbar, html, submit, area] = await Promise.all(
        ['.note-toolbar', '#chk_html', '.btn_svc', '.note-editor'].map(sel => page.locator(sel).boundingBox())
      );
      assert.ok(html.x >= toolbar.x && html.x + html.width <= toolbar.x + toolbar.width, 'HTML control inside editor');
      assert.ok(width < 1050 ? submit.y >= area.y + area.height : submit.x >= area.x + area.width);
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    }
    await page.setViewportSize({ width: 1440, height: 950 });
    await panel.click('input[value=light]');
    await page.waitForSelector('html[data-dcr-theme=light]');
    assert.equal(await bg('.note-editable'), light);
    await panel.click('#enabled');
    await page.waitForSelector('html:not([data-dcr-theme])');
    assert.equal(await page.locator('[data-dcr-compose], [data-dcr-rail]').count(), 0);
    assert.equal(await page.locator('link').getAttribute('media'), 'screen');
    assert.equal(await page.inputValue('#subject'), '임시 제목');
    assert.equal(await page.innerHTML('.note-editable'), draft);
    assert.ok(await page.evaluate(() => window.originalEditor === document.querySelector('.note-editable')));
    if (guest) assert.equal(await page.getAttribute('#password', 'placeholder'), null);
    await panel.click('#enabled');
    await panel.click('input[value=dark]');
    await page.waitForSelector('html[data-dcr-theme=dark]');
  }
  assert.deepEqual(errors, []);
  console.log('Gallery directories, post actions, nicknames, sticker pickers, image comments, user memos, writing, editing and theme restoration passed');
} finally {
  await context.close();
}
