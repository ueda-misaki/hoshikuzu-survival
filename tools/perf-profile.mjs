import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const VIEWPORT = { width: 390, height: 844, hasTouch: true };
const CPU_RATE = 4;
const WINDOW_MS = 45_000;
const INPUT_MS = 100;
const CIRCLE_MS = 10_000;
// Use the regression test's center-to-left drag and compare player coordinates while held.
const DRAG_CHECK = { offsetPx: 90, minMovementPx: 10, timeoutMs: 2000 };
const DROP_MS = 33.4;
const LONG_MS = 50;
const WEAPONS = ['senbei', 'vacuum', 'laser', 'sugar'];
const WEAPON_LEVEL = 3;
const DUMMY_COUNT = 48;
const MIN_NEARBY = 40;

export function parseArgs(args) {
  let target = new URL('../index.html', import.meta.url), out, hasTarget = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--out' && !out && args[i + 1] && !args[i + 1].startsWith('--')) out = args[++i];
    else if (!hasTarget && !arg.startsWith('--')) {
      target = /^[a-z]+:/i.test(arg) ? new URL(arg) : pathToFileURL(resolve(arg));
      hasTarget = true;
    } else throw new Error('Usage: node tools/perf-profile.mjs [file-or-http-url] [--out path]');
  }
  if (!['file:', 'http:', 'https:'].includes(target.protocol)) throw new Error('Expected a file or HTTP(S) URL');
  target.searchParams.delete('selftest');
  target.searchParams.set('demo', '');
  return { target, out };
}

export function summarize(frameTimes) {
  if (!frameTimes.length) throw new Error('No frame intervals in the boss window');
  const sorted = frameTimes.slice().sort((a, b) => a - b);
  const percentile = p => sorted[Math.ceil(sorted.length * p) - 1];
  const dropped = sorted.filter(time => time > DROP_MS).length;
  return {
    frames: sorted.length, p50Ms: percentile(0.5), p95Ms: percentile(0.95), p99Ms: percentile(0.99),
    dropped, droppedRatio: dropped / sorted.length, over50Ms: sorted.filter(time => time > LONG_MS).length
  };
}

function installFrameProbe(windowMs) {
  const nativeRequest = window.requestAnimationFrame;
  window.__frameTimes = [];
  const profile = window.__bossProfile = { startedAt: null, finished: false, armed: false };
  let previous;
  window.requestAnimationFrame = function (callback) {
    return nativeRequest.call(window, function (timestamp) {
      callback.call(this, timestamp);
      if (timestamp === previous) return;
      // Check once per browser frame after the game callback has updated the HUD.
      if (profile.armed && profile.startedAt === null) {
        const state = window.__hoshikuzuDebug?.state;
        if (state?.boss && state.hud.warning && !state.hud.boss) profile.startedAt = timestamp;
      }
      if (profile.startedAt !== null && !profile.finished) {
        if (timestamp > profile.startedAt + windowMs) profile.finished = true;
        else if (previous >= profile.startedAt) window.__frameTimes.push(timestamp - previous);
      }
      previous = timestamp;
    });
  };
}

async function tap(page, id) {
  await page.waitForFunction(id => window.__hoshikuzuDebug?.button(id), { timeout: 5000 }, id);
  const position = await page.evaluate(id => window.__hoshikuzuDebug.button(id), id);
  await page.touchscreen.tap(position.x, position.y);
}

async function startMusic(page) {
  const position = await page.evaluate(() => {
    const canvas = document.querySelector('canvas');
    const { left, top, width, height } = canvas.getBoundingClientRect();
    const Context = window.AudioContext ?? window.webkitAudioContext;
    const original = Context.prototype.createOscillator;
    const probe = window.__profileAudio = { scheduled: 0 };
    Context.prototype.createOscillator = function (...args) {
      probe.context = this;
      const oscillator = original.apply(this, args);
      const start = oscillator.start;
      oscillator.start = function (...startArgs) {
        start.apply(this, startArgs);
        // Melody uses triangle oscillators. Observe the first two successful starts.
        if (this.type === 'triangle' && ++probe.scheduled === 2) {
          Context.prototype.createOscillator = original;
        }
      };
      return oscillator;
    };
    // The demo skips the title; call the same music start as the real Start button
    // inside a trusted field tap. Clear the dummy placed by this tap during setup.
    canvas.addEventListener('pointerup', event => {
      if (event.isTrusted) Hoshikuzu.gameplay.sound.start(true);
    }, { capture: true, once: true });
    return { x: left + width / 2, y: top + height * 0.30 };
  });
  await page.touchscreen.tap(position.x, position.y);
  await page.waitForFunction(() => {
    const probe = window.__profileAudio;
    return probe.scheduled >= 2 && probe.context?.state === 'running';
  }, { timeout: 5000 });
  await checkErrors(page);
}

