// node tests/regression.mjs [file-or-http-url]
// Requires puppeteer-core and Chromium. Set PUPPETEER_EXECUTABLE_PATH and optionally HOSHIKUZU_SCREENSHOTS.
import assert from 'node:assert/strict';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { runInNewContext } from 'node:vm';

const load = name => readFileSync(new URL('../'+name,import.meta.url),'utf8');
const simulationOnly = process.argv.includes("--simulation");
const target = new URL(process.argv[2] && !simulationOnly ? process.argv[2] : new URL('../index.html',import.meta.url),pathToFileURL(process.cwd()+'/'));
const baseline = JSON.parse(load('tests/data-baseline-v7.json'));
const context = {};
context.window = context;
runInNewContext(load('js/data.js'),context);
const {WORLD,presentation,...balance} = JSON.parse(JSON.stringify(context.Hoshikuzu.DATA));
assert.deepStrictEqual(balance,baseline);
console.log('PASS v7 balance snapshot');

if (simulationOnly) {
  const events = new EventTarget();
  const error = {hidden:true};
  Object.assign(context,{
    document:{getElementById:() => error},HTMLScriptElement:class {},
    ErrorEvent:class ErrorEvent extends Event {
      constructor(type,{message}) { super(type); this.message = message; }
    },
    addEventListener:events.addEventListener.bind(events),
    dispatchEvent:events.dispatchEvent.bind(events)
  });
  for (const script of ['diagnostics','simulation','selftest']) {
    runInNewContext(load('js/'+script+'.js'),context,{filename:script+'.js'});
  }
  const H = context.Hoshikuzu;
  const results = [...H.runGameAssertions({injectError:true}),...H.checkEvolutions(),...H.checkWeaponLevels()];
  assert.equal(results.filter(result => !result.passed).length,0,JSON.stringify(results));
  assert.ok(H.checkWorldClamp());
  console.log('PASS '+results.length+' simulation assertions, weapon checks and evolutions; world clamp');

  const step = H.DATA.simulation.step;
  const stationary = {x:0,y:0}, enabled = new Map();
  const tick = world => H.simulate(world,step,stationary,enabled);
  for (let t = step; t <= H.DATA.difficulty.duration; t += step) {
    assert.ok(H.spawnIntervalAt(t) <= H.spawnIntervalAt(t-step));
    assert.ok(H.hpScaleAt(t) >= H.hpScaleAt(t-step));
  }
  const waveLayout = H.createWorld(WORLD.width,WORLD.height,() => 0.25);
  waveLayout.view = {x:300,y:400,width:WORLD.viewWidth,height:WORLD.viewHeight};
  assert.ok(H.startLines(waveLayout));
  tick(waveLayout);
  const rice = waveLayout.enemies.items.filter(enemy => enemy.active);
  assert.equal(rice.length,8);
  assert.equal(waveLayout.linesSide,1);
  assert.ok(rice.every(enemy => enemy.x > waveLayout.view.x+waveLayout.view.width));
  for (let i = 1; i < rice.length; i++) {
    // The first fixed step can shift adjacent enemies by at most one step of motion each.
    assert.ok(Math.abs(rice[i].y-rice[i-1].y-64) <= 2*H.DATA.enemies.rice.speed*step);
  }
  const corner = H.createWorld(WORLD.width,WORLD.height);
  corner.player.x = corner.player.y = H.DATA.simulation.playerRadius;
  assert.ok(H.startRing(corner));
  assert.equal(corner.enemies.used,22);
  assert.ok(corner.enemies.items.filter(enemy => enemy.active).every(enemy =>
    enemy.x >= 0 && enemy.y >= 0 && enemy.x <= corner.width && enemy.y <= corner.height &&
    Math.hypot(enemy.x-corner.player.x,enemy.y-corner.player.y) >= 120));
  console.log('PASS v8 curve monotonicity, line edge and spacing, and ring corner clamp');

  const landingWorld = H.createWorld(WORLD.width,WORLD.height);
  landingWorld.view = {y:660,width:WORLD.viewWidth,height:WORLD.viewHeight};
  const landingBoss = H.spawnBoss(landingWorld);
  const down = {x:0,y:1};
  while (!landingBoss.entryLanded && landingWorld.time < H.DATA.v4.bossEntry+step) {
    H.simulate(landingWorld,step,down,enabled);
    const {player,view} = landingWorld;
    view.y += (player.y-view.height/2-view.y)*WORLD.cameraLerp;
  }
  assert.ok(landingBoss.entryLanded);
  assert.ok(landingBoss.y-landingWorld.view.y-H.DATA.enemies.boss.size/2 > 203);
  console.log('PASS boss lands below the HP bar while the camera follows downward movement');

  const drillWorld = H.createWorld(720,510);
  const drillTarget = H.addDummy(drillWorld,'golem',drillWorld.player.x+64,drillWorld.player.y);
  H.fire(drillWorld,'senbei',5,true);
  const drill = drillWorld.shots.items.find(shot => shot.active && shot.angle === 0);
  assert.ok(drill?.evolution);
  for (const shot of drillWorld.shots.items) if (shot !== drill) drillWorld.shots.release(shot);
  for (let i = 0; i < 18; i++) tick(drillWorld);
  assert.equal(drillTarget.damage,34);
  for (let i = 0; i < 40 && drill.active; i++) tick(drillWorld);
  assert.equal(drill.active,false);
  assert.equal(drillTarget.damage,68);

  const waveWorld = H.createWorld(720,510);
  H.fire(waveWorld,'vacuum',5,true);
  const waveTarget = H.addDummy(waveWorld,'golem',waveWorld.player.x+140,waveWorld.player.y);
  for (let i = 0; i < 14; i++) tick(waveWorld);
  assert.equal(waveTarget.damage,0);
  tick(waveWorld);
  assert.equal(waveTarget.damage,16);

  const comboWorld = H.createWorld(720,510);
  const comboTarget = H.addDummy(comboWorld,'rice',100,100);
  H.strike(comboWorld,comboTarget,comboTarget.hp);
  for (let i = 0; i < Math.round(2/step)-1; i++) tick(comboWorld);
  assert.equal(comboWorld.visual.combo,1);
  comboWorld.time = 2-step;
  tick(comboWorld);
  assert.equal(comboWorld.visual.combo,1);
  tick(comboWorld);
  assert.equal(comboWorld.visual.combo,0);
  console.log('PASS drill return hit, delayed vacuum wave, and combo expiry');

  const world = H.createGame(WORLD.width,WORLD.height,H.selftestRandom(),{});
  world.view = {x:(WORLD.width-WORLD.viewWidth)/2,y:(WORLD.height-WORLD.viewHeight)/2,
    width:WORLD.viewWidth,height:WORLD.viewHeight};
  const move = H.createAutopilot(H.selftestRandom());
  let accumulator = 0;
  H.setPhase(world,'playing');
  for (let i = 0; i < 1200 && world.phase === 'playing'; i++) {
    const {player,view} = world;
    view.x = H.clamp(view.x+(player.x-view.width/2-view.x)*WORLD.cameraLerp,0,world.width-view.width);
    view.y = H.clamp(view.y+(player.y-view.height/2-view.y)*WORLD.cameraLerp,0,world.height-view.height);
    accumulator = H.advanceWorld(world,1/60,accumulator,move,world.enabled,true);
  }
  assert.equal(world.phase,'clear');
  assert.equal(world.time,300);
  assert.deepEqual([world.rushStartedAt,world.linesStartedAt,world.midbossSpawnedAt,world.eliteSpawnedAt,world.ringStartedAt,world.bossSpawnedAt],[90,120,150,180,200,240]);
  console.log('PASS 300-second autopilot; encounters at 90/120/150/180/200/240');
  process.exit(0);
}

