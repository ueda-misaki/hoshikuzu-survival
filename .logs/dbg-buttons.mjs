import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const url = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html'); url.searchParams.set('demo','');
const browser = await puppeteer.launch({ executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox','--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true });
await page.goto(url.href, { waitUntil: 'load' });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });
async function tap(id) {
  await page.waitForFunction(i => window.__hoshikuzuDebug?.button(i), { timeout: 8000 }, id);
  const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id);
  await page.touchscreen.tap(p.x, p.y);
}
await tap('tab-effects');
await new Promise(r => setTimeout(r, 400));
const ids = await page.evaluate(() => {
  const scene = window.Hoshikuzu.gameplay.hud?.scene ?? window.Hoshikuzu.gameplay;
  const out = [];
  const seen = new Set();
  const walk = o => { if (!o || typeof o !== 'object' || seen.has(o)) return; seen.add(o); };
  // DemoPanel keeps buttons in the UIScene buttons map:
  const hud = window.Hoshikuzu.gameplay.hud;
  if (hud?.buttons) for (const [id, info] of hud.buttons) out.push(id + ' visible=' + Boolean(info.group?.visible) + ' parent=' + Boolean(info.group?.parentContainer?.visible));
  return out;
});
console.log(ids.filter(s => s.includes('music') || s.includes('demo-')).join('\n'));
await browser.close();
