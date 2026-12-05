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

// ---- 7. v3 コンテンツと通常プレイの結果画面 ----
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  const pageerrors = [];
  page.on('pageerror', error => pageerrors.push(String(error)));
  const url = new URL(target);
  url.search = '';
  await page.goto(url.href);
  await page.evaluate(() => {
    // テストページ内だけで次の固定ステップの時刻を指定する。
    const original = simulate;
    window.encounterTest = {};
    simulate = (world, dt, move, enabled) => {
      const test = window.encounterTest;
      if (test.time === undefined) return;
      world.ticks = Math.round(test.time / dt) - 1;
      world.time = world.ticks * dt;
      world.random = () => 0;
      world.nextSpawn = test.time === 150 ? 150 : Infinity;
      world.player.invulnerableUntil = Infinity;
      enabled.clear();
      if (test.action === 'rush-hit') {
        world.player.invulnerableUntil = 0;
        addEnemy(world, 'slime', world.player.x, world.player.y);
      }
      if (test.action === 'heal') {
        world.player.hp = 55;
        addHeal(world, world.player.x, world.player.y);
      }
      if (test.action === 'kill') strike(world, world.boss, world.boss.hp);
      original(world, dt, move, enabled);
      test.snapshot = {
        time: world.time,
        phase: world.phase,
        enemies: world.enemies.items.filter(enemy => enemy.active).map(enemy => enemy.elite ? 'elite' : enemy.type),
        warning: world.boss && world.boss.dashStart > world.time && Number.isFinite(world.boss.dashStart),
        hp: world.player.hp,
      };
      delete test.time;
    };
  });
  await page.click('#start');
  const advance = async (time, action) => {
    await page.evaluate((time, action) => Object.assign(window.encounterTest, {time, action}), time, action);
    await page.waitForFunction(() => window.encounterTest.time === undefined);
    return page.evaluate(() => window.encounterTest.snapshot);
  };
  const visible = selector => page.$eval(selector, element => !element.hidden);
  check('v3: boss bar hidden before spawn', !(await visible('#game-canvas-boss')));
  const rush = await advance(90, 'rush-hit');
  check('v3: 90s rush banner, rice and dialogue',
    rush.time === 90 && rush.enemies.includes('rice') && await visible('#game-canvas-rush') &&
    (await page.$eval('#commentary', el => el.textContent)).includes('四方から'));
  check('v3: rush dialogue survives a hit on the start step', rush.hp < 100 &&
    (await page.$eval('#commentary', el => el.textContent)).includes('四方から'));
  await advance(91.9);
  check('v3: rush dialogue still visible just before 2s',
    (await page.$eval('#commentary', el => el.textContent)).includes('四方から'));
  await advance(92);
  check('v3: hit dialogue resumes after 2s',
    (await page.$eval('#commentary', el => el.textContent)).includes('いたたっ'));
  const crow = await advance(150);
  check('v3: crow in normal spawn at 150s', crow.time === 150 && crow.enemies.includes('crow'));
  const elite = await advance(180);
  check('v3: elite at 180s', elite.time === 180 && elite.enemies.includes('elite'));
  const boss = await advance(240);
  check('v3: 240s boss + 390px HP bar',
    boss.time === 240 && boss.enemies.includes('boss') && await page.$eval('#game-canvas-boss', panel => {
      const rect = panel.getBoundingClientRect();
      return !panel.hidden && rect.width > 0 && rect.right <= 390 &&
        panel.querySelector('progress').value === 2400;
    }));
  const warning = await advance(246);
  check('v3: charge warning at 246s', warning.warning === true);
  const heal = await advance(246.1, 'heal');
  check('v3: touching onigiri restores 30 HP', heal.hp === 85 &&
    (await page.$eval('#commentary', el => el.textContent)).includes('おにぎり'));
  await advance(247, 'kill');
  check('v3: boss bar disappears on defeat', !(await visible('#game-canvas-boss')));
  const defeatedBossClear = await advance(300);
  check('v3: clear with boss defeat message',
    defeatedBossClear.phase === 'clear' && await visible('#overlay') && await visible('#boss-result') &&
    (await page.$eval('#boss-result', el => el.textContent)) === 'ボス撃破！');
  await page.click('#retry');
  await advance(240);
  const clear = await advance(300);
  check('v3: clear with surviving boss message',
    clear.phase === 'clear' && await visible('#overlay') && await visible('#boss-result') &&
    (await page.$eval('#boss-result', el => el.textContent)) ===
    'ボスは倒せなかったけど生き残った！');
  check('v3: normal game no pageerror / no banner', pageerrors.length === 0 &&
    !(await bannerVisible(page)), pageerrors.join(' | '));
  await page.close();
}

