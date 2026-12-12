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

const campaign = DATA.campaign;
const branches = Object.fromEntries(Object.entries(campaign.branches).map(([id,change]) =>
  [id,{...DATA.evolutions[id],...change}]));
const evolutionFor = (world,id) => world.enabled?.get(id)?.branch === "B" ? branches[id] : DATA.evolutions[id];
const secondStats = {...DATA.enemies.midboss,burstCount:14,burstEvery:5};
const kingStats = {...DATA.enemies.midboss,burstCount:16,burstEvery:4};
const chapterAt = t => t >= campaign.at[3] ? 3 : t >= campaign.at[2] ? 2 : Number(t >= campaign.at[1]);
const presentation = DATA.presentation;
const juice = DATA.juice;
const effectPools = ["dissolves","trails","notes"];
const weaponIds = Object.keys(DATA.weapons);
const enemySpriteNames = {slime:"enemy-slime",golem:"enemy-golem",rice:"enemy-rice",crow:"enemy-crow",boss:"enemy-boss",
  midboss:"enemy-midboss",split:"enemy-slime",mini:"enemy-slime",charger:"enemy-charger",
  spitter:"enemy-spitter",splitgolem:"enemy-splitgolem",minigolem:"enemy-golem"};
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

function playerStats(world) {
  const {mods} = world;
  return {
    speed:DATA.player.speed*mods.speedMul*(1+passiveBonus(world,"speed"))*kiwamiMultiplier(world,"speed"),
    magnet:DATA.player.magnet+mods.magnetAdd+passiveBonus(world,"magnet")+kiwamiAmount(world,"magnet"),
    maxHp:DATA.player.hp+mods.hpAdd+passiveBonus(world,"hp")+kiwamiAmount(world,"hp")
  };
}

function recalculatePlayer(world) {
  const stats = playerStats(world);
  world.player.hp += stats.maxHp-world.player.maxHp;
  Object.assign(world.player,stats);
}

function damageMultiplier(world) {
  return campaign.power[world.chapter]*(world.mods.mightMul ?? 1)*(1+passiveBonus(world,"might"))*kiwamiMultiplier(world,"might")*
    (1+resonanceBonus(world));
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
    rerolls:campaign.rerolls,exclusions:campaign.exclusions,excluded:new Set(),
    choices:[],choiceVersion:0,upgradeCandidates:[],
    weaponStates:Object.fromEntries(weaponIds.map(id => [id,{level:0,next:0,evolved:false}])),
    stage:options.stage ?? 0,chapter:0,firstAt:null,secondAt:null,golemOrder:0,supports:new Set(),
    dash:{ready:0,end:0,queued:false},heat:null,nextHeat:campaign.heat.first,flow:1,
    field:createField(width,height),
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
      bombLife:0, bombX:0, bombY:0, slowRemaining:0, slowRate:presentation.slowRate,
      attackAt:-Infinity, tilt:0, trailAt:0, laserCharge:0,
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
    rushStartedAt:null, rushNext:Infinity, rushEnd:0, dustOrder:0, xp:0, pickupCount:0,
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
    shake:0, shakeAmplitude:DATA.feel.shake.amplitude, fireFlash:0, soundEvents:new Set(), haptics:new Set()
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
  enemy.second = enemy.enraged = enemy.support = false;
  enemy.type = type;
  enemy.index = index;
  enemy.order = ++world.enemyOrder;
  enemy.charge = type === "charger" ? {phase:"approach",timer:0,dx:0,dy:0} : null;
  enemy.fireTimer = type === "spitter" ? DATA.enemies.spitter.fireInitial : 0;
  enemy.lastShotAt = -Infinity;
  enemy.lastShotVx = enemy.lastShotVy = 0;
  enemy.strafeSign = enemy.order % 2 ? 1 : -1;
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
  enemy.detouring = false;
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
  if (type !== "crow") resolveField(world,enemy,enemy.radius);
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
  const {mediumRadius,largeRadius,small,medium,large} = juice.burstScale;
  const scale = enemy.radius >= largeRadius ? large : enemy.radius >= mediumRadius ? medium : small;
  const count = Math.floor(baseCount*(1+Math.min(combo,capCombo)/capCombo)*scale);
  const speedScale = (combo >= fastCombo ? fastScale : 1)*scale;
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

function knockEnemy(enemy, x, y, impulse, force = false, fullImpulse = false) {
  const dx = enemy.x-x, dy = enemy.y-y;
  const distance = Math.hypot(dx,dy);
  if (enemy.type === "boss" && !fullImpulse) impulse *= DATA.enemies.boss.knockbackScale;
  if (enemy.type === "crow" && !force) impulse = 0;
  enemy.vx = distance ? dx/distance*impulse : impulse;
  enemy.vy = distance ? dy/distance*impulse : 0;
}

function strike(world, enemy, damage, x = world.player.x, y = world.player.y,
    impulse = DATA.feel.knockback, nonlethal = false, forceKnockback = false, cast, fieldDamage = false) {
  if (!enemy.active || (!fieldDamage && bossEntering(world,enemy))) return;
  if (!fieldDamage) damage *= damageMultiplier(world);
  if (cast && bossGrade(enemy)) {
    damage = Math.min(damage,DATA.ultimates.gauge.bossDamageCap-cast.capUsed);
    if (damage <= 0) return;
    cast.capUsed += damage;
    if (cast.serial === world.ult.firedCount) world.ult.capUsed = cast.capUsed;
  }
  if (nonlethal) damage = Math.min(damage,Math.max(0,enemy.hp-1));
  knockEnemy(enemy,x,y,impulse,forceKnockback,fieldDamage);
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
  if (!enemy.dummy && (enemy.elite || enemy.type === "boss")) {
    slowWorld(world,presentation.slowLife,presentation.slowRate);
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
        const charge = scaleUltCharge(world,earnedDust*chargePerDust);
        ult.charge = Math.min(ult.max,ult.charge+charge);
        break;
      }
    }
    if (fountain) dropFountain(world,enemy,fountain);
    else if (dustValue(enemy)) dropDust(world,enemy);
    if (enemy.type === "boss") {
      world.boss = null;
      world.bossDefeated = true;
      world.haptics.add("boss");
      shakeWorld(world,juice.shake.bossKill);
      const x = clamp(enemy.x,0,world.width), y = clamp(enemy.y,0,world.height);
      if (!addBomb(world,x,y)) addHeal(world,x,y);
    } else if (enemy.type === "midboss") {
      if (world.midboss === enemy) world.midboss = world.enemies.items.find(e => e !== enemy && e.active && e.type === "midboss") ?? null;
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
  if (enemy.dummy) return;
  if (enemy.elite) {
    addHitStop(world,juice.hitStop.elite);
    shakeWorld(world,juice.shake.eliteKill);
  }
  if (enemy.type === "split") splitEnemy(world,enemy);
  if (enemy.type === "splitgolem") splitGolem(world,enemy);
  world.enemies.release(enemy);
  return true;
}

function splitGolem(world, enemy) {
  const {childCount,childOffset} = DATA.enemies.splitgolem;
  for (let i = 0; i < childCount && hasSpawnRoom(world); i++) {
    const angle = i*tau/childCount;
    addEnemy(world,"minigolem",enemy.x+Math.cos(angle)*childOffset,enemy.y+Math.sin(angle)*childOffset);
  }
  world.soundEvents.add("split");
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

function addHitStop(world, duration) {
  if (world.hitStopEnabled) world.hitStop = Math.min(DATA.feel.maxStop,world.hitStop+duration);
}

// Consume pause time before taking another fixed step, including within a frame
// with several steps queued. Rendering continues with the last simulation state.
function consumeHitStop(world, budget) {
  const paused = Math.min(world.hitStop,budget);
  world.hitStop -= paused;
  world.pausedTime += paused;
  return budget-paused;
}

function slowWorld(world, duration, rate) {
  const {visual} = world;
  if (visual.slowEnabled && duration >= visual.slowRemaining) {
    visual.slowRemaining = duration;
    visual.slowRate = rate;
  }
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
    const rate = frameRate*(slow ? visual.slowRate : 1);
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
    if (accelerated) Hoshikuzu.observeSelftestStep?.(world);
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
  shot.crateHits = null;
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
    const {dustPull} = DATA.synergies.bigSuction;
    const {viewWidth,viewHeight} = DATA.WORLD;
    const halfWidth = viewWidth/2+64, halfHeight = viewHeight/2+64;
    range = vacuumRange(world,range);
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
  damageCratesInArea(world,x,y,range,damage);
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
  const distance = target ? Math.hypot(target.x-shot.x,target.y-shot.y) : shot.length;
  const reach = evolution ? distance : Math.max(shot.length,distance);
  const hit = clipBeam(world,shot.x,shot.y,dx,dy,reach);
  if (hit) shot.length = reach*hit.time;
  if (evolution) {
    if (!hit && target) shot.length = distance;
    if (!hit && target?.active) strike(world,target,damage);
  } else {
    for (const enemy of world.enemies.items) {
      if (!enemy.active) continue;
      const x = enemy.x-shot.x, y = enemy.y-shot.y;
      const along = x*dx+y*dy;
      if (along >= -enemy.radius && along <= (hit ? shot.length : reach+enemy.radius) &&
          Math.abs(x*dy-y*dx) <= enemy.radius + DATA.tuning.laserWidth) strike(world,enemy,damage);
    }
  }
  if (hit) damageCrate(world,hit.item,damage*damageMultiplier(world));
}

function clipBeam(world,x,y,cos,sin,length) {
  return firstObstacle(world,x,y,cos*length,sin*length);
}

const attacks = {
  senbei(world, level, damage, evolution) {
    const count = weaponCount(world,"senbei",level,evolution);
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
    wave.evolution = evolution;
    wave.at = world.time+evolution.secondDelay;
    wave.damage = secondPulseDamage(damage,evolution);
  },
  marimba(world, level, damage, evolution) {
    for (let i = 0; i < weaponCount(world,"marimba",level,evolution); i++) {
      newShot(world,"marimba",world.random()*tau,damage,DATA.tuning.noteLife,evolution);
    }
  },
  orb(world, level, damage, evolution) {
    for (const shot of world.shots.items) {
      if (shot.active && shot.kind === "orb") world.shots.release(shot);
    }
    const count = weaponCount(world,"orb",level,evolution);
    const range = evolution?.range ?? DATA.weapons.orb.range;
    for (const enemy of world.enemies.items) enemy.orbReady = world.time;
    for (const item of world.field.obstacles) if (item.alive) item.orbReady = world.time;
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
    for (let i = 0; i < weaponCount(world,"laser",level,evolution); i++) {
      laserBeam(world,i === 0 ? target : second || target,damage,evolution,
        i === 0 ? -8 : 8);
    }
  },
  arare(world, level, damage, evolution) {
    const count = weaponCount(world,"arare",level,evolution);
    for (let i = 0; i < count; i++) launchMissile(world,damage,evolution);
  },
  okaki(world, level, damage, evolution) {
    const count = weaponCount(world,"okaki",level,evolution);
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
        if (bossEntering(world,enemy) || firstObstacle(world,player.x,player.y,dx,dy)) continue;
        strike(world,enemy,damage);
        if (evolution && enemy.active) enemy.slowUntil = world.time+evolution.slowLife;
      }
    }
    for (const {item} of nearbyCrates(world,player.x,player.y,weapon.range)) {
      if (item.alive && boxInSpray(player,weapon,item)) damageCrate(world,item,damage*damageMultiplier(world));
    }
  }
};

