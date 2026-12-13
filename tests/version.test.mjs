import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { greatestTag, nextVersion, validVersion, withVersion } from '../tools/version.mjs';

test('첫 릴리즈, 자동 패치 증가와 명시적인 버전 올리기', () => {
  assert.equal(nextVersion('1.4.0'), '1.4.0');
  assert.equal(nextVersion('1.4.0', 'v1.4.0'), '1.4.1');
  assert.equal(nextVersion('1.4.0', 'v1.4.9'), '1.4.10');
  assert.equal(nextVersion('2.0.0', 'v1.4.9'), '2.0.0');
  assert.throws(() => nextVersion('1.0.0', 'v1.0.65535'));
});

test('릴리즈 태그는 숫자순으로 비교하고 올바른 Chrome 버전만 사용한다', () => {
  assert.equal(greatestTag(['v1.10.1', 'v1.9.40', 'v2.0.0-beta', 'v2', 'v1.10.11', 'v1.10.9']), 'v1.10.11');
  for (const bad of ['0.0.0', '01.0.1', '1.1.65536', '0.1.2+dev', '1.2.3\nx']) assert.equal(validVersion(bad), false);
});

test('배포용 매니페스트와 ZIP 소스에 동일한 버전이 들어간다', () => {
  for (const file of ['package.json', 'static/manifest.json', 'package-lock.json']) {
    const lock = file === 'package-lock.json';
    const data = readFileSync(new URL('../' + file, import.meta.url));
    const stamped = JSON.parse(withVersion(data, '2.4.7', lock));
    assert.equal(stamped.version, '2.4.7');
    if (lock) assert.equal(stamped.packages[''].version, '2.4.7');
  }
  assert.throws(() => withVersion('{"version":"wrong"}', '1.0.1'));
});
