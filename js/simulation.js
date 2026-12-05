"use strict";

{
const {DATA} = Hoshikuzu;
class Pool {
  constructor(capacity, makeItem = () => ({})) {
    this.items = Array.from({length:capacity}, () => Object.assign(makeItem(), {active:false}));
    this.used = 0;
  }
  take() {
    for (const item of this.items) {
      if (item.active) continue;
      item.active = true;
      this.used++;
      return item;
    }
    return null;
  }
  release(item) {
    if (!item.active) return;
    item.active = false;
    this.used--;
  }
  clear() {
    for (const item of this.items) this.release(item);
  }
}

const presentation = DATA.presentation;
const effectPools = ["dissolves","trails","notes"];
const weaponIds = Object.keys(DATA.weapons);
const enemySpriteNames = {slime:"enemy-slime",golem:"enemy-golem",rice:"enemy-rice",crow:"enemy-crow",boss:"enemy-boss",
  midboss:"enemy-midboss",split:"enemy-slime",mini:"enemy-slime"};
const dummyOptions = {dummy:true}, eliteOptions = {elite:true};
const enemyIds = ["slime","golem","rice"];
const tau = 2 * Math.PI;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const damageAt = (weapon, level) => Math.round(weapon.damage * DATA.damageMultiplier ** (level - 1));

function interpolate(points, time) {
  if (time <= points[0][0]) return points[0][1];
  for (let i = 1; i < points.length; i++) {
    const [end,value] = points[i];
    if (time > end) continue;
    const [start,previous] = points[i-1];
    if (time === end) return value;
    return previous+(value-previous)*(time-start)/(end-start);
  }
  return points[points.length-1][1];
}

function spawnIntervalAt(time) {
  return Math.max(DATA.difficulty.spawnMin,interpolate(DATA.difficulty.spawnPoints,time));
}

function hpScaleAt(time) {
  return interpolate(DATA.difficulty.hpPoints,time);
}

const endlessExponent = time => (time-DATA.difficulty.duration)/DATA.endless.per;

function endlessSpawnIntervalAt(time) {
  if (time <= DATA.difficulty.duration) return spawnIntervalAt(time);
  return Math.max(DATA.endless.spawnFloor,
    spawnIntervalAt(DATA.difficulty.duration)*DATA.endless.spawnDecay**endlessExponent(time));
}

function endlessHpScaleAt(time) {
  if (time <= DATA.difficulty.duration) return hpScaleAt(time);
  return hpScaleAt(DATA.difficulty.duration)*DATA.endless.hpGrowth**endlessExponent(time);
}

const isBoss = type => type === "boss" || type === "midboss";

const bossGrade = enemy => isBoss(enemy.type) || enemy.elite;
const dustValue = enemy => enemy.elite ? DATA.events.elite.dust : DATA.enemies[enemy.type].dust;

const passiveIds = Object.keys(DATA.passives).filter(id => DATA.passives[id].max);
const kiwamiIds = Object.keys(DATA.kiwami);
const passiveBonus = (world,id) => DATA.passives[id].per*(world.passives.get(id) ?? 0);
const kiwamiAmount = (world,id) => DATA.kiwami[id].per*(world.kiwami.get(id) ?? 0);
const kiwamiMultiplier = (world,id) => DATA.kiwami[id].per**(world.kiwami.get(id) ?? 0);

function recalculatePlayer(world) {
  const {player,mods} = world;
  player.speed = DATA.player.speed*mods.speedMul*(1+passiveBonus(world,"speed"))*kiwamiMultiplier(world,"speed");
  player.magnet = DATA.player.magnet+mods.magnetAdd+passiveBonus(world,"magnet")+kiwamiAmount(world,"magnet");
  const maxHp = DATA.player.hp+mods.hpAdd+passiveBonus(world,"hp")+kiwamiAmount(world,"hp");
  player.hp += maxHp-player.maxHp;
  player.maxHp = maxHp;
}

function damageMultiplier(world) {
  return (world.mods.mightMul ?? 1)*(1+passiveBonus(world,"might"))*kiwamiMultiplier(world,"might")*
    (1+DATA.endlessGrowth.mightPerStep*world.resonanceSteps);
}

function createWorld(width, height, random = Math.random, options = {}) {
  if (width && typeof width === "object") {
    options = width;
    ({width,height} = DATA.WORLD);
  }
  const mode = options.mode ?? "normal";
  const mods = {speedMul:1,magnetAdd:0,hpAdd:0,xpMul:1,armorMul:1,startLevel:0,revive:false,ultRateMul:1,
    ...options.mods};
  const hp = DATA.player.hp+mods.hpAdd;
  return {
    mode, mods, xpCarry:0, dustCollected:0, reviveUsed:false, reviveAt:null,
    passives:new Map(), kiwami:new Map(), kiwamiCursor:0, resonanceSteps:0,
    synergies:new Set(), synergyEvents:[], fxEvents:[], guardReadyAt:0, guardFlashAt:-Infinity,
    okaki:{satellites:[],damage:0,evolution:null},
    ult:{charge:0,max:DATA.ultimates.gauge.max,firedCount:0,lastFired:null,active:null,
      robin:0,capUsed:0,pendingNotes:0,noteTimer:0,starfalls:[],casts:[]},
    endless:{bossCycle:0,midbossCycle:0}, endlessPassed300:false, draftPending:0,
    width, height, random, time:0, hits:0, damage:0, moving:false, commands:[], enemyOrder:0,
    player:{x:width/2, y:height/2, angle:0, hp, maxHp:hp, speed:DATA.player.speed*mods.speedMul, magnet:DATA.player.magnet+mods.magnetAdd, hurtAt:-Infinity, invulnerableUntil:0},
    visual:{
      combo:0, lastKill:-Infinity, comboPop:0, showCombo:true, slowEnabled:true, reduced:false,
      bombLife:0, bombX:0, bombY:0, slowRemaining:0, attackAt:-Infinity, tilt:0, trailAt:0, laserCharge:0,
      levelFlash:0, happy:0, damage:0, hpFlash:0, displayHp:hp, displayXp:0,
      bossHistory:new Float64Array(Math.round(presentation.bossGhostDelay/DATA.simulation.step)+1),
      bossHistoryIndex:0, bossGhost:DATA.enemies.boss.hp,
      dissolves:new Pool(DATA.limits.enemies), trails:new Pool(presentation.trailCapacity),
      notes:new Pool(presentation.noteCapacity), levelStars:new Pool(presentation.levelStars)
    },
    boss:null, bossSpawnedAt:null, bossDefeated:false, eliteSpawnedAt:null,
    midboss:null, midbossSpawnedAt:null, midbossDefeated:false,
    linesWarnAt:null, linesStartedAt:null, linesSide:null, linesNextWave:Infinity, linesWavesLeft:0,
    ringWarnAt:null, ringStartedAt:null,
    enemyShots:new Pool(DATA.limits.enemyShots), bombs:new Pool(DATA.items.bomb.capacity),
    rushStartedAt:null, rushNext:Infinity, rushEnd:0, dustOrder:0, xp:0,
    lineCounts:{}, line:"", rushLine:"", healEffect:0,
    crowWarnings:new Pool(DATA.limits.enemies),
    bursts:new Pool(DATA.v4.burstCapacity),
    levelup:{life:0,x:0,y:0},
    secondWaves:new Pool(DATA.limits.shots),
    heals:new Pool(DATA.limits.enemies),
    enemies:new Pool(DATA.limits.enemies),
    shots:new Pool(DATA.limits.shots, () => ({
      hit:new Uint8Array(DATA.limits.enemies),
      ghosts:Array.from({length:presentation.senbeiGhosts},() => ({x:0,y:0,angle:0}))
    })),
    dust:new Pool(DATA.limits.dust),
    stars:new Pool(DATA.feel.stars.capacity),
    numbers:new Pool(DATA.feel.numbers.capacity),
    showNumbers:true, hitStopEnabled:true, hitStop:0, pausedTime:0,
    shake:0, shakeAmplitude:DATA.feel.shake.amplitude, fireFlash:0, soundEvents:new Set()
  };
}

function addEnemy(world, type, x, y, options) {
  const elite = options?.elite ?? false, dummy = options?.dummy ?? false;
  if (world.enemies.used+world.crowWarnings.used >= DATA.limits.enemies) return false;
  const enemy = world.enemies.take();
  if (!enemy) return false;
  const {radius,hp} = DATA.enemies[type];
  const index = world.enemies.items.indexOf(enemy);
  for (const shot of world.shots.items) shot.hit[index] = 0;
  const boss = DATA.enemies.boss;
  const stats = DATA.events.elite;
  const scaleAt = world.mode === "endless" ? endlessHpScaleAt : hpScaleAt;
  const maxHp = isBoss(type) ? hp*(options?.hpScale ?? 1) :
    hp*scaleAt(world.time)*(elite ? stats.hpMultiplier : 1);
  const angle = Math.atan2(world.player.y-y,world.player.x-x);
  enemy.type = type;
  enemy.index = index;
  enemy.order = ++world.enemyOrder;
  enemy.radius = radius*(elite ? stats.scale : 1);
  enemy.x = x;
  enemy.y = y;
  enemy.vx = enemy.vy = 0;
  enemy.hp = enemy.maxHp = maxHp;
  enemy.elite = elite;
  enemy.dummy = dummy;
  enemy.spriteName = enemySpriteNames[type];
  enemy.spawnedAt = world.time;
  enemy.moveX = enemy.moveY = 0;
  enemy.flightLeft = enemy.flightTop = 0;
  enemy.flightRight = world.width;
  enemy.flightBottom = world.height;
  enemy.headingX = Math.cos(angle);
  enemy.headingY = Math.sin(angle);
  enemy.damage = enemy.lastDamage = enemy.flash = enemy.orbReady = enemy.okakiReady = 0;
  enemy.hurtAt = -Infinity;
  enemy.nextDash = world.time+boss.dashEvery;
  enemy.nextSummon = world.time+boss.summonEvery;
  enemy.entryEnd = enemy.slowUntil = 0;
  enemy.entryLanded = false;
  enemy.burstWarnUntil = 0;
  enemy.burstAt = enemy.nextBurst = Infinity;
  enemy.dashStart = enemy.dashEnd = Infinity;
  enemy.dashAimed = false;
  return enemy;
}

function addDummy(world, type, x, y) {
  const {radius} = DATA.enemies[type];
  return addEnemy(world,type,clamp(x,radius,world.width-radius),clamp(y,radius,world.height-radius),dummyOptions);
}

function burst(world, enemy) {
  const {min,max,lifeMin,lifeMax} = DATA.feel.stars;
  const {capCombo,fastCombo,fastScale} = presentation.comboFx;
  const combo = world.visual.combo;
  const baseCount = min+Math.floor(Math.random()*(max-min+1));
  const count = Math.floor(baseCount*(1+Math.min(combo,capCombo)/capCombo));
  const speedScale = combo >= fastCombo ? fastScale : 1;
  for (let i = 0; i < count; i++) {
    const star = world.stars.take();
    if (!star) break;
    const angle = (i+Math.random())*tau/count;
    const speed = (30+Math.random()*85)*speedScale;
    const life = lifeMin+Math.random()*(lifeMax-lifeMin);
    star.x = enemy.x;
    star.y = enemy.y;
    star.vx = Math.cos(angle)*speed;
    star.vy = Math.sin(angle)*speed;
    star.life = star.maxLife = life;
    star.angle = angle;
  }
}

function bossEntering(world, enemy = world.boss) {
  return isBoss(enemy?.type) && world.time < enemy.entryEnd;
}

function enemyBobPhase(world, enemy) {
  const {minHz,maxHz} = DATA.animation;
  const speed = DATA.enemies[enemy.type].speed;
  const hz = minHz+(maxHz-minHz)*(speed-DATA.enemies.golem.speed)/
    (DATA.enemies.crow.speed-DATA.enemies.golem.speed);
  return world.time*hz*tau+enemy.index;
}

function enemyPose(world, enemy, phase = enemyBobPhase(world,enemy)) {
  return enemy.type === "slime" && (enemy.moveX || enemy.moveY) && Math.sin(phase) < 0
    ? "enemy-slime-pose2" : enemy.spriteName;
}

function knockEnemy(enemy, x, y, impulse, force = false) {
  const dx = enemy.x-x, dy = enemy.y-y;
  const distance = Math.hypot(dx,dy);
  if (enemy.type === "boss") impulse *= DATA.enemies.boss.knockbackScale;
  if (enemy.type === "crow" && !force) impulse = 0;
  enemy.vx = distance ? dx/distance*impulse : impulse;
  enemy.vy = distance ? dy/distance*impulse : 0;
}

function strike(world, enemy, damage, x = world.player.x, y = world.player.y,
    impulse = DATA.feel.knockback, nonlethal = false, forceKnockback = false, cast) {
  if (!enemy.active || bossEntering(world,enemy)) return;
  damage *= damageMultiplier(world);
  if (cast && bossGrade(enemy)) {
    damage = Math.min(damage,DATA.ultimates.gauge.bossDamageCap-cast.capUsed);
    if (damage <= 0) return;
    cast.capUsed += damage;
    if (cast.serial === world.ult.firedCount) world.ult.capUsed = cast.capUsed;
  }
  if (nonlethal) damage = Math.min(damage,Math.max(0,enemy.hp-1));
  knockEnemy(enemy,x,y,impulse,forceKnockback);
  enemy.damage += damage;
  enemy.lastDamage = damage;
  enemy.flash = DATA.feel.hitFlash;
  enemy.hurtAt = world.time;
  world.hits++;
  world.damage += damage;
  if (world.showNumbers) {
    const number = world.numbers.take();
    if (number) {
      number.x = enemy.x;
      number.y = enemy.y-enemy.radius;
      number.damage = damage;
      number.enemyId = enemy.order;
      number.hitAt = world.time;
      number.life = DATA.feel.numbers.life;
    }
  }
  enemy.hp -= damage;
  if (enemy.hp > 0) {
    world.soundEvents.add("hit");
    return;
  }
  world.soundEvents.add("kill");
  const visual = world.visual;
  visual.combo = world.time-visual.lastKill <= presentation.comboWindow ? visual.combo+1 : 1;
  visual.lastKill = world.time;
  if (visual.combo%presentation.comboMilestone === 0) visual.comboPop = presentation.popLife;
  if (!enemy.dummy && (enemy.elite || enemy.type === "boss") && visual.slowEnabled) {
    visual.slowRemaining = presentation.slowLife;
  }
  const dissolve = visual.dissolves.take();
  if (dissolve) {
    dissolve.x = enemy.x;
    dissolve.y = enemy.y;
    dissolve.type = enemy.type;
    dissolve.spriteName = enemyPose(world,enemy);
    dissolve.elite = enemy.elite;
    dissolve.life = presentation.dissolveLife;
  }
  if (!enemy.dummy) {
    const fountain = DATA.fountains[enemy.elite ? "elite" : enemy.type];
    if (world.game) {
      world.kills++;
      for (const state of world.enabled.values()) {
        if (!state.evolved) continue;
        const {chargePerDust} = DATA.ultimates.gauge;
        const {ult} = world;
        const earnedDust = fountain?.total ?? dustValue(enemy);
        const charge = earnedDust*chargePerDust*world.mods.ultRateMul*kiwamiMultiplier(world,"ult");
        ult.charge = Math.min(ult.max,ult.charge+charge);
        break;
      }
    }
    if (fountain) dropFountain(world,enemy,fountain);
    else if (dustValue(enemy)) dropDust(world,enemy);
    if (enemy.type === "boss") {
      world.boss = null;
      world.bossDefeated = true;
      const x = clamp(enemy.x,0,world.width), y = clamp(enemy.y,0,world.height);
      if (!addBomb(world,x,y)) addHeal(world,x,y);
    } else if (enemy.type === "midboss") {
      world.midboss = null;
      world.midbossDefeated = true;
    }
  } else {
    // Preview lethal-hit feedback while keeping the practice dummy in place.
    enemy.hp = DATA.enemies[enemy.type].hp;
  }
  burst(world,enemy);
  const effect = world.bursts.take();
  if (effect) {
    effect.x = enemy.x;
    effect.y = enemy.y;
    effect.serial = (effect.serial ?? 0)+1;
    effect.size = Math.max(46,enemy.radius*3);
    effect.life = DATA.v4.burstLife;
  }
  if (world.hitStopEnabled) {
    const {golemStop,killStop,maxStop} = DATA.feel;
    world.hitStop = Math.min(maxStop,world.hitStop+((enemy.type === "golem" || enemy.type === "boss") ? golemStop : killStop));
  }
  if (enemy.dummy) return;
  if (enemy.type === "split") splitEnemy(world,enemy);
  world.enemies.release(enemy);
  return true;
}

function splitEnemy(world, enemy) {
  const {x,y} = enemy, {player} = world;
  const angle = Math.atan2(player.y-y,player.x-x);
  const {miniOffset,miniCount} = DATA.enemies.split;
  for (let i = 0; i < miniCount && hasSpawnRoom(world); i++) {
    const offset = i ? -miniOffset : miniOffset;
    addEnemy(world,"mini",x-Math.sin(angle)*offset,y+Math.cos(angle)*offset);
  }
  world.soundEvents.add("split");
}

function updateEffects(world, dt) {
  const visual = world.visual;
  for (const key of effectPools) {
    const pool = visual[key];
    for (const effect of pool.items) {
      if (!effect.active) continue;
      effect.life -= dt;
      if (effect.life <= 0) pool.release(effect);
    }
  }
  for (const effect of world.bursts.items) {
    if (!effect.active) continue;
    effect.life -= dt;
    if (effect.life <= 1e-9) world.bursts.release(effect);
  }
  world.healEffect = Math.max(0,world.healEffect-dt);
  world.shake = Math.max(0,world.shake-dt);
  world.fireFlash = Math.max(0,world.fireFlash-dt);
  for (const star of world.stars.items) {
    if (!star.active) continue;
    star.life -= dt;
    if (star.life <= 0) world.stars.release(star);
    star.x += star.vx*dt;
    star.y += star.vy*dt;
    star.angle += dt*7;
  }
  for (const number of world.numbers.items) {
    if (!number.active) continue;
    number.life -= dt;
    if (number.life <= 0) world.numbers.release(number);
    number.y -= DATA.feel.numbers.speed*dt;
  }
}

// Consume pause time before taking another fixed step, including within a frame
// with several steps queued. Rendering continues with the last simulation state.
function consumeHitStop(world, budget) {
  const paused = Math.min(world.hitStop,budget);
  world.hitStop -= paused;
  world.pausedTime += paused;
  return budget-paused;
}

// Consume real-time input up to the next fixed step so a kill can slow the
// remainder of the current frame, including in accelerated selftest mode.
function advanceWorld(world, elapsed, accumulator, move, enabled, accelerated = false) {
  const {step,maxFrame} = DATA.simulation;
  const frameRate = accelerated ? DATA.selftest.timeScale : 1;
  let remaining = Math.min(elapsed,maxFrame);
  if (accelerated) remaining = Math.min(remaining,DATA.selftest.maxStepsPerFrame*step/frameRate);
  const visual = world.visual;
  // Age the effect through discarded time before simulating the retained part of the frame.
  visual.slowRemaining = Math.max(0,visual.slowRemaining-(elapsed-remaining));
  while (remaining > 1e-9 && (!world.game || world.phase === "playing")) {
    const slow = visual.slowEnabled && visual.slowRemaining > 1e-9;
    const rate = frameRate*(slow ? presentation.slowRate : 1);
    const slice = slow ? Math.min(remaining,visual.slowRemaining) : remaining;
    if (world.hitStop > 0) {
      const paused = Math.min(slice,world.hitStop/frameRate);
      consumeHitStop(world,paused*frameRate);
      remaining -= paused;
      if (slow) visual.slowRemaining -= paused;
      continue;
    }
    const used = Math.min(slice,Math.max(0,step-accumulator)/rate);
    remaining -= used;
    if (slow) visual.slowRemaining -= used;
    accumulator += used*rate;
    if (accumulator+1e-9 < step) continue;
    accumulator = 0;
    simulate(world,step,move(world),enabled);
    while (accelerated && world.phase === "upgrade") {
      chooseUpgrade(world,autopilotUpgrade(world));
    }
  }
  return !world.game || world.phase === "playing" ? accumulator : 0;
}

function updateVisualFrame(world, elapsed) {
  const visual = world.visual;
  visual.bombLife = Math.max(0,visual.bombLife-elapsed);
  visual.comboPop = Math.max(0,visual.comboPop-elapsed);
  visual.levelFlash = Math.max(0,visual.levelFlash-elapsed);
  visual.happy = Math.max(0,visual.happy-elapsed);
  visual.damage = Math.max(0,visual.damage-elapsed);
  visual.hpFlash = Math.max(0,visual.hpFlash-elapsed);
  world.levelup.life = Math.max(0,world.levelup.life-elapsed);
  for (const particle of visual.levelStars.items) {
    if (!particle.active) continue;
    particle.life -= elapsed;
    if (particle.life <= 0) visual.levelStars.release(particle);
  }
}

function nearestEnemy(world, x = world.player.x, y = world.player.y, exclude) {
  let target;
  let shortest = Infinity;
  for (const enemy of world.enemies.items) {
    if (!enemy.active || enemy === exclude || bossEntering(world,enemy)) continue;
    const dx = enemy.x-x, dy = enemy.y-y;
    const distance = dx*dx + dy*dy;
    if (distance < shortest) {
      shortest = distance;
      target = enemy;
    }
  }
  return target;
}

function aim(world, target = nearestEnemy(world)) {
  const player = world.player;
  if (!target || (target.x === player.x && target.y === player.y)) return player.angle;
  return Math.atan2(target.y-player.y,target.x-player.x);
}

function newShot(world, kind, angle, damage, life, evolution) {
  const shot = world.shots.take();
  if (!shot) return null;
  shot.hit.fill(0);
  shot.kind = kind;
  shot.angle = angle;
  shot.damage = damage;
  shot.life = life;
  shot.age = 0;
  shot.x = world.player.x;
  shot.y = world.player.y;
  shot.evolution = evolution;
  shot.offset = 0;
  shot.ultCast = null;
  shot.target = null;
  shot.homing = false;
  shot.tripsLeft = 0;
  shot.ghostCount = 0;
  return shot;
}

function launchMissile(world, damage, evolution, cast, split) {
  const weapon = DATA.weapons.arare;
  const origin = split ?? world.player;
  const exclude = split && split.enemy.order === split.order ? split.enemy : undefined;
  const target = nearestEnemy(world,origin.x,origin.y,exclude);
  if (split && !target) return;
  const angle = target ? Math.atan2(target.y-origin.y,target.x-origin.x) : world.player.angle;
  const shot = newShot(world,"arare",angle,damage,weapon.life,evolution);
  if (!shot) return;
  Object.assign(shot,{x:origin.x,y:origin.y,homing:true,target,targetOrder:target?.order,
    missileChild:!!split,ultCast:cast});
}

function steerShot(shot, target, limit) {
  const diff = Math.atan2(target.y-shot.y,target.x-shot.x)-shot.angle;
  shot.angle += clamp(Math.atan2(Math.sin(diff),Math.cos(diff)),-limit,limit);
}

const isSugarShot = shot => shot.active && shot.kind === "sugar";

function drumWave(world, x, y, damage, range, evolution) {
  if (world.synergies.has("bigSuction")) {
    const {rangeAdd,dustPull} = DATA.synergies.bigSuction;
    const {viewWidth,viewHeight} = DATA.WORLD;
    const halfWidth = viewWidth/2+64, halfHeight = viewHeight/2+64;
    range += rangeAdd;
    for (const dust of world.dust.items) {
      if (!dust.active) continue;
      const dx = world.player.x-dust.x, dy = world.player.y-dust.y;
      if (Math.abs(dx) > halfWidth || Math.abs(dy) > halfHeight) continue;
      const distance = Math.hypot(dx,dy);
      if (!distance) continue;
      const fraction = Math.min(1,dustPull/distance);
      dust.x += dx*fraction;
      dust.y += dy*fraction;
    }
  }
  const shot = newShot(world,"vacuum",0,damage,DATA.tuning.drumVisibleFor,evolution);
  if (shot) {
    shot.x = x;
    shot.y = y;
    shot.range = range;
  }
  for (const enemy of world.enemies.items) {
    if (enemy.active && Math.hypot(enemy.x-x,enemy.y-y) <= range+enemy.radius) {
      strike(world,enemy,damage,x,y,DATA.feel.drumKnockback);
    }
  }
}

function laserBeam(world, target, damage, evolution, offset = 0) {
  const angle = aim(world,target);
  const shot = newShot(world,"laser",angle,damage,DATA.weapons.laser.visibleFor,evolution);
  if (!shot) return;
  shot.offset = offset;
  const dx = Math.cos(angle), dy = Math.sin(angle);
  shot.length = Math.min(
    dx === 0 ? Infinity : ((dx > 0 ? world.width : 0) - shot.x) / dx,
    dy === 0 ? Infinity : ((dy > 0 ? world.height : 0) - shot.y) / dy
  );
  if (evolution) {
    if (target) shot.length = Math.hypot(target.x-shot.x,target.y-shot.y);
    if (target?.active) strike(world,target,damage);
    return;
  }
  const reach = target ? Math.max(shot.length,Math.hypot(target.x-shot.x,target.y-shot.y)) : shot.length;
  for (const enemy of world.enemies.items) {
    if (!enemy.active) continue;
    const x = enemy.x-shot.x, y = enemy.y-shot.y;
    const along = x*dx+y*dy;
    if (along >= -enemy.radius && along <= reach + enemy.radius &&
        Math.abs(x*dy-y*dx) <= enemy.radius + DATA.tuning.laserWidth) strike(world,enemy,damage);
  }
}

const attacks = {
  senbei(world, level, damage, evolution) {
    const count = Math.min(level,DATA.weapons.senbei.maxCount)+
      (world.synergies.has("drillFlame") ? DATA.synergies.drillFlame.extraCount : 0);
    const angle = aim(world);
    for (let i = 0; i < count; i++) {
      newShot(world,"senbei",angle + (i-(count-1)/2)*DATA.tuning.senbeiFan,damage,Infinity,evolution);
    }
  },
  vacuum(world, level, damage, evolution) {
    const range = evolution?.range ?? DATA.weapons.vacuum.range;
    const {x,y} = world.player;
    drumWave(world,x,y,damage,range,evolution);
    if (!evolution) return;
    const wave = world.secondWaves.take();
    if (!wave) return;
    wave.x = x;
    wave.y = y;
    wave.at = world.time+evolution.secondDelay;
    wave.damage = Math.round(damage*evolution.secondScale);
  },
  marimba(world, level, damage, evolution) {
    for (let i = 0; i < level+(evolution?.extraCount ?? 0); i++) {
      newShot(world,"marimba",world.random()*tau,damage,DATA.tuning.noteLife,evolution);
    }
  },
  orb(world, level, damage, evolution) {
    for (const shot of world.shots.items) {
      if (shot.active && shot.kind === "orb") world.shots.release(shot);
    }
    const count = evolution?.count ?? Math.min(level,DATA.weapons.orb.maxCount);
    const range = evolution?.range ?? DATA.weapons.orb.range;
    for (const enemy of world.enemies.items) enemy.orbReady = world.time;
    for (let i = 0; i < count; i++) {
      const angle = i*tau/count;
      const shot = newShot(world,"orb",angle,damage,Infinity,evolution);
      if (!shot) break;
      shot.x += Math.cos(angle)*range;
      shot.y += Math.sin(angle)*range;
    }
  },
  laser(world, level, damage, evolution) {
    const target = nearestEnemy(world);
    if (!evolution) {
      laserBeam(world,target,damage);
      return;
    }
    const second = target && nearestEnemy(world,world.player.x,world.player.y,target);
    for (let i = 0; i < evolution.count; i++) {
      laserBeam(world,i === 0 ? target : second || target,damage,evolution,
        i === 0 ? -8 : 8);
    }
  },
  arare(world, level, damage, evolution) {
    const weapon = DATA.weapons.arare;
    const count = weapon.count+Math.floor((level-1)/weapon.levelsPerExtra)+(evolution?.extraCount ?? 0);
    for (let i = 0; i < count; i++) launchMissile(world,damage,evolution);
  },
  okaki(world, level, damage, evolution) {
    const weapon = DATA.weapons.okaki;
    const count = evolution?.count ?? weapon.count+Number(level >= weapon.extraCountLevel);
    world.okaki.damage = damage;
    world.okaki.evolution = evolution;
    world.okaki.satellites = Array.from({length:count},(_,index) => ({index,angle:index*tau/count}));
    positionSatellites(world,0);
  },
  sugar(world, level, damage, evolution) {
    const weapon = evolution ?? DATA.weapons.sugar;
    const player = world.player;
    const spray = world.shots.items.find(isSugarShot) ??
      newShot(world,"sugar",player.angle,damage,Infinity,evolution);
    if (spray) spray.evolution = evolution;
    for (const enemy of world.enemies.items) {
      if (!enemy.active) continue;
      const dx = enemy.x-player.x, dy = enemy.y-player.y;
      const distance = Math.hypot(dx,dy);
      if (distance <= weapon.range + enemy.radius &&
          dx*Math.cos(player.angle) + dy*Math.sin(player.angle) >= distance*Math.cos(weapon.spread/2)) {
        if (bossEntering(world,enemy)) continue;
        strike(world,enemy,damage);
        if (evolution && enemy.active) enemy.slowUntil = world.time+evolution.slowLife;
      }
    }
  }
};

function fire(world, id, level, evolved = false) {
  world.visual.attackAt = world.time;
  if (id === "senbei" || id === "marimba" || id === "laser") {
    world.fireFlash = DATA.feel.fireFlash;
  }
  const evolution = evolved ? DATA.evolutions[id] : undefined;
  if (evolution) {
    for (const shot of world.shots.items) {
      if (shot.active && shot.kind === id && !shot.evolution && !shot.ultCast) world.shots.release(shot);
    }
  }
  attacks[id](world,level,evolution?.damage ?? damageAt(DATA.weapons[id],level),evolution);
}

const collisionCellSize = 96;
const collisionGridMinPairs = 1024;
const satelliteGridMinPairs = 128;
const collisionCell = position => Math.floor(position/collisionCellSize);
const byCollisionId = (a,b) => a.index-b.index;

class CollisionGrid {
  constructor() {
    this.rows = new Map();
    this.buckets = [];
    this.candidates = [];
  }

  build(items) {
    this.rows.clear();
    this.used = 0;
    this.maxRadius = 0;
    for (const item of items) {
      if (item.active === false) continue;
      this.maxRadius = Math.max(this.maxRadius,item.radius ?? item.size/2);
      const x = collisionCell(item.x), y = collisionCell(item.y);
      let row = this.rows.get(y);
      if (!row) this.rows.set(y,row = new Map());
      let bucket = row.get(x);
      if (!bucket) {
        bucket = this.buckets[this.used] ?? (this.buckets[this.used] = []);
        this.used++;
        bucket.length = 0;
        row.set(x,bucket);
      }
      bucket.push(item);
    }
  }

  query(x, y, radius) {
    const reach = radius+this.maxRadius;
    const left = collisionCell(x-reach), right = collisionCell(x+reach);
    const candidates = this.candidates;
    candidates.length = 0;
    let buckets = 0;
    for (let cy = collisionCell(y-reach); cy <= collisionCell(y+reach); cy++) {
      const row = this.rows.get(cy);
      if (!row) continue;
      for (let cx = left; cx <= right; cx++) {
        const bucket = row.get(cx);
        if (!bucket) continue;
        buckets++;
        for (const item of bucket) candidates.push(item);
      }
    }
    // The pool slot is the collision ID. Recycled slots keep their original priority.
    if (buckets > 1) candidates.sort(byCollisionId);
    return candidates;
  }
}

const enemyCollisionGrids = new WeakMap();

function collisionGrid(world) {
  let grid = enemyCollisionGrids.get(world);
  if (!grid) enemyCollisionGrids.set(world,grid = new CollisionGrid());
  grid.build(world.enemies.items);
  return grid;
}

function updateShots(world, dt) {
  const {player,enemies,shots} = world;
  const useGrid = enemies.used*shots.used >= collisionGridMinPairs;
  let grid, indexedOrder;
  for (const shot of shots.items) {
    if (!shot.active) continue;
    const previousAge = shot.age;
    shot.age += dt;
    if (shot.age >= shot.life) {
      world.shots.release(shot);
      continue;
    }
    let radius;
    let damage = shot.damage;
    if (shot.kind === "senbei" || shot.kind === "ultdrill") {
      const drill = shot.kind === "ultdrill" ? DATA.ultimates.senbei : null;
      const returnScale = shot.evolution?.returnScale ?? 1;
      const turnAfter = DATA.tuning.turnAfter/returnScale;
      const returning = shot.age >= turnAfter;
      const speed = DATA.tuning.senbeiSpeed*(drill?.speedScale ?? (returning ? returnScale : 1));
      if (returning) {
        if (!drill && world.synergies.has("drillFlame")) damage *= DATA.synergies.drillFlame.returnDamageMul;
        if (!drill && previousAge < turnAfter) shot.hit.fill(0);
        const dx = player.x-shot.x, dy = player.y-shot.y;
        if (Math.hypot(dx,dy) <= speed*dt) {
          if (!drill || --shot.tripsLeft === 0) {
            world.shots.release(shot);
          } else {
            Object.assign(shot,{x:player.x,y:player.y,age:0,angle:aim(world)});
            shot.hit.fill(0);
          }
          continue;
        }
        shot.angle = Math.atan2(dy,dx);
      }
      if (!world.visual.reduced && Math.floor(previousAge/presentation.senbeiGhostInterval) !==
          Math.floor(shot.age/presentation.senbeiGhostInterval)) {
        for (let i = Math.min(shot.ghostCount,shot.ghosts.length-1); i > 0; i--) {
          const ghost = shot.ghosts[i], previous = shot.ghosts[i-1];
          ghost.x = previous.x;
          ghost.y = previous.y;
          ghost.angle = previous.angle;
        }
        const ghost = shot.ghosts[0];
        ghost.x = shot.x;
        ghost.y = shot.y;
        ghost.angle = previousAge*presentation.senbeiSpin;
        shot.ghostCount = Math.min(shot.ghostCount+1,shot.ghosts.length);
      }
      shot.x += Math.cos(shot.angle)*speed*dt;
      shot.y += Math.sin(shot.angle)*speed*dt;
      radius = drill?.radius ?? 12*(shot.evolution?.sizeScale ?? 1);
      if (shot.evolution && Math.floor(previousAge*24) !== Math.floor(shot.age*24)) {
        const trail = world.stars.take();
        if (trail) {
          trail.x = shot.x;
          trail.y = shot.y;
          trail.vx = 0;
          trail.vy = 0;
          trail.angle = shot.angle;
          trail.life = trail.maxLife = 0.15;
        }
      }
    } else if (shot.kind === "arare") {
      if (!shot.target?.active || shot.target.order !== shot.targetOrder) {
        shot.target = nearestEnemy(world,shot.x,shot.y);
        shot.targetOrder = shot.target?.order;
      }
      const weapon = DATA.weapons.arare;
      if (shot.target) steerShot(shot,shot.target,(shot.evolution?.turnRate ?? weapon.turnRate)*dt);
      const speed = weapon.speed*(world.synergies.has("sonicArare") ? DATA.synergies.sonicArare.speedMul : 1);
      shot.x += Math.cos(shot.angle)*speed*dt;
      shot.y += Math.sin(shot.angle)*speed*dt;
      radius = 0;
    } else if (shot.kind === "marimba") {
      if (shot.evolution) {
        const target = shot.target?.active && shot.target.order === shot.targetOrder
          ? shot.target : nearestEnemy(world,shot.x,shot.y);
        if (target) steerShot(shot,target,shot.evolution.turnRate*dt);
      }
      shot.x += Math.cos(shot.angle)*DATA.tuning.noteSpeed*dt;
      shot.y += Math.sin(shot.angle)*DATA.tuning.noteSpeed*dt;
      radius = 5;
    } else if (shot.kind === "orb") {
      shot.angle += DATA.weapons.orb.spin*dt;
      const range = shot.evolution?.range ?? DATA.weapons.orb.range;
      shot.x = player.x + Math.cos(shot.angle)*range;
      shot.y = player.y + Math.sin(shot.angle)*range;
      radius = DATA.tuning.orbSize;
    } else {
      continue;
    }
    if (useGrid && indexedOrder !== world.enemyOrder) {
      grid = collisionGrid(world);
      indexedOrder = world.enemyOrder;
    }
    let candidates = grid?.query(shot.x,shot.y,radius) ?? enemies.items;
    let cursor = 0;
    while (cursor < candidates.length) {
      const enemy = candidates[cursor++];
      if (!enemy.active || shot.hit[enemy.index] || bossEntering(world,enemy)) continue;
      if (Math.hypot(enemy.x-shot.x,enemy.y-shot.y) > radius + enemy.radius) continue;
      if (shot.kind === "orb") {
        if (world.time < enemy.orbReady) continue;
        enemy.orbReady = world.time + DATA.tuning.orbHitInterval;
      } else {
        shot.hit[enemy.index] = 1;
      }
      const lastTarget = world.enemyOrder;
      const killed = shot.ultCast ? ultDamage(world,shot.ultCast,enemy,damage) : strike(world,enemy,damage);
      if (shot.kind === "arare") {
        const config = shot.ultCast ? DATA.ultimates.arare : shot.evolution;
        const sonic = world.synergies.has("sonicArare") && !shot.missileChild;
        let split = sonic && killed ? {x:enemy.x,y:enemy.y,order:enemy.order,enemy} : null;
        if (config?.blastRadius) {
          const {x,y} = enemy;
          for (const other of world.enemies.items) {
            if (!other.active || other === enemy || other.order > lastTarget ||
                Math.hypot(other.x-x,other.y-y) > config.blastRadius) continue;
            const splash = damage*config.blastScale;
            const blastKill = shot.ultCast ? ultDamage(world,shot.ultCast,other,splash) : strike(world,other,splash);
            if (sonic && blastKill && !split) split = {x:other.x,y:other.y,order:other.order,enemy:other};
          }
        }
        if (split) launchMissile(world,damage*DATA.synergies.sonicArare.childScale,
          shot.evolution,shot.ultCast,split);
        world.shots.release(shot);
        break;
      }
      if (shot.kind === "marimba") {
        const {dropChance,dust} = DATA.synergies.noteEye;
        if (killed && world.synergies.has("noteEye") && world.random() < dropChance) dropDust(world,enemy,dust);
        const note = world.visual.notes.take();
        if (note) {
          note.x = enemy.x;
          note.y = enemy.y;
          note.life = presentation.noteLife;
        }
        world.shots.release(shot);
        break;
      }
      // Splits can add targets in later slots during a piercing hit.
      if (candidates !== enemies.items && indexedOrder !== world.enemyOrder) {
        candidates = enemies.items;
        cursor = enemy.index+1;
      }
    }
  }
}

function positionSatellites(world, dt) {
  const {satellites,evolution} = world.okaki;
  const weapon = DATA.weapons.okaki;
  const range = evolution?.range ?? weapon.range;
  const size = (evolution?.size ?? weapon.size)*(world.synergies.has("ironWall") ? DATA.synergies.ironWall.sizeMul : 1);
  for (const satellite of satellites) {
    satellite.angle += weapon.spin*dt;
    satellite.x = world.player.x+Math.cos(satellite.angle)*range;
    satellite.y = world.player.y+Math.sin(satellite.angle)*range;
    satellite.size = size;
  }
}

function updateSatellites(world) {
  const {satellites,damage,evolution} = world.okaki;
  if (!satellites.length || world.ult.casts.some(cast => cast.weapon === "okaki")) return;
  const weapon = DATA.weapons.okaki;
  const {enemies,player} = world;
  const indexedOrder = world.enemyOrder;
  let candidates = enemies.items, cursor = 0;
  if (enemies.used*satellites.length >= collisionGridMinPairs) {
    const reach = (evolution?.range ?? weapon.range)+satellites[0].size/2;
    candidates = collisionGrid(world).query(player.x,player.y,reach);
  }
  while (cursor < candidates.length) {
    const enemy = candidates[cursor++];
    if (!enemy.active || world.time < enemy.okakiReady || bossEntering(world,enemy)) continue;
    const satellite = satellites.find(item => Math.hypot(enemy.x-item.x,enemy.y-item.y) <= enemy.radius+item.size/2);
    if (!satellite) continue;
    enemy.okakiReady = world.time+weapon.hitInterval;
    strike(world,enemy,damage,satellite.x,satellite.y,evolution?.knockback ?? weapon.knockback);
    if (candidates !== enemies.items && indexedOrder !== world.enemyOrder) {
      candidates = enemies.items;
      cursor = enemy.index+1;
    }
  }
}

function ultDamage(world, cast, enemy, damage, x, y, impulse) {
  return strike(world,enemy,damage,x,y,impulse,false,cast.weapon === "vacuum",cast);
}

function fireUltimate(world) {
  const {ult,player} = world;
  if (ult.charge < ult.max) return;
  const evolutions = Array.from(world.enabled ?? []).filter(([, state]) => state.evolved);
  if (!evolutions.length) return;
  const previous = evolutions.findIndex(([id]) => id === ult.lastFired?.weapon);
  const index = previous < 0 ? ult.robin%evolutions.length : (previous+1)%evolutions.length;
  const [weapon] = evolutions[index];
  const config = DATA.ultimates[weapon];
  ult.robin = index+1;
  ult.charge = 0;
  ult.capUsed = 0;
  ult.firedCount++;
  ult.lastFired = {weapon,at:world.time};
  const cast = {weapon,t:0,duration:config.duration,capUsed:0,serial:ult.firedCount};
  if (weapon === "senbei") {
    const shot = newShot(world,"ultdrill",aim(world),config.damage,Infinity);
    if (shot) {
      shot.ultCast = cast;
      shot.tripsLeft = config.trips;
    }
    return;
  }
  if (weapon === "orb") {
    const targets = world.enemies.items.filter(enemy => enemy.active);
    const count = Math.min(config.count,targets.length);
    for (let i = 0; i < count; i++) {
      const j = i+Math.floor(world.random()*(targets.length-i));
      const {x,y} = targets[j];
      targets[j] = targets[i];
      ult.starfalls.push({x,y,at:world.time+i*config.duration/config.count,cast});
    }
  }
  if (weapon === "marimba") {
    cast.duration = config.count/config.perSecond;
    cast.pendingNotes = config.count;
    ult.pendingNotes += config.count;
    ult.noteTimer = 1/config.perSecond;
  }
  if (weapon === "arare") cast.missilesFired = 0;
  if (weapon === "okaki") {
    cast.radius = DATA.evolutions.okaki.range;
    world.enemyShots.clear();
  }
  if (weapon === "vacuum") Object.assign(cast,{x:player.x,y:player.y,hit:new Map()});
  if (weapon === "laser") {
    cast.startAngle = player.angle;
    cast.angle = cast.startAngle;
  }
  cast.nextTick = config.tickInterval;
  ult.casts.push(cast);
  ult.active = cast;
}

function ultimateArea(world, cast, x, y, radius, damage) {
  const lastTarget = world.enemyOrder;
  for (const enemy of world.enemies.items) {
    if (enemy.active && enemy.order <= lastTarget && Math.hypot(enemy.x-x,enemy.y-y) <= radius) {
      ultDamage(world,cast,enemy,damage);
    }
  }
}

function updateUltimates(world, dt) {
  const {ult,player} = world;
  if (!ult.casts.length && !ult.starfalls.length) return;
  for (let i = 0; i < ult.starfalls.length;) {
    const {x,y,at,cast} = ult.starfalls[i];
    if (world.time+1e-9 < at) {
      i++;
      continue;
    }
    const {radius,damage} = DATA.ultimates.orb;
    ultimateArea(world,cast,x,y,radius,damage);
    ult.starfalls.splice(i,1);
  }
  ult.noteTimer = 0;
  for (let i = 0; i < ult.casts.length;) {
    const cast = ult.casts[i];
    const config = DATA.ultimates[cast.weapon];
    cast.t = Math.min(cast.duration,cast.t+dt);
    if (cast.weapon === "marimba") {
      while (cast.pendingNotes > 0 && cast.t+1e-9 >= (config.count-cast.pendingNotes+1)/config.perSecond) {
        const targets = world.enemies.items.filter(enemy => enemy.active);
        const target = targets.length ? targets[Math.floor(world.random()*targets.length)] : null;
        const shot = newShot(world,"marimba",aim(world,target),config.damage,DATA.tuning.noteLife,config);
        if (shot) {
          shot.ultCast = cast;
          shot.target = target;
          shot.targetOrder = target?.order;
        }
        cast.pendingNotes--;
        ult.pendingNotes--;
      }
      if (cast.pendingNotes) {
        const untilNext = (config.count-cast.pendingNotes+1)/config.perSecond-cast.t;
        ult.noteTimer = ult.noteTimer ? Math.min(ult.noteTimer,untilNext) : untilNext;
      }
    } else if (cast.weapon === "arare") {
      while (cast.missilesFired < config.count &&
          cast.t+1e-9 >= (cast.missilesFired+1)*cast.duration/config.count) {
        launchMissile(world,config.damage,DATA.evolutions.arare,cast);
        cast.missilesFired++;
      }
    } else if (cast.weapon === "okaki") {
      const initialRadius = DATA.evolutions.okaki.range;
      cast.radius = initialRadius+(config.range-initialRadius)*cast.t/cast.duration;
      const lastTarget = world.enemyOrder;
      for (const enemy of world.enemies.items) {
        if (!enemy.active || enemy.order > lastTarget || world.time < enemy.okakiReady || bossEntering(world,enemy) ||
            Math.abs(Math.hypot(enemy.x-player.x,enemy.y-player.y)-cast.radius) > enemy.radius) continue;
        enemy.okakiReady = world.time+config.hitInterval;
        ultDamage(world,cast,enemy,config.damage);
      }
    } else if (cast.weapon === "vacuum") {
      const radius = config.range*cast.t/cast.duration;
      const lastTarget = world.enemyOrder;
      for (const enemy of world.enemies.items) {
        if (!enemy.active || enemy.order > lastTarget || cast.hit.get(enemy.index) === enemy.order ||
            bossEntering(world,enemy) || Math.hypot(enemy.x-cast.x,enemy.y-cast.y) > radius) continue;
        cast.hit.set(enemy.index,enemy.order);
        ultDamage(world,cast,enemy,bossGrade(enemy) ? config.bossDamage : config.damage,
          cast.x,cast.y,config.knockback);
      }
    } else if (cast.weapon === "laser" || cast.weapon === "sugar") {
      if (cast.weapon === "laser") cast.angle = cast.startAngle+tau*cast.t/cast.duration;
      while (cast.t+1e-9 >= cast.nextTick) {
        const lastTarget = world.enemyOrder;
        const angle = cast.startAngle+tau*cast.nextTick/cast.duration;
        const cos = Math.cos(angle), sin = Math.sin(angle);
        for (const enemy of world.enemies.items) {
          if (!enemy.active || enemy.order > lastTarget) continue;
          if (cast.weapon === "sugar") {
            ultDamage(world,cast,enemy,config.dps*config.tickInterval);
          } else {
            const dx = enemy.x-player.x, dy = enemy.y-player.y;
            const along = dx*cos+dy*sin;
            const across = Math.abs(dy*cos-dx*sin);
            if (along >= 0 && along <= config.length && across <= config.width/2) {
              ultDamage(world,cast,enemy,config.tickDamage);
            }
          }
        }
        cast.nextTick += config.tickInterval;
      }
    }
    if (cast.t+1e-9 >= cast.duration) {
      ult.casts.splice(i,1);
    } else {
      i++;
    }
  }
  ult.active = ult.casts[ult.casts.length-1] ?? null;
}

function fireDueWeapon(state, id) {
  if (this.time < state.next) return;
  fire(this,id,state.level,state.evolved);
  state.next += DATA.weapons[id].interval ?? Infinity;
}

function simulate(world, dt, move, enabled) {
  if (world.game && world.phase !== "playing") return;
  updateEffects(world,dt);
  world.time += dt;
  if (world.game) {
    world.time = ++world.ticks * DATA.simulation.step;
    if (world.time >= DATA.difficulty.duration) {
      if (world.mode === "normal") {
        world.time = DATA.difficulty.duration;
        setPhase(world,"clear");
        return;
      }
      world.endlessPassed300 = true;
      updateEndlessCycles(world);
    }
    if (world.time >= DATA.events.rush.start && world.time <= DATA.events.rush.latest &&
        world.rushStartedAt === null) startRush(world);
    if (world.time >= DATA.events.elite.start && world.eliteSpawnedAt === null) spawnElite(world);
    if (world.time >= DATA.enemies.boss.unlock && world.bossSpawnedAt === null) spawnBoss(world);
    if (world.time >= DATA.enemies.midboss.unlock && world.midbossSpawnedAt === null) spawnMidboss(world);
    scheduleWaves(world);
    if (world.time >= world.nextSpawn && spawnEnemy(world)) {
      const intervalAt = world.mode === "endless" ? endlessSpawnIntervalAt : spawnIntervalAt;
      world.nextSpawn = world.time+intervalAt(world.time);
    }
  }
  for (const warning of world.crowWarnings.items) {
    if (!warning.active || world.time+1e-9 < warning.at) continue;
    world.crowWarnings.release(warning);
    const crow = addEnemy(world,"crow",warning.x,warning.y);
    if (crow) {
      crow.flightLeft = warning.flightLeft;
      crow.flightTop = warning.flightTop;
      crow.flightRight = warning.flightRight;
      crow.flightBottom = warning.flightBottom;
    }
  }
  const player = world.player;
  const length = Math.hypot(move.x,move.y);
  world.movingPlayer = length > 0;
  const radius = DATA.simulation.playerRadius;
  const speed = player.speed ?? DATA.player.speed;
  if (length) {
    player.angle = Math.atan2(move.y,move.x);
    player.x = clamp(player.x + move.x/length*speed*dt,radius,world.width-radius);
    player.y = clamp(player.y + move.y/length*speed*dt,radius,world.height-radius);
  }
  const visual = world.visual;
  visual.tilt = length ? move.x/length*presentation.dashTilt : 0;
  if (!length || visual.reduced) visual.trailAt = world.time;
  if (length && !visual.reduced && world.time >= visual.trailAt) {
    visual.trailAt = Math.max(visual.trailAt+presentation.trailInterval,world.time);
    const trail = visual.trails.take();
    if (trail) {
      trail.x = player.x;
      trail.y = player.y+presentation.footOffset;
      trail.life = presentation.trailLife;
    }
  }
  if (world.time-visual.lastKill > presentation.comboWindow) visual.combo = 0;
  updateRush(world);
  if (world.linesWavesLeft && world.time >= world.linesNextWave) spawnLineWave(world);
  const whiteout = world.ult.casts.some(cast => cast.weapon === "sugar");
  const friction = Math.exp(-dt/DATA.feel.knockbackTau);
  for (const enemy of world.enemies.items) {
    if (!enemy.active) continue;
    const dx = player.x-enemy.x, dy = player.y-enemy.y;
    const distance = Math.hypot(dx,dy);
    const type = DATA.enemies[enemy.type];
    let speed = !enemy.dummy || (world.moving && distance > enemy.radius + radius) ? type.speed : 0;
    if (world.time < enemy.slowUntil) speed *= DATA.evolutions.sugar.slowScale;
    let directionX = distance ? dx/distance : 0;
    let directionY = distance ? dy/distance : 0;
    let knockback = true;
    if (isBoss(enemy.type)) {
      if (enemy.entryEnd && !enemy.entryLanded && world.view) {
        const {y,height} = world.view;
        // The camera follows the updated player position when this frame is rendered.
        const top = clamp(y+(player.y-height/2-y)*DATA.WORLD.cameraLerp,0,world.height-height);
        enemy.entryTo = top+type.size/2+DATA.WORLD.bossHudClearance;
      }
      if (bossEntering(world,enemy)) {
        const progress = 1-(enemy.entryEnd-world.time)/(type.entry ?? DATA.v4.bossEntry);
        enemy.y = enemy.entryFrom+(enemy.entryTo-enemy.entryFrom)*progress;
        continue;
      }
      if (enemy.entryEnd && !enemy.entryLanded) {
        enemy.y = enemy.entryTo;
        enemy.entryLanded = true;
        continue;
      }
      if (enemy.type === "midboss") {
        updateMidbossBurst(world,enemy,type);
      } else {
        if (world.time >= enemy.nextSummon) {
          summonMinions(world,enemy);
          enemy.nextSummon += type.summonEvery;
        }
        if (world.time >= enemy.nextDash) {
          enemy.dashAimed = false;
          enemy.dashStart = enemy.nextDash+type.warning;
          enemy.dashEnd = enemy.dashStart+type.dashLife;
          enemy.nextDash += type.dashEvery;
        }
        if (world.time < enemy.dashEnd && enemy.dashStart !== Infinity) {
          if (world.time < enemy.dashStart) {
            speed = 0;
          } else {
            if (!enemy.dashAimed) {
              enemy.dashAimed = true;
              enemy.headingX = directionX;
              enemy.headingY = directionY;
            }
            speed = type.dashSpeed;
            directionX = enemy.headingX;
            directionY = enemy.headingY;
          }
          knockback = false;
        }
      }
    } else if (enemy.type === "crow") {
      directionX = enemy.headingX;
      directionY = enemy.headingY;
    }
    if (whiteout) speed *= DATA.ultimates.sugar.slowScale;
    enemy.moveX = directionX*speed + (knockback ? enemy.vx : 0);
    enemy.moveY = directionY*speed + (knockback ? enemy.vy : 0);
    enemy.x += enemy.moveX*dt;
    enemy.y += enemy.moveY*dt;
    if (enemy.type === "crow" && (enemy.x < enemy.flightLeft-type.exitMargin || enemy.x > enemy.flightRight+type.exitMargin ||
        enemy.y < enemy.flightTop-type.exitMargin || enemy.y > enemy.flightBottom+type.exitMargin)) {
      world.enemies.release(enemy);
      continue;
    }
    if (enemy.dummy) {
      enemy.x = clamp(enemy.x,enemy.radius,world.width-enemy.radius);
      enemy.y = clamp(enemy.y,enemy.radius,world.height-enemy.radius);
    } else if (world.game && world.time >= player.invulnerableUntil) {
      // Query the player's contact cells inline. A revive can change the motion of later enemies.
      const reach = enemy.radius+radius;
      if (collisionCell(enemy.x) >= collisionCell(player.x-reach) &&
          collisionCell(enemy.x) <= collisionCell(player.x+reach) &&
          collisionCell(enemy.y) >= collisionCell(player.y-reach) &&
          collisionCell(enemy.y) <= collisionCell(player.y+reach) &&
          Math.hypot(player.x-enemy.x,player.y-enemy.y) <= reach) {
        hurtPlayer(world,type.contact);
        if (world.phase === "defeat") return;
      }
    }
    enemy.vx *= friction;
    enemy.vy *= friction;
    enemy.flash = Math.max(0,enemy.flash-dt);
  }
  positionSatellites(world,dt);
  updateEnemyShots(world,dt);
  if (world.phase === "defeat") return;
  for (const command of world.commands) command();
  world.commands.length = 0;
  enabled.forEach(fireDueWeapon,world);
  const laser = enabled.get("laser");
  visual.laserCharge = laser
    ? clamp(1-(laser.next-world.time)/presentation.laserCharge,0,1) : 0;
  for (const wave of world.secondWaves.items) {
    if (!wave.active || world.time+1e-9 < wave.at) continue;
    const evolution = DATA.evolutions.vacuum;
    drumWave(world,wave.x,wave.y,wave.damage,evolution.range,evolution);
    world.secondWaves.release(wave);
  }
  updateShots(world,dt);
  updateSatellites(world);
  updateUltimates(world,dt);
  if (world.boss) {
    const history = visual.bossHistory;
    history[visual.bossHistoryIndex] = world.boss.hp;
    visual.bossHistoryIndex = (visual.bossHistoryIndex+1)%history.length;
    visual.bossGhost = history[visual.bossHistoryIndex];
  }
  collectHeals(world);
  collectBombs(world);
  collectDust(world,dt);
  fireUltimate(world);
  if (world.game) checkLevel(world);
}

function hurtPlayer(world, damage, contact = true) {
  const {player,visual} = world;
  if (!world.game || world.time < player.invulnerableUntil) return false;
  if (contact && world.synergies.has("ironWall") && world.time >= world.guardReadyAt) {
    world.guardFlashAt = world.time;
    world.guardReadyAt = world.time+DATA.synergies.ironWall.guardInterval;
    return false;
  }
  const armor = contact ? DATA.passives.armor.per**(world.passives.get("armor") ?? 0) : 1;
  player.hp = Math.max(0,player.hp-damage*world.mods.armorMul*armor);
  player.hurtAt = world.time;
  visual.damage = presentation.faceDamage;
  visual.hpFlash = presentation.hpFlash;
  player.invulnerableUntil = world.time+DATA.player.invulnerability;
  shakeWorld(world,DATA.feel.shake.amplitude);
  world.soundEvents.add("hurt");
  speak(world,"hit");
  if (player.hp === 0) {
    if (world.mods.revive && !world.reviveUsed) {
      const {per,radius,invuln} = DATA.meta.nodes.revive;
      player.hp = player.maxHp*per;
      player.invulnerableUntil = world.time+invuln;
      world.reviveUsed = true;
      world.reviveAt = world.time;
      world.enemyShots.clear();
      for (const enemy of world.enemies.items) {
        if (enemy.active && Math.hypot(enemy.x-player.x,enemy.y-player.y) <= radius) {
          knockEnemy(enemy,player.x,player.y,DATA.feel.knockback,true);
        }
      }
    } else {
      setPhase(world,"defeat");
    }
  }
  return true;
}

function shakeWorld(world, amplitude) {
  world.shakeAmplitude = world.shake > 0 ? Math.max(world.shakeAmplitude,amplitude) : amplitude;
  world.shake = DATA.feel.shake.life;
}

function updateMidbossBurst(world, enemy, stats) {
  if (world.time >= enemy.nextBurst) {
    enemy.burstWarnUntil = enemy.burstAt = enemy.nextBurst+stats.burstWarning;
    enemy.nextBurst += stats.burstEvery;
    world.soundEvents.add("warn");
  }
  if (world.time < enemy.burstAt) return;
  enemy.burstAt = Infinity;
  enemy.burstWarnUntil = 0;
  const phase = world.random()*tau;
  for (let i = 0; i < stats.burstCount; i++) {
    const shot = world.enemyShots.take();
    if (!shot) break;
    const angle = phase+i*tau/stats.burstCount;
    Object.assign(shot,{x:enemy.x,y:enemy.y,vx:Math.cos(angle)*stats.shotSpeed,
      vy:Math.sin(angle)*stats.shotSpeed,radius:stats.shotRadius,
      damage:stats.shotDamage,life:stats.shotLife});
  }
}

function updateEnemyShots(world, dt) {
  const {player,enemyShots} = world;
  if (!enemyShots.used) return;
  if (world.ult.casts.some(cast => cast.weapon === "okaki")) {
    enemyShots.clear();
    return;
  }
  const {satellites} = world.okaki;
  let grid;
  if (enemyShots.used*satellites.length >= satelliteGridMinPairs) {
    grid = new CollisionGrid();
    grid.build(satellites);
  }
  for (const shot of enemyShots.items) {
    if (!shot.active) continue;
    shot.x += shot.vx*dt;
    shot.y += shot.vy*dt;
    shot.life -= dt;
    const margin = DATA.enemies.crow.exitMargin;
    if (shot.life <= 0 || shot.x < -margin || shot.x > world.width+margin ||
        shot.y < -margin || shot.y > world.height+margin) {
      enemyShots.release(shot);
    } else if ((grid?.query(shot.x,shot.y,shot.radius) ?? satellites)
        .some(item => Math.hypot(item.x-shot.x,item.y-shot.y) <= item.size/2+shot.radius)) {
      enemyShots.release(shot);
    } else if (Math.hypot(player.x-shot.x,player.y-shot.y) <= DATA.simulation.playerRadius+shot.radius &&
        hurtPlayer(world,shot.damage,false)) {
      enemyShots.release(shot);
      if (world.phase === "defeat") return;
    }
  }
}

const lines = {
  playing:["先輩、工房の防衛は任せましたっ！","今度もこんがり守りきりましょう、先輩！"],
  upgrade:["いい調子っ！ 次の強化、選んじゃいましょう！","星屑ゲットです、先輩！ どれでいきます？"],
  midboss:["窯番ゴーレムです、先輩！ 焦げ玉に気をつけてっ！"],
  lines:["先輩、米粒が列になって押し寄せますっ！"],
  ring:["先輩、スライムに囲まれます！ 抜け道を探しましょうっ！"],
  rush:["先輩、四方から米粒が来ますっ！"],
  heal:["おにぎりで元気回復ですっ！"],
  hit:["いたたっ、先輩、距離を取りましょう！","まだいけますっ！ 空いてる方へ！"],
  clear:["やりましたね、先輩！ 工房は無事ですっ！","５分間、守りきりました！ お見事ですっ！"],
  defeat:["先輩、次こそ守りきりましょう！","ここまで粘れましたよっ！ もう一勝負です！"]
};
// Card labels for the existing scene until it reads the v10 data directly.
const growthChoices = Object.fromEntries([
  ...passiveIds.map(id => [id,{label:() => DATA.passives[id].name}]),
  ...kiwamiIds.map(id => [`kiwami-${id}`,{label:() => DATA.kiwami[id].name}])
]);

function speak(world, event) {
  const index = world.lineCounts[event] ?? 0;
  world.lineCounts[event] = index+1;
  const line = lines[event][index % lines[event].length];
  if (event === "rush") world.rushLine = line;
  else world.line = line;
}

function commentaryLine(world) {
  return world.rushStartedAt !== null && world.time < world.rushStartedAt+DATA.events.rush.dialogueTime
    ? world.rushLine : world.line;
}

function setPhase(world, phase) {
  world.phase = phase;
  if (phase !== "playing") {
    if (phase !== "upgrade") world.visual.slowRemaining = 0;
    speak(world,phase);
  }
}

function createGame(width, height, random, lineCounts, options) {
  const world = createWorld(width,height,random,options);
  Object.assign(world, {
    game:true, phase:"title", ticks:0, kills:0, level:1, nextSpawn:0,
    enabled:new Map(), choices:[], choiceVersion:0, upgradeCandidates:[], lineCounts:lineCounts ?? {}
  });
  world.weaponStates = Object.fromEntries(weaponIds.map(id => [id,{level:0,next:0,evolved:false}]));
  world.weaponStates.senbei.level = 1;
  world.enabled.set("senbei",world.weaponStates.senbei);
  world.draftPending = world.mods.startLevel;
  if (world.draftPending > 0) offerUpgrade(world);
  return world;
}

function hasSpawnRoom(world) {
  let reserved = 0;
  if (world.game) {
    const endless = world.mode === "endless";
    reserved = Number(world.eliteSpawnedAt === null)+
      Number(endless ? !world.boss : world.bossSpawnedAt === null)+
      Number(endless ? !world.midboss : world.midbossSpawnedAt === null);
  }
  return world.enemies.used+world.crowWarnings.used < DATA.limits.enemies-reserved;
}

function spawnEnemy(world, type) {
  if (!hasSpawnRoom(world)) return false;
  if (!type) {
    const crow = DATA.enemies.crow;
    if (world.time >= crow.unlock && world.random() < crow.chance) {
      type = "crow";
    } else {
      let count = 0;
      for (const id of enemyIds) if (world.time >= DATA.enemies[id].unlock) count++;
      type = enemyIds[Math.floor(world.random()*count)];
      const split = DATA.enemies.split;
      if (type === "slime" && world.time >= split.unlock && world.random() < split.chance) type = "split";
    }
  }
  const radius = DATA.enemies[type].radius;
  if (world.view) {
    const {x,y,width,height} = world.view;
    const length = world.random()*2*(width+height);
    const edge = length < width ? 0 : length < width+height ? 1 : length < 2*width+height ? 2 : 3;
    const sx = edge === 0 ? x+length : edge === 1 ? x+width+radius :
      edge === 2 ? x+2*width+height-length : x-radius;
    const sy = edge === 0 ? y-radius : edge === 1 ? y+length-width :
      edge === 2 ? y+height+radius : y+2*(width+height)-length;
    return enterFromEdge(world,type,clamp(sx,radius,world.width-radius),
      clamp(sy,radius,world.height-radius),edge === 0 ? Math.PI/2 :
        edge === 1 ? Math.PI : edge === 2 ? -Math.PI/2 : 0);
  }
  // Uniform position along the perimeter, with the whole enemy outside the arena.
  const {width,height} = world;
  const length = world.random()*2*(width+height);
  if (length < width) return enterFromEdge(world,type,length,-radius,Math.PI/2);
  if (length < width+height) return enterFromEdge(world,type,width+radius,length-width,Math.PI);
  if (length < 2*width+height) return enterFromEdge(world,type,2*width+height-length,height+radius,-Math.PI/2);
  return enterFromEdge(world,type,-radius,2*(width+height)-length,0);
}

function enterFromEdge(world, type, x, y, angle) {
  if (type !== "crow") return addEnemy(world,type,x,y);
  const warning = world.crowWarnings.take();
  if (!warning) return false;
  warning.x = x;
  warning.y = y;
  warning.angle = angle;
  const view = world.view;
  warning.flightLeft = view?.x ?? 0;
  warning.flightTop = view?.y ?? 0;
  warning.flightRight = view ? view.x+view.width : world.width;
  warning.flightBottom = view ? view.y+view.height : world.height;
  warning.at = world.time+DATA.v4.crowWarning;
  return warning;
}

function spawnBoss(world, options) {
  if (world.boss || (!options?.cycle && world.bossSpawnedAt !== null) || world.player.hp <= 0) return false;
  const stats = DATA.enemies.boss;
  const view = world.view;
  const top = view?.y ?? 0;
  const x = view ? view.x+view.width/2 : world.width/2;
  const boss = addEnemy(world,"boss",x,top-stats.size,options);
  if (boss) {
    boss.entryFrom = boss.y;
    boss.entryTo = top+stats.size/2+(view ? DATA.WORLD.bossHudClearance : DATA.v4.entryClearance);
    boss.entryEnd = world.time+DATA.v4.bossEntry;
    boss.entryLanded = false;
    boss.nextDash = boss.entryEnd+stats.dashEvery;
    boss.nextSummon = boss.entryEnd+stats.summonEvery;
  }
  if (!boss) return false;
  world.boss = boss;
  world.visual.happy = presentation.faceHappy;
  world.visual.bossGhost = boss.hp;
  world.visual.bossHistory.fill(boss.hp);
  world.visual.bossHistoryIndex = 0;
  world.bossSpawnedAt = world.time;
  return boss;
}

function spawnMidboss(world, options) {
  if (world.midboss || (!options?.cycle && world.midbossSpawnedAt !== null) || world.player.hp <= 0) return false;
  const stats = DATA.enemies.midboss, view = world.view;
  const top = view?.y ?? 0;
  const x = view ? view.x+view.width/2 : world.width/2;
  const enemy = addEnemy(world,"midboss",x,top-stats.size,options);
  if (!enemy) return false;
  enemy.entryFrom = enemy.y;
  enemy.entryTo = top+stats.size/2+(view ? DATA.WORLD.bossHudClearance : DATA.v4.entryClearance);
  enemy.entryEnd = world.time+stats.entry;
  enemy.nextBurst = enemy.entryEnd+stats.burstEvery;
  world.midboss = enemy;
  world.midbossSpawnedAt = world.time;
  speak(world,"midboss");
  return enemy;
}

function updateEndlessCycles(world) {
  const data = DATA.endless;
  if (world.time >= data.midbossFirst+data.midbossEvery*world.endless.midbossCycle) {
    const hpScale = data.midbossHpScale**world.endless.midbossCycle++;
    if (!world.midboss) spawnMidboss(world,{cycle:true,hpScale});
  }
  if (world.time >= data.bossFirst+data.bossEvery*world.endless.bossCycle) {
    const hpScale = data.bossHpScale**world.endless.bossCycle++;
    if (!world.boss) spawnBoss(world,{cycle:true,hpScale});
  }
}

function spawnElite(world) {
  if (world.eliteSpawnedAt !== null) return false;
  const radius = DATA.enemies.golem.radius*DATA.events.elite.scale;
  const view = world.view;
  const fraction = world.random();
  const x = view ? clamp(view.x+view.width*fraction,radius,world.width-radius) : world.width*fraction;
  const y = view ? Math.max(radius,view.y-radius) : -radius;
  const enemy = addEnemy(world,"golem",x,y,eliteOptions);
  if (enemy) world.eliteSpawnedAt = world.time;
  return enemy;
}

function summonMinions(world, boss) {
  const {minMinions,maxMinions,summonRadius} = DATA.enemies.boss;
  const count = minMinions+Math.floor(world.random()*(maxMinions-minMinions+1));
  const offset = world.random()*tau;
  for (let i = 0; i < count; i++) {
    const angle = offset+i*tau/count;
    if (!hasSpawnRoom(world) || !addEnemy(world,world.random()<0.5 ? "slime" : "rice",
        boss.x+Math.cos(angle)*summonRadius,boss.y+Math.sin(angle)*summonRadius)) break;
  }
}

function startRush(world) {
  if (world.rushStartedAt !== null) return false;
  world.rushStartedAt = world.time;
  world.rushNext = world.time;
  world.rushEnd = world.time+DATA.events.rush.duration;
  speak(world,"rush");
  return true;
}

function updateRush(world) {
  if (world.time < world.rushNext || world.time >= world.rushEnd) return;
  spawnEnemy(world,"rice");
  world.rushNext += DATA.events.rush.interval;
}

function scheduleWaves(world) {
  const {lines,ring} = DATA.events;
  if (world.linesStartedAt === null && world.time >= lines.start-lines.warning) {
    if (world.linesWarnAt === null) {
      world.linesWarnAt = world.time;
      world.linesSide = Math.floor(world.random()*4);
      world.soundEvents.add("warn");
    }
    if (world.time >= lines.start) startLines(world);
  }
  if (world.ringStartedAt === null && world.time >= ring.start-ring.warning) {
    if (world.ringWarnAt === null) {
      world.ringWarnAt = world.time;
      world.soundEvents.add("warn");
    }
    if (world.time >= ring.start) startRing(world);
  }
}

function startLines(world) {
  if (world.linesStartedAt !== null) return false;
  world.linesSide ??= Math.floor(world.random()*4);
  world.linesWarnAt = null;
  world.linesStartedAt = world.linesNextWave = world.time;
  world.linesWavesLeft = DATA.events.lines.waves;
  speak(world,"lines");
  return true;
}

function spawnLineWave(world) {
  const {perWave,spacing,interval} = DATA.events.lines;
  const {x = 0,y = 0,width,height} = world.view ?? world;
  const edge = world.linesSide, margin = DATA.enemies.rice.radius;
  for (let i = 0; i < perWave && hasSpawnRoom(world); i++) {
    const offset = (i-(perWave-1)/2)*spacing;
    const sx = edge === 0 || edge === 2 ? x+width/2+offset : edge === 1 ? x+width+margin : x-margin;
    const sy = edge === 1 || edge === 3 ? y+height/2+offset : edge === 0 ? y-margin : y+height+margin;
    addEnemy(world,"rice",sx,sy);
  }
  world.linesWavesLeft--;
  world.linesNextWave += interval;
}

function startRing(world) {
  if (world.ringStartedAt !== null) return false;
  world.ringWarnAt = null;
  world.ringStartedAt = world.time;
  const {radius,count,minDistance,pushRadius} = DATA.events.ring;
  const {x,y} = world.player;
  for (let i = 0; i < count && hasSpawnRoom(world); i++) {
    const angle = i*tau/count, dx = Math.cos(angle), dy = Math.sin(angle);
    let sx = clamp(x+dx*radius,0,world.width), sy = clamp(y+dy*radius,0,world.height);
    if (Math.hypot(sx-x,sy-y) < minDistance) {
      // Reflect blocked ray components so the push remains inside the arena.
      const pushX = sx === 0 || sx === world.width ? -dx : dx;
      const pushY = sy === 0 || sy === world.height ? -dy : dy;
      sx = clamp(x+pushX*pushRadius,0,world.width);
      sy = clamp(y+pushY*pushRadius,0,world.height);
    }
    addEnemy(world,"slime",sx,sy);
  }
  speak(world,"ring");
  return true;
}

function addBomb(world, x, y) {
  const item = world.bombs.take();
  if (item) Object.assign(item,{x:clamp(x,0,world.width),y:clamp(y,0,world.height),
    expires:world.time+DATA.items.bomb.life,spriteName:"item-bomb"});
  return item;
}

function attractDust(world) {
  for (const dust of world.dust.items) if (dust.active) dust.attracted = true;
}

function detonateBomb(world, x, y) {
  const {radius,bossDamage,slowLife,shake,effectLife} = DATA.items.bomb;
  const lastTarget = world.enemyOrder;
  for (const enemy of world.enemies.items) {
    if (!enemy.active || enemy.dummy || enemy.order > lastTarget || Math.hypot(enemy.x-x,enemy.y-y) > radius) continue;
    const heavy = isBoss(enemy.type) || enemy.elite;
    strike(world,enemy,heavy ? bossDamage : enemy.hp,x,y,DATA.feel.knockback,heavy);
  }
  attractDust(world);
  const {visual} = world;
  if (visual.slowEnabled) visual.slowRemaining = slowLife;
  shakeWorld(world,shake);
  Object.assign(visual,{bombLife:effectLife,bombX:x,bombY:y});
  world.soundEvents.add("bomb");
}

function collectBombs(world) {
  if (!world.bombs.used) return;
  const {player} = world;
  const reach = DATA.simulation.playerRadius+DATA.items.bomb.size/2;
  for (const item of world.bombs.items) {
    if (!item.active) continue;
    if (world.time >= item.expires) world.bombs.release(item);
    else if (Math.hypot(player.x-item.x,player.y-item.y) <= reach) {
      world.bombs.release(item);
      detonateBomb(world,item.x,item.y);
    }
  }
}

function addHeal(world, x, y) {
  const item = world.heals.take();
  if (item) {
    item.x = x;
    item.y = y;
    item.expires = world.time+DATA.events.heal.life;
  }
  return item;
}

function collectHeals(world) {
  const {player} = world;
  const {amount,radius,effectLife} = DATA.events.heal;
  for (const item of world.heals.items) {
    if (!item.active) continue;
    if (world.time >= item.expires) {
      world.heals.release(item);
    } else if (Math.hypot(player.x-item.x,player.y-item.y) <= radius+DATA.simulation.playerRadius) {
      world.heals.release(item);
      player.hp = Math.min(player.maxHp,player.hp+amount);
      world.healEffect = effectLife;
      world.soundEvents.add("pickup");
      speak(world,"heal");
    }
  }
}

function gainXp(world, value, xpValue = value) {
  const adjusted = xpValue*world.mods.xpMul*(1+passiveBonus(world,"xp"))*kiwamiMultiplier(world,"xp")+world.xpCarry;
  const whole = Math.floor(adjusted);
  world.xp += whole;
  world.xpCarry = adjusted-whole;
  world.dustCollected += value;
  world.resonanceSteps = world.mode === "endless" ? Math.floor(world.dustCollected/DATA.endlessGrowth.dustPerStep) : 0;
}

function dropDust(world, enemy, value = dustValue(enemy),
    x = enemy.x, y = enemy.y, xpValue = value, merge = false) {
  let dust = world.dust.take();
  if (!dust) {
    dust = world.dust.items[0];
    for (const item of world.dust.items) if (item.order < dust.order) dust = item;
    if (merge) {
      dust.xpValue = (dust.xpValue ?? dust.value)+xpValue;
      dust.value += value;
      return;
    }
    gainXp(world,dust.value,dust.xpValue);
    world.soundEvents.add("pickup");
  }
  dust.x = x;
  dust.y = y;
  dust.value = value;
  dust.xpValue = xpValue;
  dust.attracted = false;
  dust.size = enemy.elite || enemy.type === "midboss" ? DATA.events.elite.gemSize : 16;
  dust.order = ++world.dustOrder;
}

function dropFountain(world, enemy, {total,gems}) {
  const x = clamp(enemy.x,0,world.width), y = clamp(enemy.y,0,world.height);
  world.fxEvents.push({type:"fountain",x,y,total});
  const count = gems.reduce((sum,[,amount]) => sum+amount,0);
  let index = 0;
  for (const [value,amount] of gems) {
    for (let i = 0; i < amount; i++) {
      const angle = index++*tau/count;
      const spread = DATA.enemies.boss.gemSpread;
      dropDust(world,enemy,value,clamp(x+Math.cos(angle)*spread,0,world.width),
        clamp(y+Math.sin(angle)*spread,0,world.height),1,true);
    }
  }
}

function collectDust(world, dt) {
  const {player} = world;
  for (const dust of world.dust.items) {
    if (!dust.active) continue;
    const dx = player.x-dust.x, dy = player.y-dust.y;
    const distance = Math.hypot(dx,dy);
    if (!dust.attracted && distance > player.magnet) continue;
    const travel = (dust.attracted ? DATA.simulation.attractedSpeed : DATA.simulation.dustSpeed)*dt;
    if (distance <= DATA.simulation.pickupRadius+travel) {
      gainXp(world,dust.value,dust.xpValue);
      world.dust.release(dust);
      world.soundEvents.add("pickup");
    } else {
      dust.x += dx/distance*travel;
      dust.y += dy/distance*travel;
    }
  }
}

function xpNeeded(level) {
  return DATA.growth.xpStart+(level-1)*DATA.growth.xpPerLevel;
}

const evolutionChoice = id => `evolve-${id}`;
const evolutionChoices = weaponIds.map(evolutionChoice);
const canEvolve = state => state?.level === DATA.maxLevel && !state.evolved;

function checkLevel(world) {
  const needed = xpNeeded(world.level);
  if (world.xp < needed) return;
  world.xp -= needed;
  offerUpgrade(world);
}

function offerUpgrade(world) {
  world.level++;
  const candidates = world.upgradeCandidates;
  candidates.length = 0;
  for (const id of weaponIds) {
    const state = world.enabled.get(id);
    if (state?.evolved || state?.level >= DATA.maxLevel) continue;
    const weight = DATA.growth.focusWeights[state?.level] ?? 1;
    for (let i = 0; i < weight; i++) candidates.push(id);
  }
  const evolutionStart = candidates.length;
  for (let i = 0; i < weaponIds.length; i++) {
    if (canEvolve(world.enabled.get(weaponIds[i]))) candidates.push(evolutionChoices[i]);
  }
  const evolutionCount = candidates.length-evolutionStart;
  for (const id of passiveIds) {
    const level = world.passives.get(id) ?? 0;
    if (level >= DATA.passives[id].max || (!level && world.passives.size >= DATA.passives.slots)) continue;
    for (let i = 0; i < DATA.passives.offerWeight; i++) candidates.push(id);
  }
  const reservedKiwami = Number(world.mode === "endless" && world.level >= 20);
  world.choices.length = 0;
  world.choiceVersion++;
  for (let i = 0; i < DATA.growth.choices-reservedKiwami && candidates.length; i++) {
    const roll = world.random();
    const index = i === 0 && evolutionCount
      ? evolutionStart+Math.floor(roll*evolutionCount)
      : Math.floor(roll*candidates.length);
    const id = candidates[index];
    world.choices.push(id);
    let remaining = 0;
    for (const candidate of candidates) {
      if (candidate !== id) candidates[remaining++] = candidate;
    }
    candidates.length = remaining;
  }
  while (world.choices.length < DATA.growth.choices) {
    world.choices.push(`kiwami-${kiwamiIds[world.kiwamiCursor]}`);
    world.kiwamiCursor = (world.kiwamiCursor+1)%kiwamiIds.length;
  }
  const visual = world.visual;
  visual.happy = presentation.faceHappy;
  visual.levelFlash = presentation.levelLife;
  visual.levelStars.clear();
  for (let i = 0; i < presentation.levelStars; i++) {
    const particle = visual.levelStars.take();
    const angle = i*tau/presentation.levelStars;
    particle.x = world.player.x+Math.cos(angle)*presentation.levelStarRadius;
    particle.y = world.player.y+Math.sin(angle)*presentation.levelStarRadius;
    particle.life = presentation.levelLife;
  }
  world.levelup.x = world.player.x;
  world.levelup.y = world.player.y;
  world.levelup.life = DATA.v4.levelupLife;
  attractDust(world);
  world.soundEvents.add("level");
  setPhase(world,"upgrade");
}

function chooseUpgrade(world, id) {
  if (world.phase !== "upgrade" || !world.choices.includes(id)) return;
  if (id.startsWith("evolve-")) {
    const state = world.enabled.get(id.slice("evolve-".length));
    if (!canEvolve(state)) return;
    state.evolved = true;
    state.next = world.time;
  } else if (DATA.weapons[id]) {
    const level = (world.enabled.get(id)?.level ?? 0)+1;
    const state = world.weaponStates[id];
    state.level = level;
    state.next = world.time;
    state.evolved = false;
    world.enabled.set(id,state);
  } else {
    const [levels,key] = id.startsWith("kiwami-") ? [world.kiwami,id.slice(7)] : [world.passives,id];
    levels.set(key,(levels.get(key) ?? 0)+1);
    recalculatePlayer(world);
  }
  for (const [key,{weapon,passive,level}] of Object.entries(DATA.synergies)) {
    if (world.synergies.has(key) || !world.enabled.get(weapon)?.evolved || world.passives.get(passive) !== level) continue;
    world.synergies.add(key);
    world.synergyEvents.push(key);
    world.soundEvents.add("synergy");
  }
  world.choices.length = 0;
  if (world.draftPending > 0 && --world.draftPending > 0) {
    offerUpgrade(world);
    return;
  }
  setPhase(world,"playing");
  checkLevel(world);
}

function selftestRandom(seed = DATA.selftest.seed) {
  return () => {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/0x100000000;
  };
}

function createAutopilot(random) {
  let heading = 0, nextDecision = 0;
  const move = {x:0,y:0};
  return world => {
    if (world.time < nextDecision) return move;
    nextDecision = world.time+0.10;
    // Follow a loose circuit so the AI keeps moving when no threat is nearby.
    heading = (heading+(random()-0.5)*0.6)%tau;
    const {player,width,height} = world;
    const lookahead = 0.35;
    let target = null, closest = 230;
    for (const dust of world.dust.items) {
      if (!dust.active) continue;
      const distance = Math.hypot(dust.x-player.x,dust.y-player.y);
      if (distance < closest) {
        closest = distance;
        target = dust;
      }
    }
    const around = Math.atan2((player.y-height/2)/height,(player.x-width/2)/width)+0.55;
    const goal = Math.atan2(height/2+Math.sin(around)*height*0.34-player.y,
      width/2+Math.cos(around)*width*0.34-player.x);
    let bestScore = -Infinity;
    for (let i = 0; i < 12; i++) {
      const angle = goal+heading+i*tau/12;
      const dx = Math.cos(angle), dy = Math.sin(angle);
      const x = player.x+dx*player.speed*lookahead, y = player.y+dy*player.speed*lookahead;
      const edge = Math.min(x,y,width-x,height-y);
      let score = Math.min(edge,100)*0.34+Math.cos(angle-goal)*65;
      if (edge < 18) score -= 100;
      if (target) score -= Math.hypot(target.x-x,target.y-y)*0.15;
      for (const enemy of world.enemies.items) {
        if (!enemy.active) continue;
        const ex = player.x-enemy.x, ey = player.y-enemy.y;
        const approach = Math.min(1,DATA.enemies[enemy.type].speed*lookahead/(Math.hypot(ex,ey) || 1));
        const distance = Math.hypot(enemy.x+ex*approach-x,enemy.y+ey*approach-y)-enemy.radius;
        score -= Math.max(0,145-distance)**2/28;
      }
      if (score > bestScore) {
        bestScore = score;
        move.x = dx;
        move.y = dy;
      }
    }
    return move;
  };
}

const upgradePriorities = ["orb","senbei","sugar","vacuum","laser","speed","magnet","marimba","hp","arare","okaki","might","armor","xp"];
function autopilotUpgrade(world) {
  for (const id of world.choices) if (id.startsWith("evolve-")) return id;
  const {player} = world;
  const first = player.hp <= player.maxHp-DATA.growth.heal ? "hp" : "speed";
  if (world.choices.includes(first)) return first;
  for (const id of upgradePriorities) if (world.choices.includes(id)) return id;
  return world.choices[0];
}

function bossResult(world) {
  if (world.bossDefeated) return "ボス撃破！";
  return world.phase === "clear" ? "ボスは倒せなかったけど生き残った！" : "";
}

function gameRecord(world, progress = 1) {
  const time = world.phase === "defeat" ? Math.floor(world.time*10)/10 : world.time;
  return `生存 ${(time*progress).toFixed(1)}秒 ／ 撃破 ${Math.floor(world.kills*progress)}体 ／ Lv ${Math.floor(world.level*progress)}`;
}

Object.assign(Hoshikuzu,{Pool,eliteOptions,lines,enemyBobPhase,enemyPose,checkLevel,collectHeals,dropDust,evolutionChoice,presentation,weaponIds,enemySpriteNames,tau,clamp,damageAt,spawnIntervalAt,hpScaleAt,endlessSpawnIntervalAt,endlessHpScaleAt,gainXp,hurtPlayer,createWorld,createGame,addEnemy,addDummy,bossEntering,strike,advanceWorld,updateVisualFrame,simulate,spawnEnemy,spawnBoss,spawnMidboss,spawnElite,startRush,startLines,startRing,addBomb,addHeal,xpNeeded,setPhase,speak,commentaryLine,chooseUpgrade,growthChoices,fire,selftestRandom,createAutopilot,autopilotUpgrade,bossResult,gameRecord});
}
