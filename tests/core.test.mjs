import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { appendVoice, formatTime, galleryContext, parseUploadResponse, samePost, voiceMarkup } from '../src/shared.js';
import { limitedFetch, networkRules } from '../src/network.js';
import { uploadVoice } from '../src/upload.js';

const html = '<iframe width="280" height="54" src="https://m.dcinside.com/voice/player?vr=123456789" frameborder="0" scrolling="no"></iframe>';
const success = [{ result: true, cause: html }];
const target = { uploadId: 'mi$example', nickname: '테스트 이름' };
const file = new Blob([new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112])], { type: 'audio/mp4' });

test('일반·마이너·미니·인물 갤러리와 게시글을 구분한다', () => {
  for (const [prefix, id] of [['', '250'], ['mgallery/', 'example'], ['mini/', 'mi$example'], ['person/', 'pr$example']]) {
    const result = galleryContext(`https://gall.dcinside.com/${prefix}board/view/?id=${prefix ? 'example' : '250'}&no=12&page=2`);
    assert.equal(result.uploadId, id);
    assert.equal(result.post, '12');
  }
  assert.ok(samePost('https://gall.dcinside.com/board/view/?no=12&id=x&page=2', 'https://gall.dcinside.com/board/view/?id=x&no=12#comment'));
  assert.equal(samePost('https://gall.dcinside.com/mini/board/view/?id=x&no=12', 'https://gall.dcinside.com/board/view/?id=x&no=12'), false);
});

test('다른 호스트·잘못된 ID·목록·HTTPS가 아닌 페이지를 거부한다', () => {
  for (const url of ['https://evil.example/board/view/?id=x&no=1', 'http://gall.dcinside.com/board/view/?id=x&no=1', 'https://gall.dcinside.com/board/lists/?id=x&no=1', 'https://gall.dcinside.com/board/view/?id=../x&no=1', 'https://gall.dcinside.com/board/view/?id=x&no=NaN']) assert.throws(() => galleryContext(url));
});

test('서버 HTML을 실행하지 않고 공식 플레이어만 새로 구성한다', () => {
  assert.equal(voiceMarkup(html), html);
  assert.equal(voiceMarkup('<script>alert(1)</script><iframe onload="bad()" src="//m.dcinside.com/voice/player.php?vr=123456789&amp;unused=1"></iframe>'), html);
  for (const src of ['https://evil.example/voice/player?vr=x', 'https://m.dcinside.com.evil.example/voice/player?vr=x', 'javascript:alert(1)', 'https://m.dcinside.com/other?vr=x', 'https://m.dcinside.com/voice/player', 'https://evil@m.dcinside.com/voice/player?vr=x', 'https://m.dcinside.com:8080/voice/player?vr=x']) assert.throws(() => voiceMarkup(`<iframe src="${src}"></iframe>`));
});

test('실패·인증 만료·비정상 응답을 성공으로 오인하지 않는다', () => {
  assert.equal(parseUploadResponse(success).markup, html);
  assert.equal(parseUploadResponse({ result: 'true', cause: html }).markup, html);
  assert.deepEqual(parseUploadResponse([{ result: false, cause: 'certification' }]), { expired: true });
  for (const payload of [null, [], { result: false, cause: '거절됨' }, { result: true, cause: 'not a player' }]) assert.throws(() => parseUploadResponse(payload));
});

test('기존 댓글 보존·중복 방지·글자 수 제한을 적용한다', () => {
  assert.equal(appendVoice('기존 댓글', html), '기존 댓글\n' + html);
  assert.equal(appendVoice(html, html), html);
  assert.throws(() => appendVoice('가'.repeat(399), html, 400), /400자/);
  assert.equal(appendVoice('', html, -1), html);
});

test('네트워크 헤더 규칙은 이 확장프로그램 요청에만 적용한다', () => {
  const rules = networkRules('test-extension-id');
  assert.equal(rules.length, 3);
  for (const rule of rules) {
    assert.deepEqual(rule.condition.initiatorDomains, ['test-extension-id']);
    assert.deepEqual(rule.condition.resourceTypes, ['xmlhttprequest']);
    assert.equal(rule.condition.requestDomains.some(domain => domain === '*' || domain.startsWith('*.')), false);
  }
});

