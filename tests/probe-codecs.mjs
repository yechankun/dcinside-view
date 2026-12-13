import { chromium } from 'playwright-core';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const extension = fileURLToPath(new URL('../extension/', import.meta.url));
const profile = await mkdtemp(path.join(tmpdir(), 'dcview-codecs-'));
const context = await chromium.launchPersistentContext(profile, { executablePath: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', headless: true, args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`] });
try {
  const sw = context.serviceWorkers()[0] || await context.waitForEvent('serviceworker');
  const page = await context.newPage();
  await page.goto(new URL('help.html', sw.url()).href);
  console.log(JSON.stringify(await page.evaluate(async () => ({
    encoder: typeof AudioEncoder,
    aac: typeof AudioEncoder !== 'undefined' ? await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate: 44100, numberOfChannels: 1, bitrate: 128000 }) : null,
    mediaRecorderMp4: MediaRecorder.isTypeSupported('audio/mp4;codecs=mp4a.40.2'),
    userAgent: navigator.userAgent,
  })), null, 2));
} finally { await context.close(); }
