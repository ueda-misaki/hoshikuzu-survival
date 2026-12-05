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
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const target = process.argv[2] ||
  new URL('../index.html', import.meta.url).href;
const sleep = ms => new Promise(r => setTimeout(r, ms));
let failures = 0;
const check = (name, ok, detail = '') => {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
};

const baseline = JSON.parse(readFileSync(new URL('./data-baseline-v4.json', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
check('v5: demo selftest runs before the first frame is queued', /if \(selftest\) runDemoSelftest\(\);\s*requestAnimationFrame\(frame\);\s*}\s*function runDemoSelftest/.test(source) &&
  /startDemo\(query.has\("selftest"\)\)/.test(source));

const browser = await puppeteer.launch({
  executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless: 'new', pipe: true, args: [
    '--no-sandbox', '--disable-gpu',
    // Keep the canvas readable when local WebP sprites are drawn under file://.
    ...(target.startsWith('file:') ? ['--allow-file-access-from-files'] : []),
  ],
});

async function newGamePage(query = "") {
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844 });
  const pageerrors = [];
  page.on('pageerror', e => pageerrors.push(String(e)));
  const url = new URL(target);
  if (query) url.search = query;
  await page.goto(url.href, { waitUntil: 'load' });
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
  check('v5: real touch drag leaves no text selected', await page.evaluate(() =>
    window.getSelection().toString() === ''));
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

// ---- 6. frame() 外の例外と未処理 rejection はログへ集約 ----
{
  const { page } = await newGamePage('?diagnostics');
  const initialCount = await page.evaluate(() => window.__hoshikuzuDebug.count);
  const syncMessage = `regression: handler ${randomUUID()}`;
  const rejectionMessage = `regression: rejection ${randomUUID()}`;
  await page.evaluate((syncMessage, rejectionMessage) => {
    const banner = document.querySelector('#error');
    let shown = !banner.hidden;
    // An old value of null also detects a show/hide pair in one observer batch.
    const inspect = records => {
      shown ||= !banner.hidden || records.some(record => record.oldValue === null);
    };
    const observer = new MutationObserver(inspect);
    observer.observe(banner, {attributeFilter:['hidden'], attributeOldValue:true});
    window.finishBannerObservation = () => {
      inspect(observer.takeRecords());
      observer.disconnect();
      return !shown;
    };
    const script = document.createElement('script');
    script.textContent = `
      setTimeout(() => { throw new Error(${JSON.stringify(syncMessage)}); });
      setTimeout(() => { Promise.reject(new Error(${JSON.stringify(rejectionMessage)})); });
    `;
    document.body.append(script);
    script.remove();
  }, syncMessage, rejectionMessage);
  await page.waitForFunction((syncMessage, rejectionMessage) => {
    const {entries} = window.__hoshikuzuDebug;
    return entries.some(entry => entry.type === 'error' && entry.message.includes(syncMessage)) &&
      entries.some(entry => entry.type === 'unhandledrejection' && entry.message.includes(rejectionMessage));
  }, {}, syncMessage, rejectionMessage);
  // v5 reserves the visible banner for failures that actually prevent boot or frame processing.
  check('non-fatal handler error: error banner is hidden', !(await bannerVisible(page)));
  const { advances, a, b } = await clockAdvances(page);
  check('non-fatal handler error: timer advances with banner hidden',
    advances && !(await bannerVisible(page)), `${a} -> ${b}`);
  check('v5: synchronous error and rejected Promise increment the same debug counter', await page.evaluate(
    (initial, syncMessage, rejectionMessage) => {
      const {count,entries} = window.__hoshikuzuDebug;
      return count >= initial+2 &&
        entries.some(entry => entry.type === 'error' && entry.message.includes(syncMessage)) &&
        entries.some(entry => entry.type === 'unhandledrejection' && entry.message.includes(rejectionMessage));
    }, initialCount, syncMessage, rejectionMessage));
  check('v5: non-fatal injections never reveal the error banner', await page.evaluate(() =>
    window.finishBannerObservation()));
  await page.evaluate(() => window.__hoshikuzuDebug.failFrame());
  await page.waitForFunction(() => !document.querySelector('#error').hidden);
  check('v5: genuine frame failure shows the banner and stops the timer', await bannerVisible(page) &&
    !(await clockAdvances(page, 1200)).advances &&
    await page.evaluate(() => window.__hoshikuzuDebug.entries.at(-1).type === 'frame'));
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
  check('v5: diagnostics hook is absent on the normal game URL', await page.evaluate(() =>
    typeof window.__hoshikuzuDebug === 'undefined'));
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
      if (test.action === 'rush-hit' || test.action === 'lethal-hit') {
        if (test.action === 'lethal-hit') world.player.hp = DATA.enemies.slime.contact;
        world.player.invulnerableUntil = 0;
        addEnemy(world, 'slime', world.player.x, world.player.y);
      }
      if (test.action === 'heal') {
        world.player.hp = 55;
        addHeal(world, world.player.x, world.player.y);
      }
      if (test.action === 'attack') strike(world, world.boss, 100);
      if (test.action === 'kill') strike(world, world.boss, world.boss.hp);
      original(world, dt, move, enabled);
      test.snapshot = {
        time: world.time,
        phase: world.phase,
        enemies: world.enemies.items.filter(enemy => enemy.active).map(enemy => enemy.elite ? 'elite' : enemy.type),
        warning: world.boss && world.boss.dashStart > world.time && Number.isFinite(world.boss.dashStart),
        hp: world.player.hp,
        bossHp: world.boss?.hp,
        crowWarnings: world.crowWarnings.used,
      };
      delete test.time;
    };
  });
  await page.evaluate(() => {
    const draw = drawCrowWarnings;
    drawCrowWarnings = (ctx, world) => {
      let triangles = 0;
      const lineTo = ctx.lineTo;
      ctx.lineTo = function (...args) {
        triangles++;
        return lineTo.apply(this, args);
      };
      try {
        draw(ctx, world);
      } finally {
        ctx.lineTo = lineTo;
      }
      window.encounterTest.crowIndicator = triangles >= 2;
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
  check('v3: crow selected in normal spawn at 150s', crow.time === 150 && crow.crowWarnings === 1);
  const stillWarning = await advance(150 + 29/60);
  check('v4: crow indicator draws while crow is absent', stillWarning.crowWarnings === 1 &&
    !stillWarning.enemies.includes('crow') && await page.evaluate(() => window.encounterTest.crowIndicator));
  const flying = await advance(150.5);
  check('v4: crow appears after 0.5s and indicator clears', flying.enemies.includes('crow') &&
    flying.crowWarnings === 0 && !(await page.evaluate(() => window.encounterTest.crowIndicator)));
  const elite = await advance(180);
  check('v3: elite at 180s', elite.time === 180 && elite.enemies.includes('elite'));
  const boss = await advance(240);
  const duringEntry = await advance(241.5 - 1/60, 'attack');
  check('v4: 240s boss warning text, hidden HP bar and invulnerability',
    boss.time === 240 && boss.enemies.includes('boss') && duringEntry.bossHp === 2400 &&
    !(await visible('#game-canvas-boss')) && await page.$eval('#game-canvas-warning', el =>
      !el.hidden && el.textContent === '警告：大焦げゴーレム王が近づいている！'));
  const landed = await advance(241.5);
  check('v3: boss spawn and 390px HP bar after v4 entry',
    landed.enemies.includes('boss') && !(await visible('#game-canvas-warning')) &&
    await page.$eval('#game-canvas-boss', panel => {
      const rect = panel.getBoundingClientRect();
      return !panel.hidden && rect.width > 0 && rect.right <= 390 &&
        panel.querySelector('progress').value === 2400;
    }));
  const warning = await advance(247.5);
  check('v3: charge warning six seconds after entry', warning.warning === true);
  const heal = await advance(247.6, 'heal');
  check('v3: touching onigiri restores 30 HP', heal.hp === 85 &&
    (await page.$eval('#commentary', el => el.textContent)).includes('おにぎり'));
  await advance(248.5, 'kill');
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
  await page.click('#retry');
  const beforeDefeat = await page.$eval('#hp-bar', bar => bar.value);
  const defeat = await advance(1, 'lethal-hit');
  check('v5: lethal hit immediately empties the HP bar', beforeDefeat > 0 &&
    defeat.phase === 'defeat' && defeat.hp === 0 && await page.$eval('#hp-bar', bar => bar.value === 0));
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
    if (/\/(enemy-boss|enemy-crow|item-onigiri|fx-burst|fx-levelup|player-pose2|enemy-slime-pose2|fx-note|face-(?:normal|damage|happy))\.webp$/.test(request.url())) request.abort();
    else request.continue();
  });
  const url = new URL(target);
  url.search = '?demo&selftest';
  await page.goto(url.href);
  check('v3: demo selftest (30 weapon checks + 7 content checks)',
    /30 件成功.*v3 7 件成功/.test(await page.$eval('#test', el => el.textContent)));
  check('v4: demo selftest exercises six evolutions',
    /v4 進化 6 件成功/.test(await page.$eval('#test', el => el.textContent)));
  check('v5: demo selftest summary tracks late non-fatal errors', await page.evaluate(() => {
    const result = document.querySelector('#test');
    const summary = result.textContent.replace(/ ／ 非致命的ログ \d+件$/, '');
    const before = Number(result.textContent.match(/非致命的ログ (\d+)件$/)?.[1] ?? 0);
    window.dispatchEvent(new ErrorEvent('error', {message:'regression: late demo error'}));
    return result.textContent === `${summary} ／ 非致命的ログ ${before+1}件`;
  }));
  await page.evaluate(() => {
    const original = simulate;
    simulate = (world, ...args) => {
      original(world, ...args);
      window.demoSnapshot = {
        crowWarning: world.crowWarnings.used > 0,
        rice: world.enemies.items.some(enemy => enemy.active && enemy.type === 'rice'),
        elite: world.enemies.items.some(enemy => enemy.active && enemy.elite),
        crow: world.enemies.items.some(enemy => enemy.active && enemy.type === 'crow'),
        heal: world.heals.items.some(item => item.active),
      };
    };
  });
  const demoResults = {
    boss: async () => {
      const entering = await page.$eval('#arena-warning', el => !el.hidden) &&
        await page.$eval('#arena-boss', el => el.hidden);
      await page.waitForFunction(() => !document.querySelector('#arena-boss').hidden);
      return entering && await page.$eval('#arena-boss', panel => panel.querySelector('progress').value === 2400);
    },
    rush: async () => {
      const announced = await page.$eval('#arena-rush', el => !el.hidden) &&
        await page.$eval('#demo-status', el => el.textContent.includes('四方から'));
      await page.waitForFunction(() => window.demoSnapshot?.rice === true, {timeout:3000});
      return announced;
    },
    elite: () => page.evaluate(() => window.demoSnapshot.elite),
    crow: async () => {
      const warning = await page.evaluate(() => window.demoSnapshot.crowWarning && !window.demoSnapshot.crow);
      await page.waitForFunction(() => window.demoSnapshot.crow);
      return warning;
    },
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
  check('v4: missing effect sprites render fallbacks without roundRect', await page.evaluate(() => {
    const world = createGame(720, 510, () => 0, {});
    const target = addEnemy(world, 'slime', 100, 100);
    strike(world, target, target.hp);
    world.xp = 5;
    checkLevel(world);
    const ctx = document.createElement('canvas').getContext('2d');
    render(ctx, world);
    return world.bursts.used === 1 && world.levelup.life === 0.6 &&
      !imageReady(sprites['fx-burst']) && !imageReady(sprites['fx-levelup']);
  }));
  check('v3: demo fallback no pageerror / no banner', pageerrors.length === 0 &&
    !(await bannerVisible(page)), pageerrors.join(' | '));
  await page.close();
}

// ---- 9. v4 進化のデモ操作、進化候補、既存数値の回帰ガード ----
{
  const page = await browser.newPage();
  const url = new URL(target);
  url.search = '?demo';
  await page.goto(url.href);
  check('v5: diagnostics hook is absent on the plain demo URL', await page.evaluate(() =>
    typeof window.__hoshikuzuDebug === 'undefined'));
  await page.evaluate(() => {
    const step = simulate;
    simulate = (world, dt, move, enabled) => {
      // 本編用の自己検証ワールドでは通常どおり固定ステップを進める。
      if (world.game) return step(world, dt, move, enabled);
      // ボタン操作は実物を使い、発動以降の時刻をテストで制御する。
      window.evolutionDemo ??= {
        world, enabled,
        tick: () => step(world, dt, {x:0,y:0}, enabled),
      };
    };
  });
  await page.waitForFunction(() => window.evolutionDemo);
  const expected = {senbei:34,vacuum:26,marimba:19,orb:25,laser:48,sugar:11};
  for (const [id, damage] of Object.entries(expected)) {
    await page.evaluate(id => {
      const {world, enabled} = window.evolutionDemo;
      enabled.clear();
      world.enemies.clear();
      world.shots.clear();
      world.secondWaves.clear();
      world.random = () => 0;
      const {x,y} = world.player;
      window.evolutionDummy = addDummy(world,'golem',x+(id === 'orb' ? 84 : 64),y);
    }, id);
    await page.select(`#level-${id}`, 'evolved');
    await page.click(`[data-weapon="${id}"]`);
    const recorded = await page.evaluate((id, expectedDamage) => {
      const {world, enabled, tick} = window.evolutionDemo;
      const target = window.evolutionDummy;
      tick();
      if (!enabled.get(id)?.evolved) return false;
      if (!document.querySelector('#feedback').textContent.includes(DATA.evolutions[id].name)) return false;
      if (id === 'vacuum') {
        if (target.damage !== expectedDamage) return false;
        for (let i = 0; i < 14; i++) tick();
        if (target.damage !== expectedDamage) return false;
        tick();
        return target.damage === 42 && target.lastDamage === 16 && target.vx === 320;
      }
      if (id === 'laser') {
        const beams = world.shots.items.filter(shot => shot.active && shot.kind === 'laser');
        return beams.length === 2 && beams.every(beam => beam.damage === expectedDamage) &&
          target.damage === 96 && target.lastDamage === expectedDamage;
      }
      if (id === 'sugar' && target.slowUntil !== world.time+1) return false;
      for (let i = 0; i < 30 && !target.damage; i++) tick();
      return target.lastDamage === expectedDamage;
    }, id, damage);
    check(`v4: demo evolved ${id} single-hit damage ${damage}`, recorded);
  }
  for (const id of ['senbei', 'vacuum']) {
    await page.evaluate(() => {
      const {world, enabled} = window.evolutionDemo;
      enabled.clear();
      world.enemies.clear();
      world.shots.clear();
      world.secondWaves.clear();
    });
    await page.click(`[data-weapon="${id}"]`);
    if (id === 'senbei') {
      check('v4: demo drill hits once per leg (34 + 34)', await page.evaluate(() => {
        const {world, tick} = window.evolutionDemo;
        const {x,y} = world.player;
        const target = addDummy(world,'golem',x+64,y);
        tick();
        const drill = world.shots.items.find(shot => shot.active && shot.kind === 'senbei' && shot.angle === 0);
        if (!drill?.evolution) return false;
        // 残りの弾を除き、中央の1本が同じ敵に与える累計を測る。
        for (const shot of world.shots.items) {
          if (shot.active && shot !== drill) world.shots.release(shot);
        }
        for (let i = 0; i < 18; i++) tick();
        if (target.damage !== 34) return false;
        for (let i = 0; i < 40 && drill.active; i++) tick();
        return !drill.active && target.damage === 68 && target.lastDamage === 34;
      }));
    } else {
      check('v4: demo second wave hits a dummy 140px away', await page.evaluate(() => {
        const {world, tick} = window.evolutionDemo;
        const {x,y} = world.player;
        tick();
        const target = addDummy(world,'golem',x+140,y);
        for (let i = 0; i < 14; i++) tick();
        if (target.damage !== 0) return false;
        tick();
        return target.damage === 16;
      }));
    }
  }
  const assertionNames = [
    'ボス登場中は無敵・接触なし・HPバー非表示',
    '進化レーザーは近い2体を狙う',
    '進化スプレーは移動速度を1秒間0.7倍にする',
    '進化マリンバは毎秒3.5ラジアン以内で旋回する',
  ];
  const assertions = await page.evaluate(() => runGameAssertions());
  for (const name of assertionNames) {
    const result = assertions.find(result => result.name === name);
    check(`v4: ${name}`, result?.passed, result?.message);
  }
  check('v4: Lv5 evolution offered once and excluded from later upgrades',
    assertions.find(result => result.name.includes('Lv5から各武器1回'))?.passed);
  check('v4: existing spawn, enemy, XP, boss, weapon, player and growth balance unchanged', await page.evaluate(() => {
    const {spawnMin,spawnStart,spawnSlope,hpScaleSeconds} = DATA.difficulty;
    const {slime,golem,rice,crow,boss} = DATA.enemies;
    const {senbei,vacuum,marimba,orb,laser,sugar} = DATA.weapons;
    const {hp,speed,magnet,invulnerability} = DATA.player;
    const {speedBonus,hpBonus,heal,magnetBonus} = DATA.growth;
    const stats = [spawnMin,spawnStart,spawnSlope,hpScaleSeconds,slime.hp,golem.hp,rice.hp,crow.hp,boss.hp,
      xpNeeded(1),xpNeeded(2),DATA.maxLevel,DATA.damageMultiplier,
      senbei.damage,senbei.interval,senbei.maxCount,vacuum.damage,vacuum.interval,vacuum.range,
      marimba.damage,marimba.interval,orb.damage,orb.spin,orb.range,orb.maxCount,
      laser.damage,laser.interval,laser.visibleFor,sugar.damage,sugar.interval,sugar.range,sugar.spread,
      hp,speed,magnet,invulnerability,speedBonus,hpBonus,heal,magnetBonus,
      ...[slime,golem,rice,crow,boss].flatMap(enemy => [enemy.speed,enemy.contact,enemy.dust])];
    return JSON.stringify(stats) === JSON.stringify([
      0.35,1.4,0.0035,150,18,140,8,12,2400,5,9,5,1.25,
      12,1.1,3,10,2.6,110,7,0.45,9,2.4,64,4,22,2.2,0.25,4,0.2,90,Math.PI/3,
      100,165,70,0.5,0.08,20,20,25,
      55,8,1,28,16,5,105,5,1,190,7,2,34,20,40,
    ]);
  }));
  check('v5: all DATA outside presentation matches the v4 snapshot', await page.evaluate(baseline => {
    const {presentation, ...existing} = DATA;
    const matches = (actual, expected) => {
      if (Object.is(actual, expected)) return true;
      if (actual === null || expected === null || typeof actual !== 'object' || typeof expected !== 'object' ||
          Object.getPrototypeOf(actual) !== Object.getPrototypeOf(expected)) return false;
      const keys = Reflect.ownKeys(actual);
      return keys.length === Reflect.ownKeys(expected).length &&
        keys.every(key => Object.hasOwn(expected, key) && matches(actual[key], expected[key]));
    };
    return matches(existing, baseline);
  }, baseline));
  await page.close();
}

// ---- 10. タッチ選択抑止とレベルアップ操作 ----
{
  const page = await browser.newPage();
  await page.setViewport({ width:390, height:844, isMobile:true, hasTouch:true });
  await page.goto(target);
  await page.tap('#start');
  check('v5: selection disabled across the game UI and touch actions disabled on the arena', await page.evaluate(() => {
    const nodes = document.querySelectorAll('html, body, canvas, .game-arena, .stats, .game-overlay, .encounter, .panel, button, select');
    const styles = [...nodes].every(node => {
      const style = getComputedStyle(node);
      return style.userSelect === 'none' &&
        (!CSS.supports('-webkit-touch-callout','none') || style.getPropertyValue('-webkit-touch-callout') === 'none');
    });
    // Blink lacks this WebKit property, so also check the source declaration.
    return styles && document.querySelector('style').textContent.includes('-webkit-touch-callout:none') &&
      ['#game-canvas','#game .game-arena'].every(selector =>
        getComputedStyle(document.querySelector(selector)).touchAction === 'none');
  }));
  check('v5: WebKit user selection is disabled across the game UI', await page.evaluate(() =>
    [...document.querySelectorAll('html, body, canvas, .game-arena, .stats, .game-overlay, .encounter, .panel, button, select')]
      .every(node => getComputedStyle(node).webkitUserSelect === 'none')));
  check('v5: drag removes an existing selection', await page.evaluate(() => {
    const title = document.querySelector('h1');
    title.style.setProperty('user-select','text');
    const range = document.createRange();
    range.selectNodeContents(title);
    const selection = window.getSelection();
    selection.addRange(range);
    const hadSelection = selection.toString().length > 0;
    const canvas = document.querySelector('#game-canvas');
    const options = {pointerId:88,button:0,bubbles:true,clientY:100};
    canvas.dispatchEvent(new PointerEvent('pointerdown',{...options,clientX:100}));
    canvas.dispatchEvent(new PointerEvent('pointermove',{...options,clientX:155}));
    canvas.dispatchEvent(new PointerEvent('pointerup',{...options,clientX:155}));
    title.style.removeProperty('user-select');
    return hadSelection && selection.toString() === '';
  }));
  await page.evaluate(() => {
    const original = simulate;
    simulate = (world, ...args) => {
      simulate = original;
      world.xp = xpNeeded(world.level);
      original(world, ...args);
    };
  });
  await page.waitForSelector('#choices button', {visible:true});
  const choiceCount = await page.$$eval('#choices button', buttons => buttons.length);
  await page.tap('#choices button');
  await page.waitForFunction(() => document.querySelector('#overlay').hidden);
  check('v5: tapping one of the three upgrade choices resumes play',
    choiceCount === 3 && (await clockAdvances(page, 1200)).advances);
  await page.close();
}

// ---- 11. デモのコンボ、トグル、デバッグログ ----
{
  const page = await browser.newPage();
  const url = new URL(target);
  url.search = '?demo&diagnostics';
  await page.goto(url.href);
  await page.click('#hit-stop');
  await page.select('#enemyType','rice');
  await page.click('#add');
  await page.waitForFunction(() => document.querySelector('#stats').textContent.includes('敵数 1'));
  const vacuum = '[data-weapon="vacuum"]';
  await page.click(vacuum);
  await page.waitForFunction(() => document.querySelector('#demo-combo').textContent === '1コンボ');
  await page.click(vacuum);
  await page.waitForFunction(() => document.querySelector('#demo-combo').textContent === '2コンボ');
  check('v5: consecutive lethal hits build the combo HUD', await page.$eval('#demo-combo',
    el => !el.hidden && el.textContent === '2コンボ'));
  await page.click('#stop');
  const windowBoundaries = await page.evaluate(() => {
    const world = createWorld(720,510);
    const target = addDummy(world,'rice',100,100);
    strike(world,target,target.hp);
    const step = DATA.simulation.step;
    const steps = Math.round(2/step);
    const move = {x:0,y:0}, enabled = new Map();
    for (let i = 0; i < steps-1; i++) simulate(world,step,move,enabled);
    const before = world.visual.combo;
    // Demo accumulates fractional fixed steps, so test the exact boundary as well.
    world.time = 2-step;
    simulate(world,step,move,enabled);
    const at = world.visual.combo;
    simulate(world,step,move,enabled);
    return before === 1 && at === 1 && world.visual.combo === 0;
  });
  await page.waitForFunction(() => document.querySelector('#demo-combo').hidden, {timeout:5000});
  check('v5: combo times out after the two-second window', windowBoundaries &&
    await page.$eval('#demo-combo', el => el.hidden));
  await page.click('#show-combo');
  await page.click('#slow-motion');
  await page.click('#effects');
  check('v5: combo, slow-motion and reduced effects controls show their state', await page.evaluate(() =>
    ['#show-combo','#slow-motion','#effects'].every((selector,index) => {
      const el = document.querySelector(selector);
      return el.getAttribute('aria-pressed') === ['false','false','true'][index] &&
        el.textContent.endsWith(['OFF','OFF','控えめ'][index]);
    })));
  check('v5: debug log shows the 20 newest messages and cumulative count', await page.evaluate(() => {
    const previous = window.__hoshikuzuDebug.count;
    for (let i = 0; i < 22; i++) {
      window.dispatchEvent(new ErrorEvent('error',{message:`log entry ${i}`}));
    }
    const list = document.querySelector('#debug-log');
    const count = window.__hoshikuzuDebug.count;
    return count === previous+22 && list.children.length === 20 &&
      list.firstElementChild.textContent.endsWith('log entry 21') &&
      list.lastElementChild.textContent.endsWith('log entry 2') &&
      document.querySelector('#debug-count').textContent === `${count} 件`;
  }));
  check('v5: presentation constants have their own DATA namespace', await page.evaluate(() => {
    const {presentation, ...existing} = DATA;
    const existingKeys = ['evolutions','v4','weapons','enemies','events','animation','player','difficulty',
      'growth','maxLevel','damageMultiplier','limits','simulation','selftest','feel','tuning'];
    const expected = {poseInterval:0.18,spawnLife:0.12,spawnScale:0.6,dissolveLife:0.18,dissolveScale:1.3,
      dashTilt:0.12,trailInterval:0.06,trailCapacity:120,trailLife:0.3,comboWindow:2,comboMilestone:10,
      levelLife:0.6,levelStars:12,lowHp:0.3,vignettePeriod:1.2,vignetteAlpha:0.25,bossGhostDelay:0.5,
      slowLife:0.3,slowRate:0.3,senbeiGhosts:3,laserCharge:0.15,noteLife:0.5,noteCapacity:40,
      hpFollow:0.08,xpGlow:0.9,countdown:30,faceDamage:0.6,faceHappy:1.2};
    return Object.keys(existing).sort().join() === existingKeys.sort().join() &&
      Object.entries(expected).every(([id,value]) => presentation[id] === value);
  }));
  await page.close();
}

await browser.close();
console.log(failures === 0 ? 'ALL PASS' : `${failures} FAILURE(S)`);
process.exit(failures === 0 ? 0 : 1);