async function checkErrors(page) {
  const entries = await page.evaluate(() => window.__hoshikuzuDebug.entries);
  if (entries.length) throw new Error(entries.map(({ type, message }) => `${type}: ${message}`).join('; '));
}

async function prepareWorkload(page) {
  let step = 'start music with a field tap';
  try {
    await startMusic(page);
    // Equip the starter plus three weapons. Use two level taps before firing each
    // demo weapon to set Lv3 and enable its recurring attacks.
    step = 'open the Weapons tab';
    await tap(page, 'tab-weapons');
    for (const id of WEAPONS) {
      step = `equip ${id} Lv${WEAPON_LEVEL}`;
      for (let level = 1; level < WEAPON_LEVEL; level++) await tap(page, `demo-lv-${id}`);
      await tap(page, `weapon-${id}`);
      await page.waitForFunction((id, level) =>
        window.__hoshikuzuDebug.state.weapons.some(weapon => weapon.id === id && weapon.level === level),
      { timeout: 5000 }, id, WEAPON_LEVEL);
    }
    // Clear the initial tap's slime and add 48 default slime dummies using Events.
    // Moving dummies follow the player and survive lethal hits, sustaining the crowd.
    step = 'open Events and clear the initial field tap';
    await tap(page, 'tab-events');
    await tap(page, 'clear');
    await page.waitForFunction(() => Hoshikuzu.gameplay.world.enemies.used === 0, { timeout: 5000 });
    step = 'enable moving slime dummies';
    await tap(page, 'moving');
    await page.waitForFunction(() => Hoshikuzu.gameplay.world.moving, { timeout: 5000 });
    for (let count = 1; count <= DUMMY_COUNT; count++) {
      step = `add slime dummy ${count}/${DUMMY_COUNT}`;
      await tap(page, 'dummy-add');
      await page.waitForFunction(count => Hoshikuzu.gameplay.world.enemies.used === count, { timeout: 5000 }, count);
    }
    step = 'verify the crowd before summoning the boss';
    const { nearby } = await page.evaluate(workloadStatus);
    if (nearby < MIN_NEARBY) throw new Error(`only ${nearby} nearby slime dummies`);
    await checkErrors(page);
    return {
      music: 'trusted field tap, running AudioContext, two melody starts observed',
      weapons: WEAPONS.map(id => ({ id, level: WEAPON_LEVEL })),
      slimeDummiesAdded: DUMMY_COUNT, moving: true, minimumNearby: nearby
    };
  } catch (error) {
    throw new Error(`Workload setup failed at "${step}": ${error.message}`);
  }
}

function workloadStatus() {
  const { enemies, view } = Hoshikuzu.gameplay.world;
  // Include the 64 world-pixel band immediately outside the viewport.
  const margin = 64;
  const nearby = enemies.items.filter(enemy => enemy.active && enemy.dummy && enemy.type === 'slime' &&
    enemy.x >= view.x - margin && enemy.x <= view.x + view.width + margin &&
    enemy.y >= view.y - margin && enemy.y <= view.y + view.height + margin).length;
  const { startedAt, finished } = window.__bossProfile;
  const { fatal, phase } = window.__hoshikuzuDebug.state;
  return { nearby, elapsed: performance.now() - startedAt, finished, fatal, phase,
    errors: window.__hoshikuzuDebug.count, audioState: window.__profileAudio.context.state };
}

