import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const base = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html').href;
const out = '/home/hatch/workspace/hoshikuzu-survival/.logs/shots-v7/';
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox','--disable-gpu'] });
async function newPage(w, h) {
  const page = await browser.newPage();
  await page.setViewport({ width: w, height: h, hasTouch: true, isMobile: w < 600 });
  return page;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// --- phone title + gameplay ---
{
  const page = await newPage(390, 844);
  await page.goto(base, { waitUntil: 'load' });
  await sleep(2500);
  await page.screenshot({ path: out + 'phone-title.png' });
  // start game via debug button hook
  const pos = await page.evaluate(() => window.__hoshikuzuDebug.button('start'));
  if (pos) { await page.touchscreen.tap(pos.x, pos.y); }
  await sleep(6000);
  // drag to move so walk anim is mid-stride
  await page.touchscreen.touchStart(195, 500);
  await page.touchscreen.touchMove(120, 500);
  await sleep(700);
  await page.screenshot({ path: out + 'phone-game.png' });
  await page.touchscreen.touchEnd();
  await page.close();
}
// --- phone boss telegraph via demo ---
{
  const page = await newPage(390, 844);
  await page.goto(base + '?demo', { waitUntil: 'load' });
  await sleep(2500);
  const start = await page.evaluate(() => window.__hoshikuzuDebug.button('start'));
  if (start) await page.touchscreen.tap(start.x, start.y);
  await sleep(800);
  // switch to events tab then boss summon, following regression pattern of tapping demo buttons
  const tapBtn = async id => { const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id); if (p) await page.touchscreen.tap(p.x, p.y); return Boolean(p); };
  await tapBtn('tab-events');
  await sleep(400);
  await tapBtn('demo-boss');
  // wait for boss to land, then sample repeatedly to catch a telegraph window
  let caught = false;
  for (let i = 0; i < 40 && !caught; i++) {
    await sleep(500);
    const st = await page.evaluate(() => {
      const s = window.__hoshikuzuDebug.state;
      const w = window.Hoshikuzu?.gameplay?.world;
      return { boss: s?.boss, dashStart: w?.boss?.dashStart, time: w?.time, phase: s?.phase };
    });
    if (st?.boss && st.dashStart != null && st.time != null && (st.time - st.dashStart) < 0.7 && (st.time - st.dashStart) >= 0) {
      await page.screenshot({ path: out + 'phone-boss-telegraph.png' });
      caught = true;
    }
  }
  if (!caught) await page.screenshot({ path: out + 'phone-boss-late.png' });
  console.log('boss telegraph caught:', caught);
  await page.close();
}
// --- desktop title + game ---
{
  const page = await newPage(1280, 800);
  await page.goto(base, { waitUntil: 'load' });
  await sleep(2500);
  await page.screenshot({ path: out + 'desktop-title.png' });
  const pos = await page.evaluate(() => window.__hoshikuzuDebug.button('start'));
  if (pos) await page.mouse.click(pos.x, pos.y);
  await sleep(5000);
  await page.keyboard.down('a');
  await sleep(700);
  await page.screenshot({ path: out + 'desktop-game.png' });
  await page.keyboard.up('a');
  await page.close();
}
await browser.close();
console.log('done');
