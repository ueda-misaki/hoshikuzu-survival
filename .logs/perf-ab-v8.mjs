// A/B: max-density frame times with sprite animation ON vs OFF (demo toggle).
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const target = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html');
target.searchParams.set('demo', '');
const browser = await puppeteer.launch({ executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu'] });

async function tap(page, id) {
  await page.waitForFunction(i => window.__hoshikuzuDebug?.button(i), { timeout: 8000 }, id);
  const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id);
  await page.touchscreen.tap(p.x, p.y);
}

async function runVariant(animOff) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await page.evaluateOnNewDocument(() => {
    window.__ft = []; let prev;
    const native = window.requestAnimationFrame;
    window.requestAnimationFrame = cb => native.call(window, ts => {
      cb(ts);
      if (prev !== undefined && window.__measuring) window.__ft.push(ts - prev);
      prev = ts;
    });
  });
  await page.goto(target.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });
  await tap(page, 'tab-weapons');
  for (const id of ['senbei', 'vacuum', 'laser', 'sugar']) {
    await tap(page, `demo-lv-${id}`); await tap(page, `demo-lv-${id}`);
    await tap(page, `weapon-${id}`);
  }
  await tap(page, 'tab-events');
  await tap(page, 'clear');
  await tap(page, 'moving');
  if (animOff) { await tap(page, 'tab-effects'); await tap(page, 'demo-anim'); }
  await page.evaluate(() => {
    const H = window.Hoshikuzu, w = H.gameplay.world;
    for (let i = 0; i < 150; i++) {
      const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 500;
      H.addDummy(w, 'slime', w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r);
    }
    H.spawnBoss(w);
  });
  await sleep(1500);
  await page.evaluate(() => { window.__ft = []; window.__measuring = true; });
  await sleep(15000);
  const ft = await page.evaluate(() => window.__ft);
  await page.close();
  const sorted = ft.slice().sort((a, b) => a - b);
  const pct = p => sorted[Math.ceil(sorted.length * p) - 1];
  return { frames: ft.length, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99) };
}

console.log('anim ON :', JSON.stringify(await runVariant(false)));
console.log('anim OFF:', JSON.stringify(await runVariant(true)));
await browser.close();
