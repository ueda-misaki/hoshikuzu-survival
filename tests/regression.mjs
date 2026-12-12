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
// Exclude later additions explicitly so the v7 comparison still covers every original entry.
const {campaign,WORLD,presentation,ultimates,meta,endless,save,voice,passives,kiwami,endlessGrowth,synergies,fountains,field,juice,show,anim,hud,graphics,
  ...balance} = JSON.parse(JSON.stringify(context.Hoshikuzu.DATA));
assert.deepStrictEqual(Object.keys(balance.weapons),[...Object.keys(baseline.weapons),'arare','okaki']);
for (const table of [balance.weapons,balance.evolutions]) {
  delete table.arare;
  delete table.okaki;
}
const enemyIdsV12 = ['charger','spitter','splitgolem','minigolem'];
const enemiesV12 = Object.fromEntries(enemyIdsV12.map(id => [id,balance.enemies[id]]));
for (const id of enemyIdsV12) delete balance.enemies[id];
assert.deepStrictEqual(balance,baseline);
console.log('PASS v7 balance snapshot');

// v13 presentation constants (SCHEMA.md).
assert.deepEqual(show.intro,{
  bannerLife:1.5,bannerFadeIn:0.2,bannerFadeOut:0.3,bannerFontSize:54,bannerSubFontSize:22,
  letterboxRatio:0.085,landShake:6,landRingStars:14,landRingSpeed:190,
  endlessBannerLife:0.9,endlessLetterbox:false,endlessBannerScale:0.8,hpBarSlideSeconds:0.35,
  subtitles:{midboss:'工房の窯を守る番人',boss:'焦げの王、工房に迫る'}
});
assert.deepEqual(show.palette,{blendSeconds:8});
assert.deepEqual(show.props,{
  smokeInterval:0.9,smokeLife:2.4,smokeCap:24,smokeRise:46,
  motes:26,moteSize:[3,6],moteDrift:7,moteParallax:0.5,
  lanternSway:0.07,lanternPeriod:3.4,lanternGlowMax:0.5,
  lanternPositions:[{x:460,y:460},{x:2140,y:460},{x:460,y:2140},{x:2140,y:2140}]
});
assert.deepEqual(show.bookend,{
  titleBobAmplitude:6,titleBobPeriod:3.2,titleSparkles:10,sceneFadeSeconds:0.25,
  clearBeatLife:1.6,clearStars:42,clearBrightenAlpha:0.32,clearBanner:'クリア！',
  gameoverBeatLife:1.4,gameoverDimAlpha:0.55,countUpSeconds:0.9,
  levelEdgeLife:0.45,levelEdgeAlpha:0.45
});
const tintPhasesV13 = structuredClone(context.Hoshikuzu.DATA.presentation.tintPhases);
assert.deepEqual(tintPhasesV13,[
  {until:60,name:'morning',color:0x000000,alpha:0},
  {until:120,name:'golden',color:0xd9a441,alpha:0.05},
  {until:200,name:'amber',color:0xc96a2e,alpha:0.08},
  {until:260,name:'dusk',color:0x6a3560,alpha:0.12},
  {until:Infinity,name:'night',color:0x1d1440,alpha:0.17}
]);
console.log('PASS v13 show constants and five named tint phases');

assert.equal(passives.slots,4);
assert.equal(passives.offerWeight,2);
assert.deepStrictEqual(Object.entries(passives).filter(([,passive]) => passive.max)
  .map(([id,{max,per}]) => [id,max,per]),[
  ['might',5,0.08],['speed',5,0.04],['armor',5,0.93],['magnet',5,18],['hp',5,20],['xp',5,0.06]
]);
assert.deepStrictEqual(Object.values(kiwami).map(card => card.per),[1.03,1.02,15,10,1.03,1.06]);
assert.deepStrictEqual(endlessGrowth,{dustPerStep:50,mightPerStep:0.01});
assert.deepStrictEqual(Object.entries(synergies).map(([id,{weapon,passive,level}]) => [id,weapon,passive,level]),[
  ['drillFlame','senbei','might',5],['bigSuction','vacuum','magnet',5],['noteEye','marimba','xp',5],
  ['ironWall','okaki','armor',5],['sonicArare','arare','speed',5]
]);
assert.deepStrictEqual(fountains,{
  elite:{total:40,gems:[[5,4],[1,20]]},
  midboss:{total:150,gems:[[25,2],[5,10],[1,50]]},
  boss:{total:400,gems:[[25,4],[5,20],[1,200]]}
});
assert.deepStrictEqual(presentation.fountain,{life:0.7,rise:260});
console.log('PASS v10 schema snapshot');

assert.deepEqual(field.obstacles.map(({id,type,x,y,w,h,decorative}) =>
  decorative ? [id,type,x,y] : [id,type,x,y,w,h]),[
  ['kiln1','kiln',680,660,110,110],['kiln2','kiln',1960,720,110,110],['kiln3','kiln',1720,1980,110,110],
  ['table1','table',1020,1010,150,80],['table4','table',1620,1620,150,80],
  ['sack1','sack',420,1250,100,90],['sack2','sack',2180,1280,100,90],
  ['sack3','sack',1250,420,100,90],['sack4','sack',1330,2180,100,90],
  ['crateW1','crate',560,1560,64,64],['crateW2','crate',632,1560,64,64],['crateW3','crate',596,1492,64,64],
  ['crateE1','crate',1956,1532,64,64],['crateE2','crate',2028,1532,64,64],['crateE3','crate',1992,1464,64,64],
  ['crateN1','crate',1330,760,64,64],['crateN2','crate',1402,760,64,64],['crateN3','crate',1366,692,64,64],
  ['sign1','sign',1150,1180],['sign2','sign',1480,1470]
]);
assert.deepEqual(field.crate,{hp:30,gems:3,gemValue:1,onigiriChance:0.10});
assert.deepEqual(field.kilnGimmick,{period:40,offsetPerIndex:13,telegraph:2,radius:160,
  enemyBaseDamage:85,playerDamage:25,knockback:260,crateDamage:150});
assert.deepEqual(field.vents,[{id:'vent1',x:1830,y:1830},{id:'vent2',x:700,y:1420},{id:'vent3',x:900,y:2050}]);
assert.deepEqual(field.ventGimmick,{period:56,offsetPerIndex:16,telegraph:1.5,eruptDuration:1.2,
  gemCount:8,spreadRadius:100});
const eastCrates = field.obstacles.filter(item => item.id.startsWith('crateE'));
const boxGap = (a,b) => Math.hypot(
  Math.max(0,Math.abs(a.x-b.x)-(a.w+b.w)/2),
  Math.max(0,Math.abs(a.y-b.y)-(a.h+b.h)/2));
for (const crate of eastCrates) {
  for (const item of field.obstacles) {
    if (item === crate || item.decorative) continue;
    assert.ok(boxGap(crate,item) >= (item.id === 'sack2' ? 150 : 1),item.id+' vs '+crate.id);
  }
  for (const vent of field.vents) {
    assert.ok(boxGap(crate,{...vent,w:0,h:0}) > field.ventGimmick.spreadRadius,vent.id+' vs '+crate.id);
  }
}
console.log('PASS v11 field schema snapshot and east crate clearance');

function fieldPhysics(H = globalThis.Hoshikuzu) {
  const {DATA} = H, {width,height} = DATA.WORLD;
  const world = H.createWorld(width,height,() => 0.5);
  const obstacle = id => world.field.obstacles.find(item => item.id === id);
  const enabled = new Map();
  const tick = (move = {x:0,y:0}) => H.simulate(world,DATA.simulation.step,move,enabled);
  const inside = (body,box) => Math.abs(body.x-box.x) < box.w/2 && Math.abs(body.y-box.y) < box.h/2;
  const table = obstacle('table1'), {player} = world;
  const startX = table.x-table.w/2-50;
  Object.assign(player,{x:startX,y:table.y});
  let playerEntered = false;
  for (let i = 0; i < 120; i++) {
    tick({x:1,y:0});
    playerEntered ||= inside(player,table);
  }
  const playerStopped = player.x > startX && player.x <= table.x-table.w/2;

  // The direct path intersects the table near its right edge, leaving room to slide around it.
  Object.assign(player,{x:table.x+90,y:table.y+95});
  const enemy = H.addEnemy(world,'rice',table.x+55,table.y-95);
  let enemyEntered = false;
  for (let i = 0; i < 240 && Math.hypot(enemy.x-player.x,enemy.y-player.y) > 35; i++) {
    tick();
    enemyEntered ||= inside(enemy,table);
  }
  const enemyReached = Math.hypot(enemy.x-player.x,enemy.y-player.y) <= 35;
  world.enemies.release(enemy);

  const crate = obstacle('crateE1');
  Object.assign(player,{x:crate.x-70,y:crate.y,angle:0});
  const before = world.dust.used;
  H.fire(world,'laser',1);
  const chipped = crate.alive && crate.hp === 8 && world.dust.used === before;
  H.fire(world,'laser',1);
  return {playerEntered,playerStopped,enemyEntered,enemyReached,chipped,broken:!crate.alive && crate.hp === 0,
    drops:world.dust.used-before,values:[...world.dust.items].filter(gem => gem.active).map(gem => gem.value)};
}

const expectedFieldPhysics = {playerEntered:false,playerStopped:true,enemyEntered:false,enemyReached:true,
  chipped:true,broken:true,drops:3,values:[1,1,1]};

