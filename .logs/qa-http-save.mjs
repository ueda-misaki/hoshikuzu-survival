// QA spot checks (Iteration 8): HTTP renderer + selftest, save migration guard.
import puppeteer from 'puppeteer-core';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
});
const out = [];
// 1) HTTP: renderer must be webgl, selftest passes
const page = await browser.newPage();
await page.goto('http://127.0.0.1:8901/index.html?selftest', { waitUntil: 'load', timeout: 20000 });
await sleep(6000);
const http = await page.evaluate(() => ({
  renderer: window.__hoshikuzuDebug?.state?.renderer,
  report: document.querySelector('#selftest-report')?.textContent?.slice(0, 60) ?? document.body.textContent.slice(0, 60)
}));
out.push(`HTTP renderer=${http.renderer} selftest="${http.report.trim()}"`);
// 2) Migration guard: an unknown-version save must be backed up + defaulted
const page2 = await browser.newPage();
await page2.goto('http://127.0.0.1:8901/index.html', { waitUntil: 'load', timeout: 20000 });
await page2.evaluate(() => {
  localStorage.setItem('hoshikuzu-survival-save', JSON.stringify({ version: 99, dust: 12345 }));
});
await page2.reload({ waitUntil: 'load' });
await sleep(2500);
const mig = await page2.evaluate(() => ({
  current: localStorage.getItem('hoshikuzu-survival-save'),
  backup: localStorage.getItem('hoshikuzu-survival-save-backup')
}));
const cur = JSON.parse(mig.current);
out.push(`migration: version99 save -> now version=${cur.version} dust=${cur.dust} backupKept=${!!mig.backup && mig.backup.includes('12345')}`);
console.log(out.join('\n'));
await browser.close();