async function profile(page, target) {
  await page.setViewport(VIEWPORT);
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
  await page.evaluateOnNewDocument(installFrameProbe, WINDOW_MS);
  try {
    await page.goto(target.href, { waitUntil: 'load', timeout: 20_000 });
    await page.waitForFunction(() => {
      const state = window.__hoshikuzuDebug?.state;
      return document.querySelector('#error')?.hidden && state?.phase === 'playing' && !state.fatal;
    }, { timeout: 8000 });
  } catch (error) {
    throw new Error('Game could not start in ?demo: ' + error.message);
  }

  const workload = await prepareWorkload(page);
  console.log(`Scenario: ${workload.music}; ${workload.weapons.map(({ id, level }) => `${id} Lv${level}`).join(', ')}; ${workload.slimeDummiesAdded} moving slime dummies added via Events; then summon boss`);
  try {
    await page.evaluate(() => { window.__bossProfile.armed = true; });
    await tap(page, 'demo-boss');
    await page.waitForFunction(() => window.__bossProfile.startedAt !== null, { timeout: 8000 });
  } catch (error) {
    throw new Error('Boss warning could not be reached: ' + error.message);
  }

  const canvas = await page.$('canvas');
  const box = await canvas?.boundingBox();
  if (!box) throw new Error('Game canvas is unavailable');
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  const radius = Math.min(box.width, box.height) * 0.12;
  const first = await page.evaluate(() => window.__hoshikuzuDebug.state.player);
  let started = false;
  try {
    await page.touchscreen.touchStart(x, y);
    started = true;
    await page.touchscreen.touchMove(x - DRAG_CHECK.offsetPx, y);
    try {
      await page.waitForFunction((before, minMovementPx) => {
        const { x, y } = window.__hoshikuzuDebug.state.player;
        return Math.hypot(x - before.x, y - before.y) >= minMovementPx;
      }, { timeout: DRAG_CHECK.timeoutMs }, first, DRAG_CHECK.minMovementPx);
    } catch (error) {
      throw new Error('Touch drag movement could not be verified: ' + error.message);
    }
    const deadline = performance.now() + WINDOW_MS + 10_000;
    let status;
    do {
      if (performance.now() > deadline) throw new Error('Boss profiling window did not finish');
      const angle = 2 * Math.PI * statusElapsed(status) / CIRCLE_MS;
      await page.touchscreen.touchMove(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
      await sleep(INPUT_MS);
      status = await page.evaluate(workloadStatus);
      if (status.errors) await checkErrors(page);
      if (status.audioState !== 'running') throw new Error(`AudioContext became ${status.audioState} during the boss window`);
      if (status.nearby < MIN_NEARBY) throw new Error(`Crowd fell to ${status.nearby} nearby slime dummies during the boss window (minimum ${MIN_NEARBY})`);
      workload.minimumNearby = Math.min(workload.minimumNearby, status.nearby);
      if (status.fatal || status.phase !== 'playing') throw new Error('Gameplay stopped during the boss window');
    } while (!status.finished);
  } finally {
    if (started) await page.touchscreen.touchEnd();
  }

  const frameTimesMs = await page.evaluate(() => window.__frameTimes);
  return {
    target: target.href, viewport: VIEWPORT, cpuThrottlingRate: CPU_RATE, windowSeconds: WINDOW_MS / 1000, workload,
    ...summarize(frameTimesMs), frameTimesMs
  };
}

function statusElapsed(status) {
  return status?.elapsed ?? 0;
}

async function main() {
  const { target, out } = parseArgs(process.argv.slice(2));
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
    headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
  });
  try {
    const report = await profile(await browser.newPage(), target);
    if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
    console.log(`Nearby slime dummies: minimum ${report.workload.minimumNearby} sampled (required ${MIN_NEARBY})`);
    console.log(`Boss warning + 45s, 390×844, CPU 4×: ${report.frames} frame intervals`);
    console.log(`p50 ${report.p50Ms.toFixed(2)} ms, p95 ${report.p95Ms.toFixed(2)} ms, p99 ${report.p99Ms.toFixed(2)} ms`);
    console.log(`>${DROP_MS} ms: ${report.dropped} (${(report.droppedRatio * 100).toFixed(2)}%), >${LONG_MS} ms: ${report.over50Ms}`);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { await main(); }
  catch (error) { console.error('Profiling failed: ' + error.message); process.exitCode = 2; }
}
