"use strict";

window.Hoshikuzu = {};
Hoshikuzu.DATA = {
  WORLD: {width:2600, height:2600, viewWidth:720, viewHeight:1280, cameraLerp:0.08, mapInterval:100, bossHudClearance:218},
  presentation: {
    lodThreshold:100, lodReleaseThreshold:90,
    poseInterval:0.18, spawnLife:0.12, spawnScale:0.6,
    dissolveLife:0.18, dissolveScale:1.3, dashTilt:0.12,
    trailInterval:0.06, trailCapacity:120, trailLife:0.3, trailSize:4, footOffset:22,
    comboWindow:2, comboMilestone:10, popLife:0.24, popScale:0.22,
    levelLife:0.6, levelStars:12, levelStarSpeed:95, levelStarRadius:25,
    levelRingWidth:8, levelRingAlpha:0.65,
    lowHp:0.3, vignettePeriod:1.2, vignetteAlpha:0.25, vignetteInner:0.42,
    bossGhostDelay:0.5, slowLife:0.3, slowRate:0.3,
    senbeiGhosts:3, senbeiGhostInterval:0.035, senbeiGhostAlpha:0.23, senbeiSpin:15,
    laserCharge:0.15, chargeRadius:40, chargeAlpha:0.75,
    noteLife:0.5, noteCapacity:40, noteSize:24, noteRise:38,
    hpFollow:0.08, hpFlash:0.12, xpFollow:0.18, xpGlow:0.9,
    countdown:30, resultLife:0.8, faceDamage:0.6, faceHappy:1.2,
    comboFx:{capCombo:60, fastCombo:30, fastScale:1.25},
    tintPhases:[{until:90,color:0x000000,alpha:0}, {until:150,color:0xd9a441,alpha:0.05},
      {until:210,color:0xb7503c,alpha:0.07}, {until:301,color:0x46284e,alpha:0.12}]
  },
  evolutions: {
    senbei:{name:"巨大星煎餅ドリル", damage:34, sizeScale:1.8, returnScale:1.35, color:"#b97823"},
    vacuum:{name:"真空ドラム・改", damage:26, range:150, secondDelay:0.25, secondScale:0.6, color:"#698448"},
    marimba:{name:"マリンバ・ラプソディ", damage:19, extraCount:2, turnRate:3.5, color:"#8656a0"},
    orb:{name:"星屑コンステレーション", damage:25, count:6, range:84, color:"#445fa4"},
    laser:{name:"ツイン・カリカリビーム", damage:48, count:2, color:"#b75066"},
    sugar:{name:"粉糖ブリザード", damage:11, spread:Math.PI/2, range:120,
      slowScale:0.7, slowLife:1, color:"#428580"}
  },
  v4: {bossEntry:1.5, entryClearance:76, crowWarning:0.5, burstLife:0.3, burstCapacity:40, levelupLife:0.6},
  weapons: {
    senbei: {name:"星煎餅ブーメラン", damage:12, interval:1.1, maxCount:3},
    vacuum: {name:"真空ドラム", damage:10, interval:2.6, range:110},
    marimba: {name:"液体金属マリンバ", damage:7, interval:0.45},
    orb: {name:"星屑オーブ", damage:9, spin:2.4, range:64, maxCount:4},
    laser: {name:"焼きたてレーザー", damage:22, interval:2.2, visibleFor:0.25},
    sugar: {name:"粉糖スプレー", damage:4, interval:0.2, range:90, spread:Math.PI/3}
  },
  enemies: {
    slime: {name:"焦げスライム", hp:18, speed:55, contact:8, dust:1, unlock:0, radius:15},
    golem: {name:"煎餅ゴーレム", hp:140, speed:28, contact:16, dust:5, unlock:60, radius:23},
    rice: {name:"米粒", hp:8, speed:105, contact:5, dust:1, unlock:120, radius:10},
    crow: {name:"焼き海苔カラス", hp:12, speed:190, contact:7, dust:2, unlock:150,
      radius:13, size:52, chance:0.2, exitMargin:52},
    split:{name:"二つ割りスライム", hp:26, speed:50, contact:8, dust:2,
      unlock:100, chance:0.18, radius:15*1.3, miniOffset:14, miniCount:2},
    mini:{name:"ミニスライム", hp:6, speed:78, contact:4, dust:0, radius:15*0.55},
    midboss:{name:"窯番ゴーレム", hp:1000, speed:30, contact:18, dust:25, unlock:150,
      size:120, radius:46, entry:1, burstEvery:7, burstWarning:0.8, burstCount:10,
      shotSpeed:130, shotRadius:8, shotDamage:10, shotLife:2.8},
    boss: {name:"大焦げゴーレム王", hp:2400, speed:34, contact:20, dust:40, unlock:240,
      radius:55, size:150, dashEvery:6, warning:0.7, dashSpeed:260, dashLife:0.8,
      warningShake:2, blinkHz:8, summonEvery:12, minMinions:4, maxMinions:6,
      summonRadius:90, knockbackScale:0.15, gems:8, gemSpread:34}
  },
  events: {
    rush:{start:90, earliest:85, latest:95, duration:10, interval:0.25, dialogueTime:2},
    elite:{start:180, scale:1.8, hpMultiplier:12, dust:15, gemSize:28,
      tint:"rgba(70,37,21,0.58)"},
    lines:{start:120, warning:2, perWave:8, spacing:64, waves:3, interval:2.5},
    ring:{start:200, warning:1, radius:430, count:22, minDistance:120, pushRadius:300},
    heal:{amount:30, life:20, radius:11, size:36, effectLife:0.6, demoMissingHp:45, demoOffset:78}
  },
  items:{bomb:{size:40, life:25, radius:560, bossDamage:300, dropOffset:60, dropChance:0.35,
    shake:8, slowLife:0.4, effectLife:0.5, capacity:8}},
  animation: {bob:2, minHz:6, maxHz:9, tilt:0.08, squashLife:0.12,
    squashX:1.12, squashY:0.85, breath:0.03, breathPeriod:2.4},
  player: {hp:100, speed:165, magnet:70, invulnerability:0.5},
  difficulty: {duration:300, spawnMin:0.24,
    spawnPoints:[[0,1.35],[30,1.26],[60,1.14],[90,1.00],[120,0.86],[150,0.74],
      [180,0.62],[210,0.45],[240,0.35],[270,0.29],[300,0.25]],
    hpPoints:[[0,1.00],[30,1.18],[60,1.38],[90,1.60],[120,1.85],[150,2.10],
      [180,2.40],[210,2.72],[240,3.15],[270,3.60],[300,4.05]]},
  growth: {xpStart:4, xpPerLevel:2, focusWeights:{3:3,4:4}, speedBonus:0.08, hpBonus:20, heal:20, magnetBonus:25, choices:3},
  maxLevel:5, damageMultiplier:1.25,
  limits: {enemies:400, enemyShots:96, shots:256, dust:500},
  simulation: {step:1/60, maxFrame:0.1, playerRadius:18, dustSpeed:280, attractedSpeed:520, pickupRadius:12},
  selftest: {timeScale:60, maxStepsPerFrame:120, seed:20261205},
  feel: {
    killStop:0.04, golemStop:0.08, maxStop:0.09, hitFlash:0.08,
    knockback:140, drumKnockback:320, knockbackTau:0.12,
    stars:{capacity:400,min:8,max:14,lifeMin:0.35,lifeMax:0.6},
    numbers:{capacity:60,speed:40,life:0.6,fontSize:12},
    shake:{amplitude:4,life:0.15}, fireFlash:0.06
  },
  tuning: { senbeiSpeed:360, turnAfter:0.44,
    senbeiFan:0.28, noteSpeed:260, noteLife:1.3, orbHitInterval:0.35,
    orbSize:10, drumVisibleFor:0.32,
    laserWidth:7, dragThreshold:5
  }
};
