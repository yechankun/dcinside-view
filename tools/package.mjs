import { version, webstore, output } from './build.mjs';
import { withVersion } from './version.mjs';
import { readFile, readdir, writeFile, mkdir } from 'node:fs/promises';
import { zip } from './zip.mjs';
import { storeFiles } from './webstore.mjs';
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

if (webstore) {
  for (const name of [...storeFiles].sort()) await add(new URL(name, output), name);
} else {
  await tree(new URL('extension/', root), '');
  await add(new URL('README.md', root), 'README.md');
  for (const directory of ['src', 'static', 'tools', 'tests']) await tree(new URL(directory + '/', root), 'source/' + directory + '/');
  for (const file of ['package.json', 'package-lock.json', 'LICENSE', 'README.md', 'PRIVACY.md', 'THIRD_PARTY_NOTICES.md']) await add(new URL(file, root), 'source/' + file);
  await tree(new URL('node_modules/@green-1052/dcinside.js/', root), 'source/third_party/dcinside.js/');
  await tree(new URL('node_modules/mp4-muxer/', root), 'source/third_party/mp4-muxer/');
}

const archive = zip(entries);
const dir = webstore ? new URL('artifacts/webstore/kit/01-upload/', root) : root;
await mkdir(dir, { recursive: true });
const filename = webstore ? 'dcview-store.zip' : 'dcinside-view.zip';
const dest = new URL(filename, dir);
await writeFile(dest, archive);
const checksum = createHash('sha256').update(archive).digest('hex');
await writeFile(new URL(filename + '.sha256', dir), checksum + '  ' + filename + '\n');
console.log(`Packaged ${entries.length} files, ${(archive.length / 1024).toFixed(1)}KB: ${fileURLToPath(dest)}`);
console.log('Version:', version, 'SHA-256:', checksum);
