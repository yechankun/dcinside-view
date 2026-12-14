import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { buildVersion } from '../tools/version.mjs';
import { storeFiles, summary } from '../tools/webstore.mjs';
import { voiceOrigins } from '../src/network.js';
import { seal, openValue } from '../src/profile.js';
import { graphics, screenshots, privacy, description } from './fields.mjs';

const root=new URL('../',import.meta.url);
const read=path=>readFile(new URL(path,root));
const folder='artifacts/webstore/kit/01-upload/';
const archive=await read(folder+'dcview-store.zip');
const files=new Map();
let offset=0;
while(archive.readUInt32LE(offset)===0x04034b50) {
  const length=archive.readUInt32LE(offset+18);
  const end=offset+30+archive.readUInt16LE(offset+26);
  const name=archive.toString('utf8',offset+30,end);
  assert.ok(!files.has(name));
  files.set(name,inflateRawSync(archive.subarray(end,end+length)));
  offset=end+length;
}
const manifest=JSON.parse(files.get('manifest.json'));
test('제출 ZIP의 파일 목록·빌드 결과·SHA-256이 일치한다',async()=>{
  assert.equal(archive.readUInt32LE(offset),0x02014b50);
  assert.deepEqual([...files.keys()],[...storeFiles].sort());
  for(const [name,bytes] of files) assert.deepEqual(bytes,await read('artifacts/webstore/extension/'+name));
  const digest=createHash('sha256').update(archive).digest('hex');
  assert.equal(String(await read(folder+'dcview-store.zip.sha256')).trim(),digest+'  dcview-store.zip');
  assert.equal(manifest.version,buildVersion());
  assert.equal(manifest.manifest_version,3);
  assert.equal(manifest.name,'디시뷰');
  assert.equal(manifest.description,summary);
  assert.ok(summary.length<=132 && description.length<16000);
  assert.ok(files.get('THIRD_PARTY_NOTICES.md').includes('/v'+manifest.version));
});
test('GitHub 자체 업데이트·원격 코드·개발자 모드 전용 권한을 내보내지 않는다',()=>{
  assert.deepEqual(manifest.permissions,['storage','declarativeNetRequestWithHostAccess']);
  assert.equal(manifest.update_url,undefined);
  assert.equal(manifest.key,undefined);
  assert.equal(manifest.host_permissions.length,12);
  assert.ok(manifest.host_permissions.every(h=>/^https:\/\/[a-z0-9]+\.dcinside\.com\/\*$/.test(h)));
  assert.deepEqual(manifest.optional_host_permissions,voiceOrigins);
  assert.equal(voiceOrigins.length,6);
  for(const [name,bytes] of files) {
    if (!/\.(js|html|json)$/.test(name)) continue;
    assert.doesNotMatch(String(bytes),/api\.github\.com|release-assets|update\.html|showDirectoryPicker|chrome\.(alarms|management)|__WEBSTORE__|\beval\(|new Function\(|<script[^>]*src=["']https?:/i);
  }
  for(const page of ['panel','help','recorder']) assert.ok(files.get(page+'.html').includes(privacy));
  assert.ok(files.get('recorder.js').includes('chrome.permissions.request'));
  assert.ok(files.get('background.js').includes('TRUSTED_CONTEXTS'));
});
test('설정과 기기 인증 정보에 매번 다른 IV와 항목별 인증을 적용한다',async()=>{
  const secret=await crypto.subtle.generateKey({name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  const original={text:'책갈피와 검색어'.repeat(20000)};
  const first=await seal('saved',original,secret);
  assert.notDeepEqual(first,await seal('saved',original,secret));
  assert.deepEqual(await openValue('saved',first,secret),original);
  await assert.rejects(openValue('voiceDevice',first,secret));
  first.iv[0]^=1;
  await assert.rejects(openValue('saved',first,secret));
});
test('아이콘·프로모션 이미지·스크린샷 5장의 크기와 PNG 형식',async()=>{
  assert.equal(screenshots.length,5);
  for (const name of graphics) {
    const image=await read('store/assets/'+name+'.png');
    assert.equal(image.toString('ascii',1,4),'PNG');
    const size=name.startsWith('icon')?[128,128]:name.startsWith('promo')?[440,280]:name.startsWith('marquee')?[1400,560]:[1280,800];
    assert.deepEqual([image.readUInt32BE(16),image.readUInt32BE(20)],size);
    assert.equal(image[24],8);
    assert.equal(image[25],name.startsWith('icon')?6:2);
  }
});