function checkV12() {
  assert.deepEqual(enemiesV12.charger,{
    name:'堅焼きダッシュ',hp:26,speed:64,contact:10,dust:2,radius:14,size:46,
    unlock:70,chance:0.06,range:340,windup:0.7,windupHz:8,dashSpeed:280,dashLife:0.55,
    stun:0.3,rest:1.6,restSpeed:0.4
  });
  assert.deepEqual(enemiesV12.spitter,{
    name:'醤油だれ壺',hp:34,speed:42,contact:8,dust:3,radius:16,size:50,
    unlock:160,chance:0.06,near:220,far:300,fireInitial:1.6,fireInterval:3.6,fireRange:460,
    shotSpeed:160,shotRadius:7,shotDamage:7,shotLife:3
  });
  assert.deepEqual(enemiesV12.splitgolem,{
    name:'三つ割りゴーレム',hp:95,speed:30,contact:14,dust:4,radius:20,size:66,
    unlock:130,chance:0.12,childCount:3,childOffset:16
  });
  assert.deepEqual(enemiesV12.minigolem,{
    name:'小ゴーレム',hp:24,speed:36,contact:10,dust:1,radius:12
  });
  assert.deepEqual(juice.hitStop,{elite:0.05,ult:0.04});
  assert.equal(juice.shake.eliteKill,3);
  assert.equal(juice.shake.bossKill,10);
  assert.equal(juice.numbers.bigColor,'#d9a441');
  assert.deepEqual(juice.heartbeat,{
    freq:55,firstLife:0.11,firstVolume:0.045,secondDelay:0.17,secondLife:0.09,secondVolume:0.032
  });
  console.log('PASS v12 enemy schema and feedback constants');

  const H = context.Hoshikuzu;
  const {step,dustSpeed,attractedSpeed} = H.DATA.simulation;
  const still = {x:0,y:0}, noWeapons = new Map();
  const sandbox = () => H.createWorld(WORLD.width,WORLD.height,() => 0.5);
  const tick = world => H.simulate(world,step,still,noWeapons);
  const near = (actual,expected,tolerance = 1e-8) =>
    assert.ok(Math.abs(actual-expected) <= tolerance,`expected ${expected} ± ${tolerance}, got ${actual}`);
  function checkPause(world, duration, amplitude) {
    near(world.hitStop,duration,duration === 0 ? 0 : step);
    if (amplitude !== undefined) {
      assert.equal(world.shakeAmplitude,amplitude);
      assert.equal(world.shake,H.DATA.feel.shake.life);
    }
    let accumulator = 0;
    for (let i = 0; i < 30; i++) {
      accumulator = H.advanceWorld(world,step,accumulator,() => still,noWeapons);
      if (amplitude !== undefined) {
        near(world.shake,Math.max(0,H.DATA.feel.shake.life-world.time+step));
      }
    }
    near(world.hitStop,0);
    near(world.pausedTime,duration);
  }
  for (const [type,options,duration,amplitude] of [
    ['slime',undefined,0],
    ['golem',H.eliteOptions,juice.hitStop.elite,juice.shake.eliteKill],
    ['boss',undefined,0,juice.shake.bossKill]
  ]) {
    const world = sandbox();
    const enemy = H.addEnemy(world,type,world.player.x+100,world.player.y,options);
    world.commands.push(() => H.strike(world,enemy,enemy.hp));
    tick(world);
    assert.equal(enemy.active,false,type);
    checkPause(world,duration,amplitude);
  }
  const ultimate = sandbox();
  ultimate.enabled = new Map([['senbei',{level:H.DATA.maxLevel,evolved:true}]]);
  ultimate.ult.charge = ultimate.ult.max;
  tick(ultimate);
  assert.equal(ultimate.ult.firedCount,1);
  checkPause(ultimate,juice.hitStop.ult,juice.shake.ult);
  assert.equal(ultimate.ult.firedCount,1);
  console.log('PASS v12 hit-stop tiers, single-fire events and kill shakes');

  const charger = enemiesV12.charger;
  function windUp(world,x,y) {
    const enemy = H.addEnemy(world,'charger',x,y);
    tick(world);
    assert.equal(enemy.charge.phase,'windup');
    for (let i = 1; i <= Math.round(charger.windup/step); i++) {
      tick(world);
      assert.equal(enemy.x,x);
      assert.equal(enemy.y,y);
      assert.equal(enemy.charge.phase,i < Math.round(charger.windup/step) ? 'windup' : 'dash');
    }
    return enemy;
  }
  const open = sandbox();
  Object.assign(open.player,{x:800,y:300});
  const runner = windUp(open,500,300);
  const {dx,dy} = runner.charge;
  near(dx,1);
  near(dy,0);
  open.player.y += 150;
  const dashSteps = Math.round(charger.dashLife/step);
  for (let i = 1; i <= dashSteps; i++) {
    tick(open);
    near(runner.x,500+i*charger.dashSpeed*step);
    near(runner.y,300);
    assert.equal(runner.charge.dx,dx);
    assert.equal(runner.charge.dy,dy);
    assert.equal(runner.charge.phase,i < dashSteps ? 'dash' : 'rest');
  }
  assert.equal(runner.charge.timer,charger.rest);

  const covered = sandbox();
  const table = covered.field.obstacles.find(item => item.id === 'table1');
  const edge = table.x-table.w/2;
  Object.assign(covered.player,{x:table.x+table.w/2+35,y:table.y});
  const blocked = windUp(covered,edge-70,table.y);
  for (let i = 0; i < dashSteps && blocked.charge.phase === 'dash'; i++) {
    tick(covered);
    assert.ok(blocked.x+blocked.radius <= edge+1e-8);
  }
  assert.equal(blocked.charge.phase,'stun');
  assert.equal(blocked.charge.timer,charger.stun);
  near(blocked.x+blocked.radius,edge);
  for (let i = 0; i < Math.round(charger.stun/step); i++) {
    tick(covered);
    assert.ok(blocked.x+blocked.radius <= edge+1e-8);
  }
  assert.equal(blocked.charge.phase,'rest');
  assert.equal(blocked.charge.timer,charger.rest);
  console.log('PASS v12 charger windup, fixed dash heading, timeout and table stun');

  const split = sandbox();
  const parent = H.addEnemy(split,'splitgolem',600,300);
  H.strike(split,parent,parent.hp);
  const children = split.enemies.items.filter(enemy => enemy.active);
  assert.equal(children.length,3);
  const angles = children.map(child => Math.atan2(child.y-parent.y,child.x-parent.x)).sort((a,b) => a-b);
  const turn = 2*Math.PI;
  for (let i = 0; i < angles.length; i++) {
    near((angles[(i+1)%angles.length]-angles[i]+turn)%turn,turn/3);
  }
  console.log('PASS v12 splitgolem children are spaced 120 degrees apart');
  for (const child of children) {
    assert.equal(child.type,'minigolem');
    near(Math.hypot(child.x-parent.x,child.y-parent.y),enemiesV12.splitgolem.childOffset);
    H.strike(split,child,child.hp);
  }
  assert.equal(split.enemies.used,0);
  console.log('PASS v12 splitgolem spawns three children and minigolem does not split');

  for (const startDistance of [120,380]) {
    const world = sandbox();
    Object.assign(world.player,{x:600,y:300});
    const enemy = H.addEnemy(world,'spitter',600+startDistance,300);
    for (let i = 0; i < Math.round(5/step); i++) tick(world);
    const distance = Math.hypot(enemy.x-world.player.x,enemy.y-world.player.y);
    assert.ok(distance >= 200 && distance <= 320,`spitter distance from ${startDistance}: ${distance}`);
  }
  const shooting = sandbox();
  Object.assign(shooting.player,{x:table.x+155,y:table.y});
  const spitter = H.addEnemy(shooting,'spitter',edge-110,table.y);
  const {fireInitial,fireInterval,shotLife} = enemiesV12.spitter;
  for (let i = 0; i < Math.round(fireInitial/step); i++) tick(shooting);
  const shot = shooting.enemyShots.items.find(item => item.active);
  assert.ok(shot && shot.vx > 0,'spitter fires toward the table');
  const firstShotAt = spitter.lastShotAt;
  near(firstShotAt,fireInitial,step);
  near(spitter.lastShotVx,shot.vx);
  near(spitter.lastShotVy,shot.vy);
  for (let i = 0; i < Math.round(shotLife/step) && shot.active; i++) {
    assert.ok(shot.x+shot.radius <= edge+1e-8);
    tick(shooting);
  }
  assert.equal(shot.active,false);
  assert.ok(shot.life > 0,'table stops the shot before its lifetime expires');
  near(shot.x+shot.radius,edge,enemiesV12.spitter.shotSpeed*step);
  console.log('PASS v12 spitter spacing and enemy projectile cover');

  for (let i = 0; i <= Math.ceil(fireInterval/step) && spitter.lastShotAt === firstShotAt; i++) tick(shooting);
  near(spitter.lastShotAt-firstShotAt,fireInterval,step+1e-8);
  console.log('PASS v12 spitter second shot follows fireInterval within one step');

  const gems = sandbox();
  const {player} = gems;
  const distances = [player.magnet/2,player.magnet*0.9];
  for (const distance of distances) {
    H.dropDust(gems,{type:'slime',x:player.x+distance,y:player.y},1);
  }
  tick(gems);
  const speeds = gems.dust.items.filter(gem => gem.active)
    .map((gem,i) => (player.x+distances[i]-gem.x)/step);
  assert.equal(speeds.length,2);
  speeds.forEach((speed,i) =>
    near(speed,dustSpeed+(attractedSpeed-dustSpeed)*(1-distances[i]/player.magnet)));
  assert.ok(speeds[0] > speeds[1]);
  console.log('PASS v12 gem speed grows toward the center of the pickup radius');

  const batch = sandbox();
  const {pickupRadius} = H.DATA.simulation;
  const pickupDistance = pickupRadius+(dustSpeed+1)*step;
  for (let i = 0; i < 3; i++) {
    H.dropDust(batch,{type:'slime',x:batch.player.x+pickupDistance,y:batch.player.y},1);
  }
  tick(batch);
  assert.equal(batch.pickupCount,3);
  assert.equal(batch.dust.used,0);
  assert.equal(batch.soundEvents.has('pickup'),true);

  let audioTime = 0;
  const frequencies = [];
  const param = {setValueAtTime() {},exponentialRampToValueAtTime() {}};
  runInNewContext(load('js/audio.js'),{
    Hoshikuzu:H, Math:Object.assign(Object.create(Math),{random:() => 0.5}),
    window:{AudioContext:class {
      state = 'running';
      get currentTime() { return audioTime; }
      createGain() { return {gain:{...param},connect() {}}; }
      createOscillator() {
        return {frequency:{...param,setValueAtTime:hz => frequencies.push(hz)},
          connect() {},start() {},stop() {}};
      }
    }}
  },{filename:'audio.js'});
  const sound = H.setupSound(error => assert.fail(error));
  sound.start(false);
  sound.notePickups(1,0);
  sound.play(new Set(['pickup']));
  audioTime += 0.1;
  sound.notePickups(batch.pickupCount,batch.time);
  sound.play(batch.soundEvents);
  near(frequencies[1]/frequencies[0],2**(3/12));
  audioTime += 0.1;
  sound.notePickups(3,batch.time+juice.pickup.ladderWindow+step);
  sound.play(new Set(['pickup']));
  near(frequencies[2]/frequencies[0],2**(2/12));
  console.log('PASS v12 three gems collected in one step advance the pickup pitch ladder');

  const storage = new Map(), vibrations = [];
  Object.assign(context,{
    localStorage:{getItem:key => storage.get(key) ?? null,setItem:(key,value) => storage.set(key,value)},
    Phaser:{Scene:class {}},
    navigator:{vibrate:pattern => vibrations.push(Array.from(pattern))},
    document:{visibilityState:'visible'}
  });
  for (const script of ['save','scenes/GameScene','scenes/TitleScene']) {
    runInNewContext(load('js/'+script+'.js'),context,{filename:script+'.js'});
  }
  const api = context.HoshikuzuSave, {key,version} = save;
  assert.equal(version,2);
  const defaults = JSON.parse(JSON.stringify(api.load()));
  assert.deepEqual(defaults.settings,{voice:true,vibrate:true});
  const v1 = JSON.stringify({...defaults,version:1,dust:77});
  storage.set(key,v1);
  assert.equal(api.save(),false,'another tab wrote an older save');
  assert.ok(api.needsReset);
  api.load();
  assert.ok(api.needsReset);
  api.settings = {voice:false};
  assert.equal(api.earn({dust:1,time:1}),false);
  assert.equal(api.resetAll(),false);
  assert.equal(storage.get(key),v1);
  const changed = JSON.stringify({version:1,dust:99});
  storage.set(key,changed);
  assert.equal(api.confirmReset(),false);
  assert.equal(storage.get(key),changed);
  assert.equal(api.confirmReset(),true);
  assert.deepEqual(JSON.parse(storage.get(key)),defaults);
  assert.equal(api.needsReset,false);
  console.log('PASS v16 old save confirmation, stale tabs and blocked writes');
  const tab = {Hoshikuzu:H,localStorage:context.localStorage};
  runInNewContext(load('js/save.js'),tab);
  const other = tab.HoshikuzuSave;
  other.load();
  const record = {seconds:330,kills:45,level:12,date:'2026-12-12'};
  assert.ok(other.earn({dust:42,time:330,endlessRecord:record}));
  const winner = storage.get(key);
  assert.equal(api.earn({dust:8,time:100}),false);
  assert.equal(storage.get(key),winner);
  assert.equal(api.data.dust,42);
  assert.deepEqual({...api.data.endless.records[0]},record);
  assert.ok(api.earn({dust:1,time:1}));
  assert.equal(JSON.parse(storage.get(key)).dust,43);
  console.log('PASS v16 same-version stale result preserves dust and endless record');

  for (const when of ['after check','after write']) {
    storage.set(key,v1);
    api.load();
    let checked = false;
    api._storage = {
      getItem(id) {
        const value = storage.get(id);
        if (!checked && when === 'after check') storage.set(key,winner);
        checked = true;
        return value;
      },
      setItem(id,value) {
        storage.set(id,value);
        if (when === 'after write') storage.set(key,winner);
      }
    };
    assert.equal(api.confirmReset(),false,when);
    assert.equal(api.needsReset,false);
    assert.equal(api.data.dust,42);
    assert.equal(storage.get(key),winner);
    api._storage = undefined;
  }
  console.log('PASS v16 reset detects competing v2 after comparison and after write');
  const legacy = {...defaults,settings:{voice:false}};
  storage.set(key,JSON.stringify(legacy));
  assert.deepEqual({...api.load().settings},{voice:false,vibrate:true});
  api.settings = {vibrate:false};
  assert.deepEqual(JSON.parse(storage.get(key)).settings,{voice:false,vibrate:false});
  assert.deepEqual({...api.load().settings},{voice:false,vibrate:false});

  const future = JSON.stringify({...legacy,version:version+1});
  storage.set(key,future);
  assert.deepEqual({...api.load().settings},{voice:false,vibrate:true});
  api.settings = {vibrate:false};
  assert.equal(api.save(),false);
  assert.equal(storage.get(key),future);
  const broken = '{"dust":';
  storage.set(key,broken);
  assert.deepEqual(JSON.parse(JSON.stringify(api.load())),defaults);
  assert.ok([...storage].some(([id,value]) => id.startsWith(key+'-corrupt-') && value === broken));
  assert.deepEqual(JSON.parse(storage.get(key)),defaults);
  console.log('PASS v16 settings compatibility, future version and corrupt backup');

  const gameplay = new H.GameScene();
  for (const [vibrate,visibilityState,expected] of [
    [false,'visible',[]], [true,'visible',[[30]]], [true,'hidden',[]]
  ]) {
    api.settings = {vibrate};
    context.document.visibilityState = visibilityState;
    const world = H.createGame(WORLD.width,WORLD.height,() => 0.5,{});
    H.setPhase(world,'playing');
    assert.equal(H.hurtPlayer(world,10),true);
    assert.equal(world.haptics.has('hurt'),true);
    gameplay.consumeHaptics(world.haptics);
    assert.equal(world.haptics.size,0);
    gameplay.consumeHaptics(world.haptics);
    assert.deepEqual(vibrations.splice(0),expected);
  }
  console.log('PASS v12 vibration on damage follows settings and page visibility');

  context.document.visibilityState = 'visible';
  for (const events of [new Set(['boss','hurt']),new Set(['hurt','boss'])]) {
    gameplay.consumeHaptics(events);
    assert.equal(events.size,0);
    assert.deepEqual(vibrations.splice(0),[juice.vibrate.boss]);
  }
  console.log('PASS v12 simultaneous boss and hurt vibrate once with the boss pattern');

  const labels = [], actions = new Map();
  let onStorage;
  Object.assign(context,{AbortController,addEventListener(type,fn) {
    if (type === 'storage') onStorage = fn;
  }});
  H.recordError = (type,error) => { throw error; };
  const label = {setOrigin() { return this; },setAlign() { return this; },
    setWordWrapWidth() { return this; },setScale() { return this; },setY() { return this; },setFontSize() { return this; },setText() {}};
  H.label = (scene,x,y,text) => { labels.push(text); return label; };
  H.button = (scene,group,id,x,y,w,h,caption,action) => {
    actions.set(id,action);
    return {name:label,background:{disableInteractive() {}},group:{setAlpha() {}}};
  };
  const title = new H.TitleScene();
  title.events = {once() {}};
  title.tweens = {add() {}};
  title.add = {container:() => ({add() {}}),rectangle:() => ({setStrokeStyle() {}})};
  title.textures = {exists:() => false};
  title.create({gameplay:{world:{phase:'title'}}});
  assert.ok(labels.includes('Ver 4.0.0'));
  console.log('PASS title scene emits the Ver 4.0.0 label');
  let restarts = 0;
  title.scene = {restart() { restarts++; }};
  storage.set(key,v1);
  onStorage({key});
  assert.ok(api.needsReset);
  storage.clear();
  onStorage({key:'unrelated'});
  assert.ok(api.needsReset);
  onStorage({key:null});
  assert.equal(api.needsReset,false);
  assert.equal(restarts,2);
  console.log('PASS v16 title reloads pending reset on other-tab clear');

  runInNewContext(load('js/scenes/DemoPanel.js'),context,{filename:'DemoPanel.js'});
  const panel = Object.assign(Object.create(H.DemoPanel.prototype),{
    gameplay:{world:sandbox(),renderWorld:{}},
    scene:{add:title.add,buttons:new Map()},
    content:{removeAll() {},setVisible() {},add() {}},
    expanded:true,enemyIds:['slime'],enemyIndex:0
  });
  panel.open('events');
  for (const type of enemyIdsV12) actions.get('demo-'+type)();
  const hp = panel.world.player.hp;
  actions.get('demo-hurt')();
  tick(panel.world);
  assert.deepEqual(Array.from(panel.world.enemies.items.filter(enemy => enemy.active),enemy => enemy.type),enemyIdsV12);
  assert.equal(panel.world.player.hp,hp-H.DATA.enemies.slime.contact);
  assert.equal(panel.world.haptics.has('hurt'),true);
  console.log('PASS v12 demo event callbacks spawn all four enemies and preview damage');
  panel.world.enabled = new Map();
  panel.world.phase = 'playing';
  panel.world.level = 1;
  panel.fire('senbei',H.DATA.maxLevel,true);
  tick(panel.world);
  assert.ok(panel.world.enabled.get('senbei').evolved);
  assert.equal(panel.world.phase,'playing');
  console.log('PASS v16 demo-only evolution returns to play');
  panel.open('weapons');
  actions.get('evolve-b-senbei')();
  tick(panel.world);
  assert.equal(panel.world.enabled.get('senbei').branch,'B');
  panel.open('show');
  actions.get('demo-stage')();
  actions.get('demo-gimmick')();
  assert.ok(panel.world.heat);
  actions.get('demo-phase-1')();
  assert.equal(panel.world.heat.at,91.4);
  assert.equal(panel.world.nextHeat,92);
  assert.equal(panel.world.rushStartedAt,90);
  actions.get('demo-phase-0')();
  assert.equal(panel.world.heat,null);
  assert.equal(panel.world.nextHeat,12);
  assert.equal(panel.world.rushStartedAt,null);
  assert.equal(panel.world.rushNext,Infinity);
  actions.get('demo-phase-2')();
  assert.equal(panel.world.heat.at,181.4);
  assert.equal(panel.world.nextHeat,188);
  actions.get('demo-phase-3')();
  assert.equal(panel.world.heat,null);
  assert.equal(panel.world.nextHeat,244);
  actions.get('demo-stage')();
  actions.get('demo-gimmick')();
  assert.equal(panel.world.stage,2);
  assert.ok(panel.world.dust.used>=10);
  actions.get('demo-phase-1')();
  assert.equal(panel.world.flow,-1);
  assert.ok(panel.world.dust.items[0].attracted);
  actions.get('demo-phase-0')();
  assert.equal(panel.world.flow,1);
  assert.equal(panel.world.dust.items[0].attracted,false);
  console.log('PASS v16 demo phase rewind restores heat, rush and dock flow');
  actions.get('demo-phase-2')();
  actions.get('demo-second')();
  actions.get('demo-rage')();
  actions.get('demo-dash')();
  tick(panel.world);
  assert.equal(panel.world.chapter,2);
  assert.ok(panel.world.midboss.second && panel.world.dash.ready>180);
  assert.equal(panel.world.boss.hp,panel.world.boss.maxHp/2);
  console.log('PASS v16 demo branch B, stage switches, phase, dash and boss controls');
  delete H.recordError;
  delete H.label;
  delete H.button;
}