const {default:puppeteer} = await import('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless:true,pipe:true,args:['--no-sandbox','--disable-gpu']
});

let failed = 0;
const sleep = ms => new Promise(resolve => setTimeout(resolve,ms));
const state = page => page.evaluate(() => window.__hoshikuzuDebug.state);
const banner = page => page.$eval('#error',el => !el.hidden);
const tally = page => page.evaluate(() => window.__hoshikuzuDebug.count);
const screenshots = process.env.HOSHIKUZU_SCREENSHOTS;

async function pageFor(query = '',width = 390,height = 844) {
  const page = await browser.newPage();
  await page.setViewport({width,height,hasTouch:true});
  const external = [], errors = [];
  page.on('request',request => {
    const url = new URL(request.url());
    if (['http:','https:'].includes(url.protocol) && url.origin !== target.origin) external.push(url.href);
  });
  page.on('pageerror',error => errors.push(error.message));
  const url = new URL(target);
  url.search = query;
  await page.goto(url.href,{waitUntil:'load'});
  await page.waitForFunction(() => window.__hoshikuzuDebug?.state || !document.querySelector('#error').hidden);
  assert.equal(await banner(page),false,(await page.$eval('#error',el => el.textContent)));
  return {page,external,errors};
}

async function tap(page,id,touch = false) {
  await page.waitForFunction(id => window.__hoshikuzuDebug.button(id),{timeout:4000},id);
  const position = await page.evaluate(id => window.__hoshikuzuDebug.button(id),id);
  assert.ok(position,'Missing Phaser button '+id);
  if (touch) await page.touchscreen.tap(position.x,position.y);
  else await page.mouse.click(position.x,position.y);
}

