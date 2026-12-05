// Focused reproduction: does an upgrade choice get resolved while the tab is backgrounded?
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const base = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html').href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
await page.goto(base, { waitUntil: 'load' });
await sleep(2500);
const state = () => page.evaluate(() => window.__hoshikuzuDebug.state);
const tapBtn = async id => { const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id); if (!p) return false; await page.touchscreen.tap(p.x, p.y); return true; };
await tapBtn('start');
await sleep(1500);
// instrument: wrap gameplay.choose to record caller stack + wall time
await page.evaluate(() => {
  const g = window.Hoshikuzu.gameplay;
  window.__chooseLog = [];
  const orig = g.choose.bind(g);
  g.choose = (...args) => { window.__chooseLog.push({ at: Date.now(), stack: new Error().stack.split('\n').slice(1, 5).join(' | ') }); return orig(...args); };
});
await page.evaluate(() => window.__hoshikuzuDebug.grantXp());
let s;
for (let j = 0; j < 40; j++) { s = await state(); if (s?.phase === 'upgrade') break; await sleep(500); }
console.log('reached phase:', s?.phase, 'time:', s?.time);
const other = await browser.newPage(); await other.goto('about:blank'); await other.bringToFront();
console.log('backgrounded at', Date.now());
await sleep(4000);
await page.bringToFront();
console.log('foregrounded at', Date.now());
await sleep(600);
s = await state();
console.log('after: phase:', s?.phase, 'time:', s?.time);
console.log('chooseLog:', JSON.stringify(await page.evaluate(() => window.__chooseLog), null, 1));
await browser.close();
