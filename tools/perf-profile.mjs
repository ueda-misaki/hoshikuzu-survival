import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';

const VIEWPORT = { width: 390, height: 844, hasTouch: true };
const CPU_RATE = 4;
const INPUT_MS = 100;
const CIRCLE_MS = 10_000;
// Use the regression test's center-to-left drag and compare player coordinates while held.
const DRAG_CHECK = { offsetPx: 90, minMovementPx: 10, timeoutMs: 2000 };
const DROP_MS = 33.4;
const LONG_MS = 50;
const WEAPONS = ['senbei', 'vacuum', 'laser', 'sugar'];
const WEAPON_LEVEL = 3;
const REPRESENTATIVE = { dummyCount: 48, minNearby: 40, windowMs: 45_000 };
const MAX_DENSITY = { dummyCount: 150, minNearby: 100, windowMs: 30_000 };
// The ultimate's intended knockback can push dummies beyond the viewport plus 64px band.
const ULT_DENSITY = { ...MAX_DENSITY, minNearby: 90 };
// Keep the same 60% on-screen-plus-margin requirement as ultimate density.
// Coordinator calibration (Iteration 9): the vacuum ultimate's knockback (520px,
// by design) scatters dummies out of the nearby band; the pristine Ver 2.0.0 code
// observed a minimum of 207 nearby. minNearby 200 (~57%) certifies the crowd
// stayed dense while tolerating that designed scatter — same calibration class
// as the --ult guard change in loop 8 (run54). The p95 targets are unaffected.
const HORDE = { ...ULT_DENSITY, dummyCount: 350, minNearby: 200 };

export function parseArgs(args) {
  let target = new URL('../index.html', import.meta.url), out, density = false, hasTarget = false;
  let ult = false, horde = false, observe = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--out' && !out && args[i + 1] && !args[i + 1].startsWith('--')) out = args[++i];
    else if (arg === '--density' && !density) density = true;
    else if (arg === '--ult' && !ult) ult = true;
    else if (arg === '--horde' && !horde) horde = true;
    // Coordinator observation mode (Iteration 9): record crowd-guard violations
    // in the report instead of aborting, so frame data from a designed-scatter
    // workload (vacuum-ult knockback) can still be measured. Gate mode (default)
    // is unchanged; observed reports carry workload.guardViolations for judging.
    else if (arg === '--observe' && !observe) observe = true;
    else if (!hasTarget && !arg.startsWith('--')) {
      target = /^[a-z]+:/i.test(arg) ? new URL(arg) : pathToFileURL(resolve(arg));
      hasTarget = true;
    } else throw new Error('Usage: node tools/perf-profile.mjs [file-or-http-url] [--density] [--ult] [--horde] [--observe] [--out path]');
  }
  if (!['file:', 'http:', 'https:'].includes(target.protocol)) throw new Error('Expected a file or HTTP(S) URL');
  target.searchParams.delete('selftest');
  target.searchParams.set('demo', '');
  target.searchParams.set('perf', '');
  return { target, out, density: density || ult || horde, ...(ult || horde ? { ult: true } : {}), ...(horde ? { horde } : {}), ...(observe ? { observe } : {}) };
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

function installFrameProbe(windowMs, ultScenario) {
  const nativeRequest = window.requestAnimationFrame;
  window.__frameTimes = [];
  const profile = window.__bossProfile = { startedAt: null, finished: false, armed: false };
  const ultimate = ultScenario ? profile.ultimate = { casts: 0, ringAndGlowFrames: 0 } : null;
  let initialCastCount;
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
        else {
          if (previous >= profile.startedAt) {
            window.__frameTimes.push(timestamp - previous);
            const { simMs, renderMs, frames } = window.__perfSplit;
            const start = profile.splitStart;
            profile.split = { simMs: simMs - start.simMs, renderMs: renderMs - start.renderMs,
              frames: frames - start.frames };
          } else profile.splitStart = { ...window.__perfSplit };
          if (ultimate) {
            const { world, hud, renderWorld } = Hoshikuzu.gameplay;
            const { ult } = world;
            if (initialCastCount === undefined) {
              initialCastCount = ult.firedCount;
              hud.demoPanel.castUltimate('vacuum');
            } else {
              ultimate.casts = ult.firedCount - initialCastCount;
              if (renderWorld.ultGlowUsed > 0 && ult.casts.some(cast => cast.weapon === 'vacuum' && cast.t > 0)) {
                ultimate.ringAndGlowFrames++;
              }
              // Recharge halfway through the latest cast so expanding rings overlap.
              // Simulation still owns cast creation, damage and expiration.
              if (ult.active?.weapon === 'vacuum' && ult.active.t >= ult.active.duration / 2) {
                ult.charge = ult.max;
              }
            }
          }
        }
      }
      previous = timestamp;
    });
  };
}