const wait = (page,expression,...args) => page.waitForFunction(expression,{timeout:12000},...args);

async function check(name,test) {
  try { await test(); console.log('PASS '+name); }
  catch (error) { failed++; console.error('FAIL '+name+'\n'+error.stack); }
}

async function capture(page,name) {
  if (!screenshots) return;
  mkdirSync(screenshots,{recursive:true});
  await page.screenshot({path:join(screenshots,name+'.png')});
}

try {
  await check('startup banner appears when data.js returns 404',async () => {
    const page = await browser.newPage();
    try {
      const dataUrl = new URL('js/data.js',target).href;
      await page.setRequestInterception(true);
      page.on('request',request => request.url() === dataUrl
        ? request.respond({status:404,contentType:'text/plain',body:'Missing data.js'})
        : request.continue());
      const response = page.waitForResponse(result => result.url() === dataUrl);
      await page.goto(target.href,{waitUntil:'load'});
      assert.equal((await response).status(),404);
      assert.equal(await banner(page),true);
      assert.match(await page.$eval('#error',el => el.textContent),/js\/data\.js/);
    } finally {
      await page.close();
    }
  });

  await check('FIT, filled margins, scroll lock, zero external requests and mobile HUD',async () => {
    for (const [width,height] of [[390,844],[1280,800]]) {
      const {page,external,errors} = await pageFor('',width,height);
      await capture(page,'title-'+width+'x'+height);
      await tap(page,'start',width === 390);
      await wait(page,() => __hoshikuzuDebug.state.time > 0.1);
      await page.mouse.move(width/2,height/2);
      await page.mouse.wheel({deltaY:700});
      const layout = await page.evaluate(() => {
        scrollTo(500,1000);
        const canvas = document.querySelector('canvas'), box = canvas.getBoundingClientRect();
        return {
          phaser:Phaser.VERSION, ratio:box.width/box.height,
          fill:getComputedStyle(document.body).backgroundImage,
          center:[box.left+box.width/2,box.top+box.height/2],
          canvasCount:document.querySelectorAll('canvas').length,
          domHud:document.querySelector('#hp-bar,#clock,#overlay')
        };
      });
      const s = await state(page);
      assert.equal(layout.phaser,'3.90.0');
      assert.ok(Math.abs(layout.ratio-720/1280) < 0.01);
      assert.ok(Math.abs(layout.center[0]-width/2) < 2 && Math.abs(layout.center[1]-height/2) < 2);
      assert.match(layout.fill,/bg-pattern\.webp/);
      assert.equal(layout.canvasCount,1);
      assert.equal(layout.domHud,null);
      assert.deepEqual(s.scroll,{x:0,y:0,width,height});
      assert.deepEqual(s.world,{width:2600,height:2600});
      assert.ok(s.world.width > s.camera.width && s.world.height > s.camera.height);
      for (const key of ['hp','xp','time','level','kills','face','mute','minimap']) assert.equal(s.hud[key],true,key);
      assert.ok(s.hud.mapDots >= 1);
      await capture(page,'game-'+width+'x'+height);
      assert.deepEqual(external,[]);
      assert.deepEqual(errors,[]);
      await page.close();
    }
  });

  await check('keyboard after mute, camera follow, touch drag, rotation and world clamp',async () => {
    const {page,errors} = await pageFor('diagnostics');
    await tap(page,'start');
    await wait(page,() => __hoshikuzuDebug.state.time > 0.12);
    await tap(page,'mute');
    const before = await state(page);
    await page.keyboard.down('d');
    await sleep(1000);
    const moved = await state(page);
    await page.keyboard.up('d');
    assert.ok(moved.player.x-before.player.x >= 100 && moved.player.x-before.player.x < 210);
    assert.ok(moved.camera.x > before.camera.x+40);
    assert.ok(moved.camera.x < moved.player.x-moved.camera.width/2);
    const c = await page.$eval('canvas',el => {
      const rect = el.getBoundingClientRect();
      return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
    });
    await page.touchscreen.touchStart(c.x,c.y);
    await page.touchscreen.touchMove(c.x-90,c.y);
    await sleep(600);
    await page.touchscreen.touchEnd();
    assert.ok((await state(page)).player.x < moved.player.x-45);
    assert.equal(await page.evaluate(() => getSelection().toString()),'');
    await page.setViewport({width:844,height:390,hasTouch:true});
    await wait(page,() => document.querySelector('canvas').getBoundingClientRect().height >= 388);
    await page.evaluate(() => {
      const player = Hoshikuzu.gameplay.world.player;
      player.x = 2580;
      player.y = 1300;
    });
    await page.keyboard.down('d');
    await wait(page,() => __hoshikuzuDebug.state.player.x === 2582 && __hoshikuzuDebug.state.camera.x >= 1879);
    await page.keyboard.up('d');
    assert.ok((await state(page)).camera.x <= 1880);
    assert.deepEqual(errors,[]);
    await page.close();
  });

  await check('pointer capture failures, selected text removal, pause and real touch choice',async () => {
    const {page,errors} = await pageFor('diagnostics');
    await tap(page,'start',true);
    await page.evaluate(() => {
      const canvas = document.querySelector('canvas'), box = canvas.getBoundingClientRect();
      const span = document.createElement('span');
      span.textContent = 'test selection';
      document.body.append(span);
      getSelection().selectAllChildren(span);
      const opts = {pointerId:900001,pointerType:'touch',button:0,bubbles:true,clientX:box.x+50,clientY:box.y+250};
      canvas.dispatchEvent(new PointerEvent('pointerdown',opts));
      canvas.dispatchEvent(new PointerEvent('pointerup',opts));
      if (getSelection().rangeCount !== 0) throw new Error('Selection was not cleared');
      span.remove();
    });
    const styles = await page.$eval('canvas',el => {
      const s = getComputedStyle(el);
      return [s.userSelect,s.webkitUserSelect,s.touchAction];
    });
    assert.deepEqual(styles,['none','none','none']);
    await page.evaluate(() => __hoshikuzuDebug.grantXp());
    await wait(page,() => __hoshikuzuDebug.state.phase === 'upgrade');
    const paused = await state(page);
    assert.equal(paused.choices.length,3);
    await sleep(250);
    assert.equal((await state(page)).time,paused.time);
    await capture(page,'upgrade-390x844');
    await tap(page,'choice-0',true);
    await wait(page,t => __hoshikuzuDebug.state.phase === 'playing' && __hoshikuzuDebug.state.time > t,paused.time);
    assert.deepEqual(errors,[]);
    assert.equal(await banner(page),false);
    await page.close();
  });

  await check('nonfatal error/rejection ring buffer keeps playing; frame failure stops and shows banner',async () => {
    const {page} = await pageFor('diagnostics');
    await tap(page,'start');
    const before = await state(page), count = await tally(page);
    await page.evaluate(() => {
      for (let i = 0; i < 23; i++) window.dispatchEvent(new ErrorEvent('error',{message:'test error '+i}));
      // Run the rejection in a page script so Chromium delivers unhandledrejection.
      const script = document.createElement('script');
      script.textContent = "Promise.reject(new Error('test rejection'));";
      document.body.append(script);
      script.remove();
    });
    await wait(page,n => __hoshikuzuDebug.count === n+24,count);
    const entries = await page.evaluate(() => __hoshikuzuDebug.entries);
    assert.equal(entries.length,20);
    assert.equal(entries[0].message,'test error 4');
    assert.equal(entries.at(-1).type,'unhandledrejection');
    assert.match(entries.at(-1).message,/test rejection/);
    assert.equal(entries.at(-1).message,'test rejection');
    assert.equal(await banner(page),false);
    await wait(page,t => __hoshikuzuDebug.state.time > t+0.1,before.time);
    await page.evaluate(() => __hoshikuzuDebug.failFrame());
    await wait(page,() => !document.querySelector('#error').hidden);
    const stopped = (await state(page)).time;
    await sleep(180);
    assert.equal((await state(page)).time,stopped);
    await page.close();
  });

  await check('demo fires every weapon and evolution and shows control/log states',async () => {
    const {page,errors} = await pageFor('demo');
    for (const [id,weapon] of Object.entries(baseline.weapons)) {
      await tap(page,'stop');
      await wait(page,() => __hoshikuzuDebug.state.weapons.length === 0 && __hoshikuzuDebug.state.shots.length === 0);
      await tap(page,'weapon-'+id,true);
      await wait(page,(id,damage) => __hoshikuzuDebug.state.shots.some(s => s.kind === id && s.damage === damage && !s.evolved),id,weapon.damage);
      await tap(page,'evolve-'+id);
      await wait(page,(id,damage) => __hoshikuzuDebug.state.shots.some(s => s.kind === id && s.damage === damage && s.evolved),id,baseline.evolutions[id].damage);
    }
    await tap(page,'stop');
    await tap(page,'tab-effects');
    for (const key of ['damage-numbers','hit-stop','show-combo','slow-motion','effects']) await tap(page,key);
    assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.world.visual.reduced),true);
    await tap(page,'demo-log');
    await page.evaluate(() => window.dispatchEvent(new ErrorEvent('error',{message:'demo log probe'})));
    await wait(page,() => Hoshikuzu.gameplay.hud.demoPanel.logText.text.includes('demo log probe'));
    assert.equal(await banner(page),false);
    assert.deepEqual(errors,[]);
    await page.close();
  });

  await check('demo encounters: boss warning/descent/bar, rush, elite, crow and pickup',async () => {
    const {page,errors} = await pageFor('demo');
    await tap(page,'tab-events');
    await tap(page,'demo-boss',true);
    await wait(page,() => __hoshikuzuDebug.state.hud.warning && !__hoshikuzuDebug.state.hud.boss);
    const entry = await state(page);
    assert.equal(entry.boss.hp,2400);
    await page.keyboard.down('s');
    let boss;
    try {
      const landing = await wait(page,() => {
        const {world,camera,hud} = Hoshikuzu.gameplay;
        if (!world.boss.entryLanded || !hud.bossBar.visible) return false;
        return {scrollY:camera.scrollY,y:world.boss.y,halfSprite:Hoshikuzu.DATA.enemies.boss.size/2};
      });
      const {scrollY,y,halfSprite} = await landing.jsonValue();
      assert.ok(scrollY > entry.camera.y+30,'Camera must move during the descent');
      assert.ok(y-scrollY-halfSprite > 203,'Boss sprite must land below the HP bar');
      boss = await state(page);
    } finally {
      await page.keyboard.up('s');
    }
    assert.ok(boss.boss.y > entry.boss.y);
    assert.equal(boss.boss.ghost,2400);
    await capture(page,'boss-390x844');
    await tap(page,'demo-rush');
    await wait(page,() => __hoshikuzuDebug.state.hud.rush && __hoshikuzuDebug.state.events.rush !== null);
    await tap(page,'demo-elite');
    await wait(page,() => __hoshikuzuDebug.state.events.elite !== null);
    await tap(page,'demo-crow');
    await wait(page,() => Hoshikuzu.gameplay.world.crowWarnings.used > 0);
    await wait(page,() => Hoshikuzu.gameplay.world.enemies.items.some(e => e.active && e.type === 'crow'));
    await tap(page,'demo-heal');
    await wait(page,() => __hoshikuzuDebug.state.heals === 1);
    assert.equal((await state(page)).hp,55);
    await page.keyboard.down('a');
    await wait(page,() => __hoshikuzuDebug.state.hp === 85 && __hoshikuzuDebug.state.heals === 0);
    await page.keyboard.up('a');
    assert.deepEqual(errors,[]);
    await page.close();
  });

  await check('v8 demo buttons reach the simulation and bomb pickup detonates',async () => {
    const {page,errors} = await pageFor('demo');
    await tap(page,'tab-events',true);
    await tap(page,'demo-midboss',true);
    await wait(page,() => Hoshikuzu.gameplay.world.midboss?.spriteName === 'enemy-midboss');
    await tap(page,'demo-lines',true);
    await wait(page,() => Hoshikuzu.gameplay.world.enemies.items.some(enemy => enemy.active && enemy.type === 'rice'));
    await tap(page,'demo-ring',true);
    await wait(page,() => Hoshikuzu.gameplay.world.ringStartedAt !== null);
    await tap(page,'demo-bomb',true);
    await wait(page,() => Hoshikuzu.gameplay.world.bombs.items.some(item => item.active && item.spriteName === 'item-bomb'));
    await page.evaluate(() => {
      const world = Hoshikuzu.gameplay.world;
      world.commands.push(() => {
        const bomb = world.bombs.items.find(item => item.active);
        Object.assign(world.player,{x:bomb.x,y:bomb.y});
      });
    });
    await wait(page,() => Hoshikuzu.gameplay.world.visual.bombLife > 0);
    assert.deepEqual(errors,[]);
    assert.equal(await banner(page),false);
    await page.close();
  });

  await check('enemy density LOD uses separate entry and release thresholds',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      const {normal,dense,atEntry,atRelease,restored,nextBurst} = await page.evaluate(() => {
        const H = Hoshikuzu;
        const {world,renderWorld:view} = H.gameplay;
        world.enemies.clear();
        world.bursts.clear();
        world.visual.reduced = false;
        const crow = H.addDummy(world,'crow',world.player.x+40,world.player.y);
        crow.moveX = 1;
        crow.hurtAt = world.time;
        const image = view.enemies[crow.index];
        const threshold = H.DATA.presentation.lodThreshold;
        for (let i = 1; i < threshold; i++) H.addDummy(world,'rice',crow.x,crow.y);
        let shadows = 0, particles = 0;
        const fillEllipse = view.g.fillEllipse;
        const explode = view.particles.explode;
        view.g.fillEllipse = function (...args) {
          shadows++;
          return fillEllipse.apply(this,args);
        };
        view.particles.explode = function (count,...args) {
          if (count === 8) particles += count;
          return explode.call(this,count,...args);
        };
        const burst = world.bursts.take();
        Object.assign(burst,{x:crow.x,y:crow.y,size:30,life:H.DATA.v4.burstLife,serial:1});
        const sample = () => {
          shadows = particles = 0;
          view.render(world);
          const baseScale = H.DATA.enemies.crow.size/Math.max(image.width,image.height);
          return {shadows,particles,angle:image.rotation,sx:image.scaleX/baseScale,sy:image.scaleY/baseScale};
        };
        try {
          const normal = sample();
          const extra = H.addDummy(world,'rice',crow.x,crow.y);
          burst.serial++;
          const dense = sample();
          world.enemies.release(extra);
          const atEntry = sample();
          const releaseThreshold = H.DATA.presentation.lodReleaseThreshold;
          const rice = world.enemies.items.filter(enemy => enemy.active && enemy !== crow);
          for (let i = 0; i < threshold-releaseThreshold; i++) world.enemies.release(rice[i]);
          const atRelease = sample();
          world.enemies.release(rice[threshold-releaseThreshold]);
          const restored = sample();
          burst.serial++;
          return {normal,dense,atEntry,atRelease,restored,nextBurst:sample().particles};
        } finally {
          view.g.fillEllipse = fillEllipse;
          view.particles.explode = explode;
        }
      });
      assert.equal(normal.shadows,1);
      assert.equal(normal.particles,8);
      assert.notEqual(normal.angle,0);
      assert.notEqual(normal.sx,1);
      assert.notEqual(normal.sy,1);
      assert.deepEqual(dense,{shadows:0,particles:0,angle:0,sx:1,sy:1});
      assert.deepEqual(atEntry,dense);
      assert.deepEqual(atRelease,dense);
      assert.deepEqual(restored,{...normal,particles:0});
      assert.equal(nextBurst,8);
      assert.deepEqual(errors,[]);
      assert.equal(await banner(page),false);
    } finally {
      await page.close();
    }
  });

  await check('defeat result and retry retain the Phaser pools',async () => {
    const {page,errors} = await pageFor('diagnostics');
    await tap(page,'start');
    await wait(page,() => __hoshikuzuDebug.state.time > 0.1);
    await page.evaluate(() => {
      const gameplay = Hoshikuzu.gameplay;
      const world = gameplay.world;
      window.savedView = gameplay.renderWorld;
      world.enabled.clear();
      world.shots.clear();
      world.player.hp = 1;
      Hoshikuzu.addEnemy(world,'golem',world.player.x,world.player.y);
    });
    await wait(page,() => __hoshikuzuDebug.state.phase === 'defeat');
    await wait(page,() => Hoshikuzu.gameplay.hud.resultAge >= 0.8);
    assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.hud.rank.text),'次は守る！');
    await tap(page,'retry',true);
    await wait(page,() => __hoshikuzuDebug.state.phase === 'playing' && __hoshikuzuDebug.state.hp === 100);
    assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.renderWorld === window.savedView),true);
    assert.deepEqual(errors,[]);
    await page.close();
  });

  await check('selftest autopilot finishes and all browser/simulation invariants pass',async () => {
    const {page,errors} = await pageFor('selftest');
    await page.waitForFunction(() => __hoshikuzuDebug.state.report?.includes('完走'),{timeout:45000});
    const s = await state(page);
    assert.equal(s.phase,'clear',s.report);
    assert.equal(s.time,300);
    assert.deepEqual(s.events,{rush:90,elite:180,boss:240});
    assert.equal(s.selftest.length,67);
    assert.deepEqual(s.selftest.filter(result => !result.passed),[]);
    assert.match(s.report,/67\/67 PASS/);
    assert.deepEqual(errors,[]);
    assert.equal(await banner(page),false);
    await capture(page,'selftest-390x844');
    await page.close();
  });
} finally {
  await browser.close();
}
if (failed) process.exitCode = 1;
