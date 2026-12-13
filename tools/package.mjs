import { version } from './build.mjs';
import { withVersion } from './version.mjs';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { deflateRawSync } from 'node:zlib';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const entries = [];
async function add(url, name) {
  let data = await readFile(url);
  if (['source/static/manifest.json', 'source/package.json', 'source/package-lock.json'].includes(name)) {
    data = withVersion(data, version, name === 'source/package-lock.json');
  }
  entries.push({ name, data });
}
async function tree(url, prefix) {
  const children = await readdir(url, { withFileTypes: true });
  for (const child of children.sort((a, b) => a.name.localeCompare(b.name))) {
    const path = new URL(encodeURIComponent(child.name) + (child.isDirectory() ? '/' : ''), url);
    if (child.isDirectory()) await tree(path, prefix + child.name + '/');
    else if (child.isFile()) await add(path, prefix + child.name);
  }
}

await tree(new URL('extension/', root), '');
await add(new URL('README.md', root), 'README.md');
for (const directory of ['src', 'static', 'tools', 'tests']) await tree(new URL(directory + '/', root), 'source/' + directory + '/');
for (const file of ['package.json', 'package-lock.json', 'LICENSE', 'README.md', 'THIRD_PARTY_NOTICES.md']) await add(new URL(file, root), 'source/' + file);
await tree(new URL('node_modules/@green-1052/dcinside.js/', root), 'source/third_party/dcinside.js/');
await tree(new URL('node_modules/mp4-muxer/', root), 'source/third_party/mp4-muxer/');

function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1)); }
  return (crc ^ -1) >>> 0;
}

const parts = [], central = [];
let offset = 0;
// Fixed release date makes archives reproducible from the same source.
const date = ((2026 - 1980) << 9) | (12 << 5) | 13;
for (const entry of entries) {
  const name = Buffer.from(entry.name, 'utf8');
  const compressed = deflateRawSync(entry.data);
  const crc = crc32(entry.data);
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x800, 6); local.writeUInt16LE(8, 8); local.writeUInt16LE(date, 12);
  local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(entry.data.length, 22); local.writeUInt16LE(name.length, 26);
  parts.push(local, name, compressed);
  const record = Buffer.alloc(46);
  record.writeUInt32LE(0x02014b50, 0); record.writeUInt16LE(20, 4); record.writeUInt16LE(20, 6); record.writeUInt16LE(0x800, 8); record.writeUInt16LE(8, 10); record.writeUInt16LE(date, 14);
  record.writeUInt32LE(crc, 16); record.writeUInt32LE(compressed.length, 20); record.writeUInt32LE(entry.data.length, 24); record.writeUInt16LE(name.length, 28); record.writeUInt32LE(offset, 42);
  central.push(record, name);
  offset += local.length + name.length + compressed.length;
}
const directory = Buffer.concat(central);
const end = Buffer.alloc(22);
end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(offset, 16);
const archive = Buffer.concat([...parts, directory, end]);
const output = new URL('dcinside-view.zip', root);
await writeFile(output, archive);
const checksum = createHash('sha256').update(archive).digest('hex');
await writeFile(new URL('dcinside-view.zip.sha256', root), checksum + '  dcinside-view.zip\n');
console.log(`Packaged ${entries.length} files, ${(archive.length / 1024).toFixed(1)}KB: ${fileURLToPath(output)}`);
console.log('Version:', version, 'SHA-256:', checksum);
