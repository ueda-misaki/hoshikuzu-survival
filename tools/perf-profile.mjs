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

  try {
    await tap(page, 'tab-events');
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
      status = await page.evaluate(() => {
        const { startedAt, finished } = window.__bossProfile;
        const state = window.__hoshikuzuDebug.state;
        return { elapsed: performance.now() - startedAt, finished, fatal: state.fatal, phase: state.phase };
      });
      if (status.fatal || status.phase !== 'playing') throw new Error('Gameplay stopped during the boss window');
    } while (!status.finished);
  } finally {
    if (started) await page.touchscreen.touchEnd();
  }

  const frameTimesMs = await page.evaluate(() => window.__frameTimes);
  return {
    target: target.href, viewport: VIEWPORT, cpuThrottlingRate: CPU_RATE, windowSeconds: WINDOW_MS / 1000,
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