runInNewContext(load('js/simulation.js'),context,{filename:'simulation.js'});
checkV12();

{
  const H = context.Hoshikuzu;
  const make = (stage = 0,starter) => {
    const w = H.createGame(WORLD.width,WORLD.height,H.selftestRandom(),{},{stage,starter});
    H.setPhase(w,'playing');
    w.nextSpawn = Infinity;
    return w;
  };
  const step = (w,x=0) => H.simulate(w,H.DATA.simulation.step,{x,y:0},w.enabled);
  assert.deepEqual([0,89.99,90,179.99,180,239.99,240].map(H.chapterAt),[0,0,1,1,2,2,3]);
  const run = make();
  const start = run.player.x;
  run.dash.queued = true;
  step(run,1);
  const ready = run.dash.ready;
  assert.ok(run.player.x-start > 10 && !H.hurtPlayer(run,10));
  run.dash.queued = true;
  step(run,-1);
  assert.equal(run.dash.ready,ready);
  assert.ok(run.player.x-start > 20);
  for (const escape of [false,true]) {
    const w = make(1);
    H.stageEvent(w);
    assert.ok(w.heat && w.player.hp===100);
    for (let i=0;i<85;i++) step(w,Number(escape));
    assert.equal(w.player.hp,escape ? 100 : 88);
    assert.equal(w.heat,null);
  }
  const kiln = make(1);
  kiln.ticks = 84*60-1;
  kiln.nextHeat = 84;
  const warnings = [];
  for (let i=0;i<=16*60;i++) {
    const before = kiln.heat;
    step(kiln);
    if (kiln.heat && kiln.heat !== before) warnings.push(kiln.time);
  }
  assert.deepEqual(warnings,[84,90,92,100]);
  assert.equal(kiln.nextHeat,108);
  console.log('PASS v16 kiln midgame warning preserves periodic schedule');
  const dock = make(2);
  H.dropDust(dock,{x:900,y:900},1);
  step(dock);
  assert.ok(dock.dust.items[0].x>900 && dock.dust.items[0].y>900);
  dock.ticks = 360;
  const before = dock.dust.items[0].x;
  step(dock);
  assert.ok(dock.dust.items[0].x < before);
  const first = H.spawnMidboss(run), second = H.spawnSecond(run);
  assert.ok(first.active && second.second && second.maxHp===1300);
  assert.equal(H.spawnSecond(run),false);
  const king = H.spawnBoss(run);
  king.entryEnd = 0;
  king.y = 800;
  king.hp = king.maxHp/2;
  step(run);
  assert.ok(king.enraged && king.burstWarnUntil>run.time);
  for (let i=0;i<49;i++) step(run);
  assert.equal(run.enemyShots.used,16);
  console.log('PASS v16 chapters, dash, kiln escape, flow reversal, both guards and king barrage');

  const workshop = make();
  workshop.time = 100;
  workshop.ticks = 6000;
  assert.equal(H.spawnEnemy(workshop,'golem').support,false);
  H.spawnEnemy(workshop,'slime');
  const support = H.spawnEnemy(workshop,'golem');
  assert.ok(support.support);
  H.spawnEnemy(workshop,'rice');
  assert.equal(H.spawnEnemy(workshop,'golem').support,false);
  Object.assign(support,{x:1450,y:1360});
  const ally = H.addEnemy(workshop,'slime',1420,1300);
  step(workshop);
  const distance = 1420-ally.x;
  assert.ok(Math.abs(distance*60-55*1.02*1.18)<1e-6);
  workshop.enemies.release(support);
  const oldX = ally.x;
  step(workshop);
  assert.ok(Math.abs((oldX-ally.x)*60-55*1.02)<1e-6);
  console.log('PASS v16 support aura and removal');

  const draft = make();
  draft.xp = H.xpNeeded(1);
  H.checkLevel(draft);
  const excluded = draft.choices[0];
  assert.ok(H.redraw(draft,excluded));
  assert.ok(!draft.choices.includes(excluded));
  assert.ok(!H.redraw(draft,draft.choices[0]));
  for (let i=0;i<2;i++) {
    assert.ok(H.redraw(draft));
    assert.ok(!draft.choices.includes(excluded));
  }
  assert.ok(!H.redraw(draft));
  assert.equal(draft.level,2);
  for (const id of H.weaponIds) {
    const w = make(0,id);
    assert.equal(w.enabled.size,1);
    w.enabled.get(id).level = H.DATA.maxLevel;
    w.xp = H.xpNeeded(w.level);
    H.checkLevel(w);
    const card = 'evolve-'+id;
    assert.equal(w.choices[0],card);
    const a = H.describeOffer(w,card), b = H.describeOffer(w,card,'B');
    assert.notDeepEqual(a.rows,b.rows);
    H.chooseUpgrade(w,card,'B');
    H.fire(w,id,H.DATA.maxLevel,true);
    const config = id==='okaki' ? w.okaki.evolution : w.shots.items.find(s=>s.active)?.evolution;
    assert.equal(config?.name,b.title,id);
    assert.equal(w.phase,'playing');
  }
  console.log('PASS v16 limited redraw/exclusion, all starters and eight branch comparisons and casts');
  runInNewContext(load('js/scenes/UIScene.js'),context);
  const hud = new H.UIScene(), game = new H.GameScene();
  const listeners = {}, canvas = {
    setAttribute() {},setPointerCapture() {},
    getBoundingClientRect:()=>({left:0,top:0,width:720,height:1280}),
    addEventListener:(key,handler)=> { listeners[key] = handler; }
  };
  Object.assign(context,{addEventListener:canvas.addEventListener,getSelection:()=>null});
  Object.assign(game,{game:{canvas},events:{once() {}},world:make(),hud,scene:{isActive:()=>false}});
  Object.assign(hud,{gameplay:game,buttons:new Map()});
  game.setupControls();
  const pointer = (pointerId,clientX,clientY) => ({pointerId,clientX,clientY,button:0});
  listeners.pointerdown(pointer(1,210,700));
  listeners.pointermove(pointer(1,150,700));
  listeners.pointerdown(pointer(2,campaign.dash.x,campaign.dash.y));
  listeners.pointerup(pointer(2,campaign.dash.x,campaign.dash.y));
  assert.equal(game.readMove().x,-60);
  assert.ok(game.world.dash.queued);
  step(game.world,game.readMove().x);
  assert.ok(game.world.player.x<1300);
  assert.ok(campaign.dash.y+campaign.dash.radius < 933-32);
  game.world = draft;
  hud.excluding = true;
  hud.upgradeKey('enter');
  assert.equal(draft.phase,'upgrade');
  assert.equal(draft.choices.length,3);
  console.log('PASS v16 two pointer IDs, retained drag, map clearance and Enter exclusion guard');

}


{
  const Phaser = {WEBGL:2,Renderer:{WebGL:{Pipelines:{PostFXPipeline:class {}}}}};
  const lightingContext = {Hoshikuzu:{...context.Hoshikuzu},Phaser};
  runInNewContext(load('js/scenes/WorkshopLight.js'),lightingContext);
  const {WorkshopLight,DATA} = lightingContext.Hoshikuzu;
  const world = {time:0,visual:{reduced:false}};
  for (const mode of ['registration error','missing grade','single grade','grade array']) {
    const grade = {};
    const camera = {
      hasPostPipeline:false,
      setPostPipeline() { this.hasPostPipeline = true; },
      getPostPipeline() {
        if (mode === 'missing grade') return null;
        return mode === 'grade array' ? [grade] : grade;
      }
    };
    const scene = {textures:{exists:() => true},game:{renderer:{
      type:Phaser.WEBGL,
      pipelines:{addPostPipeline() {
        if (mode === 'registration error') throw new Error('injected registration failure');
      }}
    }}};
    const lighting = new WorkshopLight(scene,camera);
    const usable = mode === 'single grade' || mode === 'grade array';
    assert.equal(camera.hasPostPipeline,usable,mode);
    lighting.sync(world,'morning',0,1,1);
    assert.equal(camera.hasPostPipeline,usable,mode);
    if (usable) {
      assert.equal(grade.state,DATA.graphics.light.phases[0]);
      assert.equal(grade.pulse,DATA.graphics.light.pulse);
      lighting.sync(world,'morning',DATA.graphics.light.fallbackQuality,0,0);
      assert.equal(camera.hasPostPipeline,false,mode);
      lighting.sync(world,'morning',0,0,0);
      assert.equal(camera.hasPostPipeline,true,mode);
    }
  }
  console.log('PASS WorkshopLight fallback and working post-pipeline setup');
}

