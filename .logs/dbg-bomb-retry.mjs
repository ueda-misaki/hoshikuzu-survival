import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
const browser = await puppeteer.launch({ executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox','--disable-gpu'] });

// --- bomb probe (tight evaluate-only polling) ---
{
  const url = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html'); url.searchParams.set('demo','');
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });
  const probe = await page.evaluate(async () => {
    const H = window.Hoshikuzu, w = H.gameplay.world;
    H.addBomb(w, w.player.x, w.player.y);
    const t0 = performance.now();
    let detonatedAt = null, flashSeen = false;
    while (performance.now() - t0 < 3000) {
      if (w.bombs.used === 0 && detonatedAt === null) detonatedAt = performance.now() - t0;
      if (w.visual && w.visual.flashUntil > w.time) flashSeen = true;
      if (detonatedAt !== null && flashSeen) break;
      await new Promise(r => setTimeout(r, 16));
    }
    return { bombsUsed: w.bombs.used, detonatedAtMs: detonatedAt, flashSeen, kills: w.kills, visualKeys: Object.keys(w.visual ?? {}) };
  });
  console.log('bomb probe:', JSON.stringify(probe));
  await page.close();
}

// --- retry probe ---
{
  const url = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html'); url.searchParams.set('diagnostics','');
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  await page.goto(url.href, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__hoshikuzuDebug?.button('start'), { timeout: 10000 });
  const p = await page.evaluate(() => window.__hoshikuzuDebug.button('start'));
  await page.touchscreen.tap(p.x, p.y);
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 8000 });
  await page.evaluate(() => { window.Hoshikuzu.gameplay.world.player.hp = 0.001; });
  for (let i = 0; i < 10; i++) {
    await sleep(2000);
    const s = await page.evaluate(() => { const w = window.Hoshikuzu.gameplay.world; return { phase: w.phase, hp: w.player.hp, enemies: w.enemies.used, time: w.time }; });
    console.log('retry probe t+' + (i * 2 + 2) + 's:', JSON.stringify(s));
    if (s.phase !== 'playing') break;
  }
  await page.close();
}
await browser.close();
