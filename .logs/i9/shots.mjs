// Coordinator screenshot staging for Iteration 9 verification (demo mode only).
import puppeteer from 'puppeteer-core';
import { mkdirSync } from 'node:fs';

const OUT = new URL('./shots/', import.meta.url).pathname;
mkdirSync(OUT, { recursive: true });
const url = new URL('../../index.html?demo', import.meta.url).href;

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844 });
page.on('pageerror', e => console.log('pageerror:', e.message));

async function startGame() {
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 20000 });
}
const wait = ms => new Promise(r => setTimeout(r, ms));

// --- 1. Build panel populated (weapons + passives + kiwami chip) ---
await startGame();
await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  const grant = (id, level, evolved) => w.enabled.set(id, { level, next: 0, evolved });
  grant('senbei', 5, true); grant('vacuum', 4, false); grant('arare', 3, false); grant('okaki', 2, false);
  w.passives.set('might', 3); w.passives.set('armor', 2); w.passives.set('magnet', 5);
  w.kiwami.set('might', 2);
  H.recalculatePlayer ? H.recalculatePlayer(w) : null;
  for (let i = 0; i < 6; i++) H.addDummy(w, 'slime', w.player.x + 120 - i * 40, w.player.y - 100);
});
await wait(900);
await page.screenshot({ path: OUT + 'build-panel.png' });
console.log('build-panel done');

// --- 2. Synergy activation banner (drillFlame: senbei evolved x might Lv5) ---
await startGame();
await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  const pick = id => { H.setPhase(w, 'upgrade'); w.choices = [id]; H.chooseUpgrade(w, id); };
  w.enabled.set('senbei', { level: 5, next: 0, evolved: false });
  pick('evolve-senbei');
  for (let i = 0; i < 5; i++) pick('might');
});
await wait(350);
await page.screenshot({ path: OUT + 'synergy-banner.png' });
console.log('synergy done');

// --- 3. Boss dust fountain (+400 pop + burst) ---
await startGame();
await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  w.enabled.set('senbei', { level: 5, next: 0, evolved: true });
  const boss = H.spawnBoss(w);
  boss.x = w.player.x + 90; boss.y = w.player.y - 60;
  H.strike(w, boss, boss.hp);
});
await wait(300);
await page.screenshot({ path: OUT + 'fountain.png' });
console.log('fountain done');

// --- 4. Endless late density (300 dummies + resonance chip) ---
await page.evaluate(() => {
  const H = window.Hoshikuzu;
  H.gameplay.begin('endless', true);
});
await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing' && window.__hoshikuzuDebug?.state?.mode === 'endless', { timeout: 15000 });
await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  const grant = (id, level, evolved) => w.enabled.set(id, { level, next: 0, evolved });
  grant('senbei', 5, true); grant('vacuum', 5, true); grant('arare', 5, true); grant('okaki', 5, false);
  w.passives.set('might', 5); w.passives.set('magnet', 5);
  w.resonanceSteps = 42;
  for (let i = 0; i < 300; i++) {
    const a = (i / 300) * Math.PI * 2, r = 120 + (i % 7) * 45;
    H.addDummy(w, 'slime', w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r);
  }
});
await wait(1200);
await page.screenshot({ path: OUT + 'endless-density.png' });
console.log('endless done');

await browser.close();
console.log('all shots saved to', OUT);
