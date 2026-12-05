// QA: corrupted-save fallback (unparseable JSON) + newer-version preservation.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const target = pathToFileURL(resolve('index.html')).href;
// Case 1: unparseable JSON -> corrupt-<ts> backup + defaults rewritten, no fatal
const p1 = await browser.newPage();
await p1.goto(target, { waitUntil: 'load', timeout: 20000 });
await sleep(1200);
await p1.evaluate(() => localStorage.setItem('hoshikuzu-survival-save', '{broken json!!!'));
await p1.reload({ waitUntil: 'load' });
await sleep(2500);
const c1 = await p1.evaluate(() => {
  const keys = Object.keys(localStorage);
  const corruptKey = keys.find(k => k.includes('-corrupt-'));
  return { current: JSON.parse(localStorage.getItem('hoshikuzu-survival-save')),
    corruptKey, corruptRaw: corruptKey ? localStorage.getItem(corruptKey) : null,
    fatal: window.__hoshikuzuDebug?.state?.fatal };
});
console.log(`corrupt: version=${c1.current.version} dust=${c1.current.dust} backupKey=${c1.corruptKey} backupRawOk=${c1.corruptRaw === '{broken json!!!'} fatal=${c1.fatal}`);
await p1.close();
// Case 2: structurally invalid v1 (negative dust) -> same corrupt path
const p2 = await browser.newPage();
await p2.goto(target, { waitUntil: 'load', timeout: 20000 });
await sleep(1200);
await p2.evaluate(() => localStorage.setItem('hoshikuzu-survival-save',
  JSON.stringify({ version: 1, dust: -50, totalDust: 0, nodes: {}, stats: {}, endless: { unlocked: false, records: [] }, settings: { voice: true } })));
await p2.reload({ waitUntil: 'load' });
await sleep(2500);
const c2 = await p2.evaluate(() => {
  const keys = Object.keys(localStorage);
  return { dust: JSON.parse(localStorage.getItem('hoshikuzu-survival-save')).dust,
    corruptKeys: keys.filter(k => k.includes('-corrupt-')).length,
    fatal: window.__hoshikuzuDebug?.state?.fatal };
});
console.log(`invalid-v1: dust=${c2.dust} corruptBackups=${c2.corruptKeys} fatal=${c2.fatal}`);
await browser.close();
