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

const isBoss = type => type === "boss" || type === "midboss";

function createWorld(width, height, random = Math.random) {
  return {
    width, height, random, time:0, hits:0, damage:0, moving:false, commands:[], enemyOrder:0,
    player:{x:width/2, y:height/2, angle:0, hp:DATA.player.hp, maxHp:DATA.player.hp, magnet:DATA.player.magnet, hurtAt:-Infinity},
    visual:{
      combo:0, lastKill:-Infinity, comboPop:0, showCombo:true, slowEnabled:true, reduced:false,
      bombLife:0, bombX:0, bombY:0, slowRemaining:0, attackAt:-Infinity, tilt:0, trailAt:0, laserCharge:0,
      levelFlash:0, happy:0, damage:0, hpFlash:0, displayHp:DATA.player.hp, displayXp:0,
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
  const maxHp = isBoss(type) ? hp :
    hp*hpScaleAt(world.time)*(elite ? stats.hpMultiplier : 1);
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
  enemy.damage = enemy.lastDamage = enemy.flash = enemy.orbReady = 0;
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

function strike(world, enemy, damage, x = world.player.x, y = world.player.y,
    impulse = DATA.feel.knockback, nonlethal = false) {
  if (bossEntering(world,enemy)) return;
  if (nonlethal) damage = Math.min(damage,Math.max(0,enemy.hp-1));
  const dx = enemy.x-x, dy = enemy.y-y;
  const distance = Math.hypot(dx,dy);
  if (enemy.type === "boss") impulse *= DATA.enemies.boss.knockbackScale;
  if (enemy.type === "crow") impulse = 0;
  enemy.vx = distance ? dx/distance*impulse : impulse;
  enemy.vy = distance ? dy/distance*impulse : 0;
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
    if (world.game) world.kills++;
    if (enemy.type === "boss") {
      world.boss = null;
      world.bossDefeated = true;
      const {gems,dust,gemSpread} = DATA.enemies.boss;
      for (let i = 0; i < gems; i++) {
        const angle = i*tau/gems;
        dropDust(world,enemy,dust/gems,enemy.x+Math.cos(angle)*gemSpread,enemy.y+Math.sin(angle)*gemSpread);
      }
    } else if (enemy.type === "midboss") {
      world.midboss = null;
      world.midbossDefeated = true;
      addBomb(world,enemy.x,enemy.y);
      dropDust(world,enemy);
    } else {
      if (enemy.elite || DATA.enemies[enemy.type].dust) dropDust(world,enemy);
      if (enemy.elite) {
        // Even the arena corners are within pickup range of the player's movement bounds.
        const x = clamp(enemy.x,0,world.width), y = clamp(enemy.y,0,world.height);
        addHeal(world,x,y);
        const {dropChance,dropOffset} = DATA.items.bomb;
        if (world.random() < dropChance) {
          addBomb(world,x+(x+dropOffset <= world.width ? dropOffset : -dropOffset),y);
        }
      }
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
  shot.ghostCount = 0;
  return shot;
}

const isSugarShot = shot => shot.active && shot.kind === "sugar";

function drumWave(world, x, y, damage, range, evolution) {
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
    const count = Math.min(level, DATA.weapons.senbei.maxCount);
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
      if (shot.active && shot.kind === id && !shot.evolution) world.shots.release(shot);
    }
  }
  attacks[id](world,level,evolution?.damage ?? damageAt(DATA.weapons[id],level),evolution);
}

function updateShots(world, dt) {
  const player = world.player;
  for (const shot of world.shots.items) {
    if (!shot.active) continue;
    const previousAge = shot.age;
    shot.age += dt;
    if (shot.age >= shot.life) {
      world.shots.release(shot);
      continue;
    }
    let radius;
    if (shot.kind === "senbei") {
      const returnScale = shot.evolution?.returnScale ?? 1;
      const turnAfter = DATA.tuning.turnAfter/returnScale;
      const returning = shot.age >= turnAfter;
      const speed = DATA.tuning.senbeiSpeed*(returning ? returnScale : 1);
      if (returning) {
        if (previousAge < turnAfter) shot.hit.fill(0);
        const dx = player.x-shot.x, dy = player.y-shot.y;
        if (Math.hypot(dx,dy) <= speed*dt) {
          world.shots.release(shot);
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
      radius = 12*(shot.evolution?.sizeScale ?? 1);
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
    } else if (shot.kind === "marimba") {
      if (shot.evolution) {
        const target = nearestEnemy(world,shot.x,shot.y);
        if (target) {
          const diff = Math.atan2(target.y-shot.y,target.x-shot.x)-shot.angle;
          const turn = Math.atan2(Math.sin(diff),Math.cos(diff));
          const limit = shot.evolution.turnRate*dt;
          shot.angle += clamp(turn,-limit,limit);
        }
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
    for (const enemy of world.enemies.items) {
      if (!enemy.active || shot.hit[enemy.index] || bossEntering(world,enemy)) continue;
      if (Math.hypot(enemy.x-shot.x,enemy.y-shot.y) > radius + enemy.radius) continue;
      if (shot.kind === "orb") {
        if (world.time < enemy.orbReady) continue;
        enemy.orbReady = world.time + DATA.tuning.orbHitInterval;
      } else {
        shot.hit[enemy.index] = 1;
      }
      strike(world,enemy,shot.damage);
      if (shot.kind === "marimba") {
        const note = world.visual.notes.take();
        if (note) {
          note.x = enemy.x;
          note.y = enemy.y;
          note.life = presentation.noteLife;
        }
        world.shots.release(shot);
        break;
      }
    }
  }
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
    world.time = Math.min(++world.ticks * DATA.simulation.step,DATA.difficulty.duration);
    if (world.time >= DATA.difficulty.duration) {
      setPhase(world,"clear");
      return;
    }
    if (world.time >= DATA.events.rush.start && world.time <= DATA.events.rush.latest &&
        world.rushStartedAt === null) startRush(world);
    if (world.time >= DATA.events.elite.start && world.eliteSpawnedAt === null) spawnElite(world);
    if (world.time >= DATA.enemies.boss.unlock && world.bossSpawnedAt === null) spawnBoss(world);
    if (world.time >= DATA.enemies.midboss.unlock && world.midbossSpawnedAt === null) spawnMidboss(world);
    scheduleWaves(world);
    if (world.time >= world.nextSpawn && spawnEnemy(world)) {
      world.nextSpawn = world.time+spawnIntervalAt(world.time);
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
    } else if (Math.hypot(player.x-enemy.x,player.y-enemy.y) <= enemy.radius+radius) {
      hurtPlayer(world,type.contact);
      if (world.phase === "defeat") return;
    }
    enemy.vx *= friction;
    enemy.vy *= friction;
    enemy.flash = Math.max(0,enemy.flash-dt);
  }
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
  if (world.boss) {
    const history = visual.bossHistory;
    history[visual.bossHistoryIndex] = world.boss.hp;
    visual.bossHistoryIndex = (visual.bossHistoryIndex+1)%history.length;
    visual.bossGhost = history[visual.bossHistoryIndex];
  }
  collectHeals(world);
  collectBombs(world);
  collectDust(world,dt);
  if (world.game) {
    checkLevel(world);
  }
}

function hurtPlayer(world, damage) {
  const {player,visual} = world;
  if (!world.game || world.time < player.invulnerableUntil) return false;
  player.hp = Math.max(0,player.hp-damage);
  player.hurtAt = world.time;
  visual.damage = presentation.faceDamage;
  visual.hpFlash = presentation.hpFlash;
  player.invulnerableUntil = world.time+DATA.player.invulnerability;
  shakeWorld(world,DATA.feel.shake.amplitude);
  world.soundEvents.add("hurt");
  speak(world,"hit");
  if (player.hp === 0) setPhase(world,"defeat");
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
  for (const shot of enemyShots.items) {
    if (!shot.active) continue;
    shot.x += shot.vx*dt;
    shot.y += shot.vy*dt;
    shot.life -= dt;
    const margin = DATA.enemies.crow.exitMargin;
    if (shot.life <= 0 || shot.x < -margin || shot.x > world.width+margin ||
        shot.y < -margin || shot.y > world.height+margin) {
      enemyShots.release(shot);
    } else if (Math.hypot(player.x-shot.x,player.y-shot.y) <= DATA.simulation.playerRadius+shot.radius &&
        hurtPlayer(world,shot.damage)) {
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
const growthChoices = {
  speed: {
    label:() => `移動速度 ＋${Math.round(DATA.growth.speedBonus*100)}%`,
    apply:player => { player.speed *= 1+DATA.growth.speedBonus; }
  },
  hp: {
    label:() => `最大HP ＋${DATA.growth.hpBonus}・HP ${DATA.growth.heal}回復`,
    apply:player => {
      player.maxHp += DATA.growth.hpBonus;
      player.hp = Math.min(player.maxHp,player.hp+DATA.growth.heal);
    }
  },
  magnet: {
    label:() => `吸引範囲 ＋${DATA.growth.magnetBonus}px`,
    apply:player => { player.magnet += DATA.growth.magnetBonus; }
  }
};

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

function createGame(width, height, random, lineCounts) {
  const world = createWorld(width,height,random);
  Object.assign(world, {
    game:true, phase:"title", ticks:0, kills:0, level:1, nextSpawn:0,
    enabled:new Map(), choices:[], choiceVersion:0, upgradeCandidates:[], lineCounts:lineCounts ?? {}
  });
  world.weaponStates = Object.fromEntries(weaponIds.map(id => [id,{level:0,next:0,evolved:false}]));
  world.weaponStates.senbei.level = 1;
  world.enabled.set("senbei",world.weaponStates.senbei);
  const {hp,speed,magnet} = DATA.player;
  Object.assign(world.player,{hp,maxHp:hp,speed,magnet,invulnerableUntil:0});
  return world;
}

function hasSpawnRoom(world) {
  const reserved = world.game
    ? Number(world.bossSpawnedAt === null)+Number(world.eliteSpawnedAt === null)+
      Number(world.midbossSpawnedAt === null) : 0;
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

function spawnBoss(world) {
  if (world.bossSpawnedAt !== null || world.player.hp <= 0) return false;
  const stats = DATA.enemies.boss;
  const view = world.view;
  const top = view?.y ?? 0;
  const x = view ? view.x+view.width/2 : world.width/2;
  const boss = addEnemy(world,"boss",x,top-stats.size);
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

function spawnMidboss(world) {
  if (world.midbossSpawnedAt !== null || world.player.hp <= 0) return false;
  const stats = DATA.enemies.midboss, view = world.view;
  const top = view?.y ?? 0;
  const x = view ? view.x+view.width/2 : world.width/2;
  const enemy = addEnemy(world,"midboss",x,top-stats.size);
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

function dropDust(world, enemy, value = enemy.elite ? DATA.events.elite.dust : DATA.enemies[enemy.type].dust,
    x = enemy.x, y = enemy.y) {
  let dust = world.dust.take();
  if (!dust) {
    dust = world.dust.items[0];
    for (const item of world.dust.items) if (item.order < dust.order) dust = item;
    world.xp += dust.value;
    world.soundEvents.add("pickup");
  }
  dust.x = x;
  dust.y = y;
  dust.value = value;
  dust.attracted = false;
  dust.size = enemy.elite || enemy.type === "midboss" ? DATA.events.elite.gemSize : 16;
  dust.order = ++world.dustOrder;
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
      world.xp += dust.value;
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
const growthIds = Object.keys(growthChoices);
const canEvolve = state => state?.level === DATA.maxLevel && !state.evolved;

function checkLevel(world) {
  const needed = xpNeeded(world.level);
  if (world.xp < needed) return;
  world.xp -= needed;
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
  for (const id of growthIds) candidates.push(id);
  world.choices.length = 0;
  world.choiceVersion++;
  for (let i = 0; i < DATA.growth.choices; i++) {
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
    growthChoices[id].apply(world.player);
  }
  world.choices.length = 0;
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

const upgradePriorities = ["orb","senbei","sugar","vacuum","laser","speed","magnet","marimba","hp"];
function autopilotUpgrade(world) {
  for (const id of world.choices) if (id.startsWith("evolve-")) return id;
  const {player} = world;
  const first = player.hp <= player.maxHp-DATA.growth.heal ? "hp" : "speed";
  if (world.choices.includes(first)) return first;
  for (const id of upgradePriorities) if (world.choices.includes(id)) return id;
}

function bossResult(world) {
  if (world.bossDefeated) return "ボス撃破！";
  return world.phase === "clear" ? "ボスは倒せなかったけど生き残った！" : "";
}

function gameRecord(world, progress = 1) {
  const time = world.phase === "defeat" ? Math.floor(world.time*10)/10 : world.time;
  return `生存 ${(time*progress).toFixed(1)}秒 ／ 撃破 ${Math.floor(world.kills*progress)}体 ／ Lv ${Math.floor(world.level*progress)}`;
}

Object.assign(Hoshikuzu,{Pool,eliteOptions,lines,enemyBobPhase,enemyPose,checkLevel,collectHeals,dropDust,evolutionChoice,presentation,weaponIds,enemySpriteNames,tau,clamp,damageAt,spawnIntervalAt,hpScaleAt,createWorld,createGame,addEnemy,addDummy,bossEntering,strike,advanceWorld,updateVisualFrame,simulate,spawnEnemy,spawnBoss,spawnMidboss,spawnElite,startRush,startLines,startRing,addBomb,addHeal,xpNeeded,setPhase,speak,commentaryLine,chooseUpgrade,growthChoices,fire,selftestRandom,createAutopilot,autopilotUpgrade,bossResult,gameRecord});
}
