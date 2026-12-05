import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true });
const target = pathToFileURL(resolve('index.html'));
target.searchParams.set('demo', '');
await page.goto(target.href, { waitUntil: 'load', timeout: 20_000 });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 8000 });
await sleep(3000);
const entries = await page.evaluate(() => window.__hoshikuzuDebug.entries.map(e => `${e.type}: ${e.message}`).slice(0, 12));
console.log(entries.join('\n') || '(no entries)');
await browser.close();
