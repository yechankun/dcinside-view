// Opt-in integration probe. --upload sends one synthesized tone as an unattached
// voice asset and fills the textarea; it NEVER clicks DCInside's submit button.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { chromium } from 'playwright-core';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'artifacts', 'live');
await mkdir(output, { recursive: true });
const extension = path.join(root, 'extension');
const context = await chromium.launchPersistentContext('', {
  executablePath: process.env.DC_VIEW_BROWSER === 'chromium' ? chromium.executablePath() : process.env.DC_VIEW_BROWSER || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  headless: true,
  args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`, '--no-first-run'],
});

try {
  const worker = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker', { timeout: 20000 });
  const page = await context.newPage();
  await page.goto('https://gall.dcinside.com/mgallery/board/view/?id=250&no=14601', { waitUntil: 'domcontentloaded' });
  await page.locator('[data-dc-voice-button]').first().waitFor({ timeout: 30000 });
  const pending = context.waitForEvent('page');
  await page.locator('[data-dc-voice-button]').first().click();
  const popup = await pending;
  await popup.setViewportSize({ width: 490, height: 780 });
  await popup.waitForFunction(() => document.getElementById('state-badge')?.textContent === '대기 중');
  const auth = await popup.evaluate(async () => {
    const ticket = new URLSearchParams(location.search).get('ticket');
    const result = await chrome.runtime.sendMessage({ type: 'AUTHENTICATE', ticket });
    return { ok: result.ok, error: result.error, receivedAppId: Boolean(result.appId) };
  });
  console.log('Live browser authentication:', JSON.stringify(auth));
  assert.ok(auth.ok && auth.receivedAppId, auth.error || 'authentication failed');
  let uploaded = false;
  let voiceBytes;
  if (process.argv.includes('--upload')) {
    // A quarter-second, quiet 440 Hz tone generated locally, with no microphone.
    const samples = 11025, bytes = Buffer.alloc(44 + samples * 2);
    bytes.write('RIFF'); bytes.writeUInt32LE(bytes.length - 8, 4); bytes.write('WAVEfmt ', 8); bytes.writeUInt32LE(16, 16);
    bytes.writeUInt16LE(1, 20); bytes.writeUInt16LE(1, 22); bytes.writeUInt32LE(44100, 24); bytes.writeUInt32LE(88200, 28); bytes.writeUInt16LE(2, 32); bytes.writeUInt16LE(16, 34); bytes.write('data', 36); bytes.writeUInt32LE(samples * 2, 40);
    for (let i = 0; i < samples; i++) bytes.writeInt16LE(Math.round(Math.sin(i * 2 * Math.PI * 440 / 44100) * 1000), 44 + i * 2);
    await popup.locator('#file').setInputFiles({ name: 'extension-integration-test.wav', mimeType: 'audio/wav', buffer: bytes });
    await popup.waitForFunction(() => document.getElementById('state-badge').textContent === '준비 완료');
    await popup.locator('#attach').click();
    await popup.waitForFunction(() => ['첨부 완료', '준비 완료'].includes(document.getElementById('state-badge').textContent), null, { timeout: 120000 });
    const status = await popup.locator('#status').textContent();
    uploaded = (await popup.locator('#state-badge').textContent()) === '첨부 완료';
    console.log('Live voice upload:', JSON.stringify({ ok: uploaded, status }));
    if (uploaded) {
      const attachment = await page.locator('textarea[id^="memo_"]').first().inputValue();
      assert.match(attachment, /https:\/\/m\.dcinside\.com\/voice\/player\?vr=/);
      const playerUrl = attachment.match(/src="([^"]+)"/)[1];
      const player = await context.newPage();
      await player.goto(playerUrl, { waitUntil: 'domcontentloaded' });
      await writeFile(path.join(output, 'player-check.txt'), await player.title());
      voiceBytes = await popup.locator('#file-info').textContent();
    }
    await popup.screenshot({ path: path.join(output, 'live-upload.png'), fullPage: true, animations: 'disabled' });
    assert.ok(uploaded, status);
  }
  await writeFile(path.join(output, 'results.json'), JSON.stringify({ authenticated: true, uploaded, voiceBytes, browser: context.browser().version(), publicCommentsPosted: 0 }, null, 2));
  console.log('No public comment was posted.');
} finally { await context.close(); }
