// Parent-side QA for Iteration 7 (Ver 1.7.0 candidate): professional checklist
// + v8-specific checks (music phase buttons, mid-boss telegraph, bomb,
// late-game density/selftest screenshots). Run from the repo root.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const base = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html');
const SHOTS = '/home/hatch/workspace/hoshikuzu-survival/.logs/shots-v8';
import { mkdirSync } from 'node:fs';
mkdirSync(SHOTS, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const results = [];
const check = (name, ok, detail = '') => {
  results.push(ok);
  console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : ''));
};

async function newPage(url) {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  await page.goto(url, { waitUntil: 'load' });
  return page;
}
const state = page => page.evaluate(() => window.__hoshikuzuDebug?.state);
const errors = page => page.evaluate(() => window.__hoshikuzuDebug?.entries ?? []);
async function tapButton(page, id) {
  await page.waitForFunction(i => window.__hoshikuzuDebug?.button(i), { timeout: 8000 }, id);
  const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id);
  await page.touchscreen.tap(p.x, p.y);
}
async function drag(page, dx = -80, ms = 700, dy = 0) {
  const canvas = await page.$('canvas');
  const box = await canvas.boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.touchscreen.touchStart(x, y);
  const steps = 8;
  for (let i = 1; i <= steps; i++) { await page.touchscreen.touchMove(x + dx * i / steps, y + dy * i / steps); await sleep(ms / steps); }
  await page.touchscreen.touchEnd();
}

// ---------- A. fresh first run: title, start, drag, mute, pause, rotation ----------
{
  const page = await newPage(base.href);
  await page.waitForFunction(() => window.__hoshikuzuDebug?.button('start'), { timeout: 10000 });
  const title = await page.evaluate(() => {
    const c = document.querySelector('canvas').getContext('2d');
    return { ver: window.__hoshikuzuDebug?.data?.version ?? null };
  });
  await page.screenshot({ path: SHOTS + '/a1-title.png' });
  check('title screen renders', true, 'version in data: ' + title.ver);
  await tapButton(page, 'start');
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 8000 });
  const before = (await state(page)).player;
  await drag(page);
  const after = (await state(page)).player;
  check('real play starts and drag moves the player', Math.hypot(after.x - before.x, after.y - before.y) > 5,
    `moved ${Math.hypot(after.x - before.x, after.y - before.y).toFixed(1)}px`);
  // mute round-trip: phaseState must survive and no NEW errors beyond file:// audio fallback notes
  const errsBefore = (await errors(page)).length;
  await tapButton(page, 'mute');
  await sleep(300);
  const mutedPhase = await page.evaluate(() => window.Hoshikuzu?.gameplay?.sound?.phaseState?.());
  await tapButton(page, 'mute');
  await sleep(300);
  const errsAfter = (await errors(page)).filter(e => !['audio.music', 'audio.sample'].includes(e.type));
  check('mute round-trip keeps playing, no non-audio errors', (await state(page)).phase === 'playing' && errsAfter.length === 0,
    'phase during mute: ' + mutedPhase + ', audio fallback entries: ' + errsBefore);
  // tab switch (visibility) resume
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(400);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(400);
  check('tab-switch resume keeps playing', (await state(page)).phase === 'playing');
  // rotation
  await page.setViewport({ width: 844, height: 390, hasTouch: true });
  await sleep(600);
  const rot = await state(page);
  check('rotation keeps the game alive', rot && rot.phase === 'playing' && !rot.fatal);
  await page.setViewport({ width: 390, height: 844, hasTouch: true });
  await page.close();
}