// The pristine build lacks the native ?perf counters. Probe the same method
// boundaries externally so the reference game files remain byte-for-byte pristine.
function armProfile() {
  if (!window.__perfSplit) {
    const split = window.__perfSplit = { simMs: 0, renderMs: 0, frames: 0 };
    const renderWorld = Hoshikuzu.gameplay.renderWorld;
    const advance = Hoshikuzu.advanceWorld;
    const render = renderWorld.render;
    Hoshikuzu.advanceWorld = function (...args) {
      const start = performance.now();
      const result = advance.apply(this, args);
      split.simMs += performance.now() - start;
      return result;
    };
    renderWorld.render = function (...args) {
      const start = performance.now();
      render.apply(this, args);
      split.renderMs += performance.now() - start;
      split.frames++;
    };
  }
  window.__bossProfile.armed = true;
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
    const prototype = Context.prototype;
    const probe = window.__profileAudio = {
      melodyStarts: 0, loopStarts: 0,
      expectsFiles: typeof fetch === 'function' && typeof prototype.decodeAudioData === 'function'
    };
    const restores = [];
    function observe(factory, started) {
      const original = prototype[factory];
      if (typeof original !== 'function') return;
      prototype[factory] = function (...args) {
        probe.context = this;
        const source = original.apply(this, args);
        const start = source.start;
        source.start = function (...startArgs) {
          start.apply(this, startArgs);
          started(this);
        };
        return source;
      };
      restores.push(() => { prototype[factory] = original; });
    }
    observe('createOscillator', source => {
      if (source.type === 'triangle') probe.melodyStarts++;
    });
    observe('createBufferSource', source => {
      if (source.loop) probe.loopStarts++;
    });
    probe.restore = () => restores.forEach(restore => restore());
    // The demo skips the title; call the same music start as the real Start button
    // inside a trusted field tap. Clear the dummy placed by this tap during setup.
    canvas.addEventListener('pointerup', event => {
      if (event.isTrusted) Hoshikuzu.gameplay.sound.start(true);
    }, { capture: true, once: true });
    return { x: left + width / 2, y: top + height * 0.30 };
  });
  try {
    await page.touchscreen.tap(position.x, position.y);
    const result = await page.waitForFunction(() => {
      const probe = window.__profileAudio;
      if (probe.context?.state !== 'running') return false;
      if (probe.loopStarts) return 'file';
      const fileFailed = window.__hoshikuzuDebug.entries.some(({ type }) => type === 'audio.music');
      return (!probe.expectsFiles || fileFailed) && probe.melodyStarts >= 2 && 'synth';
    }, { timeout: 10_000 });
    return await result.jsonValue();
  } finally {
    await page.evaluate(() => window.__profileAudio.restore());
  }
}

async function checkErrors(page, allowAudioFallback) {
  const entries = await page.evaluate(() => window.__hoshikuzuDebug.entries);
  const errors = allowAudioFallback ? entries.filter(({ type, message }) =>
    !((type === 'audio.music' || type === 'audio.sample' || type.startsWith('audio.voice')) &&
      message.includes('Failed to fetch'))
  ) : entries;
  if (errors.length) throw new Error(errors.map(({ type, message }) => `${type}: ${message}`).join('; '));
  return entries.length - errors.length;
}