test('임의 URL·쿼리·알림 구독으로의 요청을 차단한다', async () => {
  for (const url of ['https://example.com/', 'https://upload.dcinside.com/other.php', 'https://upload.dcinside.com/_app_vr_board.php?arbitrary=1']) await assert.rejects(limitedFetch(url), /허용되지/);
  await assert.rejects(limitedFetch('https://android.apis.google.com/c2dm/register3', { body: new URLSearchParams({ 'X-gcm.topic': 'unneeded' }) }), /알림/);
});

test('음성 전송은 M4A·갤러리·닉네임·다운로드 옵션으로 구성하고 쿠키를 보내지 않는다', async () => {
  const original = globalThis.fetch;
  let calls = 0;
  try {
    globalThis.fetch = async (url, options) => {
      calls++;
      assert.equal(String(url), 'https://upload.dcinside.com/_app_vr_board.php');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.equal(options.body.get('gall_id'), 'mi$example');
      assert.equal(options.body.get('app_id'), 'fake-app-id');
      assert.equal(options.body.get('name'), '%ED%85%8C%EC%8A%A4%ED%8A%B8+%EC%9D%B4%EB%A6%84');
      assert.equal(options.body.get('upfile').name, 'voice-reply.m4a');
      assert.equal(options.body.get('upfile').type, 'audio/m4a');
      assert.equal(options.body.get('down_chk'), '0');
      return Response.json(success);
    };
    assert.equal(await uploadVoice({ file, target, downloadable: false, authenticate: async () => 'fake-app-id' }), html);
    assert.equal(calls, 1);
  } finally { globalThis.fetch = original; }
});

test('명시적인 인증 만료만 한 번 갱신하고 재시도한다', async () => {
  const original = globalThis.fetch;
  const refreshes = [];
  let calls = 0;
  try {
    globalThis.fetch = async () => Response.json(++calls === 1 ? [{ result: false, cause: 'certification' }] : success);
    const result = await uploadVoice({ file, target, authenticate: async refresh => { refreshes.push(refresh); return 'fake'; } });
    assert.equal(result, html);
    assert.deepEqual(refreshes, [false, true]);
    assert.equal(calls, 2);
  } finally { globalThis.fetch = original; }
});

test('연속 인증 실패·HTTP 실패·응답 유실을 자동으로 계속 업로드하지 않는다', async () => {
  const original = globalThis.fetch;
  try {
    for (const [response, expectedCalls] of [[() => Response.json([{ result: false, cause: 'certification' }]), 2], [() => new Response('down', { status: 503 }), 1], [() => { throw new TypeError('Failed to fetch'); }, 1], [() => new Response('<html>login</html>'), 1]]) {
      let calls = 0;
      globalThis.fetch = async () => { calls++; return response(); };
      await assert.rejects(uploadVoice({ file, target, authenticate: async () => 'fake' }));
      assert.equal(calls, expectedCalls);
    }
  } finally { globalThis.fetch = original; }
});

test('빈 파일·지원하지 않는 업로드 형식은 요청 전에 거부한다', async () => {
  await assert.rejects(uploadVoice({ file: new Blob(), target, authenticate: async () => assert.fail('인증 호출 금지') }));
  await assert.rejects(uploadVoice({ file: new Blob(['data'], { type: 'audio/webm' }), target, authenticate: async () => assert.fail('인증 호출 금지') }));
});

test('Manifest V3와 CSP를 사용하고 불필요한 권한을 요청하지 않는다', async () => {
  const manifest = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url)));
  assert.equal(manifest.manifest_version, 3);
  for (const forbidden of ['tabs', 'cookies', 'debugger', 'webRequest', '<all_urls>', 'unlimitedStorage']) assert.equal(manifest.permissions.includes(forbidden), false);
  assert.equal(manifest.host_permissions.includes('<all_urls>'), false);
  assert.match(manifest.content_security_policy.extension_pages, /script-src 'self'/);
  assert.equal(manifest.externally_connectable, undefined);
  assert.equal(manifest.web_accessible_resources, undefined);
});

test('시간 표시는 음수·분 경계를 처리한다', () => {
  assert.equal(formatTime(-2), '00:00');
  assert.equal(formatTime(59.9), '00:59');
  assert.equal(formatTime(60), '01:00');
});