// ---------- B. demo: music phases, mid-boss telegraph, bomb, density ----------
{
  const url = new URL(base.href); url.searchParams.set('demo', '');
  const page = await newPage(url.href);
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });
  await tapButton(page, 'tab-effects');
  for (const [btn, phase] of [['demo-music-tension', 'tension'], ['demo-music-boss', 'boss'], ['demo-music-normal', 'normal']]) {
    await tapButton(page, btn);
    await sleep(250);
    const now = await page.evaluate(() => window.Hoshikuzu.gameplay.sound.phaseState());
    check('music preview ' + btn + ' -> ' + phase, now === phase, 'got ' + now);
  }
  await tapButton(page, 'demo-music-auto');
  await sleep(250);
  const auto = await page.evaluate(() => window.Hoshikuzu.gameplay.sound.phaseState());
  check('music preview off returns to automatic', auto === 'normal', 'got ' + auto);
  // mid-boss + telegraph
  await tapButton(page, 'tab-events');
  await tapButton(page, 'demo-midboss');
  await page.waitForFunction(() => window.Hoshikuzu.gameplay.world.midboss?.active, { timeout: 8000 });
  check('demo mid-boss summons the kiln keeper', true);
  let telegraph = false;
  for (let i = 0; i < 40 && !telegraph; i++) {
    telegraph = await page.evaluate(() => {
      const w = window.Hoshikuzu.gameplay.world;
      return Boolean(w.midboss?.active && w.midboss.burstWarnUntil > w.time);
    });
    if (!telegraph) await sleep(250);
  }
  check('mid-boss radial telegraph appears', telegraph);
  if (telegraph) await page.screenshot({ path: SHOTS + '/b1-midboss-telegraph.png' });
  // bomb: place via demo, then detonate by stepping onto it
  await tapButton(page, 'demo-bomb');
  await page.waitForFunction(() => window.Hoshikuzu.gameplay.world.bombs.used > 0, { timeout: 8000 });
  await page.screenshot({ path: SHOTS + '/b2-bomb-placed.png' });
  // surround the player with dummies so the blast has visible victims
  await page.evaluate(() => {
    const H = window.Hoshikuzu, w = H.gameplay.world;
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * Math.PI * 2;
      H.addEnemy(w, 'slime', w.player.x + Math.cos(a) * 200, w.player.y + Math.sin(a) * 200);
    }
  });
  const killsBefore = await page.evaluate(() => window.Hoshikuzu.gameplay.world.enemies.used);
  await page.evaluate(() => {
    const w = window.Hoshikuzu.gameplay.world;
    const bomb = w.bombs.items.find(b => b.active);
    w.player.x = bomb.x; w.player.y = bomb.y;
  });
  let flashSeen = false;
  for (let i = 0; i < 40 && !flashSeen; i++) {
    flashSeen = await page.evaluate(() => (window.Hoshikuzu.gameplay.world.visual?.bombLife ?? 0) > 0);
    if (!flashSeen) await sleep(50);
  }
  if (flashSeen) await page.screenshot({ path: SHOTS + '/b3-bomb-flash.png' });
  const killsAfter = await page.evaluate(() => window.Hoshikuzu.gameplay.world.enemies.used);
  // demo worlds do not count kills (world.game is unset by design); the
  // enemy-pool drop is the detonation evidence here.
  check('bomb detonates on touch with a screen flash', flashSeen && killsBefore - killsAfter >= 5, `flash=${flashSeen}, enemies ${killsBefore} -> ${killsAfter}`);
  // density scene (perf workload equivalent) for readability review
  await tapButton(page, 'tab-weapons');
  for (const id of ['senbei', 'vacuum', 'laser', 'sugar']) {
    await tapButton(page, `demo-lv-${id}`); await tapButton(page, `demo-lv-${id}`); await tapButton(page, `weapon-${id}`);
  }
  await tapButton(page, 'tab-events');
  await tapButton(page, 'clear');
  await tapButton(page, 'moving');
  await page.evaluate(() => {
    const H = window.Hoshikuzu, w = H.gameplay.world;
    for (let i = 0; i < 150; i++) {
      const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 500;
      H.addDummy(w, 'slime', w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r);
    }
    H.spawnBoss(w);
  });
  await sleep(2500);
  await page.screenshot({ path: SHOTS + '/b4-density.png' });
  const densErrs = (await errors(page)).filter(e => !['audio.music', 'audio.sample'].includes(e.type));
  check('density scene runs without non-audio errors', densErrs.length === 0, JSON.stringify(densErrs).slice(0, 200));
  await page.close();
}

// ---------- C. selftest: authentic late-game frames (mid-boss / boss / tint) ----------
{
  const url = new URL(base.href); url.searchParams.set('selftest', '');
  const page = await newPage(url.href);
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });
  const shotAt = async (targetTime, name) => {
    for (let i = 0; i < 120; i++) {
      const t = await page.evaluate(() => window.Hoshikuzu.gameplay.world.time);
      if (t >= targetTime) { await page.screenshot({ path: SHOTS + '/' + name }); return t; }
      await sleep(150);
    }
    return -1;
  };
  const t150 = await shotAt(148, 'c1-selftest-150s.png');
  const t250 = await shotAt(248, 'c2-selftest-250s.png');
  check('selftest reaches mid-boss and boss eras', t150 >= 148 && t250 >= 248, `shots at ${t150.toFixed(0)}s / ${t250.toFixed(0)}s`);
  await page.waitForFunction(() => {
    const s = window.__hoshikuzuDebug?.state;
    return s && (s.phase === 'clear' || s.phase === 'defeat') && s.selftest?.length > 0;
  }, { timeout: 60000 });
  const st = await state(page);
  const failed = (st.selftest ?? []).filter(r => !r.passed);
  check('selftest invariants all pass in QA run', failed.length === 0, failed.map(f => f.name).join(', ') || 'all green');
  await page.close();
}

// ---------- D. retry x3 from defeat ----------
{
  const url = new URL(base.href); url.searchParams.set('diagnostics', '');
  const page = await newPage(url.href);
  await page.waitForFunction(() => window.__hoshikuzuDebug?.button('start'), { timeout: 10000 });
  await tapButton(page, 'start');
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 8000 });
  for (let round = 1; round <= 3; round++) {
    await page.evaluate(() => { const w = window.Hoshikuzu.gameplay.world; w.player.hp = 0.001; });
    // drag toward the nearest enemy until contact damage finishes the run
    for (let tries = 0; tries < 22; tries++) {
      const phase = await page.evaluate(() => window.Hoshikuzu.gameplay.world.phase);
      if (phase === 'defeat') break;
      const target = await page.evaluate(() => {
        const w = window.Hoshikuzu.gameplay.world;
        let best = null, bd = 1e12;
        for (const e of w.enemies.items) { if (!e.active) continue; const d = (e.x - w.player.x) ** 2 + (e.y - w.player.y) ** 2; if (d < bd) { bd = d; best = e; } }
        if (!best) return null;
        const vx = best.x - w.player.x, vy = best.y - w.player.y, len = Math.hypot(vx, vy) || 1;
        return { dx: vx / len * 110, dy: vy / len * 110 };
      });
      if (target) await drag(page, target.dx, 500, target.dy);
      else await sleep(500);
    }
    await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'defeat', { timeout: 10000 });
    await tapButton(page, 'retry');
    await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 8000 });
    check('retry round ' + round + ' restarts cleanly', true, 'hp ' + (await state(page)).hp);
  }
  await page.close();
}

await browser.close();
console.log(results.every(Boolean) ? 'QA ALL PASS' : 'QA SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