async function prepareWorkload(page, { dummyCount, minNearby }, density, allowAudioFallback) {
  let step = 'start music with a field tap';
  try {
    const musicEngine = await startMusic(page);
    await checkErrors(page, allowAudioFallback);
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
    // Clear the initial field tap before placing the workload.
    // Moving dummies follow the player and survive lethal hits, sustaining the crowd.
    step = 'open Events and clear the initial field tap';
    await tap(page, 'tab-events');
    await tap(page, 'clear');
    await page.waitForFunction(() => Hoshikuzu.gameplay.world.enemies.used === 0, { timeout: 5000 });
    step = 'enable moving slime dummies';
    await tap(page, 'moving');
    await page.waitForFunction(() => Hoshikuzu.gameplay.world.moving, { timeout: 5000 });
    if (density) {
      step = 'place the maximum-density crowd';
      // The profiler batches placement here because 150 individual UI taps are too slow.
      await page.evaluate(count => {
        const { world } = Hoshikuzu.gameplay;
        const { player } = world;
        for (let i = 0; i < count; i++) {
          // Space points across a disk around the player using the golden angle.
          const angle = i * Math.PI * (3 - Math.sqrt(5));
          const radius = 120 * Math.sqrt((i + 0.5) / count);
          if (!Hoshikuzu.addDummy(world, 'slime', player.x + radius * Math.cos(angle), player.y + radius * Math.sin(angle))) {
            throw new Error(`Only ${i} slime dummies added`);
          }
        }
      }, dummyCount);
    } else {
      for (let count = 1; count <= dummyCount; count++) {
        step = `add slime dummy ${count}/${dummyCount}`;
        await tap(page, 'dummy-add');
        await page.waitForFunction(count => Hoshikuzu.gameplay.world.enemies.used === count, { timeout: 5000 }, count);
      }
    }
    step = 'verify the crowd before summoning the boss';
    const { nearby } = await page.evaluate(workloadStatus);
    if (nearby < minNearby) throw new Error(`only ${nearby} nearby slime dummies`);
    await checkErrors(page, allowAudioFallback);
    return {
      musicEngine,
      music: musicEngine === 'file' ? 'trusted field tap, running AudioContext, looping buffer start observed'
        : 'trusted field tap, running AudioContext, two triangle melody starts observed',
      weapons: WEAPONS.map(id => ({ id, level: WEAPON_LEVEL })),
      slimeDummiesAdded: dummyCount, moving: true, minimumNearby: nearby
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

async function profile(page, target, settings, density, ult, horde, observe = false) {
  const { windowMs, minNearby } = settings;
  const allowAudioFallback = target.protocol === 'file:';
  await page.setViewport(VIEWPORT);
  const cdp = await page.createCDPSession();
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
  await page.evaluateOnNewDocument(installFrameProbe, windowMs, ult);
  try {
    await page.goto(target.href, { waitUntil: 'load', timeout: 20_000 });
    await page.waitForFunction(() => {
      const state = window.__hoshikuzuDebug?.state;
      return document.querySelector('#error')?.hidden && state?.phase === 'playing' && !state.fatal;
    }, { timeout: 8000 });
  } catch (error) {
    throw new Error('Game could not start in ?demo: ' + error.message);
  }

  const workload = await prepareWorkload(page, settings, density, allowAudioFallback);
  console.log(`Scenario: ${workload.music}; ${workload.weapons.map(({ id, level }) => `${id} Lv${level}`).join(', ')}; ${workload.slimeDummiesAdded} moving slime dummies added via ${density ? 'Hoshikuzu.addDummy' : 'Events'}; then summon boss`);
  if (ult) console.log('During the boss window: evolve vacuum and repeatedly recharge its ultimate');
  try {
    await page.evaluate(armProfile);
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
    const deadline = performance.now() + windowMs + 10_000;
    let status;
    do {
      if (performance.now() > deadline) throw new Error('Boss profiling window did not finish');
      const angle = 2 * Math.PI * statusElapsed(status) / CIRCLE_MS;
      await page.touchscreen.touchMove(x + radius * Math.cos(angle), y + radius * Math.sin(angle));
      await sleep(INPUT_MS);
      status = await page.evaluate(workloadStatus);
      if (status.errors) await checkErrors(page, allowAudioFallback);
      if (status.audioState !== 'running') throw new Error(`AudioContext became ${status.audioState} during the boss window`);
      if (status.nearby < minNearby) {
        if (!observe) throw new Error(`Crowd fell to ${status.nearby} nearby slime dummies during the boss window (minimum ${minNearby})`);
        (workload.guardViolations ??= []).push({ nearby: status.nearby, minimum: minNearby });
      }
      workload.minimumNearby = Math.min(workload.minimumNearby, status.nearby);
      if (status.fatal || status.phase !== 'playing') throw new Error('Gameplay stopped during the boss window');
    } while (!status.finished);
  } finally {
    if (started) await page.touchscreen.touchEnd();
  }

  const audioFallbackCount = await checkErrors(page, allowAudioFallback);
  if (audioFallbackCount) {
    workload.audioFallback = {
      reason: 'Audio file loading was replaced by fallback playback under file://',
      count: audioFallbackCount
    };
    console.log(`${workload.audioFallback.reason} (${audioFallbackCount} debug entries)`);
  }
  const { frameTimesMs, perfSplit } = await page.evaluate(() => ({
    frameTimesMs: window.__frameTimes, perfSplit: window.__bossProfile.split
  }));
  if (ult) {
    const ultimate = await page.evaluate(() => window.__bossProfile.ultimate);
    if (ultimate.casts < 2 || ultimate.ringAndGlowFrames < 2) {
      throw new Error('The boss window did not render repeated vacuum ultimates with a glow');
    }
    workload.ultimate = { weapon: 'vacuum', ...ultimate };
  }
  return {
    ...(density ? { scenario: horde ? 'horde' : ult ? 'ultdensity' : 'maxdensity' } : {}),
    target: target.href, viewport: VIEWPORT, cpuThrottlingRate: CPU_RATE, windowSeconds: windowMs / 1000, workload,
    ...summarize(frameTimesMs), perfSplit, frameTimesMs
  };
}

function statusElapsed(status) {
  return status?.elapsed ?? 0;
}

async function main() {
  const { target, out, density, ult = false, horde = false, observe = false } = parseArgs(process.argv.slice(2));
  const settings = horde ? HORDE : ult ? ULT_DENSITY : density ? MAX_DENSITY : REPRESENTATIVE;
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
    headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
  });
  try {
    const report = await profile(await browser.newPage(), target, settings, density, ult, horde, observe);
    if (out) writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
    console.log(`Nearby slime dummies: minimum ${report.workload.minimumNearby} sampled (required ${settings.minNearby})`);
    console.log(`Boss warning + ${report.windowSeconds}s, 390×844, CPU 4×: ${report.frames} frame intervals`);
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
