// Coordinator screenshot: okaki satellites + arare missiles must be VISIBLE.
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
  w.enabled.set('okaki', { level: 5, next: 0, evolved: true });
  w.enabled.set('arare', { level: 5, next: 0, evolved: false });
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2;
    H.addDummy(w, 'slime', w.player.x + Math.cos(a) * 190, w.player.y + Math.sin(a) * 190);
  }
});
await page.waitForFunction(() => window.Hoshikuzu.gameplay.world.shots.items.some(s => s.active && s.kind === "arare"), { timeout: 8000 });
await page.screenshot({ path: new URL('./shots/weapons.png', import.meta.url).pathname });
console.log('weapons shot saved');
await browser.close();