// ---- 8. 既存30件とv3自己検証、5つのデモ操作、素材がない場合の描画 ----
{
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  const pageerrors = [];
  page.on('pageerror', error => pageerrors.push(String(error)));
  await page.evaluateOnNewDocument(() => {
    CanvasRenderingContext2D.prototype.roundRect = undefined;
    delete CanvasRenderingContext2D.prototype.filter;
  });
  await page.setRequestInterception(true);
  page.on('request', request => {
    if (/\/(enemy-boss|enemy-crow|item-onigiri)\.webp$/.test(request.url())) request.abort();
    else request.continue();
  });
  const url = new URL(target);
  url.search = '?demo&selftest';
  await page.goto(url.href);
  check('v3: demo selftest (30 weapon checks + 7 content checks)',
    /30 件成功.*v3 7 件成功/.test(await page.$eval('#test', el => el.textContent)));
  await page.evaluate(() => {
    const original = simulate;
    simulate = (world, ...args) => {
      original(world, ...args);
      window.demoSnapshot = {
        rice: world.enemies.items.some(enemy => enemy.active && enemy.type === 'rice'),
        elite: world.enemies.items.some(enemy => enemy.active && enemy.elite),
        crow: world.enemies.items.some(enemy => enemy.active && enemy.type === 'crow'),
        heal: world.heals.items.some(item => item.active),
      };
    };
  });
  const demoResults = {
    boss: () => page.$eval('#arena-boss', panel => !panel.hidden && panel.querySelector('progress').value === 2400),
    rush: async () => await page.$eval('#arena-rush', el => !el.hidden) &&
      await page.$eval('#demo-status', el => el.textContent.includes('四方から')) &&
      await page.evaluate(() => window.demoSnapshot.rice),
    elite: () => page.evaluate(() => window.demoSnapshot.elite),
    crow: () => page.evaluate(() => window.demoSnapshot.crow),
    heal: () => page.evaluate(() => window.demoSnapshot.heal),
  };
  for (const [id, result] of Object.entries(demoResults)) {
    await page.click(`#demo-${id}`);
    const label = await page.$eval(`#demo-${id}`, el => el.textContent);
    await page.waitForFunction(label => document.querySelector('#feedback').textContent === label + '！',
      {timeout:3000}, label);
    check(`v3: demo button ${id}`, await result());
  }
  check('v3: elite renders from the same tinted canvas without filter', await page.evaluate(() => {
    const world = createWorld(720, 510);
    addEnemy(world, 'golem', 100, 100, {elite: true});
    const draws = [];
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    const drawImage = ctx.drawImage.bind(ctx);
    ctx.drawImage = (image, ...args) => {
      draws.push(image);
      drawImage(image, ...args);
    };
    const cached = eliteSprite;
    if (!(cached instanceof HTMLCanvasElement) || 'filter' in ctx) return false;
    const base = document.createElement('canvas');
    base.width = cached.width;
    base.height = cached.height;
    const baseContext = base.getContext('2d');
    baseContext.drawImage(sprites['enemy-golem'], 0, 0);
    const original = baseContext.getImageData(0, 0, base.width, base.height).data;
    const tinted = cached.getContext('2d').getImageData(0, 0, cached.width, cached.height).data;
    const changed = original.some((value, index) => index % 4 === 0 &&
      original[index + 3] === 255 && tinted[index + 3] === 255 && value > tinted[index]);
    if (!changed) return false;
    render(ctx, world);
    render(ctx, world);
    return draws.filter(image => image === cached).length === 2 && !draws.includes(sprites['enemy-golem']);
  }));
  check('v3: boss fallback is 150px with a 55px collision radius', await page.evaluate(() => {
    const world = createWorld(720, 510);
    const boss = spawnBoss(world);
    const ctx = document.createElement('canvas').getContext('2d');
    const corners = [];
    const arcTo = ctx.arcTo.bind(ctx);
    ctx.arcTo = (x, y, ...args) => {
      corners.push([x, y]);
      arcTo(x, y, ...args);
    };
    render(ctx, world);
    return corners.length === 4 && corners.every(([x, y]) => Math.abs(x) === 75 && Math.abs(y) === 75)
      && boss.radius === 55;
  }));
  check('v3: demo fallback no pageerror / no banner', pageerrors.length === 0 &&
    !(await bannerVisible(page)), pageerrors.join(' | '));
  await page.close();
}

await browser.close();
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
