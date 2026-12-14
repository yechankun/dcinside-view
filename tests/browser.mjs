import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { seedProfile } from './seed-profile.mjs';
import { setTimeout as delay } from 'node:timers/promises';

const root = fileURLToPath(new URL('../', import.meta.url));
const store = process.argv.includes('--webstore');
const output = path.join(root, 'artifacts', store ? 'webstore' : '', 'browser');
await mkdir(output, { recursive: true });
const extension = path.join(root, store ? 'artifacts/webstore/extension' : 'extension');
const executable = process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() : process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const context = await chromium.launchPersistentContext('', {
  executablePath: executable,
  headless: true,
  viewport: { width: 980, height: 850 },
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--no-first-run'],
});

const errors = [];
context.on('page', page => page.on('pageerror', error => errors.push(error.message)));

function wav(seconds = 1) {
  const rate = 44100, size = Math.round(rate * seconds);
  const bytes = Buffer.alloc(44 + size * 2);
  bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(rate, 24); bytes.writeUInt32LE(rate * 2, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(size * 2, 40);
  for (let i = 0; i < size; i++) bytes.writeInt16LE(Math.round(Math.sin(2 * Math.PI * 440 * i / rate) * 6000), 44 + i * 2);
  return bytes;
}

const fixture = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>보이스리플 기능 검증 - 테스트 갤러리</title><style>body{font:14px 'Malgun Gothic',sans-serif;padding:50px;color:#222}main{width:750px}textarea{width:550px;height:100px;display:block;margin:12px 0}button{padding:6px 12px}.cmt_write_box{padding:20px;margin-top:20px;background:#f5f6f8;border:1px solid #d5d9e3}.dccon_guidebox{display:inline-block}.fr{float:right}</style><main><h1>보이스리플 기능 검증</h1><p>이 페이지는 실제 게시글에 댓글을 전송하지 않는 로컬 검증 화면입니다.</p><section id="primary" class="cmt_write_box"><div class="cmt_txt_cont"><input id="name_123" value="검증"><div class="cmt_write"><textarea id="memo_123" maxlength="400">기존 댓글</textarea></div><div class="cmt_cont_bottm"><div class="dccon_guidebox"><button>디시콘</button></div><div class="fr"><button class="repley_add" onclick="window.nativeSubmits++">등록</button></div></div></div></section><section id="reply" class="cmt_write_box"><div class="cmt_txt_cont"><div class="cmt_write"><textarea id="memo_456" maxlength="400"></textarea></div><div class="dccon_guidebox"></div><button class="repley_add" r_idx="456" onclick="window.nativeSubmits++">등록</button></div></section></main><script>window.nativeSubmits=0;</script></html>`;

try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 20000 });
  const extensionId = new URL(worker.url()).hostname;
  await seedProfile(worker, { voiceDevice: { androidId: '1', securityToken: '2', fid: 'test-fid', refreshToken: 'test-refresh', clientToken: 'test-client', appId: 'test-app-id', appIdIssuedAt: Date.now() } }, store);
  await context.route(/^https?:\/\//, route => route.abort());
  await context.addInitScript(() => {
    if (location.protocol === 'chrome-extension:' && navigator.mediaDevices?.getUserMedia) {
      const get = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async (...args) => { const result = await get(...args); window.testMicrophone = result; return result; };
    }
  });
  if (store) await context.addInitScript(() => {
    if (location.protocol !== 'chrome-extension:' || location.pathname !== '/recorder.html') return;
    window.permissionChecks = [];
    chrome.permissions.request = async ({ origins }) => {
      window.permissionChecks.push(origins);
      return !window.declineVoice;
    };
  });
  await context.route('https://gall.dcinside.com/**', route => route.fulfill({ contentType: 'text/html; charset=utf-8', body: fixture }));
  const page = await context.newPage();
  await page.goto('https://gall.dcinside.com/mgallery/board/view/?id=test&no=123');
  await page.waitForFunction(() => document.querySelectorAll('[data-dc-voice-button]').length === 2);
  await page.evaluate(() => document.body.append(document.createElement('div')));
  assert.equal(await page.locator('[data-dc-voice-button]').count(), 2, 'no duplicate buttons');

  async function openRecorder(button) {
    const pending = context.waitForEvent('page');
    await button.click();
    const popup = await pending;
    await popup.waitForURL(`chrome-extension://${extensionId}/recorder.html?*`);
    await popup.setViewportSize({ width: 490, height: 780 });
    await popup.waitForFunction(() => document.getElementById('state-badge')?.textContent === '대기 중');
    return popup;
  }

  const popup = await openRecorder(page.locator('#primary [data-dc-voice-button]'));
  await popup.screenshot({ path: path.join(output, 'recorder-idle.png'), fullPage: true, animations: 'disabled' });
  assert.equal(await popup.locator('#attach').isDisabled(), true);
  await popup.locator('#file').setInputFiles({ name: 'invalid.mp3', mimeType: 'audio/mpeg', buffer: Buffer.from('not audio') });
  await popup.waitForFunction(() => document.getElementById('status').classList.contains('error'));
  assert.equal(await popup.locator('#preview').isVisible(), false);
  await popup.locator('#file').setInputFiles({ name: 'too-long.wav', mimeType: 'audio/wav', buffer: wav(61) });
  await popup.waitForFunction(() => document.getElementById('status').textContent.includes('60초 이하'));

  await popup.locator('#record').click();
  await popup.waitForFunction(() => document.getElementById('state-badge').textContent === '녹음 중');
  await popup.waitForTimeout(1100);
  await popup.locator('#record').click();
  await popup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료', { timeout: 30000 });
  await popup.waitForFunction(() => Number.isFinite(document.getElementById('audio').duration));
  assert.ok(await popup.evaluate(() => document.getElementById('audio').duration > .5));
  assert.ok(await popup.evaluate(() => window.testMicrophone.getTracks().every(track => track.readyState === 'ended')));
  const compatibleM4a = Buffer.from(await popup.evaluate(async () => Array.from(new Uint8Array(await (await fetch(document.getElementById('audio').src)).arrayBuffer()))));
  await popup.screenshot({ path: path.join(output, 'recorder-ready.png'), fullPage: true, animations: 'disabled' });

  let uploads = 0;
  const markup = '<iframe width="280" height="54" src="https://m.dcinside.com/voice/player?vr=123456789" frameborder="0" scrolling="no"></iframe>';
  async function mockUpload(popup) {
    await popup.route('https://upload.dcinside.com/_app_vr_board.php', async route => {
      uploads++;
      const request = route.request();
      assert.equal(request.method(), 'POST');
      const body = request.postDataBuffer().toString('latin1');
      assert.ok(body.includes('audio/m4a'));
      assert.ok(body.includes('voice-reply.m4a'));
      assert.ok(body.includes('test-app-id'));
      assert.ok(body.includes('name="gall_id"'));
      await route.fulfill({ contentType: 'application/json', body: JSON.stringify([{ result: true, cause: markup }]) });
    });
  }
  await mockUpload(popup);
  if (store) {
    assert.deepEqual(await popup.evaluate(() => window.permissionChecks), []);
    await popup.evaluate(() => { window.declineVoice = true; });
    await popup.click('#attach');
    await popup.waitForFunction(() => document.getElementById('status').textContent.includes('사이트 접근'));
    assert.equal(uploads, 0);
    assert.ok(await popup.isEnabled('#attach'));
    assert.deepEqual(await popup.evaluate(() => window.permissionChecks[0]), await worker.evaluate(() => chrome.runtime.getManifest().optional_host_permissions));
    await popup.evaluate(() => { window.declineVoice = false; });
  }
  await popup.locator('#attach').click();
  await popup.waitForFunction(() => document.getElementById('state-badge').textContent === '첨부 완료');
  assert.equal(await page.locator('#memo_123').inputValue(), '기존 댓글\n' + markup);
  assert.equal(await page.evaluate(() => window.nativeSubmits), 0);
  assert.equal(uploads, 1);
  await popup.screenshot({ path: path.join(output, 'recorder-attached.png'), fullPage: true, animations: 'disabled' });
  await page.screenshot({ path: path.join(output, 'comment-attached.png'), fullPage: true, animations: 'disabled' });

  const replyPopup = await openRecorder(page.locator('#reply [data-dc-voice-button]'));
  await replyPopup.locator('#file').setInputFiles({ name: 'sample.wav', mimeType: 'audio/wav', buffer: wav(1) });
  await replyPopup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료');
  await mockUpload(replyPopup);
  await page.locator('#reply').evaluate(element => element.remove());
  await replyPopup.locator('#attach').click();
  await replyPopup.waitForFunction(() => document.getElementById('status').textContent.includes('음성 업로드는 완료되었습니다.'));
  assert.equal(await replyPopup.locator('#copy').isVisible(), true);
  assert.equal(uploads, 2);
  await replyPopup.locator('#attach').click();
  await replyPopup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료');
  assert.equal(uploads, 2, 'retry attachment without uploading twice');
  assert.equal(await page.evaluate(() => window.nativeSubmits), 0);

  await context.addInitScript(() => { const original = window.setTimeout.bind(window); window.setTimeout = (callback, milliseconds, ...args) => original(callback, milliseconds === 60000 ? 600 : milliseconds, ...args); });
  const autoPopup = await openRecorder(page.locator('#primary [data-dc-voice-button]'));
  await autoPopup.locator('#record').click();
  await autoPopup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료', { timeout: 30000 });
  assert.ok(await autoPopup.evaluate(() => window.testMicrophone.getTracks().every(track => track.readyState === 'ended')));
  await autoPopup.locator('#reset').click();
  assert.equal(await autoPopup.locator('#preview').isVisible(), false);
  assert.equal(await autoPopup.locator('#attach').isDisabled(), true);
  await autoPopup.locator('#file').setInputFiles({ name: 'one-minute.wav', mimeType: 'audio/wav', buffer: wav(60) });
  await autoPopup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료', null, { timeout: 45000 });
  await autoPopup.waitForFunction(() => Number.isFinite(document.getElementById('audio').duration));
  const fullDuration = await autoPopup.evaluate(() => document.getElementById('audio').duration);
  assert.ok(fullDuration > 59.9 && fullDuration < 60.2, 'one-minute M4A duration');
  await autoPopup.locator('#reset').click();
  await autoPopup.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('denied for test', 'NotAllowedError'); };
    window.Worker = class { constructor() { throw new Error('Encoder unavailable in this test'); } };
  });
  await autoPopup.locator('#record').click();
  await autoPopup.waitForFunction(() => document.getElementById('status').textContent.includes('마이크 권한이 차단'));
  assert.equal(await autoPopup.locator('#file').isEnabled(), true);
  await autoPopup.locator('#file').setInputFiles({ name: 'already-compatible.m4a', mimeType: 'audio/mp4', buffer: compatibleM4a });
  await autoPopup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료');
  assert.equal(await autoPopup.locator('#attach').isEnabled(), true);

  // A recording is bound to the actual document, including a gallery post
  // shown inside a search/home tab whose top-level URL is not a post.
  const feed = [123, 456].map(no => '<a class="row" href="https://gall.dcinside.com/mgallery/board/view/?id=test&no=' +
    no + '"><span class="tit"><span>게시글 ' + no + '</span></span></a>').join('');
  await context.route('https://www.dcinside.com/', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: '<div id="top" class="dcwrap"><div class="main_content"><div class="rtb-page">' +
      feed + '</div></div></div>' }));
  await context.route('https://gall.dcinside.com/mgallery/board/view/**', route => route.fulfill({
    contentType: 'text/html; charset=utf-8', body: fixture.replace('<main>', '<main><div class="view_content_wrap">' +
      '<div class="gallview_head"><h3><span class="title_subject">게시글</span></h3></div></div>') }));
  const options = await context.newPage();
  await options.goto('chrome-extension://' + extensionId + '/panel.html');
  await options.click('#enabled');
  // Check the actual persisted snapshot from the worker. A Promise returned by
  // an async DOM predicate can be truthy before the local write has completed.
  let raw;
  for (let attempt = 0; attempt < 200; attempt++) {
    raw = await worker.evaluate(() => chrome.storage.local.get(['reading', 'voiceDevice']));
    if (raw.reading) break;
    await delay(50);
  }
  assert.ok(raw.reading, 'settings were not persisted within 10 seconds');
  if (store) {
    assert.ok(raw.reading.ciphertext && raw.voiceDevice.ciphertext);
    assert.doesNotMatch(JSON.stringify(raw), /test-app-id|enabled/);
  }
  await options.close();
  const home = await context.newPage();
  await home.goto('https://www.dcinside.com/');
  await home.waitForSelector('html[data-dcr-theme]');
  await home.locator('.row').first().click();
  const pane = home.frameLocator('.dcr-pane-body iframe');
  async function prepareEmbedded() {
    const recorder = await openRecorder(pane.locator('#reply [data-dc-voice-button]'));
    await recorder.locator('#file').setInputFiles({ name: 'voice.m4a', mimeType: 'audio/mp4', buffer: compatibleM4a });
    await recorder.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료');
    await mockUpload(recorder);
    return recorder;
  }
  const inPost = await prepareEmbedded();
  await inPost.click('#attach');
  await inPost.waitForFunction(() => document.getElementById('state-badge').textContent === '첨부 완료');
  assert.equal(await pane.locator('#memo_456').inputValue(), markup);
  assert.equal(await pane.locator('#memo_123').inputValue(), '기존 댓글');
  const leftBehind = await prepareEmbedded();
  await home.locator('.dcr-entries a').nth(1).click();
  await pane.locator('#reply [data-dc-voice-button]').waitFor();
  await leftBehind.click('#attach');
  await leftBehind.waitForFunction(() => document.getElementById('status').textContent.includes('음성 업로드는 완료되었습니다.'));
  assert.equal(await leftBehind.locator('#copy').isVisible(), true);
  assert.equal(await pane.locator('#memo_456').inputValue(), '');
  assert.equal(await pane.locator('#memo_123').inputValue(), '기존 댓글');
  assert.equal(await pane.locator('main').evaluate(() => window.nativeSubmits), 0);
  assert.equal(uploads, 4);
  assert.deepEqual(errors, []);
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ passed: true, browser: await page.evaluate(() => navigator.userAgent), cases: ['injection into comments and replies', 'no duplicate buttons', 'invalid audio rejected', 'overlong audio rejected', 'microphone recording', 'M4A encoding and playback', 'microphone released', 'upload and append preserve text', 'no automatic public posting', 'stale reply copy fallback', 'no duplicate upload on retry', 'automatic recording stop', 'reset', 'full 60-second AAC encoding', 'denied microphone file fallback', 'M4A import without an encoder', 'cross-origin reader attachment', 'switching posts rejects stale recording'], uploadsMocked: uploads, realCommentsPosted: 0, screenshots: ['recorder-idle.png', 'recorder-ready.png', 'recorder-attached.png', 'comment-attached.png'], pageErrors: errors }, null, 2));
  console.log('Browser checks passed. Recording, M4A, attachment, in-pane replies, stale post recovery and automatic stop verified.');
  console.log('Screenshots:', output);
} finally {
  await context.close();
}
