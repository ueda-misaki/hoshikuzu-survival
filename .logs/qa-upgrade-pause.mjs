// QA re-test with the correct hook contract: grantXp requires ?diagnostics.
// Items: (1) forced level-up pauses with choices and resumes; (2) upgrade pause
// survives tab backgrounding with world time frozen.
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';
const base = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html').href + '?diagnostics';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({ executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true, isMobile: true });
const state = () => page.evaluate(() => window.__hoshikuzuDebug.state);
const tapBtn = async id => { const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id); if (!p) return false; await page.touchscreen.tap(p.x, p.y); return true; };
const waitPhase = async (phase, tries = 40) => { let s; for (let j = 0; j < tries; j++) { s = await state(); if (s?.phase === phase) break; await sleep(500); } return s; };

await page.goto(base, { waitUntil: 'load' });
await sleep(2500);
await tapBtn('start');
await waitPhase('playing');
await page.evaluate(() => window.__hoshikuzuDebug.grantXp());
let s = await waitPhase('upgrade');
console.log((s?.phase === 'upgrade' && (s?.choices?.length ?? 0) === 3 ? 'PASS' : 'FAIL') + ' forced level-up pauses with 3 choices — phase=' + s?.phase + ' choices=' + (s?.choices?.length ?? 0));
const frozen = s.time;
await sleep(1500);
s = await state();
console.log((s?.phase === 'upgrade' && s?.time === frozen ? 'PASS' : 'FAIL') + ' upgrade stays paused in foreground — time ' + frozen + '->' + s?.time);
const other = await browser.newPage(); await other.goto('about:blank'); await other.bringToFront();
await sleep(3000);
await page.bringToFront(); await sleep(600);
s = await state();
console.log((s?.phase === 'upgrade' && s?.time === frozen ? 'PASS' : 'FAIL') + ' upgrade pause survives backgrounding — phase=' + s?.phase + ' time ' + frozen + '->' + s?.time);
await other.close();
await tapBtn('choice-0');
s = await waitPhase('playing');
console.log((s?.phase === 'playing' ? 'PASS' : 'FAIL') + ' choice resumes play — phase=' + s?.phase);
await browser.close();
