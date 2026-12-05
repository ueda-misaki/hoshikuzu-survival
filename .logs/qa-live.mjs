// Live Pages verification (Iteration 8): renderer over https + live selftest.
import puppeteer from 'puppeteer-core';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const page = await browser.newPage();
await page.goto('https://ueda-misaki.github.io/hoshikuzu-survival/', { waitUntil: 'load', timeout: 30000 });
await sleep(5000);
const live = await page.evaluate(() => ({
  renderer: window.__hoshikuzuDebug?.state?.renderer,
  fatal: window.__hoshikuzuDebug?.state?.fatal,
  errors: window.__hoshikuzuDebug?.count
}));
console.log(`live: renderer=${live.renderer} fatal=${live.fatal} errorRecords=${live.errors}`);
const page2 = await browser.newPage();
await page2.goto('https://ueda-misaki.github.io/hoshikuzu-survival/?selftest', { waitUntil: 'load', timeout: 30000 });
await sleep(9000);
const st = await page2.evaluate(() => document.body.textContent.slice(0, 200));
console.log(`live selftest: ${st.replace(/\s+/g, ' ').slice(0, 160)}`);
await browser.close();
