// 回帰テスト (dev-only。ゲーム本体 index.html は読み込むだけ)
// 対象バグ (2026-12-05 iPhone実機で再現): プレイ中にフィールドをタップ/クリックすると
//   「エラーが発生しました。 NotFoundError: The object can not be found here.」
//   のバナーが出てゲームがフリーズする。
// 根本原因: setupInput の pointerdown が canvas.setPointerCapture(pointerId) を
//   無防備に呼ぶ。WebKit/WKWebView ではタッチの pointerId に対して
//   NotFoundError を投げる (Chromium でも非アクティブな pointerId では同じ例外)。
//   さらに frame() は #error 表示中ずっと早期 return するため、致命的でない
//   ハンドラ例外でもメインループが永久停止していた。
//
// 使い方: node tests/regression.mjs [url-or-file]
//   既定は隣の index.html (file://)。puppeteer-core と Chromium が必要。
//   環境変数 PUPPETEER_EXECUTABLE_PATH でブラウザを指定できる。
import puppeteer from 'puppeteer-core';

const target = process.argv[2] ||
  new URL('../index.html', import.meta.url).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: 'new', pipe: true, args: [
    '--no-sandbox', '--disable-gpu',
    // Keep the canvas readable when local WebP sprites are drawn under file://.
    ...(target.startsWith('file:') ? ['--allow-file-access-from-files'] : []),
  ],
});

async function newGamePage() {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  const pageerrors = [];
  page.on('pageerror', e => pageerrors.push(String(e)));
  await page.goto(target, { waitUntil: 'load' });
  await page.click('#start');
  await sleep(300);
  return { page, pageerrors };
}
const clockText = page => page.$eval('#clock', el => el.textContent);
const bannerVisible = page => page.$eval('#error', el => !el.hidden);
async function clockAdvances(page, ms = 2000) {
  const a = await clockText(page);
  await sleep(ms);
  const b = await clockText(page);
  return { advances: a !== b, a, b };
}
// 金色ピクセル (プレイヤーの星 + 星屑) の x 中央値。最も金が多いフレームを採用。
const bestGoldMedianX = page => page.evaluate(() => new Promise(resolve => {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  let best = null, frames = 0;
  const tick = () => {
    const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const xs = [];
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      if (Math.abs(data[i] - 0xd9) < 18 && Math.abs(data[i + 1] - 0xa4) < 18 && Math.abs(data[i + 2] - 0x41) < 18) xs.push(x);
    }
    if (!best || xs.length > best.count) {
      xs.sort((a, b) => a - b);
      best = { median: xs.length ? xs[xs.length >> 1] : null, count: xs.length };
    }
    if (++frames < 24) requestAnimationFrame(tick); else resolve(best);
  };
  requestAnimationFrame(tick);
}));

function checkGoldMovement(name, before, after, matches) {
  if (before.median === null || after.median === null) {
    check(name, false, `missing gold pixels (before: ${before.count}, after: ${after.count})`);
    return;
  }
  const dx = after.median - before.median;
  check(name, matches(dx), `dx=${dx} (${before.median} -> ${after.median})`);
}

// ---- 1. 非アクティブ pointerId の pointerdown を繰り返す (WebKitタップ経路の再現) ----
{
  const { page, pageerrors } = await newGamePage();
  await sleep(700);
  for (let i = 0; i < 5; i++) {
    await page.evaluate(i => {
      const canvas = document.getElementById('game-canvas');
      const type = ['touch', 'mouse', 'pen'][i % 3];
      canvas.dispatchEvent(new PointerEvent('pointerdown', {
        pointerId: 900000 + i, pointerType: type, isPrimary: true,
        button: 0, buttons: 1, clientX: 120 + i * 30, clientY: 380, bubbles: true, cancelable: true,
      }));
      canvas.dispatchEvent(new PointerEvent('pointerup', {
        pointerId: 900000 + i, pointerType: type, isPrimary: true,
        button: 0, buttons: 0, clientX: 120 + i * 30, clientY: 380, bubbles: true, cancelable: true,
      }));
    }, i);
    await sleep(250);
  }
  check('synthetic pointerdown x5: no pageerror', pageerrors.length === 0, pageerrors.join(' | '));
  check('synthetic pointerdown x5: no error banner', !(await bannerVisible(page)));
  const { advances, a, b } = await clockAdvances(page);
  check('synthetic pointerdown x5: timer keeps advancing', advances, `${a} -> ${b}`);
  await page.close();
}

// ---- 2. 実マウスクリック + 実タッチタップ ----
{
  const { page, pageerrors } = await newGamePage();
  await sleep(500);
  const box = await (await page.$('#game-canvas')).boundingBox();
  await page.mouse.click(box.x + box.width * 0.7, box.y + box.height * 0.5);
  await page.touchscreen.tap(box.x + box.width * 0.3, box.y + box.height * 0.4);
  await sleep(300);
  check('real click+tap: no pageerror', pageerrors.length === 0, pageerrors.join(' | '));
  check('real click+tap: no error banner', !(await bannerVisible(page)));
  const { advances } = await clockAdvances(page, 1500);
  check('real click+tap: timer keeps advancing', advances);
  await page.close();
}

