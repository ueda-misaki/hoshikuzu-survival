// Probe: pure simulation step cost at max density (rendering excluded by
// freezing the phase so the rAF loop stops stepping the sim).
import puppeteer from 'puppeteer-core';
import { pathToFileURL } from 'node:url';

const target = pathToFileURL('/home/hatch/workspace/hoshikuzu-survival/index.html');
target.searchParams.set('demo', '');
const browser = await puppeteer.launch({ executablePath: '/opt/hatch/bin/hatch-chromium-sandbox', headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu'] });
const page = await browser.newPage();
await page.setViewport({ width: 390, height: 844, hasTouch: true });
const cdp = await page.createCDPSession();
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.goto(target.href, { waitUntil: 'load' });
await page.waitForFunction(() => window.__hoshikuzuDebug?.state?.phase === 'playing', { timeout: 10000 });

async function tap(id) {
  await page.waitForFunction(i => window.__hoshikuzuDebug?.button(i), { timeout: 8000 }, id);
  const p = await page.evaluate(i => window.__hoshikuzuDebug.button(i), id);
  await page.touchscreen.tap(p.x, p.y);
}
await tap('tab-weapons');
for (const id of ['senbei', 'vacuum', 'laser', 'sugar']) {
  await tap(`demo-lv-${id}`); await tap(`demo-lv-${id}`);
  await tap(`weapon-${id}`);
  await page.waitForFunction(i => window.__hoshikuzuDebug.state.weapons.some(w => w.id === i && w.level === 3), { timeout: 8000 }, id);
}
await tap('tab-events');
await tap('clear');

const result = await page.evaluate(() => {
  const H = window.Hoshikuzu, w = H.gameplay.world;
  for (let i = 0; i < 150; i++) {
    const a = Math.random() * Math.PI * 2, r = 150 + Math.random() * 500;
    H.addDummy(w, 'slime', w.player.x + Math.cos(a) * r, w.player.y + Math.sin(a) * r);
  }
  H.spawnBoss(w);
  w.phase = 'levelup'; // freeze the live loop (sim steps only while 'playing')
  const steps = 300, times = [];
  for (let i = 0; i < steps; i++) {
    const t0 = performance.now();
    H.simulate(w, 1 / 60, {x:0,y:0}, w.enabled);
    times.push(performance.now() - t0);
    w.phase = 'levelup';
    if (w.choices) w.choices.length = 0;
    w.player.hp = w.player.maxHp;
  }
  times.sort((a, b) => a - b);
  const pct = p => times[Math.ceil(times.length * p) - 1];
  return { steps, enemies: w.enemies.used, simStepP50: pct(0.5), simStepP95: pct(0.95), simStepP99: pct(0.99),
    simStepMean: times.reduce((s, t) => s + t, 0) / times.length };
});
console.log(JSON.stringify(result, null, 1));
await browser.close();
