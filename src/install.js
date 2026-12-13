import { maxBytes, newer } from './release.js';

// Only installed runtime files are replaced. The source archive, personal
// files and the updater's operating system are outside this set.
export const runtimeFiles = [
  'background.js', 'board.css', 'compose.css', 'content.js', 'encoder.js', 'help.html',
  'panel.css', 'panel.html', 'panel.js', 'portals.css', 'recorder.html', 'recorder.js', 'site.css',
  'site.js', 'style.css', 'update.html', 'update.js', 'update.css', 'THIRD_PARTY_NOTICES.md',
  'icons/16.png', 'icons/32.png', 'icons/48.png', 'icons/128.png',
  'licenses/GPL-3.0.txt', 'licenses/mp4-muxer-MIT.txt', 'manifest.json',
];
const decoder = new TextDecoder('utf-8', { fatal: true });
const invalid = () => { throw new Error('지원하지 않는 설치 파일입니다. 최신 ZIP으로 직접 업데이트하세요.'); };

// tools/package.mjs emits a fixed subset of ZIP: UTF-8 names, raw DEFLATE,
// known sizes, no encryption, no ZIP64 and no data descriptors.
export async function unpack(bytes, version, installed) {
  if (bytes.length > maxBytes || bytes.length < 22 || !newer(version, installed.version)) invalid();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.length);
  const u32 = pos => view.getUint32(pos, true), u16 = pos => view.getUint16(pos, true);
  const end = bytes.length - 22;
  if (u32(end) !== 0x06054b50 || u16(end + 20) || u32(end + 16) + u32(end + 12) !== end) invalid();
  const files = new Map();
  let offset = 0, total = 0, count = 0;
  while (offset < u32(end + 16)) {
    if (++count > 1000 || u32(offset) !== 0x04034b50 || u16(offset + 6) !== 0x800 ||
        u16(offset + 8) !== 8 || u16(offset + 28)) invalid();
    const size = u32(offset + 22), start = offset + 30 + u16(offset + 26);
    const name = decoder.decode(bytes.subarray(offset + 30, start));
    offset = start + u32(offset + 18);
    if (offset > u32(end + 16) || name.includes('..') || name.includes('\\')) invalid();
    if (name === 'README.md' || name.startsWith('source/')) continue;
    if (!runtimeFiles.includes(name) || files.has(name) || !size || (total += size) > maxBytes) invalid();
    const input = new Blob([bytes.subarray(start, offset)]).stream();
    const stream = input.pipeThrough(new DecompressionStream('deflate-raw')).getReader();
    const data = new Uint8Array(size);
    let written = 0;
    try {
      for (;;) {
        const { done, value } = await stream.read();
        if (done) break;
        if (written + value.length > size) invalid();
        data.set(value, written);
        written += value.length;
      }
    } finally { await stream.cancel(); }
    if (written !== size) invalid();
    files.set(name, data);
  }
  if (files.size !== runtimeFiles.length || count !== u16(end + 10)) invalid();
  const manifest = JSON.parse(decoder.decode(files.get('manifest.json')));
  if (manifest.name !== '디시뷰' || manifest.version !== version || manifest.manifest_version !== 3) invalid();
  // New permissions, entry points or different CSP require manual review.
  for (const key of new Set([...Object.keys(installed), ...Object.keys(manifest)])) {
    if (['version','description','name','author','homepage_url'].includes(key)) continue;
    if (JSON.stringify(installed[key]) !== JSON.stringify(manifest[key])) {
      throw new Error('확장 프로그램의 권한이나 구성이 바뀌었습니다. 릴리즈를 확인하고 직접 설치하세요.');
    }
  }
  return files;
}

async function fileAt(directory, name) {
  const parts = name.split('/');
  for (const part of parts.slice(0, -1)) directory = await directory.getDirectoryHandle(part);
  return directory.getFileHandle(parts.at(-1));
}
const contents = async file => new Uint8Array(await (await file.getFile()).arrayBuffer());
const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
async function write(file, bytes) {
  const writer = await file.createWritable();
  try {
    await writer.write(bytes);
    await writer.close();
  } catch (e) {
    await writer.abort().catch(() => {});
    throw e;
  }
}

// Two copies often share a version. Verify this is the directory Chrome
// actually loaded, without ever asking the user for a system path.
export async function verifyFolder(directory, installed) {
  const wrong = new Error('현재 Chrome에 등록한 디시뷰 폴더를 선택하세요. manifest.json이 바로 보여야 합니다.');
  let manifest;
  try { manifest = JSON.parse(decoder.decode(await contents(await fileAt(directory, 'manifest.json')))); }
  catch { throw wrong; }
  if (manifest.name !== '디시뷰' || manifest.version !== installed.version || manifest.manifest_version !== 3) throw wrong;
  const token = crypto.randomUUID();
  const name = 'dcview-check-' + token + '.txt';
  const probe = await directory.getFileHandle(name, { create: true });
  try {
    await write(probe, token);
    const result = await fetch(chrome.runtime.getURL(name), { cache:'no-store' }).catch(() => null);
    if (!result?.ok || await result.text() !== token) throw wrong;
  } finally { await directory.removeEntry(name); }
}

export async function install(directory, files, onProgress) {
  const pending = [], replaced = [];
  // All paths come from the current build, never from the network.
  try {
    for (const name of runtimeFiles) {
      const handle = await fileAt(directory, name);
      const before = await contents(handle);
      const after = files.get(name);
      if (!(after instanceof Uint8Array)) invalid();
      if (same(before, after)) continue;
      const writer = await handle.createWritable();
      pending.push({ handle, writer, before, after });
      await writer.write(after);
    }
    // Nothing has been committed until all streams are ready. Manifest last.
    for (const item of pending) {
      await item.writer.close();
      replaced.push(item);
      if (!same(await contents(item.handle), item.after)) throw new Error('파일 확인 실패');
      onProgress?.(replaced.length, pending.length);
    }
  } catch (error) {
    await Promise.allSettled(pending.slice(replaced.length).map(item => item.writer.abort()));
    const restore = await Promise.allSettled(replaced.reverse().map(item => write(item.handle, item.before)));
    if (restore.some(item => item.status === 'rejected')) {
      throw new Error('일부 파일을 복구할 수 없습니다. 디시뷰를 다시 불러오기 전에 설치 ZIP을 덮어쓰세요.');
    }
    throw error;
  }
}
