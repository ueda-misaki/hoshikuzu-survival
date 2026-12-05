// QA: save migration guard under file:// (HTTP/WebGL check happens on the live Pages URL after publish)
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const page = await browser.newPage();
const target = pathToFileURL(resolve('index.html')).href;
await page.goto(target, { waitUntil: 'load', timeout: 20000 });
await sleep(1500);
await page.evaluate(() => {
  localStorage.setItem('hoshikuzu-survival-save', JSON.stringify({ version: 99, dust: 12345 }));
});
await page.reload({ waitUntil: 'load' });
await sleep(2500);
const mig = await page.evaluate(() => ({
  current: localStorage.getItem('hoshikuzu-survival-save'),
  backup: localStorage.getItem('hoshikuzu-survival-save-backup'),
  fatal: window.__hoshikuzuDebug?.state?.fatal
}));
const cur = JSON.parse(mig.current);
console.log(`migration: version99/dust12345 -> version=${cur.version} dust=${cur.dust} backupHasOld=${!!mig.backup && mig.backup.includes('12345')} fatal=${mig.fatal}`);
await browser.close();
