import { chromium } from 'playwright-core';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { audio, fixture, listing, number } from './fixtures.mjs';
import { png } from '../tools/icons.mjs';
import { compose } from './layouts.mjs';
import { seedProfile } from '../tests/seed-profile.mjs';

const dir = fileURLToPath(new URL('../artifacts/webstore/extension/',import.meta.url));
const samples = path.resolve(dir,'../captures');
const output = fileURLToPath(new URL('./assets/',import.meta.url));
await mkdir(samples,{recursive:true});
await mkdir(output,{recursive:true});
const executablePath = process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() :
  process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const context = await chromium.launchPersistentContext('',{
  executablePath, headless:true, deviceScaleFactor:2,
  args:['--disable-extensions-except='+dir,'--load-extension='+dir,'--no-first-run'],
});
context.setDefaultTimeout(8000);
try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const origin = 'chrome-extension://' + new URL(worker.url()).hostname;
  await context.route(/^https?:/,fixture);
  const settings = { enabled:true, theme:'light', interest:'바다, 기차', exclude:'스포', compact:false, size:'normal' };
  await seedProfile(worker,{reading:settings},true);
  async function open(url, width, height) {
    const page = await context.newPage();
    await page.setViewportSize({width,height});
    await page.goto(url);
    return page;
  }
  async function capture(page, name, fullPage=false) {
    await page.mouse.move(0,0);
    await page.evaluate(()=>document.fonts.ready);
    await page.screenshot({path:path.join(samples,name+'.png'),fullPage,animations:'disabled',scale:'css'});
    await page.screenshot({path:path.join(samples,name+'@2x.png'),fullPage,animations:'disabled'});
  }
  const page = await open(listing,1184,648);
  await page.waitForSelector('[data-dcr-tools]');
  const choose = async (i, first=false) => {
    if(first) await page.click('tr[data-no="'+number(i)+'"] .gall_tit a:first-child');
    else await page.click('.dcr-entries a[href*="no='+number(i)+'"]');
    await page.waitForSelector('[data-dcr-pane-shell]:not([aria-busy])');
    const pane=page.frameLocator('.dcr-pane-body > iframe');
    await pane.locator('.title_subject').waitFor();
    await pane.locator('body').evaluate(async e=>{await Promise.all(Array.from(e.querySelectorAll('img'),img=>img.decode()));});
    return pane;
  };
  await choose(2,true);
  await capture(page,'split');
  const comment = await choose(4);
  const pending = context.waitForEvent('page');
  await comment.locator('[data-dc-voice-button]').click();
  const recorder = await pending;
  await recorder.setViewportSize({width:470,height:830});
  await recorder.waitForSelector('#file:enabled',{state:'attached'});
  await recorder.locator('#file').setInputFiles({name:'아침 파도.wav',mimeType:'audio/wav',buffer:audio()});
  await recorder.waitForSelector('#attach:enabled');
  await recorder.waitForFunction(()=>Number.isFinite(document.querySelector('audio').duration));
  await capture(recorder,'wave',true);
  await capture(page,'reply');
  await recorder.close();
  const filter = await open(listing,1184,646);
  await filter.click('[data-scope=info]');
  await capture(filter,'filter');
  await filter.click('[data-scope=interest]');
  await capture(filter,'interest');
  await filter.close();
  const panel = await open(origin+'/panel.html',380,592);
  await panel.waitForSelector('#enabled:checked');
  await capture(panel,'settings',true);
  await panel.locator('label:has(input[value=dark])').click();
  await page.waitForSelector('html[data-dcr-theme=dark]');
  await choose(5);
  await capture(page,'dark');
  await writeFile(path.join(output,'icon-128.png'),png(128,15));
  await compose({context,samples,output});
} finally {
  await context.close();
}
