// Per-line voice verification for Ver 2.2.1: serve the repo over HTTP,
// open ?demo, tap each demo-voice-<id> button, and record which audio
// buffer durations actually start playing via AudioBufferSourceNode.
import puppeteer from 'puppeteer-core';

const BASE = 'http://127.0.0.1:8931';
const EXPECTED = { // seconds, measured from the shipped ogg files
  levelup: 0.93, ult: 1.83, bosswarn: 1.28, midbosswarn: 2.32,
  clear: 2.89, death: 3.14, revive: 1.36, endless: 3.23,
};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true,
  args: ['--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader',
    '--hatch-webgl-allowed-domains-file=/var/lib/hatch-browser/rootfs-base/usr/share/hatch/chromium/webgl-allowed-domains.txt',
    '--hatch-webgl-allowed-domains-sha256=8097045f0459c96c4cdc76e3a1af4e0f43f640b4b59c43d6db35e3641c0264c6',
    '--disable-features=LocalNetworkAccessChecks,PrivateNetworkAccessSendPreflights,PrivateNetworkAccessRespectPreflightResults,BlockInsecurePrivateNetworkRequests',
    '--allow-insecure-localhost', '--unsafely-treat-insecure-origin-as-secure=http://127.0.0.1:8931'],
});
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true });
await page.evaluateOnNewDocument(() => {
  window.__voicePlays = [];
  const orig = AudioBufferSourceNode.prototype.start;
  AudioBufferSourceNode.prototype.start = function (...args) {
    if (this.buffer) window.__voicePlays.push({ duration: this.buffer.duration, at: performance.now() });
    return orig.apply(this, args);
  };
});
const errors = [];
page.on('pageerror', e => errors.push(e.message));
await page.goto(BASE + '/index.html?demo', { waitUntil: 'load' });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state, { timeout: 20000 });
// open the v9 tab where the voice buttons live
await page.waitForFunction(() => window.__hoshikuzuDebug.button('tab-v9'), { timeout: 10000 });
const tabPos = await page.evaluate(() => window.__hoshikuzuDebug.button('tab-v9'));
await page.mouse.click(tabPos.x, tabPos.y);
await page.waitForFunction(() =>
  Object.keys(window.Hoshikuzu.DATA.voice.lines).every(id => window.__hoshikuzuDebug.button('demo-voice-' + id)),
  { timeout: 10000 });

const results = {};
for (const [id, expected] of Object.entries(EXPECTED)) {
  await page.evaluate(() => { window.__voicePlays.length = 0; });
  const pos = await page.evaluate(id => window.__hoshikuzuDebug.button('demo-voice-' + id), id);
  await page.mouse.click(pos.x, pos.y);
  await sleep(900);
  const plays = await page.evaluate(() => window.__voicePlays.map(p => p.duration));
  const match = plays.find(d => Math.abs(d - expected) < 0.25);
  results[id] = { expected, plays, ok: match !== undefined };
  console.log(`${match !== undefined ? 'PASS' : 'FAIL'} ${id}: expected ~${expected}s, buffers started: [${plays.map(d => d.toFixed(2)).join(', ')}]`);
  await sleep(400);
}
// title screen credit + version check
await page.goto(BASE + '/index.html', { waitUntil: 'load' });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state, { timeout: 20000 });
await sleep(800);
const titleTexts = await page.evaluate(() => {
  const out = [];
  const walk = obj => { if (!obj) return; if (obj.text) out.push(obj.text); (obj.list || []).forEach(walk); };
  walk(window.Hoshikuzu.gameplay.title);
  return out;
});
console.log('credit present:', titleTexts.includes('ボイス: AivisSpeech: まお'));
console.log('version present:', titleTexts.includes('Ver 2.2.1'));
await page.screenshot({ path: new URL('title-v221.png', import.meta.url).pathname });
console.log('pageerrors:', JSON.stringify(errors));
await browser.close();
const allOk = Object.values(results).every(r => r.ok) && titleTexts.includes('ボイス: AivisSpeech: まお') && titleTexts.includes('Ver 2.2.1');
console.log(allOk ? 'ALL VOICE CHECKS PASS' : 'SOME CHECKS FAILED');
process.exit(allOk ? 0 : 1);