if (simulationOnly) {
  for (const [protocol,expected] of [['file:',1],['http:',0],['https:',0]]) {
    let config;
    const rendererContext = {
      Hoshikuzu:{DATA:context.Hoshikuzu.DATA,errors:{}},
      URLSearchParams,location:{protocol,search:''},
      document:{documentElement:{style:{setProperty(){}}}},
      Phaser:{
        AUTO:0,CANVAS:1,Scale:{},
        Game:class { constructor(options) { config = options; } }
      }
    };
    rendererContext.window = rendererContext;
    runInNewContext(load('js/main.js'),rendererContext,{filename:'main.js'});
    assert.equal(config.type,expected,protocol);
  }
  console.log('PASS file selects CANVAS and HTTP(S) selects Phaser AUTO');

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
  for (const script of ['diagnostics','selftest']) {
    runInNewContext(load('js/'+script+'.js'),context,{filename:script+'.js'});
  }
  const H = context.Hoshikuzu;
  const results = [...H.runGameAssertions({injectError:true}),...H.checkEvolutions(),...H.checkWeaponLevels()];
  assert.equal(results.filter(result => !result.passed).length,0,JSON.stringify(results));
  assert.ok(H.checkWorldClamp());
  console.log('PASS '+results.length+' simulation assertions, weapon checks and evolutions; world clamp');

  const preboot = load('index.html').match(/<script>([\s\S]*?)<\/script>/)[1];
  for (const detail of [null,{filename:'data.js'},{lineno:1},{colno:1},{error:new Error('detail')},{error:0},'missingScript']) {
    const missingPhaser = detail === 'missingScript';
    const listeners = new Map(), startupBanner = {hidden:true};
    const boot = {
      HTMLScriptElement:class { getAttribute() { return 'lib/phaser.min.js'; } },
      document:{getElementById:() => startupBanner},
      addEventListener:(type,callback) => listeners.set(type,callback),
      setTimeout:callback => callback()
    };
    boot.window = boot;
    runInNewContext(preboot,boot,{filename:'index.html'});
    const event = missingPhaser ? {target:new boot.HTMLScriptElement()} :
      {target:runInNewContext('window',boot),message:'Script error.',...detail};
    listeners.get('error')(event);
    assert.equal(startupBanner.hidden,!missingPhaser);
    if (missingPhaser) assert.match(startupBanner.textContent,/lib\/phaser\.min\.js/);
    else {
      assert.equal(boot.__prebootErrors[0]?.opaque,!detail);
      boot.Hoshikuzu = {game:{}};
      listeners.get('load')();
      assert.equal(startupBanner.hidden,!detail);
      if (detail) assert.match(startupBanner.textContent,/Script error\./);
    }
  }
  console.log('PASS v11 inline startup banner policy');

  const step = H.DATA.simulation.step;
  const stationary = {x:0,y:0}, enabled = new Map();
  const tick = world => H.simulate(world,step,stationary,enabled);
  for (let t = step; t <= H.DATA.difficulty.duration; t += step) {
    assert.ok(H.spawnIntervalAt(t) <= H.spawnIntervalAt(t-step));
    assert.ok(H.hpScaleAt(t) >= H.hpScaleAt(t-step));
  }
  runInNewContext(load('js/scenes/DemoPanel.js'),context,{filename:'DemoPanel.js'});
  const demo = H.createWorld(WORLD.width,WORLD.height,() => 0.5);
  const actions = new Map();
  H.DemoPanel.prototype.openField.call({
    world:demo,gameplay:{renderWorld:{}},feedback:{setText() {}}
  },(id,x,y,w,label,action) => actions.set(id,action),{});
  const kiln = demo.field.obstacles.find(item => item.id === 'kiln1');
  const dummy = H.addDummy(demo,'golem',kiln.x-130,kiln.y);
  actions.get('demo-kilns')();
  tick(demo);
  assert.equal(demo.field.kilns.kiln1.phase,'telegraph');
  assert.equal(demo.field.kilns.kiln1.timer,2);
  assert.ok(demo.soundEvents.delete('fieldWarn'));
  for (let i = 0; i < 119; i++) tick(demo);
  assert.equal(dummy.damage,0);
  tick(demo);
  assert.equal(demo.field.kilns.kiln1.phase,'erupt');
  assert.equal(dummy.damage,field.kilnGimmick.enemyBaseDamage*H.hpScaleAt(demo.time));
  actions.get('demo-vents')();
  tick(demo);
  assert.equal(demo.field.vents.vent1.phase,'telegraph');
  assert.equal(demo.field.vents.vent1.timer,1.5);
  assert.ok(demo.soundEvents.delete('fieldWarn'));
  for (let i = 0; i < 90; i++) tick(demo);
  assert.equal(demo.field.vents.vent1.phase,'erupt');
  for (let i = 0; i < 72; i++) tick(demo);
  assert.equal(demo.dust.used,field.vents.length*field.ventGimmick.gemCount);
  for (const vent of Object.values(demo.field.vents)) {
    assert.equal(vent.phase,'idle');
    assert.equal(vent.spawned,field.ventGimmick.gemCount);
  }
  console.log('PASS v11 demo callbacks: kiln warning and eruption; configured gems per vent');

  const waveLayout = H.createWorld(WORLD.width,WORLD.height,() => 0.25);
  waveLayout.view = {x:300,y:400,width:WORLD.viewWidth,height:WORLD.viewHeight};
  assert.ok(H.startLines(waveLayout));
  tick(waveLayout);
  const rice = waveLayout.enemies.items.filter(enemy => enemy.active);
  assert.equal(rice.length,8);
  assert.equal(waveLayout.linesSide,1);
  assert.ok(rice.every(enemy => enemy.x > waveLayout.view.x+waveLayout.view.width));
  const {spacing,perWave} = H.DATA.events.lines;
  const table = field.obstacles.find(item => item.id === 'table1');
  const expectedY = Array.from({length:perWave},(_,i) =>
    waveLayout.view.y+waveLayout.view.height/2+(i-(perWave-1)/2)*spacing);
  // The fourth slot spawns inside table1 and is pushed to its top edge before the first move.
  expectedY[3] = table.y-table.h/2-H.DATA.enemies.rice.radius;
  for (let i = 1; i < rice.length; i++) {
    const expectedSpacing = expectedY[i]-expectedY[i-1];
    assert.ok(Math.abs(rice[i].y-rice[i-1].y-expectedSpacing) <= 2*H.DATA.enemies.rice.speed*step);
  }
  assert.deepEqual(fieldPhysics(H),expectedFieldPhysics);
  console.log('PASS v11 player collision, enemy detour and crate drops');

  for (const type of ['rice','boss']) {
    const world = H.createWorld(WORLD.width,WORLD.height,() => 0.5);
    world.player.x = table.x;
    world.player.y = table.y+140;
    const enemy = H.addEnemy(world,type,table.x,table.y-140);
    const touch = () => Math.hypot(enemy.x-world.player.x,enemy.y-world.player.y) <=
      enemy.radius+H.DATA.simulation.playerRadius;
    for (let i = 0; i < 10/step && !touch(); i++) tick(world);
    assert.ok(touch(),type+' stalled at '+enemy.x+','+enemy.y);
    console.log('PASS head-on table1 detour for '+type);
  }

  const vacuum = H.createGame(WORLD.width,WORLD.height,() => 0.5,{});
  vacuum.enabled.set('vacuum',{level:H.DATA.maxLevel,evolved:true});
  vacuum.passives.set('might',3);
  const evolution = H.DATA.evolutions.vacuum;
  const multiplier = 1+H.DATA.passives.might.per*3;
  const analyticDps = (evolution.damage+Math.round(evolution.damage*evolution.secondScale))*
    multiplier/H.DATA.weapons.vacuum.interval;
  assert.ok(Math.abs(H.describeWeapon(vacuum,'vacuum').dps-analyticDps) < 1e-9);
  console.log('PASS evolved vacuum DPS includes the rounded second pulse and firepower multiplier');

  const sugar = H.createGame(WORLD.width,WORLD.height,() => 0.5,{});
  H.setPhase(sugar,'playing');
  sugar.enabled.clear();
  sugar.enabled.set('sugar',{level:H.DATA.maxLevel,evolved:true});
  sugar.ult.charge = sugar.ult.max;
  const crates = Object.fromEntries(sugar.field.obstacles.filter(item => item.alive).map(item => [item.id,item]));
  Object.assign(sugar.player,{x:crates.crateE1.x-100,y:crates.crateE1.y});
  tick(sugar);
  const ticksToPulse = Math.ceil(H.DATA.ultimates.sugar.tickInterval/step);
  for (let i = 0; i < ticksToPulse; i++) tick(sugar);
  assert.equal(sugar.ult.lastFired.weapon,'sugar');
  assert.ok(crates.crateE1.hp < field.crate.hp);
  assert.equal(crates.crateE2.hp,field.crate.hp);
  console.log('PASS sugar ultimate damages a visible crate and respects cover');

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
  assert.deepEqual([world.rushStartedAt,world.linesStartedAt,world.firstAt,world.eliteSpawnedAt,world.ringStartedAt,world.secondAt,world.bossSpawnedAt],[90,120,150,180,200,220,240]);
  assert.deepEqual(results.filter(result => !result.passed),[]);
  console.log('PASS 300-second autopilot; encounters at 90/120/150/180/200/220/240 and live simulation invariants');
  process.exit(0);
}

const {default:puppeteer} = await import('puppeteer-core');
const browser = await puppeteer.launch({
  executablePath:process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
  headless:true,pipe:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']
});

let failed = 0, passed = 2;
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

async function waitForDemoTab(page,tab,ids) {
  // The button map is populated before Phaser registers the hit targets.
  await wait(page,(tab,ids) => {
    const hud = Hoshikuzu.gameplay.hud;
    return hud.demoPanel.selected === tab &&
      ids.every(id => hud.input._list.includes(hud.buttons.get(id)?.background));
  },tab,ids);
}