// ---- 3. キーボード移動: D を1秒保持 → +165px 前後 (SCHEMA 165px/s) ----
{
  const { page } = await newGamePage();
  const g0 = await bestGoldMedianX(page);
  await page.click('#mute');
  await page.keyboard.down('d');
  await sleep(1000);
  await page.keyboard.up('d');
  const g1 = await bestGoldMedianX(page);
  checkGoldMovement('keyboard D 1s after mute: player moves right ~165px', g0, g1, dx => dx >= 105 && dx <= 225);
  await page.keyboard.down('ArrowLeft');
  await sleep(700);
  await page.keyboard.up('ArrowLeft');
  const g2 = await bestGoldMedianX(page);
  checkGoldMovement('keyboard ArrowLeft 0.7s: player moves left ~-115px', g1, g2, dx => dx <= -60 && dx >= -175);
  await page.close();
}

// ---- 4. タッチドラッグでプレイヤーが動く ----
{
  const { page, pageerrors } = await newGamePage();
  const g0 = await bestGoldMedianX(page);
  const box = await (await page.$('#game-canvas')).boundingBox();
  const sx = box.x + box.width / 2, sy = box.y + box.height / 2;
  await page.touchscreen.touchStart(sx, sy);
  for (let i = 1; i <= 10; i++) await page.touchscreen.touchMove(sx - i * 12, sy);
  await sleep(600);
  await page.touchscreen.touchEnd();
  const g1 = await bestGoldMedianX(page);
  checkGoldMovement('touch drag left: player follows', g0, g1, dx => dx <= -40);
  check('touch drag: no pageerror / no banner', pageerrors.length === 0 && !(await bannerVisible(page)), pageerrors.join(' | '));
  await page.close();
}

// ---- 5. キャプチャ失敗後のキャンバス外 pointerup で pointer が残留しない ----
// (GPTレビュー指摘: キャプチャが取れない経路では、キャンバス外で離された
//  pointerup が canvas に届かず pointer 状態が残り、次の入力が拒否され得る)
{
  const { page, pageerrors } = await newGamePage();
  const fire = (target, type, id, x, y) => page.evaluate((t, type, id, x, y) => {
    const el = t === 'canvas' ? document.getElementById('game-canvas') : window;
    el.dispatchEvent(new PointerEvent(type, {
      pointerId: id, pointerType: 'mouse', isPrimary: true,
      button: 0, buttons: type === 'pointerup' ? 0 : 1,
      clientX: x, clientY: y, bubbles: true, cancelable: true,
    }));
  }, target, type, id, x, y);
  const g0 = await bestGoldMedianX(page);
  await fire('canvas', 'pointerdown', 111, 300, 400);
  await fire('canvas', 'pointermove', 111, 180, 400);
  await sleep(500);
  const g1 = await bestGoldMedianX(page);
  checkGoldMovement('stale-pointer: drag left works without capture', g0, g1, dx => dx < -20);
  await fire('window', 'pointerup', 111, 60, 400); // キャンバス外で離す
  await sleep(300);
  const g2 = await bestGoldMedianX(page);
  await sleep(600);
  const g3 = await bestGoldMedianX(page);
  checkGoldMovement('stale-pointer: movement stops after off-canvas release', g2, g3, dx => Math.abs(dx) <= 15);
  await fire('canvas', 'pointerdown', 222, 200, 400);
  await fire('canvas', 'pointermove', 222, 320, 400);
  await sleep(500);
  const g4 = await bestGoldMedianX(page);
  await fire('canvas', 'pointerup', 222, 320, 400);
  checkGoldMovement('stale-pointer: next pointerdown is accepted', g3, g4, dx => dx > 20);
  check('stale-pointer: no pageerror / no banner',
    pageerrors.length === 0 && !(await bannerVisible(page)), pageerrors.join(' | '));
  await page.close();
}

// ---- 6. frame() 外の例外でバナーが表示されても時計が進む ----
{
  const { page } = await newGamePage();
  const message = 'regression: non-fatal event handler error';
  await page.evaluate(message => new Promise(resolve => {
    setTimeout(() => {
      resolve();
      throw new Error(message);
    });
  }), message);
  const banner = await page.$eval('#error', el => el.hidden ? '' : el.textContent);
  // Chromium sanitizes window.onerror messages to "Script error." on file://.
  check('non-fatal handler error: error banner is visible', banner.trim().length > 0, banner);
  const { advances, a, b } = await clockAdvances(page);
  check('non-fatal handler error: timer advances with banner visible',
    advances && await bannerVisible(page), `${a} -> ${b}`);
  await page.close();
}

await browser.close();
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
