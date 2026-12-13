import { build } from 'esbuild';
import { cp, mkdir, copyFile, readFile, writeFile, rm } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { icons } from './icons.mjs';
import { buildVersion, withVersion } from './version.mjs';

const root = new URL('../', import.meta.url);
const output = new URL('extension/', root);
export const version = buildVersion();
await mkdir(output, { recursive: true });
await cp(new URL('static/', root), output, { recursive: true });
const manifest = new URL('manifest.json', output);
await writeFile(manifest, withVersion(await readFile(manifest), version));
for (const [entry, format] of [['background', 'esm'], ['site', 'iife'], ['panel', 'esm'], ['update', 'esm'], ['content', 'iife'], ['recorder', 'esm'], ['encoder', 'iife']]) {
  await build({
    entryPoints: [fileURLToPath(new URL(`src/${entry}.js`, root))],
    outfile: fileURLToPath(new URL(`${entry}.js`, output)),
    bundle: true, platform: 'browser', format, target: 'chrome126', legalComments: 'eof',
    minify: false, sourcemap: false, charset: 'utf8',
  });
}
await icons(new URL('icons/', output));
await mkdir(new URL('licenses/', output), { recursive: true });
await rm(new URL('licenses/LGPL-3.0.txt', output), { force: true });
await copyFile(new URL('LICENSE', root), new URL('licenses/GPL-3.0.txt', output));
await copyFile(new URL('node_modules/mp4-muxer/LICENSE', root), new URL('licenses/mp4-muxer-MIT.txt', output));
await copyFile(new URL('THIRD_PARTY_NOTICES.md', root), new URL('THIRD_PARTY_NOTICES.md', output));
console.log('Built unpacked extension:', fileURLToPath(output));
