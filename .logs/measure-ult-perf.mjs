// Coordinator-side ult-density frame-time measurement (Iteration 8).
// Same workload as tools/perf-profile.mjs --ult (390x844, CPU 4x throttle,
// 4 weapons Lv3, 150 moving slime dummies in a disk, boss summoned, player
// drags in a circle, vacuum ultimate recast whenever idle), but the crowd
// count is REPORTED (min sampled) instead of gated: the vacuum ultimate's
// designed knockback legitimately displaces dummies outside the view band.
// The pre-registered budget still applies to the result: p95 <= 125 ms.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const WINDOW_MS = 30_000;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true,
  args: ['--no-sandbox', '--disable-gpu']
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true });
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.evaluateOnNewDocument(windowMs => {
  const nativeRequest = window.requestAnimationFrame;
  window.__mt = { times: [], startedAt: null, finished: false };
  let previous;
  window.requestAnimationFrame = function (callback) {
    return nativeRequest.call(window, function (timestamp) {
      callback.call(this, timestamp);
      if (timestamp === previous) return;
      const mt = window.__mt;
      if (mt.startedAt === null) {
        const state = window.__hoshikuzuDebug?.state;
        if (state?.boss && state.hud.warning && !state.hud.boss) mt.startedAt = timestamp;
      }
      if (mt.startedAt !== null && !mt.finished) {
        if (timestamp > mt.startedAt + windowMs) mt.finished = true;
        else if (previous >= mt.startedAt) mt.times.push(timestamp - previous);
      }
      previous = timestamp;
    });
  };
}, WINDOW_MS);

const target = pathToFileURL(resolve('index.html'));
target.searchParams.set('demo', '');
await page.goto(target.href, { waitUntil: 'load', timeout: 20_000 });
await page.waitForFunction(() => {
  const s = window.__hoshikuzuDebug?.state;
  return document.querySelector('#error')?.hidden && s?.phase === 'playing' && !s.fatal;
}, { timeout: 8000 });

async function tap(id) {
  await page.waitForFunction(id => window.__hoshikuzuDebug?.button(id), { timeout: 5000 }, id);
  const pos = await page.evaluate(id => window.__hoshikuzuDebug.button(id), id);
  await page.touchscreen.tap(pos.x, pos.y);
}
// Start music with a trusted field tap (same as the official tool).
const tapPos = await page.evaluate(() => {
  const canvas = document.querySelector('canvas');
  const { left, top, width, height } = canvas.getBoundingClientRect();
  canvas.addEventListener('pointerup', event => {
    if (event.isTrusted) Hoshikuzu.gameplay.sound.start(true);
  }, { capture: true, once: true });
  return { x: left + width / 2, y: top + height * 0.30 };
});
await page.touchscreen.tap(tapPos.x, tapPos.y);
await sleep(600);

await tap('tab-weapons');
for (const id of ['senbei', 'vacuum', 'laser', 'sugar']) {
  await tap(`demo-lv-${id}`); await tap(`demo-lv-${id}`); await tap(`weapon-${id}`);
  await page.waitForFunction((id) =>
    window.__hoshikuzuDebug.state.weapons.some(w => w.id === id && w.level === 3),
  { timeout: 5000 }, id);
}
await tap('tab-events');
await tap('clear');
await page.waitForFunction(() => Hoshikuzu.gameplay.world.enemies.used === 0, { timeout: 5000 });
await tap('moving');
await page.waitForFunction(() => Hoshikuzu.gameplay.world.moving, { timeout: 5000 });
await page.evaluate(count => {
  const { world } = Hoshikuzu.gameplay;
  const { player } = world;
  for (let i = 0; i < count; i++) {
    const angle = i * Math.PI * (3 - Math.sqrt(5));
    const radius = 120 * Math.sqrt((i + 0.5) / count);
    if (!Hoshikuzu.addDummy(world, 'slime', player.x + radius * Math.cos(angle), player.y + radius * Math.sin(angle))) {
      throw new Error(`Only ${i} slime dummies added`);
    }
  }
}, 150);
await tap('demo-boss');
await page.waitForFunction(() => window.__mt.startedAt !== null, { timeout: 8000 });

const canvas = await page.$('canvas');
const box = await canvas.boundingBox();
const cx = box.x + box.width / 2, cy = box.y + box.height / 2;
const radius = Math.min(box.width, box.height) * 0.12;
await page.touchscreen.touchStart(cx, cy);
const t0 = Date.now();
let minNearby = Infinity, casts0 = null, samples = 0;
while (true) {
  const elapsed = Date.now() - t0;
  const angle = 2 * Math.PI * (elapsed % 4000) / 4000;
  await page.touchscreen.touchMove(cx + radius * Math.cos(angle), cy + radius * Math.sin(angle));
  const s = await page.evaluate(() => {
    const { enemies, view, ult } = Hoshikuzu.gameplay.world;
    const margin = 64;
    const nearby = enemies.items.filter(e => e.active && e.dummy && e.type === 'slime' &&
      e.x >= view.x - margin && e.x <= view.x + view.width + margin &&
      e.y >= view.y - margin && e.y <= view.y + view.height + margin).length;
    let castNote = '';
    if (!ult.active && !ult.starfalls.length && !ult.casts.length) {
      try { Hoshikuzu.gameplay.hud.demoPanel.castUltimate('vacuum'); castNote = 'recast'; } catch { castNote = 'recast-failed'; }
    }
    return { nearby, alive: enemies.items.filter(e => e.active && e.dummy).length,
      fired: ult.firedCount, finished: window.__mt.finished, castNote,
      errors: window.__hoshikuzuDebug.count };
  });
  if (casts0 === null) casts0 = s.fired;
  minNearby = Math.min(minNearby, s.nearby); samples++;
  if (s.finished) break;
  if (elapsed > WINDOW_MS + 20_000) throw new Error('window did not finish');
  await sleep(120);
}
await page.touchscreen.touchEnd();
const result = await page.evaluate((casts0) => {
  const times = window.__mt.times.slice().sort((a, b) => a - b);
  const pct = q => times[Math.min(times.length - 1, Math.floor(q * times.length))];
  return { frames: times.length, p50: pct(0.5), p95: pct(0.95), p99: pct(0.99),
    casts: Hoshikuzu.gameplay.world.ult.firedCount - casts0,
    errors: window.__hoshikuzuDebug.count };
}, casts0);
console.log(JSON.stringify({ ...result, minNearby, samples,
  budgetP95: 125, pass: result.p95 <= 125 }, null, 1));
await browser.close();
