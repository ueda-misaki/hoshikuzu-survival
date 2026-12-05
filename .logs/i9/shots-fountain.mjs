// Coordinator screenshot: boss dust fountain, staged after the boss is fully active.
import puppeteer from 'puppeteer-core';

const url = new URL('../../index.html?demo', import.meta.url).href;
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
page.on('pageerror', e => console.log('pageerror:', e.message));
const wait = ms => new Promise(r => setTimeout(r, ms));

await page.goto(url, { waitUntil: 'load', timeout: 30000 });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 20000 });
await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  w.enabled.set('senbei', { level: 5, next: 0, evolved: true });
  w.passives.set('might', 5);
  H.spawnBoss(w);
});
await page.waitForFunction(() => {
  const s = window.__hoshikuzuDebug?.state;
  return s?.boss && s.boss.hp > 0;
}, { timeout: 20000 });
await wait(2500); // let the boss finish entering / become strikeable
const struck = await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  if (!w.boss) return 'no-boss';
  w.boss.x = w.player.x + 80; w.boss.y = w.player.y - 40;
  H.strike(w, w.boss, 1e9);
  return w.boss ? 'still-alive' : 'killed';
});
console.log('strike result:', struck);
await wait(280);
await page.screenshot({ path: new URL('./shots/fountain.png', import.meta.url).pathname });
console.log('fountain shot saved');
await browser.close();
