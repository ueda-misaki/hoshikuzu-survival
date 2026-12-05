// QA checklist runner for Iteration 6 (Ver 1.6.0) — verification only, not shipped.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const base = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html').href;
const out = '/home/hatch/workspace/hoshikuzu-survival/.logs/shots-v7/';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const results = [];
const check = (name, ok, detail) => { results.push({ name, ok, detail }); console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : '')); };

const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
const state = () => page.evaluate(() => window.__hoshikuzuDebug.state);
const errCount = () => page.evaluate(() => window.__hoshikuzuDebug.count);
const tapBtn = async id => { const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id); if (!p) return false; await page.touchscreen.tap(p.x, p.y); return true; };

// 1. Fresh first-run: title -> start -> play -> first level-up -> choose -> resume
await page.goto(base, { waitUntil: 'load' });
await sleep(2500);
check('fresh load reaches title', Boolean(await page.evaluate(() => window.__hoshikuzuDebug.button('start'))));
await tapBtn('start');
await sleep(1500);
await page.touchscreen.touchStart(195, 500); await page.touchscreen.touchMove(120, 480); await sleep(2500); await page.touchscreen.touchEnd();
let s = await state();
check('gameplay running', s?.phase === 'playing', 'phase=' + s?.phase);
await page.evaluate(() => window.__hoshikuzuDebug.grantXp());
for (let j = 0; j < 40; j++) { s = await state(); if (s?.phase === 'upgrade') break; await sleep(500); }
check('first level-up pauses with choices', s?.phase === 'upgrade' && (s?.choices?.length ?? 0) > 0, 'phase=' + s?.phase + ' choices=' + (s?.choices?.length ?? 0));
await tapBtn('choice-0');
for (let j = 0; j < 20; j++) { s = await state(); if (s?.phase === 'playing') break; await sleep(500); }
check('choice resumes play', s?.phase === 'playing', 'phase=' + s?.phase);

// 2. Mute / unmute round trip
const e0 = await errCount();
await tapBtn('mute'); await sleep(300);
await tapBtn('mute'); await sleep(300);
s = await state();
check('mute/unmute round trip keeps playing, no errors', s?.phase === 'playing' && (await errCount()) === e0, 'errors=' + (await errCount()));

// 3. Tab switch / background resume
const t0 = (await state())?.time ?? 0;
const other = await browser.newPage(); await other.goto('about:blank'); await other.bringToFront();
await sleep(3000);
await page.bringToFront(); await sleep(800);
s = await state();
const advanced = (s?.time ?? 0) - t0;
check('background 3s: no runaway time, still playing', s?.phase === 'playing' && advanced <= 4.5, 'advanced=' + advanced.toFixed(2) + 's');
await other.close();

// 4. Orientation change mid-game
await page.setViewport({ width: 844, height: 390, hasTouch: true, isMobile: true });
await sleep(1200);
s = await state();
check('landscape: HUD elements present', Boolean(s?.hud?.hp && s?.hud?.xp && s?.hud?.time && s?.hud?.minimap), JSON.stringify(s?.hud));
await page.screenshot({ path: out + 'qa-landscape.png' });
await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
await sleep(800);

// 5. Defeat -> retry x3 (pools/listeners leak check via error count + state sanity)
let retryOk = true;
for (let i = 0; i < 3; i++) {
  await page.evaluate(() => { const w = window.Hoshikuzu.gameplay.world; w.player.hp = 1; window.Hoshikuzu.addEnemy(w, 'slime', w.player.x + 12, w.player.y); window.Hoshikuzu.addEnemy(w, 'slime', w.player.x - 12, w.player.y); });
  let defeated = false;
  for (let j = 0; j < 60 && !defeated; j++) { await sleep(700); defeated = (await state())?.phase === 'defeat'; }
  if (!defeated) { retryOk = false; break; }
  if (!(await tapBtn('retry'))) { retryOk = false; break; }
  let resumed = false;
  for (let j = 0; j < 30 && !resumed; j++) { await sleep(500); resumed = (await state())?.phase === 'playing'; }
  if (!resumed) { retryOk = false; break; }
}
check('defeat -> retry x3 returns to playing', retryOk && (await errCount()) === e0, 'errors=' + (await errCount()));

// 6. Level-up pause survives a tab switch
await page.evaluate(() => window.__hoshikuzuDebug.grantXp());
for (let j = 0; j < 40; j++) { s = await state(); if (s?.phase === 'upgrade') break; await sleep(500); }
const frozenTime = s?.time;
const wasUpgrade = s?.phase === 'upgrade';
const other2 = await browser.newPage(); await other2.goto('about:blank'); await other2.bringToFront();
await sleep(3000);
await page.bringToFront(); await sleep(600);
s = await state();
check('upgrade pause survives backgrounding', wasUpgrade && s?.phase === 'upgrade' && s?.time === frozenTime, 'phase=' + s?.phase + ' time ' + frozenTime + '->' + s?.time);
await other2.close();
await tapBtn('choice-0'); await sleep(500);

// 7. Demo: music play button + layer toggles + animation toggle (real browser)
await page.goto(base + '?demo', { waitUntil: 'load' });
await sleep(2500);
await tapBtn('tab-effects'); await sleep(500);
const eDemo = await errCount();
const musicTapped = await tapBtn('demo-music');
await sleep(800);
const layerBefore = await page.evaluate(() => window.Hoshikuzu.gameplay.sound?.layerState?.() ?? null);
check('demo music starts via play button', musicTapped && layerBefore !== null, JSON.stringify(layerBefore));
await tapBtn('demo-layer-percussion'); await sleep(300);
const layerAfter = await page.evaluate(() => window.Hoshikuzu.gameplay.sound?.layerState?.() ?? null);
check('demo layer toggle flips percussion', layerBefore && layerAfter && layerBefore.percussion !== layerAfter.percussion, JSON.stringify(layerAfter));
const animBefore = await page.evaluate(() => window.Hoshikuzu.presentationFlags?.anim);
await tapBtn('demo-anim'); await sleep(300);
const animAfter = await page.evaluate(() => window.Hoshikuzu.presentationFlags?.anim);
check('demo animation toggle flips flag', animBefore !== animAfter, animBefore + '->' + animAfter);
await tapBtn('demo-anim');
check('demo session adds no errors', (await errCount()) === eDemo, 'errors=' + (await errCount()));
await page.screenshot({ path: out + 'qa-demo-effects.png' });

// 8. Boss telegraph screenshot with panel hidden
await tapBtn('tab-events'); await sleep(400);
await tapBtn('demo-boss', true); await sleep(600);
await tapBtn('demo-toggle'); await sleep(400);
let caught = false;
for (let i = 0; i < 60 && !caught; i++) {
  await sleep(400);
  caught = await page.evaluate(() => Boolean(window.Hoshikuzu?.gameplay?.hud?.dashEdge?.visible && window.Hoshikuzu?.gameplay?.hud?.dashWarning?.visible));
  if (caught) await page.screenshot({ path: out + 'qa-boss-telegraph.png' });
}
check('boss telegraph edge+warning become visible', caught);

await browser.close();
const failed = results.filter(r => !r.ok);
console.log('\nQA SUMMARY: ' + (results.length - failed.length) + '/' + results.length + ' PASS');
process.exit(failed.length ? 1 : 0);
