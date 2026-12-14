import assert from 'node:assert/strict';
import { voiceOrigins } from '../src/network.js';
import { runtimeFiles } from '../src/install.js';

export const storeFiles = runtimeFiles.filter(name => !name.startsWith('update.'));
export const summary = '디시인사이드 PC에서 새로고침 없이 다음 글과 댓글을 읽고, 마이크로 보이스리플을 달아 보세요. 테마와 글자 크기, 관심 키워드도 직접 고를 수 있습니다.';

export function storeManifest(json) {
  const manifest = JSON.parse(json);
  manifest.description = summary;
  manifest.permissions = manifest.permissions.filter(p => p !== 'alarms');
  const pages = new Set(manifest.content_scripts.flatMap(script => script.matches));
  assert.equal(voiceOrigins.length, 6);
  assert.ok(voiceOrigins.every(origin => manifest.host_permissions.includes(origin) && !pages.has(origin)));
  manifest.optional_host_permissions = voiceOrigins;
  manifest.host_permissions = manifest.host_permissions.filter(host => !voiceOrigins.includes(host));
  assert.ok(manifest.host_permissions.every(host => pages.has(host)));
  return JSON.stringify(manifest, null, 2) + '\n';
}

export function storeHTML(file, html) {
  const output = file === 'panel.html'
    ? html.replace(/^ +<a id="update"[^>]*><\/a>\r?\n/m, '')
    : html.replace(/<!-- manual-update -->[\s\S]*?<!-- \/manual-update -->/, [
      '<h2>업데이트와 권한</h2>',
      '<p>Chrome 웹 스토어에서 새 버전을 자동으로 받습니다. 업데이트 후 열어 둔 디시 탭은 새로고침하세요.</p>',
      '<p>첫 음성 첨부 때만 인증과 업로드에 필요한 사이트 접근을 요청합니다. 거절해도 녹음과 미리듣기, 글 읽기는 계속 이용할 수 있습니다.</p>',
    ].join('\n    '));
  assert.notEqual(output, html, 'Missing channel marker in ' + file);
  assert.doesNotMatch(output, /update\.html|GitHub 다운로드/);
  return output;
}

export function storeNotices(version) {
  return [
    '# 디시뷰 ' + version + ' · Chrome 웹 스토어판',
    '',
    'GPL-3.0-only. 소스와 빌드 도구는 다음 버전별 저장소에서 무료로 받을 수 있습니다.',
    'https://github.com/yechankun/dcinside-view/tree/v' + version,
    'https://github.com/yechankun/dcinside-view/archive/refs/tags/v' + version + '.zip',
    'Node.js 24에서 npm ci 후 DC_RELEASE_VERSION=' + version + ' 환경 변수로 npm run package:store를 실행하세요.',
    '',
    '- @green-1052/dcinside.js 2.0.2 · green1052 및 기여자 · GPL-3.0-only (licenses/GPL-3.0.txt)',
    '  https://registry.npmjs.org/@green-1052/dcinside.js/-/dcinside.js-2.0.2.tgz',
    '- mp4-muxer 5.2.2 · Vanilagy 및 기여자 · MIT (licenses/mp4-muxer-MIT.txt)',
    '  https://registry.npmjs.org/mp4-muxer/-/mp4-muxer-5.2.2.tgz',
    '',
  ].join('\n');
}