function boxInSpray(player,weapon,item) {
  const left = item.x-item.w/2, right = item.x+item.w/2;
  const top = item.y-item.h/2, bottom = item.y+item.h/2;
  const nearest = [clamp(player.x,left,right),clamp(player.y,top,bottom)];
  const cos = Math.cos(player.angle), sin = Math.sin(player.angle);
  for (const [x,y] of [nearest,[left,top],[left,bottom],[right,top],[right,bottom]]) {
    const dx = x-player.x, dy = y-player.y, distance = Math.hypot(dx,dy);
    if (distance <= weapon.range && dx*cos+dy*sin >= distance*Math.cos(weapon.spread/2)) return true;
  }
  return [-1,1].some(side => {
    const angle = player.angle+side*weapon.spread/2;
    return segmentBoxTime(player.x,player.y,Math.cos(angle)*weapon.range,Math.sin(angle)*weapon.range,
      left,right,top,bottom) !== Infinity;
  });
}

function fire(world, id, level, evolved = false) {
  world.visual.attackAt = world.time;
  if (id === "senbei" || id === "marimba" || id === "laser") {
    world.fireFlash = DATA.feel.fireFlash;
  }
  const evolution = evolved ? evolutionFor(world,id) : undefined;
  if (evolution) {
    for (const shot of world.shots.items) {
      if (shot.active && shot.kind === id && !shot.evolution && !shot.ultCast) world.shots.release(shot);
    }
  }
  attacks[id](world,level,weaponDamage(id,level,evolution),evolution);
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

  query(x, y, radius, verticalRadius = radius) {
    const reach = radius+this.maxRadius, verticalReach = verticalRadius+this.maxRadius;
    const left = collisionCell(x-reach), right = collisionCell(x+reach);
    const candidates = this.candidates;
    candidates.length = 0;
    let buckets = 0;
    for (let cy = collisionCell(y-verticalReach); cy <= collisionCell(y+verticalReach); cy++) {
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

const obstacleGrids = new WeakMap();
const fieldGimmicks = new WeakMap();
const blocks = item => item.alive !== false;

function createField(width,height) {
  const {obstacles,crate,vents,kilnGimmick,ventGimmick} = DATA.field;
  const copies = obstacles.map(item => item.type === "crate" ? {...item,hp:crate.hp,alive:true} : {...item});
  const insideWorld = item => item.x >= 0 && item.y >= 0 && item.x <= width && item.y <= height;
  const kilns = copies.filter(item => item.type === "kiln");
  const phases = (items,config,vent = false) => Object.fromEntries(items.map(({id},index) => [id,{
    phase:"idle",timer:config.period+index*config.offsetPerIndex-config.telegraph,
    ...(vent ? {spawned:0} : {})
  }]));
  const field = {obstacles:copies,kilns:phases(kilns,kilnGimmick),vents:phases(vents,ventGimmick,true)};
  const grid = new CollisionGrid();
  grid.build(copies.flatMap((item,index) => item.decorative || !insideWorld(item) ? [] : [{
    x:item.x,y:item.y,radius:Math.max(item.w,item.h)/2,index,item
  }]));
  obstacleGrids.set(field,grid);
  fieldGimmicks.set(field,{kilns:kilns.filter(insideWorld),vents:vents.filter(insideWorld)});
  return field;
}

function boxDistanceSquared(x,y,item) {
  const dx = Math.max(0,Math.abs(x-item.x)-item.w/2);
  const dy = Math.max(0,Math.abs(y-item.y)-item.h/2);
  return dx*dx+dy*dy;
}

function resolveField(world,body,radius) {
  const grid = obstacleGrids.get(world.field);
  const startX = body.x, startY = body.y;
  for (let pass = 0; pass < 8; pass++) {
    let pushed = false;
    for (const {item} of grid.query(body.x,body.y,radius)) {
      if (!blocks(item)) continue;
      const x = body.x-item.x, y = body.y-item.y;
      const halfW = item.w/2, halfH = item.h/2;
      const dx = x-clamp(x,-halfW,halfW), dy = y-clamp(y,-halfH,halfH);
      const distanceSquared = dx*dx+dy*dy;
      if (distanceSquared >= radius*radius-1e-8) continue;
      if (distanceSquared > 0) {
        const scale = radius/Math.sqrt(distanceSquared)-1;
        body.x += dx*scale;
        body.y += dy*scale;
      } else if (halfW-Math.abs(x) <= halfH-Math.abs(y)) {
        body.x = item.x+(Math.sign(x) || 1)*(halfW+radius);
      } else {
        body.y = item.y+(Math.sign(y) || 1)*(halfH+radius);
      }
      pushed = true;
    }
    if (!pushed) return;
  }
  // At a crate seam, two minimum translations can push back into each other.
  // Test the four exits from the nearby cluster and keep the shortest clear one.
  const nearby = grid.query(startX,startY,3*radius+64).filter(({item}) => blocks(item));
  let best = Infinity;
  for (const {item} of nearby) {
    for (const [x,y] of [[item.x-item.w/2-radius,startY],[item.x+item.w/2+radius,startY],
      [startX,item.y-item.h/2-radius],[startX,item.y+item.h/2+radius]]) {
      const distance = Math.hypot(x-startX,y-startY);
      if (distance >= best || grid.query(x,y,radius).some(({item}) =>
        blocks(item) && boxDistanceSquared(x,y,item) < radius*radius-1e-8)) continue;
      best = distance;
      body.x = x;
      body.y = y;
    }
  }
}

function segmentBoxTime(x,y,dx,dy,left,right,top,bottom) {
  let enter = 0, exit = 1;
  if (dx) {
    const a = (left-x)/dx, b = (right-x)/dx;
    enter = Math.max(enter,Math.min(a,b));
    exit = Math.min(exit,Math.max(a,b));
  } else if (x < left || x > right) return Infinity;
  if (dy) {
    const a = (top-y)/dy, b = (bottom-y)/dy;
    enter = Math.max(enter,Math.min(a,b));
    exit = Math.min(exit,Math.max(a,b));
  } else if (y < top || y > bottom) return Infinity;
  return enter <= exit ? enter : Infinity;
}

function segmentCircleTime(x,y,dx,dy,cx,cy,radius) {
  const ox = x-cx, oy = y-cy;
  const c = ox*ox+oy*oy-radius*radius;
  if (c <= 0) return 0;
  const b = ox*dx+oy*dy;
  const discriminant = b*b-(dx*dx+dy*dy)*c;
  if (b >= 0 || discriminant < 0) return Infinity;
  const entry = c/(-b+Math.sqrt(discriminant));
  return entry <= 1 ? entry : Infinity;
}

function firstObstacle(world,x,y,dx,dy,radius = 0,excluded) {
  let hit = null, time = Infinity;
  const grid = obstacleGrids.get(world.field);
  for (const {item} of grid.query(x+dx/2,y+dy/2,Math.abs(dx)/2+radius,Math.abs(dy)/2+radius)) {
    if (item === excluded || !blocks(item)) continue;
    const left = item.x-item.w/2, right = item.x+item.w/2;
    const top = item.y-item.h/2, bottom = item.y+item.h/2;
    // A swept circle intersects the two expanded strips or a corner circle.
    let at = segmentBoxTime(x,y,dx,dy,left-radius,right+radius,top,bottom);
    if (radius) {
      at = Math.min(at,segmentBoxTime(x,y,dx,dy,left,right,top-radius,bottom+radius));
      for (const cx of [left,right]) {
        for (const cy of [top,bottom]) {
          at = Math.min(at,segmentCircleTime(x,y,dx,dy,cx,cy,radius));
        }
      }
    }
    if (at < time) {
      time = at;
      hit = item;
    }
  }
  return hit && {item:hit,time};
}

function damageCrate(world,item,damage) {
  if (!item.alive) return;
  item.hp = Math.max(0,item.hp-damage);
  if (item.hp > 0) return;
  item.alive = false;
  const {gems,gemValue,onigiriChance} = DATA.field.crate;
  for (let i = 0; i < gems; i++) dropDust(world,item,gemValue);
  if (world.random() < onigiriChance) addHeal(world,item.x,item.y);
}

function nearbyCrates(world,x,y,radius) {
  return obstacleGrids.get(world.field).query(x,y,radius);
}

function damageCratesInArea(world,x,y,radius,damage,excluded) {
  const effective = damage*damageMultiplier(world);
  for (const {item} of nearbyCrates(world,x,y,radius)) {
    if (item !== excluded && item.alive && boxDistanceSquared(x,y,item) <= radius*radius) {
      damageCrate(world,item,effective);
    }
  }
}

function eruptKiln(world,kiln,config) {
  const {x,y} = kiln;
  const {radius,enemyBaseDamage,knockback,playerDamage,crateDamage} = config;
  const scale = (world.mode === "endless" ? endlessHpScaleAt : hpScaleAt)(world.time);
  const lastTarget = world.enemyOrder;
  for (const enemy of world.enemies.items) {
    if (!enemy.active || enemy.order > lastTarget || Math.hypot(enemy.x-x,enemy.y-y) > radius) continue;
    strike(world,enemy,enemyBaseDamage*scale,x,y,knockback,false,true,undefined,true);
  }
  const playerDistance = Math.hypot(world.player.x-x,world.player.y-y);
  if (playerDistance <= radius) hurtPlayer(world,playerDamage,true,true);
  if (playerDistance <= juice.shake.kilnRange) shakeWorld(world,juice.shake.kiln);
  for (const {item} of nearbyCrates(world,x,y,radius)) {
    if (Math.hypot(item.x-x,item.y-y) <= radius) damageCrate(world,item,crateDamage);
  }
}

function startFieldTelegraph(world,state,duration) {
  state.phase = "telegraph";
  state.timer += duration;
  world.soundEvents.add("fieldWarn");
}

function triggerFieldTelegraphs(world,collection) {
  const config = collection === "kilns" ? DATA.field.kilnGimmick : DATA.field.ventGimmick;
  for (const state of Object.values(world.field[collection])) {
    state.timer = 0;
    startFieldTelegraph(world,state,config.telegraph);
  }
}

function updateField(world,dt) {
  const {field} = world;
  const {kilnGimmick,ventGimmick} = DATA.field;
  const {kilns,vents} = fieldGimmicks.get(field);
  for (const kiln of kilns) {
    const state = field.kilns[kiln.id];
    if (state.phase === "erupt") {
      state.phase = "idle";
      state.timer += kilnGimmick.period-kilnGimmick.telegraph;
    }
    state.timer -= dt;
    if (state.timer > 1e-9) continue;
    if (state.phase === "idle") {
      startFieldTelegraph(world,state,kilnGimmick.telegraph);
    } else {
      state.phase = "erupt";
      eruptKiln(world,kiln,kilnGimmick);
    }
  }
  for (const vent of vents) {
    const state = field.vents[vent.id];
    const {period,telegraph,eruptDuration,gemCount,spreadRadius} = ventGimmick;
    state.timer -= dt;
    if (state.phase !== "erupt" && state.timer <= 1e-9) {
      if (state.phase === "idle") {
        startFieldTelegraph(world,state,telegraph);
      } else {
        state.phase = "erupt";
        state.timer += eruptDuration;
        state.spawned = 0;
      }
    }
    if (state.phase !== "erupt") continue;
    const due = Math.min(gemCount,Math.floor((eruptDuration-state.timer+1e-9)*gemCount/eruptDuration));
    while (state.spawned < due) {
      const angle = world.random()*tau, spread = Math.sqrt(world.random())*spreadRadius;
      dropDust(world,vent,1,vent.x+Math.cos(angle)*spread,vent.y+Math.sin(angle)*spread);
      state.spawned++;
    }
    if (state.timer <= 1e-9) {
      state.phase = "idle";
      state.timer += period-telegraph-eruptDuration;
    }
  }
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
    const fromX = shot.x, fromY = shot.y;
    let radius;
    let damage = shot.damage;
    if (shot.kind === "senbei" || shot.kind === "ultdrill") {
      const drill = shot.kind === "ultdrill" ? DATA.ultimates.senbei : null;
      const returnScale = shot.evolution?.returnScale ?? 1;
      const turnAfter = DATA.tuning.turnAfter/returnScale;
      const returning = shot.age >= turnAfter;
      const speed = DATA.tuning.senbeiSpeed*(drill?.speedScale ?? (returning ? returnScale : 1));
      if (returning) {
        if (!drill) damage = returnDamage(world,damage);
        if (!drill && previousAge < turnAfter) {
          shot.hit.fill(0);
          shot.crateHits?.clear();
        }
        const dx = player.x-shot.x, dy = player.y-shot.y;
        if (Math.hypot(dx,dy) <= speed*dt) {
          if (!drill || --shot.tripsLeft === 0) {
            world.shots.release(shot);
          } else {
            Object.assign(shot,{x:player.x,y:player.y,age:0,angle:aim(world)});
            shot.hit.fill(0);
            shot.crateHits?.clear();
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
    const dx = shot.x-fromX, dy = shot.y-fromY;
    const projectile = shot.kind === "marimba" || shot.kind === "arare";
    const hit = projectile ? firstObstacle(world,fromX,fromY,dx,dy,radius) : null;
    if (!projectile) hitCratesWithShot(world,shot,radius,damage);
    if (useGrid && indexedOrder !== world.enemyOrder) {
      grid = collisionGrid(world);
      indexedOrder = world.enemyOrder;
    }
    let candidates = grid?.query(shot.x,shot.y,radius+(hit ? Math.hypot(dx,dy) : 0)) ?? enemies.items;
    if (hit) {
      let beforeWall = null, first = hit.time;
      for (const enemy of candidates) {
        if (!enemy.active || bossEntering(world,enemy)) continue;
        const at = segmentCircleTime(fromX,fromY,dx,dy,enemy.x,enemy.y,enemy.radius+radius);
        if (at >= first) continue;
        first = at;
        beforeWall = enemy;
      }
      if (!beforeWall) {
        damageCrate(world,hit.item,damage*damageMultiplier(world));
        if (shot.kind === "arare") {
          missileBlast(world,shot,fromX+dx*hit.time,fromY+dy*hit.time,world.enemyOrder,hit.item);
        }
        shots.release(shot);
        continue;
      }
      shot.x = fromX+dx*first;
      shot.y = fromY+dy*first;
      candidates = [beforeWall];
    }
    let cursor = 0;
    while (cursor < candidates.length) {
      const enemy = candidates[cursor++];
      if (!enemy.active || shot.hit[enemy.index] || bossEntering(world,enemy)) continue;
      if (!hit && Math.hypot(enemy.x-shot.x,enemy.y-shot.y) > radius + enemy.radius) continue;
      if (shot.kind === "orb") {
        if (world.time < enemy.orbReady) continue;
        enemy.orbReady = world.time + DATA.tuning.orbHitInterval;
      } else {
        shot.hit[enemy.index] = 1;
      }
      const lastTarget = world.enemyOrder;
      const killed = shot.ultCast ? ultDamage(world,shot.ultCast,enemy,damage) : strike(world,enemy,damage);
      if (shot.kind === "arare") {
        missileBlast(world,shot,enemy.x,enemy.y,lastTarget,null,enemy,killed);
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

function missileBlast(world,shot,x,y,lastTarget,impact,directTarget,directKill) {
  const config = shot.ultCast ? DATA.ultimates.arare : shot.evolution;
  const sonic = world.synergies.has("sonicArare") && !shot.missileChild;
  let split = sonic && directKill ? missileSplit(directTarget) : null;
  if (config?.blastRadius) {
    const splash = shot.damage*config.blastScale;
    damageCratesInArea(world,x,y,config.blastRadius,splash,impact);
    for (const enemy of world.enemies.items) {
      if (!enemy.active || enemy === directTarget || enemy.order > lastTarget ||
          Math.hypot(enemy.x-x,enemy.y-y) > config.blastRadius) continue;
      const killed = shot.ultCast ? ultDamage(world,shot.ultCast,enemy,splash) : strike(world,enemy,splash);
      if (sonic && killed && !split) split = missileSplit(enemy);
    }
  }
  if (split) launchMissile(world,shot.damage*DATA.synergies.sonicArare.childScale,
    shot.evolution,shot.ultCast,split);
}

function missileSplit(enemy) {
  return {x:enemy.x,y:enemy.y,order:enemy.order,enemy};
}

function hitCratesWithShot(world,shot,radius,damage) {
  for (const {item} of nearbyCrates(world,shot.x,shot.y,radius)) {
    if (!item.alive || boxDistanceSquared(shot.x,shot.y,item) > radius*radius) continue;
    if (shot.kind === "orb") {
      if (world.time < (item.orbReady ?? 0)) continue;
      item.orbReady = world.time+DATA.tuning.orbHitInterval;
    } else {
      shot.crateHits ??= new Set();
      if (shot.crateHits.has(item)) continue;
      shot.crateHits.add(item);
    }
    damageCrate(world,item,damage*damageMultiplier(world));
  }
}

function positionSatellites(world, dt) {
  const {satellites,evolution} = world.okaki;
  const weapon = DATA.weapons.okaki;
  const range = evolution?.range ?? weapon.range;
  const size = satelliteSize(world,evolution?.size ?? weapon.size);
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
  for (const {x,y,size} of satellites) {
    for (const {item} of nearbyCrates(world,x,y,size/2)) {
      if (!item.alive || world.time < (item.okakiReady ?? 0) || boxDistanceSquared(x,y,item) > (size/2)**2) continue;
      item.okakiReady = world.time+weapon.hitInterval;
      damageCrate(world,item,damage*damageMultiplier(world));
    }
  }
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
  addHitStop(world,juice.hitStop.ult);
  shakeWorld(world,juice.shake.ult);
  slowWorld(world,juice.ultPunch.slowLife,juice.ultPunch.slowRate);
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
  damageCratesInArea(world,x,y,radius,damage);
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
      for (const {item} of nearbyCrates(world,player.x,player.y,cast.radius)) {
        if (!item.alive || world.time < (item.okakiReady ?? 0) ||
            boxDistanceSquared(player.x,player.y,item) > cast.radius**2 ||
            Math.hypot(Math.abs(player.x-item.x)+item.w/2,Math.abs(player.y-item.y)+item.h/2) < cast.radius) continue;
        item.okakiReady = world.time+config.hitInterval;
        damageCrate(world,item,config.damage*damageMultiplier(world));
      }
      const lastTarget = world.enemyOrder;
      for (const enemy of world.enemies.items) {
        if (!enemy.active || enemy.order > lastTarget || world.time < enemy.okakiReady || bossEntering(world,enemy) ||
            Math.abs(Math.hypot(enemy.x-player.x,enemy.y-player.y)-cast.radius) > enemy.radius) continue;
        enemy.okakiReady = world.time+config.hitInterval;
        ultDamage(world,cast,enemy,config.damage);
      }
    } else if (cast.weapon === "vacuum") {
      const radius = config.range*cast.t/cast.duration;
      cast.crateHits ??= new Set();
      for (const {item} of nearbyCrates(world,cast.x,cast.y,radius)) {
        if (!item.alive || cast.crateHits.has(item) || boxDistanceSquared(cast.x,cast.y,item) > radius*radius) continue;
        cast.crateHits.add(item);
        damageCrate(world,item,config.damage*damageMultiplier(world));
      }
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
        const hit = cast.weapon === "laser" && clipBeam(world,player.x,player.y,cos,sin,config.length);
        const reach = hit ? config.length*hit.time : config.length;
        for (const enemy of world.enemies.items) {
          if (!enemy.active || enemy.order > lastTarget) continue;
          if (cast.weapon === "sugar") {
            if (!firstObstacle(world,player.x,player.y,enemy.x-player.x,enemy.y-player.y)) {
              ultDamage(world,cast,enemy,config.dps*config.tickInterval);
            }
          } else {
            const dx = enemy.x-player.x, dy = enemy.y-player.y;
            const along = dx*cos+dy*sin;
            const across = Math.abs(dy*cos-dx*sin);
            if (along >= 0 && along <= reach && across <= config.width/2) {
              ultDamage(world,cast,enemy,config.tickDamage);
            }
          }
        }
        if (hit) damageCrate(world,hit.item,config.tickDamage*damageMultiplier(world));
        if (cast.weapon === "sugar") {
          const damage = config.dps*config.tickInterval*damageMultiplier(world);
          const visibleCrates = world.field.obstacles.filter(item => item.alive &&
            !firstObstacle(world,player.x,player.y,item.x-player.x,item.y-player.y,0,item));
          for (const item of visibleCrates) damageCrate(world,item,damage);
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

function stageEvent(world) {
  if (world.stage === 1) {
    const {x,y} = world.player;
    world.heat = {x,y,at:world.time+campaign.heat.warning};
    world.soundEvents.add("warn");
  } else attractDust(world);
}

function resetDemoStage(world, chapter) {
  const {first,every} = campaign.heat;
  world.heat = null;
  world.nextHeat = first+Math.max(0,Math.ceil((world.time-first)/every))*every;
  if (chapter !== undefined) {
    world.chapter = 0;
    world.rushStartedAt = null;
    world.rushNext = Infinity;
    world.rushEnd = 0;
    if (chapter === 1) startRush(world);
    for (const dust of world.dust.items) if (dust.active) dust.attracted = false;
  }
  updateStage(world);
}

function updateStage(world) {
  const chapter = chapterAt(world.time);
  if (chapter === 1 && world.chapter === 0) stageEvent(world);
  world.chapter = chapter;
  if (world.stage === 1) {
    if (world.time >= world.nextHeat) {
      stageEvent(world);
      world.nextHeat += campaign.heat.every;
    }
    const h = world.heat;
    if (h && world.time >= h.at) {
      world.heat = null;
      if (Math.hypot(h.x-world.player.x,h.y-world.player.y) <= campaign.heat.radius)
        hurtPlayer(world,campaign.heat.damage,false,true);
    }
  }
  world.flow = Math.floor(world.time/campaign.flow.period)%2 ? -1 : 1;
}

function spawnSecond(world) {
  if (world.secondAt !== null) return false;
  const enemy = spawnMidboss(world,{cycle:true,second:true,hpScale:1.3});
  if (!enemy) return false;
  enemy.second = true;
  enemy.nextBurst = enemy.entryEnd+secondStats.burstEvery;
  world.secondAt = world.time;
  return enemy;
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
    if (world.time >= campaign.second && world.time < DATA.difficulty.duration && world.secondAt === null) spawnSecond(world);
    scheduleWaves(world);
    if (world.time >= world.nextSpawn && spawnEnemy(world)) {
      const intervalAt = world.mode === "endless" ? endlessSpawnIntervalAt : spawnIntervalAt;
      world.nextSpawn = world.time+intervalAt(world.time)/campaign.frequency[chapterAt(world.time)];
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
  const {dash} = world, config = campaign.dash;
  if (dash.queued && world.time >= dash.ready) {
    const angle = move.x || move.y ? Math.atan2(move.y,move.x) : player.angle;
    Object.assign(dash,{x:Math.cos(angle),y:Math.sin(angle),end:world.time+config.life,ready:world.time+config.cooldown});
    player.invulnerableUntil = Math.max(player.invulnerableUntil,world.time+config.guard);
  }
  dash.queued = false;
  const dashing = world.time < dash.end;
  if (dashing) move = dash;
  const length = Math.hypot(move.x,move.y);
  world.movingPlayer = length > 0;
  const radius = DATA.simulation.playerRadius;
  const speed = dashing ? config.speed : player.speed ?? DATA.player.speed;
  if (length) {
    player.angle = Math.atan2(move.y,move.x);
    // Endless speed upgrades can eventually move farther than a crate in one tick.
    const segments = Math.max(1,Math.ceil(speed*dt/(collisionCellSize/3)));
    const dx = move.x/length*speed*dt/segments, dy = move.y/length*speed*dt/segments;
    for (let i = 0; i < segments; i++) {
      player.x = clamp(player.x+dx,radius,world.width-radius);
      player.y = clamp(player.y+dy,radius,world.height-radius);
      resolveField(world,player,radius);
    }
  } else {
    resolveField(world,player,radius);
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
  updateStage(world);
  if (world.phase === "defeat") return;
  // Demo cleanup may release pooled enemies without going through strike.
  for (const source of world.supports) {
    if (!source.active || !source.support) world.supports.delete(source);
  }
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
    if (!enemy.dummy && !isBoss(enemy.type)) {
      speed *= campaign.speed[world.chapter];
      if (world.supports.size) for (const source of world.supports) {
        if (source !== enemy && (enemy.x-source.x)**2+(enemy.y-source.y)**2 <= campaign.aura.radius**2) {
          speed *= campaign.aura.speed;
          break;
        }
      }
    }
    if (world.time < enemy.slowUntil) speed *= DATA.evolutions.sugar.slowScale;
    let directionX = distance ? dx/distance : 0;
    let directionY = distance ? dy/distance : 0;
    let knockback = true;
    let charging = false;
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
        resolveField(world,enemy,enemy.radius);
        continue;
      }
      if (enemy.entryEnd && !enemy.entryLanded) {
        enemy.y = enemy.entryTo;
        enemy.entryLanded = true;
        resolveField(world,enemy,enemy.radius);
        continue;
      }
      if (enemy.type === "midboss") {
        updateMidbossBurst(world,enemy,enemy.second ? secondStats : type);
      } else {
        if (!enemy.enraged && enemy.hp <= enemy.maxHp/2) {
          enemy.enraged = true;
          enemy.nextBurst = world.time;
        }
        if (enemy.enraged) updateMidbossBurst(world,enemy,kingStats);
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
    } else if (!enemy.dummy && enemy.charge) {
      const {charge} = enemy;
      switch (charge.phase) {
        case "approach":
          if (distance > type.range) break;
          charge.phase = "windup";
          charge.timer = type.windup;
          speed = 0;
          knockback = false;
          break;
        case "windup":
          speed = 0;
          knockback = false;
          charge.timer -= dt;
          if (charge.timer <= 1e-9) {
            charge.phase = "dash";
            charge.timer = type.dashLife;
            charge.dx = directionX;
            charge.dy = directionY;
          }
          break;
        case "dash":
          charging = true;
          speed = type.dashSpeed;
          directionX = charge.dx;
          directionY = charge.dy;
          knockback = false;
          break;
        case "stun":
          speed = 0;
          knockback = false;
          charge.timer -= dt;
          if (charge.timer <= 1e-9) {
            charge.phase = "rest";
            charge.timer = type.rest;
          }
          break;
        case "rest":
          speed *= type.restSpeed;
          charge.timer -= dt;
          if (charge.timer <= 1e-9) {
            charge.phase = "approach";
            charge.timer = 0;
          }
          break;
      }
    } else if (!enemy.dummy && enemy.type === "spitter") {
      enemy.fireTimer -= dt;
      if (enemy.fireTimer <= 1e-9) {
        enemy.fireTimer += type.fireInterval;
        if (distance <= type.fireRange) spawnEnemyShot(world,enemy,type,Math.atan2(dy,dx));
      }
      if (distance < type.near) {
        directionX = -directionX;
        directionY = -directionY;
      } else if (distance <= type.far) {
        [directionX,directionY] = [-directionY*enemy.strafeSign,directionX*enemy.strafeSign];
      }
    }
    if (whiteout && !charging) speed *= DATA.ultimates.sugar.slowScale;
    const beforeX = enemy.x, beforeY = enemy.y;
    enemy.moveX = directionX*speed + (knockback ? enemy.vx : 0);
    enemy.moveY = directionY*speed + (knockback ? enemy.vy : 0);
    enemy.x += enemy.moveX*dt;
    enemy.y += enemy.moveY*dt;
    if (enemy.type === "crow" && (enemy.x < enemy.flightLeft-type.exitMargin || enemy.x > enemy.flightRight+type.exitMargin ||
        enemy.y < enemy.flightTop-type.exitMargin || enemy.y > enemy.flightBottom+type.exitMargin)) {
      world.enemies.release(enemy);
      continue;
    }
    if (enemy.dummy || charging) {
      enemy.x = clamp(enemy.x,enemy.radius,world.width-enemy.radius);
      enemy.y = clamp(enemy.y,enemy.radius,world.height-enemy.radius);
    }
    if (enemy.type !== "crow") {
      const attemptedX = enemy.x, attemptedY = enemy.y;
      resolveField(world,enemy,enemy.radius);
      const pushX = enemy.x-attemptedX, pushY = enemy.y-attemptedY;
      const push = Math.hypot(pushX,pushY);
      // Start on near-normal hits and keep the same side until the pushout clears.
      enemy.detouring = !charging && push > 1e-8 && speed > 0 &&
        (enemy.detouring || Math.abs(pushX*directionY-pushY*directionX) <= push*0.05);
      if (enemy.detouring) {
        const side = enemy.order % 2 ? 1 : -1;
        const tangentStep = side*speed*dt/push;
        enemy.x -= pushY*tangentStep;
        enemy.y += pushX*tangentStep;
        resolveField(world,enemy,enemy.radius);
      }
    }
    if (charging) {
      const {charge} = enemy;
      charge.timer -= dt;
      if (Math.hypot(enemy.x-beforeX,enemy.y-beforeY) < speed*dt*0.1) {
        charge.phase = "stun";
        charge.timer = type.stun;
      } else if (charge.timer <= 1e-9) {
        charge.phase = "rest";
        charge.timer = type.rest;
      }
    }
    if (!enemy.dummy && world.game && world.time >= player.invulnerableUntil) {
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
  updateField(world,dt);
  if (world.phase === "defeat") return;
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
    const evolution = wave.evolution ?? DATA.evolutions.vacuum;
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

function hurtPlayer(world, damage, contact = true, fieldDamage = false) {
  const {player,visual} = world;
  if (!world.game || world.time < player.invulnerableUntil) return false;
  if (contact && !fieldDamage && world.synergies.has("ironWall") && world.time >= world.guardReadyAt) {
    world.guardFlashAt = world.time;
    world.guardReadyAt = world.time+DATA.synergies.ironWall.guardInterval;
    return false;
  }
  const previousHp = player.hp;
  player.hp = Math.max(0,player.hp-applyArmor(world,damage,contact));
  if (player.hp < previousHp) world.haptics.add("hurt");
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

function spawnEnemyShot(world, enemy, stats, angle) {
  const shot = world.enemyShots.take();
  if (!shot) return false;
  Object.assign(shot,{x:enemy.x,y:enemy.y,vx:Math.cos(angle)*stats.shotSpeed,
    vy:Math.sin(angle)*stats.shotSpeed,radius:stats.shotRadius,
    damage:stats.shotDamage,life:stats.shotLife});
  if (enemy.type === "spitter") {
    enemy.lastShotAt = world.time;
    enemy.lastShotVx = shot.vx;
    enemy.lastShotVy = shot.vy;
  }
  return true;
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
    if (!spawnEnemyShot(world,enemy,stats,phase+i*tau/stats.burstCount)) break;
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
    if (firstObstacle(world,shot.x,shot.y,shot.vx*dt,shot.vy*dt,shot.radius)) {
      enemyShots.release(shot);
      continue;
    }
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
    enabled:new Map(), lineCounts:lineCounts ?? {}
  });
  const first = weaponIds.includes(options?.starter) ? options.starter : "senbei";
  world.weaponStates[first].level = 1;
  world.enabled.set(first,world.weaponStates[first]);
  world.draftPending = world.mods.startLevel;
  if (world.draftPending > 0) offerUpgrade(world);
  return world;
}

function hasSpawnRoom(world) {
  let reserved = 0;
  if (world.game) {
    const endless = world.mode === "endless";
    reserved = Number(world.secondAt === null && world.time < campaign.second)+
      Number(world.eliteSpawnedAt === null)+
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
      const {charger,split,splitgolem,spitter} = DATA.enemies;
      const rolls = stats => world.time >= stats.unlock && world.random() < stats.chance;
      if (type === "slime") {
        if (rolls(charger)) type = "charger";
        else if (rolls(split)) type = "split";
      } else if (type === "golem") {
        if (rolls(splitgolem)) type = "splitgolem";
        else if (rolls(spitter)) type = "spitter";
      }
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
  if (type !== "crow") {
    const enemy = addEnemy(world,type,x,y);
    if (enemy && type === "golem" && ++world.golemOrder%2 === 0 && world.time >= campaign.at[1]) {
      enemy.support = true;
      world.supports.add(enemy);
    }
    return enemy;
  }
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
  if ((world.midboss && !options?.second) || (!options?.cycle && world.midbossSpawnedAt !== null) || world.player.hp <= 0) return false;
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
  if (!options?.cycle) world.firstAt = world.time;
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
  slowWorld(world,slowLife,presentation.slowRate);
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
  const adjusted = scaleXp(world,xpValue)+world.xpCarry;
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
  const {dustSpeed,attractedSpeed,pickupRadius} = DATA.simulation;
  for (const dust of world.dust.items) {
    if (!dust.active) continue;
    if (world.stage === 2 && !dust.attracted) {
      dust.x = clamp(dust.x+campaign.flow.x*world.flow*dt,0,world.width);
      dust.y += clamp(player.y-dust.y,-campaign.flow.y*dt,campaign.flow.y*dt);
    }
    const dx = player.x-dust.x, dy = player.y-dust.y;
    const distance = Math.hypot(dx,dy);
    if (!dust.attracted && distance > player.magnet) continue;
    const speed = dust.attracted ? attractedSpeed :
      dustSpeed+(attractedSpeed-dustSpeed)*(1-distance/player.magnet);
    const travel = speed*dt;
    if (distance <= pickupRadius+travel) {
      gainXp(world,dust.value,dust.xpValue);
      world.dust.release(dust);
      world.pickupCount++;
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

function redraw(world,id) {
  if (world.phase !== "upgrade") return false;
  if (id != null) {
    if (!world.exclusions || !world.choices.includes(id) || id.startsWith("kiwami-")) return false;
    world.exclusions--;
    world.excluded.add(id);
  } else {
    if (!world.rerolls) return false;
    world.rerolls--;
  }
  offerUpgrade(world,true);
  return true;
}

function offerUpgrade(world,refresh = false) {
  if (!refresh) world.level++;
  const candidates = world.upgradeCandidates;
  candidates.length = 0;
  for (const id of weaponIds) {
    const state = world.enabled.get(id);
    if (world.excluded.has(id) || state?.evolved || state?.level >= DATA.maxLevel) continue;
    const weight = DATA.growth.focusWeights[state?.level] ?? 1;
    for (let i = 0; i < weight; i++) candidates.push(id);
  }
  const evolutionStart = candidates.length;
  for (let i = 0; i < weaponIds.length; i++) {
    if (!world.excluded.has(evolutionChoices[i]) && canEvolve(world.enabled.get(weaponIds[i]))) candidates.push(evolutionChoices[i]);
  }
  const evolutionCount = candidates.length-evolutionStart;
  for (const id of passiveIds) {
    const level = world.passives.get(id) ?? 0;
    if (world.excluded.has(id) || level >= DATA.passives[id].max || (!level && world.passives.size >= DATA.passives.slots)) continue;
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
  if (refresh) return;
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

function chooseUpgrade(world, id, branch = "A") {
  if (world.phase !== "upgrade" || !world.choices.includes(id)) return;
  if (id.startsWith("evolve-")) {
    const state = world.enabled.get(id.slice("evolve-".length));
    if (!canEvolve(state)) return;
    state.branch = branch === "B" ? "B" : "A";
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
  for (const [key,synergy] of Object.entries(DATA.synergies)) {
    if (world.synergies.has(key) || !hasSynergy(world,synergy)) continue;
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
  if (world.game) checkLevel(world);
}

function weaponCount(world,id,level,evolution) {
  const weapon = DATA.weapons[id];
  switch (id) {
    case "senbei": return Math.min(level,weapon.maxCount)+
      (world.synergies.has("drillFlame") ? DATA.synergies.drillFlame.extraCount : 0);
    case "vacuum": return evolution ? 2 : 1;
    case "marimba": return level+(evolution?.extraCount ?? 0);
    case "orb": return evolution?.count ?? Math.min(level,weapon.maxCount);
    case "arare": return weapon.count+Math.floor((level-1)/weapon.levelsPerExtra)+(evolution?.extraCount ?? 0);
    case "okaki": return evolution?.count ?? weapon.count+Number(level >= weapon.extraCountLevel);
    default: return evolution?.count ?? 1;
  }
}

const secondPulseDamage = (damage,evolution) => Math.round(damage*evolution.secondScale);
const weaponDamage = (id,level,evolution) => evolution?.damage ?? damageAt(DATA.weapons[id],level);
const resonanceBonus = world => DATA.endlessGrowth.mightPerStep*world.resonanceSteps;
const applyArmor = (world,damage,contact = true) =>
  damage*world.mods.armorMul*(contact ? DATA.passives.armor.per**(world.passives.get("armor") ?? 0) : 1);
const scaleXp = (world,xp) => xp*world.mods.xpMul*(1+passiveBonus(world,"xp"))*kiwamiMultiplier(world,"xp");
const scaleUltCharge = (world,charge) => charge*world.mods.ultRateMul*kiwamiMultiplier(world,"ult");
const vacuumRange = (world,range) => range+
  (world.synergies.has("bigSuction") ? DATA.synergies.bigSuction.rangeAdd : 0);
const satelliteSize = (world,size) => size*
  (world.synergies.has("ironWall") ? DATA.synergies.ironWall.sizeMul : 1);
const returnDamage = (world,damage) => damage*
  (world.synergies.has("drillFlame") ? DATA.synergies.drillFlame.returnDamageMul : 1);

function describeWeapon(world,id) {
  const weapon = DATA.weapons[id];
  if (!weapon) return null;
  const state = world.enabled?.get(id);
  const level = state?.level ?? 1;
  const evolution = state?.evolved ? evolutionFor(world,id) : undefined;
  const rawDamage = weaponDamage(id,level,evolution);
  const multiplier = damageMultiplier(world);
  const damage = rawDamage*multiplier;
  if (id === "vacuum" && evolution) {
    return {damage,dps:(damage+secondPulseDamage(rawDamage,evolution)*multiplier)/weapon.interval};
  }
  const count = weaponCount(world,id,level,evolution);
  const hitsPerSecond = weapon.spin
    ? count*weapon.spin/(weapon.hitInterval ?? DATA.tuning.orbHitInterval)
    : (id === "laser" ? 1 : count)/weapon.interval;
  return {damage,dps:damage*hitsPerSecond};
}

function effectiveStats(world) {
  const {speed,magnet,maxHp} = playerStats(world);
  return {
    mightPct:damageMultiplier(world)*100,speedPx:speed,speedPct:speed/DATA.player.speed*100,
    damageTakenPct:applyArmor(world,1)*100,magnetPx:magnet,maxHp,xpPct:scaleXp(world,1)*100,
    ultRatePct:scaleUltCharge(world,1)*100,resonancePct:resonanceBonus(world)*100,
    weapons:Array.from(world.enabled ?? [],([id,{level,evolved}]) =>
      ({id,level,evolved:Boolean(evolved),...describeWeapon(world,id)}))
  };
}

const weaponMethods = {
  senbei:"投げた煎餅が自機へ戻る",vacuum:"自機の周囲に衝撃波を出す",
  marimba:"音符をランダムな方向へ飛ばす",orb:"自機の周囲をオーブが回る",
  laser:"敵に向けてビームを放つ",sugar:"前方の扇形に粉糖を吹き付ける",
  arare:"敵を追うミサイルを放つ",okaki:"敵弾を防ぐ衛星が自機の周囲を回る"
};
const statRows = {
  might:["火力","mightPct","%"],speed:["移動速度","speedPct","%"],
  armor:["接触被ダメ","damageTakenPct","%"],magnet:["吸引半径","magnetPx"," px"],
  hp:["最大HP","maxHp",""],xp:["XP獲得量","xpPct","%"]
};
const playerHpDisplay = world => Math.max(0,Math.ceil(world.player.hp));
const playerMaxHpDisplay = world => Math.round(world.player.maxHp);
const displayNumber = value => String(Number(value.toFixed(2)));

function describeOffer(world,offer,branch = "A") {
  // Drafts store the card ID in world.choices.
  const card = typeof offer === "string" ? offer : offer?.id;
  if (typeof card !== "string") return null;
  const evolution = card.startsWith("evolve-");
  const kiwami = card.startsWith("kiwami-");
  const id = evolution || kiwami ? card.slice(7) : card;
  const weapon = DATA.weapons[id];
  const source = evolution ? (branch === "B" ? branches[id] : DATA.evolutions[id]) : kiwami ? DATA.kiwami[id] : weapon ?? DATA.passives[id];
  if (!source) return null;
  const next = {...world,enabled:new Map(world.enabled),passives:new Map(world.passives),
    kiwami:new Map(world.kiwami),synergies:new Set(world.synergies)};
  const current = world.enabled?.get(id);
  let kind, note = "";
  if (weapon && !kiwami) {
    kind = evolution ? "evolution" : current ? "upgrade" : "weapon";
    next.enabled.set(id,{level:evolution ? current?.level ?? DATA.maxLevel : (current?.level ?? 0)+1,
      evolved:evolution,branch});
    if (!current && !evolution) note = weaponMethods[id];
  } else {
    kind = kiwami ? "kiwami" : "passive";
    const levels = kiwami ? next.kiwami : next.passives;
    levels.set(id,(levels.get(id) ?? 0)+1);
  }
  for (const [key,synergy] of Object.entries(DATA.synergies)) {
    if (next.synergies.has(key) || !hasSynergy(next,synergy)) continue;
    next.synergies.add(key);
    const line = `シナジー発動: ${synergy.name}— ${synergy.effect}`;
    note = note ? `${note}\n${line}` : line;
  }
  const rows = [];
  const row = (label,now,after,unit = "",delta = false) => {
    if (evolution && now === after) return;
    const difference = delta ? displayNumber(after-now) : "";
    rows.push({label,now:now == null ? "" : displayNumber(now)+unit,
      next:displayNumber(after)+unit+(delta ? `（${after >= now ? "+" : ""}${difference}${unit}）` : "")});
  };
  if (weapon && !kiwami) {
    const before = current ? describeWeapon(world,id) : null;
    const after = describeWeapon(next,id);
    row("ダメージ",before?.damage,after.damage);
    row("DPS 約",before?.dps,after.dps);
    if (evolution) describeEvolution(world,next,id,source,row);
  } else if (kiwami && id !== "hp" && id !== "magnet") {
    rows.push({label:"累積倍率",now:"×"+displayNumber(kiwamiMultiplier(world,id)),
      next:"×"+displayNumber(kiwamiMultiplier(next,id))});
  } else {
    const [label,key,unit] = statRows[id];
    row(label+"合計",effectiveStats(world)[key],effectiveStats(next)[key],unit,!kiwami);
  }
  return {kind,id,title:source.name,rows,note};
}

function describeEvolution(world,next,id,evolution,row) {
  const weapon = DATA.weapons[id], level = next.enabled.get(id).level;
  const countLabel = {vacuum:"パルス回数",orb:"オーブ数",okaki:"衛星数"}[id] ?? "発射数";
  row(countLabel,weaponCount(world,id,level),weaponCount(next,id,level,evolution));
  if (id === "vacuum") {
    row("範囲",vacuumRange(world,weapon.range),vacuumRange(next,evolution.range)," px");
    row("追加パルスのダメージ",0,secondPulseDamage(evolution.damage,evolution)*damageMultiplier(next));
    row("追加パルスの遅延",0,evolution.secondDelay," 秒");
  } else if (evolution.range) {
    row(id === "sugar" ? "範囲" : "周回半径",weapon.range,evolution.range," px");
  }
  switch (id) {
    case "senbei":
      row("サイズ倍率",1,evolution.sizeScale," 倍");
      row("帰還速度倍率",1,evolution.returnScale," 倍");
      row("帰還ダメージ",returnDamage(world,describeWeapon(world,id).damage),
        returnDamage(next,describeWeapon(next,id).damage));
      break;
    case "marimba":
    case "arare":
      row("旋回速度",weapon.turnRate ?? 0,evolution.turnRate," rad/s");
      if (evolution.blastRadius) {
        row("爆風半径",0,evolution.blastRadius," px");
        row("爆風ダメージ",0,describeWeapon(next,id).damage*evolution.blastScale);
      }
      break;
    case "sugar":
      row("扇の角度",weapon.spread*180/Math.PI,evolution.spread*180/Math.PI,"°");
      row("敵の移動速度",100,evolution.slowScale*100,"%");
      row("減速時間",0,evolution.slowLife," 秒");
      break;
    case "okaki":
      row("衛星サイズ",satelliteSize(world,weapon.size),satelliteSize(next,evolution.size)," px");
      row("ノックバック",weapon.knockback,evolution.knockback);
      break;
  }
}

function hasSynergy(world,{weapon,passive,level}) {
  return world.enabled?.get(weapon)?.evolved && world.passives.get(passive) === level;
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
    if (world.heat && world.heat.at-world.time <= 0.2 &&
        Math.hypot(world.player.x-world.heat.x,world.player.y-world.heat.y) < campaign.heat.radius)
      world.dash.queued = true;
    // Use the same dash request as manual play when a collision is imminent.
    if (world.time >= world.dash.ready && world.time >= world.player.invulnerableUntil) {
      const {x,y} = world.player, r = DATA.simulation.playerRadius;
      for (const e of world.enemies.items) {
        if (e.active && (x-e.x)**2+(y-e.y)**2 < (e.radius+r+7)**2) {
          world.dash.queued = true;
          break;
        }
      }
      for (const b of world.enemyShots.items) {
        if (b.active && (x-b.x-b.vx*0.06)**2+(y-b.y-b.vy*0.06)**2 < (b.radius+r+3)**2) {
          world.dash.queued = true;
          break;
        }
      }
    }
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
      if (world.heat) score -= 3*Math.max(0,campaign.heat.radius+20-Math.hypot(x-world.heat.x,y-world.heat.y));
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

Object.assign(Hoshikuzu,{redraw,evolutionFor,stageEvent,resetDemoStage,spawnSecond,chapterAt,playerHpDisplay,playerMaxHpDisplay,displayNumber,triggerFieldTelegraphs,describeOffer,describeWeapon,effectiveStats,Pool,eliteOptions,lines,enemyBobPhase,enemyPose,checkLevel,collectHeals,dropDust,evolutionChoice,presentation,weaponIds,enemySpriteNames,tau,clamp,damageAt,spawnIntervalAt,hpScaleAt,endlessSpawnIntervalAt,endlessHpScaleAt,gainXp,hurtPlayer,createWorld,createGame,addEnemy,addDummy,bossEntering,strike,advanceWorld,updateVisualFrame,simulate,spawnEnemy,spawnBoss,spawnMidboss,spawnElite,startRush,startLines,startRing,addBomb,addHeal,xpNeeded,setPhase,speak,commentaryLine,chooseUpgrade,growthChoices,fire,selftestRandom,createAutopilot,autopilotUpgrade,bossResult,gameRecord});
}
