import { build } from 'esbuild';
import { cp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { icons } from './icons.mjs';
import { buildVersion, withVersion } from './version.mjs';
import { storeManifest, storeHTML, storeNotices } from './webstore.mjs';

const root = new URL('../', import.meta.url);
export const webstore = process.argv.includes('--webstore');
export const output = new URL(webstore ? 'artifacts/webstore/extension/' : 'extension/', root);
export const version = buildVersion();
await mkdir(output, { recursive: true });
await cp(new URL('static/', root), output, {
  recursive: true, filter: path => !webstore || !/[/\\]update\.(?:html|css)$/.test(path),
});
const manifest = new URL('manifest.json', output);
const json = withVersion(await readFile(manifest), version);
await writeFile(manifest, webstore ? storeManifest(json) : json);
if (webstore) {
  for (const file of ['help.html', 'panel.html']) {
    const url = new URL(file, output);
    await writeFile(url, storeHTML(file, await readFile(url, 'utf8')));
  }
}
for (const [entry, format] of [['background', 'esm'], ['site', 'iife'], ['panel', 'esm'], ['update', 'esm'], ['content', 'iife'], ['recorder', 'esm'], ['encoder', 'iife']]) {
  if (webstore && entry === 'update') continue;
  await build({
    entryPoints: [fileURLToPath(new URL(`src/${entry}.js`, root))],
    outfile: fileURLToPath(new URL(`${entry}.js`, output)),
    bundle: true, platform: 'browser', format, target: 'chrome126', legalComments: 'eof',
    define: { __WEBSTORE__: String(webstore) },
    // Fold channel guards so an inactive updater is never shipped in the store.
    minifySyntax: ['background', 'panel', 'recorder'].includes(entry),
    sourcemap: false, charset: 'utf8',
  });
}
await icons(new URL('icons/', output));
await mkdir(new URL('licenses/', output), { recursive: true });
await rm(new URL('licenses/LGPL-3.0.txt', output), { force: true });
await copyFile(new URL('LICENSE', root), new URL('licenses/GPL-3.0.txt', output));
await copyFile(new URL('node_modules/mp4-muxer/LICENSE', root), new URL('licenses/mp4-muxer-MIT.txt', output));
const notices = new URL('THIRD_PARTY_NOTICES.md', output);
if (webstore) await writeFile(notices, storeNotices(version));
else await copyFile(new URL('THIRD_PARTY_NOTICES.md', root), notices);
console.log('Built unpacked extension:', fileURLToPath(output));