async function check(name,test) {
  try { await test(); passed++; console.log('PASS '+name); }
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
    await wait(page,t => __hoshikuzuDebug.state.time >= t+0.8,before.time);
    await page.keyboard.up('d');
    await wait(page,x => __hoshikuzuDebug.state.camera.x > x+40,before.camera.x);
    const moved = await state(page);
    assert.ok(moved.player.x-before.player.x >= 100 && moved.player.x-before.player.x < 210);
    assert.ok(moved.camera.x < moved.player.x-moved.camera.width/2);
    const c = await page.$eval('canvas',el => {
      const rect = el.getBoundingClientRect();
      return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
    });
    await page.touchscreen.touchStart(c.x,c.y);
    await page.touchscreen.touchMove(c.x-90,c.y);
    await wait(page,x => __hoshikuzuDebug.state.player.x < x-45,moved.player.x);
    await page.touchscreen.touchEnd();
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
    await wait(page,() => __hoshikuzuDebug.state.phase === 'playing');
    // Expected file:// fallback entries must settle before the exact count check.
    await page.evaluate(() => Hoshikuzu.gameplay.sound.whenLoadsSettled());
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
    const toggles = ['damage-numbers','hit-stop','show-combo','slow-motion','effects'];
    await waitForDemoTab(page,'effects',toggles);
    for (const key of toggles) await tap(page,key);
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
    const {page,errors} = await pageFor('demo&lockQualityLevel0');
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

  await check('v12 demo spawns the new enemies and previews damage feedback',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await tap(page,'tab-events');
      await waitForDemoTab(page,'events',[...enemyIdsV12.map(id => 'demo-'+id),'demo-hurt']);
      for (const type of enemyIdsV12) {
        await tap(page,'demo-'+type);
        await wait(page,type => Hoshikuzu.gameplay.world.enemies.items.some(enemy =>
          enemy.active && enemy.type === type),type);
      }
      const before = (await state(page)).hp;
      await tap(page,'demo-hurt');
      await wait(page,before => __hoshikuzuDebug.state.hp < before,before);
      assert.deepEqual(errors,[]);
      assert.equal(await banner(page),false);
    } finally {
      await page.close();
    }
  });

  await check('title version and renderer',async () => {
    const {page} = await pageFor();
    await wait(page,() => __hoshikuzuDebug.button('start'));
    const display = await page.evaluate(() => ({
      renderer:__hoshikuzuDebug.state.renderer,
      expected:location.protocol === 'file:' ? Phaser.CANVAS : Phaser.WEBGL,
      version:Hoshikuzu.gameplay.title.children.list.some(group =>
        group.list?.some(child => child.text === 'Ver 4.0.0'))
    }));
    assert.equal(display.renderer,display.expected);
    assert.equal(display.version,true);
    await page.close();
  });

  // v13 presentation through the live Phaser scenes.
  await check('v13 normal boss intros show the correct names and fire once per spawn',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await tap(page,'tab-events');
      await waitForDemoTab(page,'events',['demo-midboss','demo-boss']);
      await page.evaluate(() => {
        const {hud,world} = Hoshikuzu.gameplay;
        world.enabled.clear();
        const start = hud.startBossIntro.bind(hud);
        hud.testIntroStarts = [];
        hud.startBossIntro = (world,id,time) => {
          hud.testIntroStarts.push(id);
          start(world,id,time);
        };
      });
      for (const [id,name] of [['midboss','窯番ゴーレム'],['boss','大焦げゴーレム王']]) {
        await tap(page,'demo-'+id);
        await wait(page,id => {
          const {hud} = Hoshikuzu.gameplay;
          return hud.bossIntro?.id === id && hud.introBanner.visible && hud.introBands.visible;
        },id);
        assert.deepEqual(await page.evaluate(() => {
          const {hud,world} = Hoshikuzu.gameplay;
          return {name:hud.introName.text,light:hud.bossIntro.light,mode:world.mode};
        }),{name,light:false,mode:'normal'});
        const startedAt = await page.evaluate(() => Hoshikuzu.gameplay.hud.bossIntro.startedAt);
        const expired = await wait(page,() => {
          const {hud} = Hoshikuzu.gameplay;
          return hud.bossIntro === null && !hud.introBanner.visible && !hud.introBands.visible && hud.frameTime;
        });
        const lifetime = (await expired.jsonValue())-startedAt;
        assert.ok(lifetime >= show.intro.bannerLife*1000);
        assert.ok(lifetime <= (show.intro.bannerLife+0.6)*1000);
      }
      assert.deepEqual(await page.evaluate(() => Hoshikuzu.gameplay.hud.testIntroStarts),['midboss','boss']);
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v13 touch dismisses and fades the intro while moving the player',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await tap(page,'tab-events');
      await waitForDemoTab(page,'events',['demo-midboss']);
      await tap(page,'demo-midboss');
      await wait(page,() => {
        const {hud} = Hoshikuzu.gameplay;
        return hud.bossIntro?.id === 'midboss' && hud.introBanner.alpha === 1 && hud.introBands.alpha === 1;
      });
      const before = (await state(page)).player;
      const {x,y} = await page.$eval('canvas',canvas => {
        const rect = canvas.getBoundingClientRect();
        return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
      });
      await page.evaluate(() => {
        window.__introSamples = [];
        const sample = () => {
          const {hud} = Hoshikuzu.gameplay;
          if (hud.bossIntro === null && !hud.introBanner.visible) return;
          window.__introSamples.push({
            dismissed:hud.bossIntro?.dismissed === true,
            bannerAlpha:hud.introBanner.alpha,
            bandsAlpha:hud.introBands.alpha
          });
          requestAnimationFrame(sample);
        };
        requestAnimationFrame(sample);
      });
      await page.touchscreen.touchStart(x,y);
      try {
        await page.touchscreen.touchMove(x-90,y);
        await wait(page,startX => __hoshikuzuDebug.state.player.x <= startX-10,before.x);
      } finally {
        await page.touchscreen.touchEnd();
      }
      await wait(page,() => {
        const {hud} = Hoshikuzu.gameplay;
        return hud.bossIntro === null && !hud.introBanner.visible && !hud.introBands.visible;
      });
      const samples = await page.evaluate(() => window.__introSamples);
      assert.ok(samples.some(({dismissed,bannerAlpha,bandsAlpha}) =>
        dismissed && bannerAlpha > 0 && bannerAlpha < 1 && bannerAlpha === bandsAlpha));
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v13 endless second cycle uses the lightweight boss intro',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await tap(page,'tab-v9');
      await waitForDemoTab(page,'v9',['demo-endless']);
      await tap(page,'demo-endless');
      await wait(page,() => __hoshikuzuDebug.state.mode === 'endless');
      await page.evaluate(() => {
        const {DATA,gameplay:{world}} = Hoshikuzu;
        world.nextSpawn = Infinity;
        world.enabled.clear();
        // Seed the completed cycle, then let the fixed-step sim schedule the second spawn.
        const hud = Hoshikuzu.gameplay.hud;
        const sync = hud.syncBossIntro.bind(hud);
        hud.syncBossIntro = time => {
          sync(time);
          if (hud.bossIntro?.id==='boss' && hud.introBanner.visible) {
            window.lightSample ??= {light:hud.bossIntro.light,bands:hud.introBands.visible,scale:hud.introBanner.scaleX};
          }
        };
        world.endless.bossCycle = 1;
        world.endless.midbossCycle = 2;
        world.midbossSpawnedAt ??= DATA.enemies.midboss.unlock;
        const seconds = DATA.endless.bossFirst+DATA.endless.bossEvery;
        world.ticks = Math.round(seconds/DATA.simulation.step)-1;
      });
      await wait(page,() => Hoshikuzu.gameplay.world.endless.bossCycle===2 && window.lightSample);
      assert.deepEqual(await page.evaluate(() => window.lightSample),{light:true,bands:false,scale:show.intro.endlessBannerScale});
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v13 demo palette jumps, auto mode and boundary interpolation',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      const phases = tintPhasesV13.map(({name,color,alpha}) => ({name,color,alpha}));
      const ids = phases.map(({name}) => 'demo-palette-'+name);
      await tap(page,'tab-show');
      await waitForDemoTab(page,'show',[...ids,'demo-palette-auto']);
      for (const [index,phase] of phases.entries()) {
        await tap(page,ids[index]);
        await wait(page,name => {
          const {hud,presentationOverride} = Hoshikuzu.gameplay;
          return presentationOverride?.palette === name && hud.phaseTintInfo?.name === name;
        },phase.name);
        assert.deepEqual(await page.evaluate(() => Hoshikuzu.gameplay.hud.phaseTintInfo),phase);
      }
      assert.ok((await state(page)).time < tintPhasesV13[0].until);
      await tap(page,'demo-palette-auto');
      await wait(page,() => Hoshikuzu.gameplay.hud.phaseTintInfo?.name === 'morning');
      const samples = await page.evaluate(() => {
        const {DATA,gameplay:{hud,world}} = Hoshikuzu;
        const original = world.time;
        const sample = time => {
          world.time = time;
          hud.syncPhaseTint(world);
          return hud.phaseTintInfo;
        };
        try {
          const halfBlend = DATA.show.palette.blendSeconds/2;
          return DATA.presentation.tintPhases.slice(0,-1).map(({until}) =>
            [sample(until-halfBlend),sample(until-halfBlend/2),sample(until),sample(until+halfBlend)]);
        } finally {
          world.time = original;
        }
      });
      for (const [index,[before,approaching,during,after]] of samples.entries()) {
        assert.deepEqual(before,phases[index]);
        assert.deepEqual(after,phases[index+1]);
        assert.equal(approaching.name,before.name);
        assert.equal(approaching.alpha,before.alpha);
        assert.notEqual(approaching.color,before.color);
        assert.equal(during.name,after.name);
        assert.ok(Math.abs(during.alpha-(before.alpha+after.alpha)/2) < 1e-6);
        assert.ok(during.alpha > before.alpha && during.alpha < after.alpha);
        assert.notEqual(during.color,before.color);
        assert.notEqual(during.color,after.color);
      }
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v13 boss tint stays within dusk and night caps',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      const samples = await page.evaluate(() => {
        const {DATA,gameplay:{hud,world}} = Hoshikuzu;
        const {time,boss} = world;
        try {
          world.boss = {active:true};
          const phases = DATA.presentation.tintPhases;
          return phases.slice(-2).map((_,index) => {
            const start = phases[phases.length-3+index].until;
            return Array.from({length:64},(_,i) => {
              world.time = start+i/8;
              hud.syncPhaseTint(world);
              return hud.phaseTintInfo;
            });
          });
        } finally {
          Object.assign(world,{time,boss});
        }
      });
      for (const [index,group] of samples.entries()) {
        const {name,alpha:cap} = tintPhasesV13.at(index-2);
        for (const sample of group) {
          assert.equal(sample.name,name);
          assert.ok(sample.alpha <= cap+1e-6,`${name} alpha ${sample.alpha} exceeds ${cap}`);
          if (name === 'night') assert.ok(sample.alpha >= cap-0.05-1e-6);
        }
        if (name === 'night') assert.ok(group.some(sample => sample.alpha < cap-1e-6));
      }
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v13 title keyboard selects and starts unlocked endless mode',async () => {
    const {page,errors} = await pageFor();
    let previousSave;
    try {
      previousSave = await page.evaluate(() => {
        const {key} = Hoshikuzu.DATA.save;
        const previous = localStorage.getItem(key);
        const data = structuredClone(HoshikuzuSave.data);
        data.endless.unlocked = true;
        localStorage.setItem(key,JSON.stringify(data));
        return previous;
      });
      await page.reload({waitUntil:'load'});
      await wait(page,() => Hoshikuzu.gameplay?.title?.buttons.get('endless')?.enabled);
      await page.keyboard.press('ArrowRight');
      assert.equal((await state(page)).phase,'title');
      await page.keyboard.press('Enter');
      await wait(page,() => __hoshikuzuDebug.state.phase === 'playing' && __hoshikuzuDebug.state.mode === 'endless');
      assert.deepEqual(errors,[]);
    } finally {
      if (previousSave !== undefined) {
        await page.evaluate(previous => {
          const {key} = Hoshikuzu.DATA.save;
          if (previous === null) localStorage.removeItem(key);
          else localStorage.setItem(key,previous);
        },previousSave);
      }
      await page.close();
    }
  });

  await check('v13 result count-up settles and awards master, keeper and shokunin stamps',async () => {
    for (const [phase,bossDefeated,id,label,record] of [
      ['clear',true,'master','窯元マイスター','生存 300.0秒 ／ 撃破 87体 ／ Lv 11'],
      ['defeat',true,'keeper','窯守り','生存 176.5秒 ／ 撃破 87体 ／ Lv 11'],
      ['defeat',false,'shokunin','工房職人','生存 176.5秒 ／ 撃破 87体 ／ Lv 11']
    ]) {
      const {page,errors} = await pageFor('demo');
      try {
        await wait(page,() => Hoshikuzu.gameplay.world.phase === 'playing');
        await page.evaluate((phase,bossDefeated) => {
          const {gameplay:{world},setPhase} = Hoshikuzu;
          Object.assign(world,{time:phase === 'clear' ? 300 : 176.56,kills:87,level:11,
            bossDefeated,midbossDefeated:true});
          setPhase(world,phase);
        },phase,bossDefeated);
        const counting = await wait(page,() => {
          const {DATA,gameplay:{hud}} = Hoshikuzu;
          return hud.resultAge > 0 && hud.resultAge < DATA.show.bookend.countUpSeconds/2 &&
            hud.resultText?.text;
        });
        const numbers = text => text.match(/\d+(?:\.\d+)?/g).map(Number);
        const middle = numbers(await counting.jsonValue());
        const final = numbers(record);
        assert.equal(middle.length,final.length);
        assert.ok(middle.every((value,index) => value < final[index]));
        await wait(page,() => {
          const {DATA,gameplay:{hud}} = Hoshikuzu;
          return hud.resultText && hud.resultAge >= DATA.show.bookend.countUpSeconds;
        });
        assert.deepEqual(await page.evaluate(() => {
          const {hud} = Hoshikuzu.gameplay;
          return {text:hud.resultText.text,stamp:hud.resultStamp};
        }),{text:record,stamp:{id,label}});
        assert.deepEqual(errors,[]);
      } finally {
        await page.close();
      }
    }
  });

  // v14 presentation through the live Phaser scenes.
  await check('v14 SCHEMA animation, build aura, HUD and show constants',async () => {
    const {page} = await pageFor('demo');
    try {
      const actual = await page.evaluate(() => {
        const {anim,hud,show:{evolutionBannerLife,synergyFlashLife,calloutLife,resultsRevealStep}} = Hoshikuzu.DATA;
        return {anim,hud,show:{evolutionBannerLife,synergyFlashLife,calloutLife,resultsRevealStep}};
      });
      assert.deepEqual(actual,{
        anim:{
          playerTiltMax:0.10,playerBobPx:2,playerBobHz:6,
          hurtSquash:{scaleY:0.82,life:0.12},
          blinkInterval:{min:2.8,max:4.6,life:0.12},
          hairSway:{angle:0.06,hz:1.7,moveScale:1.6},
          enemyBobHz:{slime:2.2,rice:3.4,golem:1.1,crow:5,charger:2.6,spitter:0.9,
            splitgolem:1.3,minigolem:3.8,boss:0.8},
          enemyBobPx:[1.5,3],
          flinch:{life:0.10,distance:3},deathSquash:0.16,
          bossIdle:{angle:0.05,hz:0.8,breath:0.02},
          weaponColors:{
            senbei:{main:0xffd76a,accent:0xffffff},
            marimba:{main:0x7ae0ff,accent:0xdaf7ff},
            vacuum:{main:0xc9a7ff,accent:0xe6d6ff},
            laser:{main:0xff8ac2,accent:0xffffff},
            sugar:{main:0xffffff,accent:[0xffdde9,0xffedbd,0xd7f0ff,0xe7dbff]},
            orb:{main:0x9dff70,accent:0xc7ea52},
            arare:{main:0xffb35c,accent:0x977b6d},
            okaki:{main:0x8ab8ff,accent:0xdbe9ff}
          },
          evolvedColor:0xffd700,ultimateWave:{radius:260,life:0.45},
          decals:{capacity:40,life:20},
          buildAura:{
            iconSize:20,orbitRadius:46,orbitHz:0.11,bobPx:2,bobHz:0.9,alpha:0.9,denseAlpha:0.75,
            evolvedFrame:{color:0xffd700,width:2},levelPips:true,
            passiveRing:{alpha:0.35,particles:8,colors:{
              might:0xe89b44,speed:0xcd8c80,armor:0x9da479,magnet:0xba857f,hp:0xdd8290,xp:0xd88898
            }}
          }
        },
        hud:{
          ghostFollow:1.6,ghostColor:0xffffff,ghostAlpha:0.55,healFlashLife:0.25,
          xpShineAt:0.15,bossTicks:0.25,pipSize:5,
          numberStyle:{weight:700,strokeWidth:3,strokeColor:'#3a2410'}
        },
        show:{evolutionBannerLife:1.1,synergyFlashLife:0.5,calloutLife:2.2,resultsRevealStep:0.09}
      });
    } finally {
      await page.close();
    }
  });

  for (const mode of ['normal','endless']) {
    await check('v14 integer HP after armored hits, healing and revive in '+mode,async () => {
      const {page,errors} = await pageFor('demo');
      try {
        const result = await page.evaluate(mode => {
          const H = Hoshikuzu, {DATA,gameplay} = H, {hud} = gameplay;
          gameplay.begin(mode,true);
          const {world} = gameplay, {player} = world;
          // An odd max HP exercises the fractional revival path.
          world.mods.revive = true;
          world.mods.hpAdd = (player.maxHp%2 === 0 ? 1 : 0);
          hud.demoPanel.grant(world,'armor');
          const sample = () => {
            hud.sync(world,performance.now(),DATA.simulation.step);
            return {hp:player.hp,max:player.maxHp,label:hud.hp.text};
          };
          const damage = DATA.enemies.slime.contact+DATA.events.heal.amount;
          const hit = amount => {
            player.invulnerableUntil = world.time;
            return H.hurtPlayer(world,amount);
          };
          const samples = [];
          for (let i = 0; i < 2; i++) {
            const hitApplied = hit(damage);
            samples.push({...sample(),hitApplied});
          }
          const item = H.addHeal(world,player.x,player.y);
          H.collectHeals(world);
          samples.push(sample());
          const revived = hit(player.maxHp*2);
          samples.push(sample());
          return {mode:world.mode,samples,healCollected:item && !item.active,
            revived:revived && world.reviveUsed,phase:world.phase};
        },mode);
        assert.equal(result.mode,mode);
        const [first,second,heal,revive] = result.samples;
        assert.ok(first.hitApplied && second.hitApplied && first.hp > second.hp);
        assert.equal(result.healCollected,true);
        assert.ok(heal.hp > second.hp);
        assert.equal(result.revived,true);
        assert.equal(result.phase,'playing');
        assert.equal(revive.hp,revive.max*context.Hoshikuzu.DATA.meta.nodes.revive.per);
        for (const {hp,max,label} of result.samples) {
          assert.equal(Number.isInteger(hp),false);
          assert.ok(Number.isInteger(max));
          assert.match(label,/^HP \d+\/\d+$/);
          assert.equal(label,`HP ${Math.ceil(hp)}/${max}`);
        }
        assert.deepEqual(errors,[]);
      } finally {
        await page.close();
      }
    });
  }

  await check('v14 HP ghost bounds, convergence and green heal flash',async () => {
    const {page} = await pageFor('demo');
    try {
      const result = await page.evaluate(() => {
        const H = Hoshikuzu, {DATA,gameplay} = H, {hud} = gameplay;
        gameplay.begin('normal',true);
        const {world} = gameplay, {player} = world;
        const step = DATA.simulation.step;
        let now = performance.now();
        const sync = () => hud.sync(world,now += step*1000,step);
        sync();
        const before = player.hp;
        H.hurtPlayer(world,DATA.enemies.slime.contact);
        sync();
        const damaged = player.hp, ghost = hud.hpGhost;
        for (let i = 0; i < Math.ceil(8/step); i++) sync();
        const settled = hud.hpGhost;
        H.addHeal(world,player.x,player.y);
        H.collectHeals(world);
        const colors = [], {bars} = hud, lineStyle = bars.lineStyle;
        bars.lineStyle = function(width,color,...args) {
          colors.push(color);
          return lineStyle.call(this,width,color,...args);
        };
        try {
          sync();
        } finally {
          delete bars.lineStyle;
        }
        return {before,damaged,ghost,settled,healed:player.hp,healGhost:hud.hpGhost,
          healAge:now-hud.healAt,green:colors.includes(0x86db78)};
      });
      assert.ok(result.damaged < result.ghost && result.ghost <= result.before);
      assert.ok(Math.abs(result.settled-result.damaged) < 0.01);
      assert.ok(result.healed > result.damaged);
      assert.equal(result.healGhost,result.healed);
      assert.equal(result.healAge,0);
      assert.equal(result.green,true);
    } finally {
      await page.close();
    }
  });

  await check('v14 revive resets HP bars and clears the heal flash',async () => {
    const {page} = await pageFor('demo');
    try {
      const samples = await page.evaluate(() => {
        const {DATA,gameplay,hurtPlayer} = Hoshikuzu;
        const {hud} = gameplay;
        const step = DATA.simulation.step;
        return [0.5,1.5].map(ratio => {
          gameplay.begin('normal',true);
          const {world} = gameplay, {player} = world;
          world.mods.revive = true;
          const reviveHp = player.maxHp*DATA.meta.nodes.revive.per;
          const now = performance.now();
          player.hp = reviveHp*ratio/2;
          hud.sync(world,now,step);
          player.hp *= 2;
          hud.sync(world,now+step*1000,step);
          const priorHp = player.hp, healing = Number.isFinite(hud.healAt);
          player.invulnerableUntil = world.time;
          hurtPlayer(world,player.maxHp);
          hud.sync(world,now+2*step*1000,step);
          return {priorHp,healing,revived:world.reviveAt === world.time,hp:player.hp,reviveHp,
            display:hud.displayHp,ghost:hud.hpGhost,flashing:Number.isFinite(hud.healAt)};
        });
      });
      assert.ok(samples[0].priorHp < samples[0].reviveHp && samples[1].priorHp > samples[1].reviveHp);
      for (const {healing,revived,hp,reviveHp,display,ghost,flashing} of samples) {
        assert.equal(healing,true);
        assert.equal(revived,true);
        assert.equal(hp,reviveHp);
        assert.equal(display,hp);
        assert.equal(ghost,hp);
        assert.equal(flashing,false);
      }
    } finally {
      await page.close();
    }
  });

  await check('v14 player tilt, enemy bob, flinch and death squash',async () => {
    const {page} = await pageFor('demo');
    try {
      const actual = await page.evaluate(() => {
        const H = Hoshikuzu, {DATA,gameplay:{world,renderWorld:view}} = H;
        const {player} = world, step = DATA.simulation.step;
        const enemy = H.addEnemy(world,'slime',player.x+110,player.y);
        const image = view.enemies[enemy.index];
        // Quality level 1 keeps the bob and tilt and removes hair sway from rotation.
        view.qualityLevel = 1;
        view.qualityLocked = true;
        const tick = () => {
          H.simulate(world,step,{x:1,y:0},world.enabled);
          view.render(world);
        };
        tick();
        const tilt = view.player.rotation;
        const bob = image.y-enemy.y;
        for (let i = 0; i < 5; i++) tick();
        const laterBob = image.y-enemy.y;
        const unhurtX = image.x;
        H.strike(world,enemy,1);
        view.render(world);
        const flinch = image.x-unhurtX;
        H.strike(world,enemy,enemy.hp);
        tick();
        const death = view.dissolves.find(sprite => sprite.visible);
        return {tilt,bob,laterBob,flinch,enemyAlive:enemy.active,
          squash:death ? death.scaleY/death.scaleX : null};
      });
      assert.notEqual(actual.tilt,0);
      assert.ok(actual.bob < 0 && actual.laterBob < 0 && Math.abs(actual.laterBob-actual.bob) > 0.01);
      assert.ok(actual.flinch > 0 && actual.flinch <= 3);
      assert.equal(actual.enemyAlive,false);
      assert.ok(actual.squash > 0 && actual.squash < 1);
    } finally {
      await page.close();
    }
  });

  await check('v14 evolution banner and synergy flash fire once',async () => {
    const {page} = await pageFor('demo');
    try {
      const result = await page.evaluate(() => {
        const {DATA,gameplay:{world,hud}} = Hoshikuzu, {demoPanel} = hud;
        world.enabled.set('senbei',{level:DATA.maxLevel,evolved:false,next:Infinity});
        for (let i = 0; i < DATA.synergies.drillFlame.level; i++) demoPanel.grant(world,'might');
        const [evolution,synergy] = hud.discoveries;
        const sample = () => [evolution,synergy].map(cue => ({
          visible:cue.text.visible,text:cue.text.text,at:cue.at,queued:cue.queue.length
        }));
        const now = performance.now();
        demoPanel.grant(world,'evolve-senbei');
        let flashes = 0;
        const {discoveryEdge} = hud, strokeRect = discoveryEdge.strokeRect;
        discoveryEdge.strokeRect = function(...args) {
          flashes++;
          return strokeRect.apply(this,args);
        };
        try {
          hud.sync(world,now,0);
        } finally {
          delete discoveryEdge.strokeRect;
        }
        const first = sample();
        const later = now+(DATA.show.evolutionBannerLife+DATA.show.synergyFlashLife)*1000;
        hud.sync(world,later,0);
        const expired = sample();
        // Reapply the same evolution in the same run.
        world.enabled.get('senbei').evolved = false;
        hud.sync(world,later+50,0);
        demoPanel.grant(world,'evolve-senbei');
        hud.sync(world,later+100,0);
        return {first,expired,repeated:sample(),flashes,events:world.synergyEvents};
      });
      assert.deepEqual(result.first.map(({visible,text,queued}) => [visible,text,queued]),[
        [true,context.Hoshikuzu.DATA.evolutions.senbei.name+' 進化！',0],
        [true,context.Hoshikuzu.DATA.synergies.drillFlame.name,0]
      ]);
      assert.equal(result.flashes,2);
      assert.deepEqual(result.events,['drillFlame']);
      assert.deepEqual(result.expired,result.first.map(cue => ({...cue,visible:false})));
      assert.deepEqual(result.repeated,result.expired);
    } finally {
      await page.close();
    }
  });

  await check('v14 build aura and icons render between decals and weapons',async () => {
    const {page} = await pageFor('demo');
    try {
      const depths = await page.evaluate(() => {
        const {floorMarks,aura,buildIcons,g,warnings} = Hoshikuzu.gameplay.renderWorld;
        return [floorMarks.depth,aura.depth,buildIcons[0].parentContainer.depth,g.depth,warnings.depth];
      });
      const [decals,aura,icons,weapons,warnings] = depths;
      assert.ok(decals < aura && aura < icons && icons < weapons && weapons < warnings);
      assert.equal(warnings,16);
      assert.ok(await page.evaluate(() => {
        const v = Hoshikuzu.gameplay.renderWorld;
        return [v.bombFlash,v.screenLight,v.snowVignette,v.particles].filter(Boolean).every(fx=>fx.depth<v.warnings.depth);
      }));
    } finally {
      await page.close();
    }
  });

  await check('v14 build orbit and field rings pause at quality 3 and reduced motion',async () => {
    const {page} = await pageFor('demo');
    try {
      const samples = await page.evaluate(() => {
        const {gameplay} = Hoshikuzu;
        return ['quality','reduced'].map(mode => {
          gameplay.begin('normal',true);
          const {world,renderWorld:view} = gameplay;
          const sample = () => {
            view.drawBuildAura(world);
            const {x,y,visible} = view.buildIcons[0];
            return {x,y,visible};
          };
          view.qualityLevel = 2;
          const active = sample();
          view.qualityLevel = mode === 'quality' ? 3 : 2;
          world.visual.reduced = mode === 'reduced';
          world.time += 1;
          const frozen = sample();
          world.enabled.get('senbei').evolved = true;
          world.synergyEvents.push('drillFlame');
          view.buildEffects(world);
          const suppressed = view.buildFlashes.length;
          world.time += 1;
          const later = sample();
          view.qualityLevel = 2;
          world.visual.reduced = false;
          world.time += 1;
          const resumed = sample();
          view.buildEffects(world);
          const replayed = view.buildFlashes.length;
          world.time += 1;
          return {active,frozen,later,resumed,moving:sample(),suppressed,replayed};
        });
      });
      for (const {active,frozen,later,resumed,moving,suppressed,replayed} of samples) {
        assert.equal(frozen.visible,true);
        assert.deepEqual(frozen,active);
        assert.deepEqual(later,frozen);
        assert.deepEqual(resumed,frozen);
        assert.notDeepEqual(moving,resumed);
        assert.equal(suppressed,0);
        assert.equal(replayed,0);
      }
    } finally {
      await page.close();
    }
  });

  await check('v14 demo presets, orbit icons, gold frames and build-panel level pips',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await tap(page,'tab-build');
      await waitForDemoTab(page,'build',['demo-build-early','demo-build-full']);
      for (const [preset,count] of [['early',2],['full',8],['early',2]]) {
        await tap(page,'demo-build-'+preset,true);
        await wait(page,count => Hoshikuzu.gameplay.world.enabled.size === count,count);
        const actual = await page.evaluate(() => {
          const {world,hud,renderWorld:view} = Hoshikuzu.gameplay;
          const {aura} = view, frames = [], dots = [];
          const {lineStyle,strokeRoundedRect,fillCircle} = aura;
          let stroke;
          aura.lineStyle = function(width,color,...args) {
            stroke = {width,color};
            return lineStyle.call(this,width,color,...args);
          };
          aura.strokeRoundedRect = function(x,y,w,h,...args) {
            frames.push({x:x+w/2,y:y+h/2,...stroke});
            return strokeRoundedRect.call(this,x,y,w,h,...args);
          };
          aura.fillCircle = function(x,y,radius,...args) {
            dots.push({x,y,radius});
            return fillCircle.call(this,x,y,radius,...args);
          };
          try {
            view.drawBuildAura(world);
          } finally {
            delete aura.lineStyle;
            delete aura.strokeRoundedRect;
            delete aura.fillCircle;
          }
          const icons = view.buildIcons.filter(icon => icon.visible).map(icon => ({
            id:icon.texture.key.slice('icon-'.length),
            frame:frames.find(frame => Math.hypot(frame.x-icon.x,frame.y-icon.y) < 1e-6),
            pips:dots.filter(dot => dot.radius === 1.25 && Math.abs(dot.y-icon.y-14) < 1e-6 &&
              Math.abs(dot.x-icon.x) <= 8).length
          }));
          return {
            weapons:[...world.enabled.keys()],passives:[...world.passives.values()],icons,frameCount:frames.length,
            panel:hud.build.icons[0].map(({id,badge}) => [id,badge.text])
          };
        });
        const full = preset === 'full';
        const ids = full ? Object.keys(context.Hoshikuzu.DATA.weapons) : ['senbei','marimba'];
        assert.deepEqual(actual.weapons,ids);
        assert.deepEqual(actual.passives,full ? [5,5,5,5] : []);
        const orbitIds = ids.filter(id => id !== 'okaki');
        assert.deepEqual(actual.icons.map(({id}) => id),orbitIds);
        assert.equal(actual.frameCount,full ? orbitIds.length : 0);
        for (const {id,frame,pips} of actual.icons) {
          if (full) assert.deepEqual([frame?.width,frame?.color],[2,0xffd700]);
          else assert.equal(frame,undefined);
          const panelLevel = actual.panel.find(([weapon]) => weapon === id)?.[1];
          assert.equal(panelLevel,'Lv '+(full ? context.Hoshikuzu.DATA.maxLevel : ids.indexOf(id)+1));
          assert.equal(pips,Number(panelLevel.slice(3)));
        }
        await tap(page,'demo-toggle');
        await capture(page,'v14-build-'+preset+'-390x844');
        await tap(page,'demo-toggle');
      }
      assert.deepEqual(errors,[]);
      assert.equal(await banner(page),false);
    } finally {
      await page.close();
    }
  });

  await check('v9 save defaults, earn, purchase limits, corrupt backup and reset',async () => {
    const {page} = await pageFor();
    const result = await page.evaluate(() => {
      const save = HoshikuzuSave, {meta,save:{key,version}} = Hoshikuzu.DATA;
      localStorage.removeItem(key);
      const first = structuredClone(save.load());
      const mods = save.mods();
      const insufficient = save.buy('speed');
      const {costs,max} = meta.nodes.speed;
      const dust = costs.reduce((sum,cost) => sum+cost,0)+costs[0];
      save.earn({dust,time:300,cleared:true});
      save.earn({dust:1,time:50,died:true});
      const earned = structuredClone(save.load());
      const purchases = Array.from({length:max},() => save.buy('speed'));
      const capped = save.buy('speed');
      const bought = structuredClone(save.load());
      const broken = '{"dust":';
      localStorage.setItem(key,broken);
      const recovered = structuredClone(save.load());
      const backup = Object.keys(localStorage).some(id =>
        id.startsWith(key+'-corrupt-') && localStorage.getItem(id) === broken);
      save.earn({dust,time:1});
      save.buy('speed');
      save.resetAll();
      const reset = save.load();
      for (const id of Object.keys(localStorage)) {
        if (id === key || id.startsWith(key+'-corrupt-')) localStorage.removeItem(id);
      }
      return {first,mods,version,insufficient,dust,earned,purchases,capped,bought,max,
        remaining:costs[0]+1,recovered,backup,reset};
    });
    assert.deepEqual(result.first,{
      version:result.version,dust:0,totalDust:0,
      nodes:Object.fromEntries(Object.keys(meta.nodes).map(id => [id,0])),
      stats:{runs:0,clears:0,deaths:0,bestTime:0},
      endless:{unlocked:false,records:[]},settings:{voice:true,vibrate:true}
    });
    assert.deepEqual(result.mods,{speedMul:1,magnetAdd:0,hpAdd:0,xpMul:1,
      armorMul:1,startLevel:0,revive:false,ultRateMul:1});
    assert.deepEqual(result.earned.stats,{runs:2,clears:1,deaths:1,bestTime:300});
    assert.equal(result.earned.endless.unlocked,true);
    assert.equal(result.earned.dust,result.dust+1);
    assert.equal(result.earned.totalDust,result.dust+1);
    assert.equal(result.insufficient,false);
    assert.ok(result.purchases.every(Boolean));
    assert.equal(result.capped,false);
    assert.equal(result.bought.nodes.speed,result.max);
    assert.equal(result.bought.dust,result.remaining);
    assert.equal(result.backup,true);
    assert.deepEqual(result.recovered,result.first);
    assert.deepEqual(result.reset,result.first);
    await page.close();
  });

  await check('v9 meta, workshop, draft pause, revive and one result per run',async () => {
    const {page,errors} = await pageFor('diagnostics');
    const initial = await page.evaluate(() => {
      const save = HoshikuzuSave, H = Hoshikuzu;
      save.resetAll();
      const {hp,maxHp,speed,magnet} = H.createGame(H.DATA.WORLD.width,H.DATA.WORLD.height,
        Math.random,{}, {mods:save.mods()}).player;
      for (const id of ['hp','speed','magnet','revive']) save.data.nodes[id] = 1;
      save.data.nodes.startLevel = H.DATA.meta.nodes.startLevel.max;
      save.save();
      return {hp,maxHp,speed,magnet};
    });
    const {hp,speed,magnet} = baseline.player;
    assert.deepEqual(initial,{hp,maxHp:hp,speed,magnet});
    await tap(page,'workshop',true);
    await capture(page,'workshop');
    await tap(page,'workshop-back',true);
    await tap(page,'start',true);
    await wait(page,() => __hoshikuzuDebug.button('choice-0'));
    const upgraded = await page.evaluate(() => {
      const {hp,maxHp,speed,magnet} = Hoshikuzu.gameplay.world.player;
      return {hp,maxHp,speed,magnet};
    });
    assert.deepEqual(upgraded,{hp:hp+meta.nodes.hp.per,maxHp:hp+meta.nodes.hp.per,
      speed:speed*(1+meta.nodes.speed.per),magnet:magnet+meta.nodes.magnet.per});
    for (let left = meta.nodes.startLevel.max; left > 0; left--) {
      await wait(page,left => Hoshikuzu.gameplay.world.draftPending === left &&
        __hoshikuzuDebug.button('choice-0'),left);
      await sleep(140);
      assert.equal((await state(page)).phase,'upgrade');
      assert.equal((await state(page)).time,0);
      await tap(page,'choice-0',true);
    }
    await wait(page,() => __hoshikuzuDebug.state.phase === 'playing' && __hoshikuzuDebug.state.time > 0);
    const {revived,maxHp} = await page.evaluate(() => {
      const H = Hoshikuzu, {world} = H.gameplay;
      const defeat = () => H.hurtPlayer(world,world.player.maxHp*2);
      const maxHp = world.player.maxHp;
      defeat();
      const revived = {used:world.reviveUsed,phase:world.phase,hp:world.player.hp};
      world.player.invulnerableUntil = world.time;
      world.dustCollected = 8;
      defeat();
      H.gameplay.finishRun(world);
      H.gameplay.finishRun(world);
      return {revived,maxHp};
    });
    assert.deepEqual(revived,{used:true,phase:'playing',hp:maxHp*meta.nodes.revive.per});
    await wait(page,() => __hoshikuzuDebug.state.phase === 'defeat');
    assert.deepEqual(await page.evaluate(() => {
      const {dust,stats} = HoshikuzuSave.load();
      return [dust,stats.runs,stats.deaths];
    }),[8,1,1]);
    assert.deepEqual(errors,[]);
    await page.evaluate(() => HoshikuzuSave.resetAll());
    await page.close();
  });

  await check('v9 demo ultimate, cut-in, voice controls, meta and endless boss cycles',async () => {
    const {page,errors} = await pageFor('demo&diagnostics');
    await tap(page,'tab-v9');
    await waitForDemoTab(page,'v9',['demo-dust','demo-meta-max','demo-meta-zero',
      'demo-ult-vacuum','demo-cutin','demo-ult-laser','demo-voice-ult','demo-voice-toggle','demo-endless']);
    await tap(page,'demo-dust');
    await tap(page,'demo-meta-max');
    const demoMeta = await page.evaluate(() => HoshikuzuSave.load());
    assert.ok(demoMeta.dust >= 10000);
    for (const [id,node] of Object.entries(meta.nodes)) assert.equal(demoMeta.nodes[id],node.max);
    await tap(page,'demo-meta-zero');
    assert.ok(await page.evaluate(() => Object.values(HoshikuzuSave.load().nodes).every(n => n === 0)));
    await page.evaluate(() => {
      const sound = Hoshikuzu.gameplay.sound, playVoice = sound.playVoice;
      window.lastVoice = null;
      sound.playVoice = name => {
        window.lastVoice = name;
        return playVoice(name);
      };
    });
    await tap(page,'demo-ult-vacuum');
    await wait(page,() => Hoshikuzu.gameplay.world.ult.lastFired?.weapon === 'vacuum' &&
      Hoshikuzu.gameplay.hud.cutin.visible && window.lastVoice === 'ult');
    await capture(page,'ultimate');
    assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.world.ult.charge),0);
    await tap(page,'demo-cutin');
    await tap(page,'demo-ult-laser');
    await wait(page,() => Hoshikuzu.gameplay.world.ult.lastFired?.weapon === 'laser');
    assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.hud.cutin.visible),false);
    await page.evaluate(() => { window.lastVoice = null; });
    await tap(page,'demo-voice-ult');
    await wait(page,() => window.lastVoice === 'ult');
    if (target.protocol !== 'file:') {
      await wait(page,() => Hoshikuzu.gameplay.sound.voiceState().loaded.ult);
      assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.sound.playVoice('ult')),true);
    }
    await tap(page,'mute');
    assert.deepEqual(await page.evaluate(async () => {
      const sound = Hoshikuzu.gameplay.sound;
      const played = await sound.playVoice('ult');
      const {muted,playing} = sound.voiceState();
      return [muted,playing,played];
    }),[true,false,false]);
    await tap(page,'mute');
    if (target.protocol !== 'file:') {
      assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.sound.playVoice('ult')),true);
    }
    await tap(page,'demo-voice-toggle');
    assert.deepEqual(await page.evaluate(async () => {
      const sound = Hoshikuzu.gameplay.sound;
      const played = await sound.playVoice('ult');
      const {enabled,muted,playing} = sound.voiceState();
      return [enabled,muted,playing,played];
    }),[false,false,false,false]);
    await tap(page,'demo-endless');
    await wait(page,() => __hoshikuzuDebug.state.mode === 'endless' &&
      __hoshikuzuDebug.state.phase === 'playing');
    const jump = seconds => page.evaluate(seconds => {
      const H = Hoshikuzu, {world} = H.gameplay;
      world.nextSpawn = Infinity;
      world.enabled.clear();
      world.bossSpawnedAt ??= 0;
      world.midbossSpawnedAt ??= 0;
      world.ticks = Math.round(seconds/H.DATA.simulation.step)-1;
    },seconds);
    await jump(baseline.difficulty.duration+1);
    await wait(page,() => __hoshikuzuDebug.state.time > Hoshikuzu.DATA.difficulty.duration);
    assert.equal((await state(page)).phase,'playing');
    assert.match(await page.evaluate(() => Hoshikuzu.gameplay.hud.clock.text),/^05:\d{2}$/);
    await jump(endless.bossFirst);
    await wait(page,() => __hoshikuzuDebug.state.hud.boss);
    assert.equal((await state(page)).boss.hp,baseline.enemies.boss.hp);
    await page.evaluate(() => {
      const H = Hoshikuzu, {world} = H.gameplay;
      H.strike(world,world.boss,world.boss.hp);
    });
    await jump(endless.bossFirst+endless.bossEvery);
    await wait(page,() => __hoshikuzuDebug.state.hud.boss &&
      Hoshikuzu.gameplay.world.endless.bossCycle === 2);
    assert.equal((await state(page)).boss.hp,baseline.enemies.boss.hp*endless.bossHpScale);
    await capture(page,'endless-cycle');
    assert.deepEqual(errors,[]);
    await page.evaluate(() => HoshikuzuSave.resetAll());
    await page.close();
  });

  await check('v11 diagnostic stats, upgrade card text and practice dummy damage agree',async () => {
    const {page,errors} = await pageFor('demo&diagnostics');
    try {
      const result = await page.evaluate(() => {
        const H = Hoshikuzu, {world} = H.gameplay, debug = __hoshikuzuDebug;
        Object.assign(world.mods,{mightMul:1.1,speedMul:1.12,armorMul:0.8,magnetAdd:25,
          hpAdd:12,xpMul:1.15,ultRateMul:1.12});
        world.enabled.clear();
        world.enabled.set('laser',{level:2,evolved:false});
        for (const id of ['might','speed','armor','magnet','hp','xp']) world.passives.set(id,2);
        for (const enemy of world.enemies.items) if (enemy.active) world.enemies.release(enemy);
        const target = H.addDummy(world,'golem',world.player.x+120,world.player.y);
        H.fire(world,'laser',2);
        world.choices = ['laser','might'];
        H.setPhase(world,'upgrade');
        return {stats:debug.effectiveStats(),laser:debug.describeOffer('laser'),
          might:debug.describeOffer('might'),damage:target.lastDamage};
      });
      const {laser} = baseline.weapons;
      const multiplier = 1.1*(1+2*passives.might.per);
      const power = level => Math.round(laser.damage*baseline.damageMultiplier**(level-1))*multiplier;
      const expected = {
        mightPct:multiplier*100,
        speedPx:baseline.player.speed*1.12*(1+2*passives.speed.per),
        speedPct:1.12*(1+2*passives.speed.per)*100,
        damageTakenPct:0.8*passives.armor.per**2*100,
        magnetPx:baseline.player.magnet+25+2*passives.magnet.per,
        maxHp:baseline.player.hp+12+2*passives.hp.per,
        xpPct:1.15*(1+2*passives.xp.per)*100,ultRatePct:112,resonancePct:0
      };
      for (const [key,value] of Object.entries(expected)) {
        assert.ok(Math.abs(result.stats[key]-value) < 1e-8,key);
      }
      assert.deepEqual(result.stats.weapons,[{id:'laser',level:2,evolved:false,
        damage:power(2),dps:power(2)*(1/laser.interval)}]);
      assert.ok(Math.abs(result.damage-power(2)) < 1e-8,'actual laser hit');
      const format = n => String(Number(n.toFixed(2)));
      const laserRows = [
        {label:'ダメージ',now:format(power(2)),next:format(power(3))},
        {label:'DPS 約',now:format(power(2)/laser.interval),next:format(power(3)/laser.interval)}
      ];
      const mightRows = [{label:'火力合計',now:format(multiplier*100)+'%',
        next:format(1.1*(1+3*passives.might.per)*100)+'%（+'+format(110*passives.might.per)+'%）'}];
      assert.deepEqual(result.laser.rows,laserRows);
      assert.deepEqual(result.might.rows,mightRows);
      await wait(page,() => __hoshikuzuDebug.button('choice-1'));
      const texts = await page.evaluate(() => ['choice-0','choice-1'].map(id =>
        Hoshikuzu.gameplay.hud.buttons.get(id).group.list.map(child => child.text).filter(Boolean)));
      for (const [index,rows] of [laserRows,mightRows].entries()) {
        assert.ok(texts[index].includes(rows.map(({label,now,next}) => `${label} ${now} → ${next}`).join('\n')));
      }
      assert.deepEqual(errors,[]);
      await capture(page,'v11-upgrade-numbers');
    } finally {
      await page.close();
    }
  });

  await check('v11 obstacle collision, enemy detour and three-gem crate drop in Chromium',async () => {
    const {page} = await pageFor('diagnostics');
    try {
      assert.deepEqual(await page.evaluate(fieldPhysics),expectedFieldPhysics);
    } finally {
      await page.close();
    }
  });

  await check('v11 demo touch drag from canvas center moves the player',async () => {
    const {page,errors} = await pageFor('demo');
    try {
      await wait(page,() => __hoshikuzuDebug.state.time > 0.1);
      const before = (await state(page)).player;
      const {x,y} = await page.$eval('canvas',canvas => {
        const rect = canvas.getBoundingClientRect();
        return {x:rect.left+rect.width/2,y:rect.top+rect.height/2};
      });
      await page.touchscreen.touchStart(x,y);
      try {
        await page.touchscreen.touchMove(x-90,y);
        await page.waitForFunction(startX => __hoshikuzuDebug.state.player.x <= startX-10,
          {timeout:2000},before.x);
      } finally {
        await page.touchscreen.touchEnd();
      }
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v11 minimap hides a destroyed crate',async () => {
    const {page,errors} = await pageFor('demo&diagnostics');
    try {
      await wait(page,() => __hoshikuzuDebug.state.hud.minimap);
      assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.hud.mapCrates.get('crateE1').visible),true);
      await page.evaluate(() => {
        const H = Hoshikuzu, {world} = H.gameplay;
        const crate = world.field.obstacles.find(item => item.id === 'crateE1');
        Object.assign(world.player,{x:crate.x-70,y:crate.y,angle:0});
        H.fire(world,'laser',1);
        H.fire(world,'laser',1);
        if (crate.alive) throw new Error('Laser did not break the crate');
      });
      await wait(page,() => !Hoshikuzu.gameplay.hud.mapCrates.get('crateE1').visible);
      assert.equal(await page.evaluate(() => Hoshikuzu.gameplay.hud.mapCrates.get('crateE2').visible),true);
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v11 build details pause and resume simulation',async () => {
    const {page,errors} = await pageFor('diagnostics');
    try {
      await tap(page,'start');
      await wait(page,() => __hoshikuzuDebug.state.time > 0.1);
      await tap(page,'build-details',true);
      await wait(page,() => Hoshikuzu.gameplay.buildDetails && __hoshikuzuDebug.button('build-close'));
      const {time} = await state(page);
      await sleep(350);
      assert.equal((await state(page)).time,time);
      await tap(page,'build-close',true);
      await wait(page,t => !Hoshikuzu.gameplay.buildDetails && __hoshikuzuDebug.state.time > t+0.1,time);
      assert.deepEqual(errors,[]);
    } finally {
      await page.close();
    }
  });

  await check('v11 demo minimap and field buttons show obstacles, kiln eruption and configured gems per vent',async () => {
    const {page,errors} = await pageFor('demo&diagnostics');
    try {
      await wait(page,() => __hoshikuzuDebug.state.hud.minimap);
      const blocks = await page.evaluate(() => {
        const {mapField} = Hoshikuzu.gameplay.hud;
        return mapField.visible ? mapField.list.map(({visible,x,y,width,height,fillColor}) =>
          ({visible,x,y,width,height,fillColor})) : [];
      });
      const scale = 148/WORLD.width;
      assert.deepEqual(blocks,field.obstacles.filter(item => !item.decorative).map(({x,y,w,h,type}) =>
        ({visible:true,x:x*scale,y:y*scale,width:w*scale,height:h*scale,fillColor:type === 'crate' ? 0x9b6b49 : 0x503528})));

      await tap(page,'tab-field');
      await waitForDemoTab(page,'field',['demo-kilns','demo-vents','demo-overview']);
      await tap(page,'demo-overview');
      await wait(page,() => Hoshikuzu.gameplay.renderWorld.overview && !__hoshikuzuDebug.state.hud.minimap);
      await capture(page,'v11-field-overview');
      await tap(page,'demo-overview');
      await wait(page,() => !Hoshikuzu.gameplay.renderWorld.overview && __hoshikuzuDebug.state.hud.minimap);
      await waitForDemoTab(page,'field',['demo-kilns','demo-vents']);

      const before = await page.evaluate(() => {
        const H = Hoshikuzu, {world} = H.gameplay;
        const {sound} = H.gameplay;
        const play = sound.play.bind(sound);
        let warnings = 0;
        sound.play = events => {
          if (events.has('warn')) warnings++;
          play(events);
        };
        window.fieldWarnings = () => warnings;
        world.enabled.clear();
        for (const enemy of world.enemies.items) if (enemy.active) world.enemies.release(enemy);
        const {x,y} = world.field.obstacles.find(item => item.id === 'kiln1');
        const target = H.addDummy(world,'golem',x-130,y);
        return {order:target.order,dust:world.dust.used};
      });
      await tap(page,'demo-kilns');
      await wait(page,() => __hoshikuzuDebug.field.kilns.kiln1.phase === 'telegraph' && window.fieldWarnings() === 1);
      const warning = await page.evaluate(order => ({
        timer:__hoshikuzuDebug.field.kilns.kiln1.timer,
        damage:Hoshikuzu.gameplay.world.enemies.items.find(enemy => enemy.order === order).damage
      }),before.order);
      assert.ok(warning.timer > 0 && warning.timer <= field.kilnGimmick.telegraph);
      assert.equal(warning.damage,0);
      // A kiln's erupt phase lasts only one fixed step. Damage to the dummy persists across frames.
      await wait(page,order => Hoshikuzu.gameplay.world.enemies.items.some(enemy =>
        enemy.active && enemy.order === order && enemy.damage >= Hoshikuzu.DATA.field.kilnGimmick.enemyBaseDamage),before.order);

      await tap(page,'demo-vents');
      await wait(page,() => window.fieldWarnings() === 2 &&
        Object.values(__hoshikuzuDebug.field.vents).every(vent => vent.phase === 'telegraph'));
      const ventWarning = await page.evaluate(() => __hoshikuzuDebug.field.vents.vent1);
      assert.ok(ventWarning.timer > 0 && ventWarning.timer <= field.ventGimmick.telegraph);
      await wait(page,() => __hoshikuzuDebug.field.vents.vent1.phase === 'erupt');
      await wait(page,() => Object.values(__hoshikuzuDebug.field.vents).every(vent => vent.phase === 'idle'));
      const vents = await page.evaluate(() => ({
        drops:Hoshikuzu.gameplay.world.dust.used,
        counts:Object.values(__hoshikuzuDebug.field.vents).map(vent => vent.spawned)
      }));
      assert.deepEqual(vents.counts,field.vents.map(() => field.ventGimmick.gemCount));
      assert.equal(vents.drops-before.dust,field.vents.length*field.ventGimmick.gemCount);
      assert.deepEqual(errors,[]);
      assert.equal(await banner(page),false);
    } finally {
      await page.close();
    }
  });

  await check('v11 startup banner ignores opaque preboot errors and reports missing Phaser',async () => {
    for (const missingPhaser of [false,true]) {
      const page = await browser.newPage();
      try {
        const dataUrl = new URL('js/data.js',target).href;
        const phaserUrl = new URL('lib/phaser.min.js',target).href;
        await page.setRequestInterception(true);
        page.on('request',request => {
          if (missingPhaser && request.url() === phaserUrl) return request.abort('failed');
          if (!missingPhaser && request.url() === dataUrl) {
            // data.js runs after the inline boot listener and before diagnostics drains the queue.
            return request.respond({contentType:'application/javascript',body:
              "window.dispatchEvent(new ErrorEvent('error',{message:'Script error.'}));\n"+load('js/data.js')});
          }
          return request.continue();
        });
        await page.goto(target.href,{waitUntil:'load'});
        if (missingPhaser) {
          assert.equal(await banner(page),true);
          assert.match(await page.$eval('#error',el => el.textContent),/lib\/phaser\.min\.js/);
        } else {
          await wait(page,() => __hoshikuzuDebug.state?.phase === 'title');
          const entries = await page.evaluate(() => __hoshikuzuDebug.entries);
          assert.ok(entries.some(entry => entry.type === 'preboot' && entry.message === 'Script error.'));
          assert.equal(await banner(page),false);
        }
      } finally {
        await page.close();
      }
    }
  });

  await check('v16 stage selection, dash, phase events, evolution and exclusion',async () => {
    for (const stage of [0,1,2]) {
      const {page,errors,external} = await pageFor('diagnostics');
      try {
        await wait(page,() => __hoshikuzuDebug.button('start'));
        if (!stage) await capture(page,'v16-title');
        for (let i=0;i<stage;i++) await tap(page,'stage',true);
        await tap(page,'start',true);
        await wait(page,() => Hoshikuzu.gameplay.world.time>0.5);
        assert.equal(await page.evaluate(()=>Hoshikuzu.gameplay.world.stage),stage);
        await capture(page,'v16-stage-'+stage);
        await page.keyboard.press('Space');
        await wait(page,()=>Hoshikuzu.gameplay.world.dash.ready>0);
        if (stage!==1) continue;
        for (const t of [90,180,220,240]) {
          await page.evaluate(t=>{
            const {world:w}=Hoshikuzu.gameplay;
            w.ticks = Math.round(t/Hoshikuzu.DATA.simulation.step)-1;
            w.player.invulnerableUntil = 301;
          },t);
          await wait(page,t=>Hoshikuzu.gameplay.world.time>=t+0.4,t);
          await capture(page,'v16-t'+t);
        }
        await page.evaluate(()=>{
          const H=Hoshikuzu, w=H.gameplay.world;
          w.enabled.get('senbei').level=H.DATA.maxLevel;
          w.passives.set('might',5);
          w.xp=H.xpNeeded(w.level);
          H.checkLevel(w);
        });
        await wait(page,()=>__hoshikuzuDebug.button('choice-0-b'));
        await capture(page,'v16-branches');
        await tap(page,'exclude',true);
        await page.keyboard.press('Enter');
        assert.equal((await state(page)).phase,'upgrade');
        await tap(page,'exclude',true);
        await tap(page,'choice-0-b',true);
        await wait(page,()=>Hoshikuzu.gameplay.world.enabled.get('senbei').branch==='B');
        await page.evaluate(()=>Hoshikuzu.gameplay.world.ticks=17999);
        await wait(page,()=>__hoshikuzuDebug.button('retry'));
        await sleep(1100);
        await capture(page,'v16-result');
      } finally {
        await page.evaluate(()=>HoshikuzuSave.resetAll());
        await page.close();
        assert.deepEqual(errors,[]);
        assert.deepEqual(external,[]);
      }
    }
  });

  await check('v16 legacy confirmation blocks keyboard start and saves',async () => {
    const {page} = await pageFor('diagnostics');
    try {
      await page.evaluate(()=>localStorage.setItem(Hoshikuzu.DATA.save.key,JSON.stringify({version:1,dust:73})));
      await page.reload();
      await wait(page,()=>window.__hoshikuzuDebug?.button('confirm-reset'));
      await page.keyboard.press('Enter');
      assert.equal((await state(page)).phase,'title');
      assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem(Hoshikuzu.DATA.save.key)).dust),73);
      await tap(page,'confirm-reset',true);
      await wait(page,()=>__hoshikuzuDebug.button('start'));
      assert.equal(await page.evaluate(()=>HoshikuzuSave.data.dust),0);
    } finally { await page.close(); }
  });
  for (const stage of [0,1,2]) for (let seed=20261205;seed<=20261207;seed++)
  await check(`?selftest stage ${stage} seed ${seed} finishes and reports 112/112 PASS`,async () => {
    const {page,errors} = await pageFor(`selftest&stage=${stage}&seed=${seed}`);
    await page.waitForFunction(() => __hoshikuzuDebug.state.report?.includes('完走'),{timeout:90000});
    const s = await state(page);
    assert.equal(s.phase,'clear',s.report);
    assert.equal(s.time,300);
    assert.deepEqual(s.events,{rush:90,elite:180,boss:240});
    assert.equal(s.selftest.length,112);
    assert.deepEqual(s.selftest.filter(result => !result.passed),[]);
    assert.match(s.report,/112\/112 PASS/);
    assert.deepEqual(errors,[]);
    assert.equal(await banner(page),false);
    await capture(page,`selftest-${stage}-${seed}-390x844`);
    await page.close();
  });
} finally {
  await browser.close();
}
console.log(`${passed}/${passed+failed} regression checks passed`);
if (failed) process.exitCode = 1;
