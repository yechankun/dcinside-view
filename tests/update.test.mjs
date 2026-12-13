import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { latest, newer, download } from '../src/release.js';
import { install, runtimeFiles, unpack } from '../src/install.js';

test('정식 새 버전만 숫자순으로 비교한다', () => {
  assert.ok(newer('1.4.10', '1.4.9'));
  assert.ok(newer('2.0.0', '1.99.99'));
  for (const value of ['1.4.1', '1.3.9', '1.4.2-beta', '2.00.0', '1.0.65536', '', null]) {
    assert.equal(newer(value, '1.4.1'), false);
  }
});

test('다른 저장소, 초안, 시험판과 체크섬 오류를 차단한다', async t => {
  const valid = {
    html_url: 'https://github.com/yechankun/dcinside-view/releases/tag/v2.0.0',
    tag_name: 'v2.0.0', draft: false, prerelease: false,
    assets: [{name:'dcinside-view.zip', id:5, size:3, digest:'sha256:' + '0'.repeat(64)}],
  };
  let data = valid;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(options.credentials, 'omit');
    if (url.endsWith('latest')) return Response.json(data);
    assert.equal(url, 'https://api.github.com/repos/yechankun/dcinside-view/releases/assets/5');
    return {ok:true, url, arrayBuffer:async () => new Uint8Array([1,2,3]).buffer};
  });
  await assert.rejects(download(await latest()), /SHA-256/);
  for (const bad of [{draft:true}, {prerelease:true}, {assets:[]}, {html_url:'https://other.example/'}]) {
    data = {...valid,...bad};
    await assert.rejects(latest());
  }
});

test('설치 ZIP에서 실행 파일만 추출하고 권한 변경과 손상된 파일을 거부한다', async () => {
  const zip = await readFile(new URL('../dcinside-view.zip', import.meta.url));
  const actual = JSON.parse(await readFile(new URL('../extension/manifest.json', import.meta.url)));
  const installed = { ...actual, version:'0.0.1' };
  const files = await unpack(zip, actual.version, installed);
  for (const name of runtimeFiles) {
    const original = await readFile(new URL('../extension/' + name, import.meta.url));
    assert.deepEqual(files.get(name), new Uint8Array(original));
  }
  assert.equal(files.has('source/package.json'), false);
  await assert.rejects(unpack(zip, actual.version, {...installed, permissions:[]}), /권한/);
  await assert.rejects(unpack(zip, actual.version, actual));
  await assert.rejects(unpack(zip.subarray(0, zip.length - 1), actual.version, installed));
  const traversal = Buffer.from(zip);
  traversal.write('../outside.js', traversal.indexOf('background.js'));
  await assert.rejects(unpack(traversal, actual.version, installed));
});

test('파일 쓰기에 실패하면 기존 파일을 되돌리고 매니페스트는 맨 마지막에 바꾼다', async () => {
  const changes = new Map(runtimeFiles.map(name => [name, Uint8Array.of(1)]));
  const disk = new Map(runtimeFiles.map(name => [name, Uint8Array.of(0)]));
  const commits = [];
  let fail = true;
  const directory = prefix => ({
    getDirectoryHandle: name => directory(prefix + name + '/'),
    getFileHandle: name => {
      const path = prefix + name;
      return {
        getFile: () => new Blob([disk.get(path)]),
        createWritable: () => {
          let next;
          return {
            async write(bytes) { next = bytes; },
            async close() {
              if (fail && path === 'site.css') throw new Error('읽기 전용');
              disk.set(path, next);
              commits.push(path);
            },
            async abort() {},
          };
        },
      };
    },
  });
  await assert.rejects(install(directory(''), changes), /읽기 전용/);
  assert.ok([...disk.values()].every(data => data[0] === 0));
  fail = false;
  await install(directory(''), changes);
  assert.equal(commits.at(-1), 'manifest.json');
  assert.deepEqual(disk, changes);
});
