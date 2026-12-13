import assert from 'node:assert/strict';
import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { runtimeFiles } from '../src/install.js';

const root = new URL('../', import.meta.url);
const zip = await readFile(new URL('dcinside-view.zip', root));
const manifest = JSON.parse(await readFile(new URL('extension/manifest.json', root)));
const installed = { ...manifest, version:'0.0.1' };
const executablePath = process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() :
  process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
await mkdir(new URL('artifacts/', root), { recursive:true });
const directory = await mkdtemp(fileURLToPath(new URL('../artifacts/update-', import.meta.url)));
await cp(new URL('extension/', root), directory, { recursive:true });
await writeFile(directory + '/manifest.json', JSON.stringify(installed));
const context = await chromium.launchPersistentContext('', {
  executablePath, headless:true,
  args:['--disable-extensions-except=' + directory, '--load-extension=' + directory],
});
context.setDefaultTimeout(7000);
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const extension = 'chrome-extension://' + new URL(worker.url()).hostname;
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let downloads = 0;
  await page.route('https://api.github.com/**', route => {
    const url = route.request().url();
    const headers = { 'Access-Control-Allow-Origin':'*' };
    if (url.endsWith('/latest')) return route.fulfill({ headers, json:{
      draft:false, prerelease:false, tag_name:'v' + manifest.version,
      html_url:'https://github.com/yechankun/dcinside-view/releases/tag/v' + manifest.version,
      assets:[{ name:'dcinside-view.zip', id:123, size:zip.length,
        digest:'sha256:' + createHash('sha256').update(zip).digest('hex') }],
    } });
    assert.ok(url.endsWith('/assets/123'));
    downloads++;
    return route.fulfill({ headers, body:zip, contentType:'application/octet-stream' });
  });
  // Exercise real browser file handles in an isolated origin-private directory.
  // No OS picker, permission UI, external network or user files are involved.
  await page.addInitScript(({ installed, runtimeFiles }) => {
    if (!location.pathname.endsWith('update.html')) return;
    chrome.permissions.contains = async () => false;
    chrome.permissions.request = async () => true;
    chrome.runtime.reload = () => { document.documentElement.dataset.reloaded = 'yes'; };
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (path, options) => {
      if (!String(path).includes('/dcview-check-')) return originalFetch(path, options);
      const root = await navigator.storage.getDirectory();
      const probe = await root.getFileHandle(new URL(path).pathname.slice(1));
      return new Response(await probe.getFile());
    };
    window.showDirectoryPicker = async () => {
      const folder = await navigator.storage.getDirectory();
      for (const name of runtimeFiles) {
        const parts = name.split('/');
        let directory = folder;
        if (parts.length === 2) directory = await folder.getDirectoryHandle(parts[0], {create:true});
        const file = await directory.getFileHandle(parts.at(-1), {create:true});
        const out = await file.createWritable();
        await out.write(name === 'manifest.json' ? JSON.stringify(installed) : 'old');
        await out.close();
      }
      return folder;
    };
  }, { installed, runtimeFiles });
  await page.goto(extension + '/update.html');
  await page.waitForSelector('#apply:visible');
  assert.equal(await worker.evaluate(() => chrome.action.getBadgeText({})), '↑');
  assert.equal(downloads, 0);
  await page.click('#apply');
  await page.waitForFunction(() => document.querySelector('#apply').textContent.includes('선택'));
  assert.equal(downloads, 0);
  await page.click('#apply');
  await page.waitForFunction(() => document.documentElement.dataset.reloaded || document.querySelector('#manual').open);
  assert.equal(await page.getAttribute('html', 'data-reloaded'), 'yes', await page.innerText('main'));
  const final = await page.evaluate(async () => {
    const folder = await navigator.storage.getDirectory();
    const file = await folder.getFileHandle('manifest.json');
    return JSON.parse(await (await file.getFile()).text());
  });
  assert.deepEqual(final, manifest);
  assert.equal(downloads, 1);
  assert.deepEqual(errors, []);
  console.log('Release badge, opt-in, ZIP verification, browser file writes and reload request passed');
} finally { await context.close(); }
