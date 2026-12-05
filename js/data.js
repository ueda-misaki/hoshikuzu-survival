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
      {until:210,color:0xb7503c,alpha:0.07}, {until:270,color:0x46284e,alpha:0.12},
      {until:Number.MAX_VALUE,color:0x2a0f2e,alpha:0.16}],
    finalPhaseFrom:270, cutin:{life:0.8,widthRatio:0.35},
    fountain:{life:0.7,rise:260},
    glow:{gemSize:34,ultSize:220,alpha:0.55}, bossAnim:{frameRate:5}
  },
  ultimates: {
    gauge:{max:100,chargePerDust:0.7,bossDamageCap:700},
    senbei:{name:"ドリル・ランページ",damage:90,trips:3,speedScale:1.6,radius:54},
    vacuum:{name:"真空ドラム・フィナーレ",damage:150,bossDamage:500,range:950,duration:0.7,knockback:520},
    marimba:{name:"ノートストーム",count:48,perSecond:30,damage:26,turnRate:4.5},
    orb:{name:"フォールダウン",count:20,damage:110,radius:70,duration:1.2},
    laser:{name:"ギガビーム",tickDamage:24,tickInterval:0.1,length:900,width:26,duration:1.4},
    sugar:{name:"ホワイトアウト",dps:30,slowScale:0.35,duration:3.0,tickInterval:0.5},
    arare:{name:"あられメテオ",duration:1.2,count:24,damage:30,blastRadius:40,blastScale:0.5},
    okaki:{name:"衛星防衛ライン",duration:2.5,range:300,damage:40,hitInterval:0.35}
  },
  meta:{currency:"dust",nodes:{
    speed:{name:"足腰強化",max:5,per:0.03,costs:[124,227,372,558,786]},
    magnet:{name:"星屑マグネット",max:5,per:12,costs:[124,227,372,558,786]},
    hp:{name:"体力増強",max:5,per:10,costs:[155,290,465,672,931]},
    xp:{name:"星屑の目利き",max:5,per:0.04,costs:[155,290,465,672,931]},
    armor:{name:"工房エプロン",max:4,per:0.94,costs:[259,517,827,1189]},
    startLevel:{name:"見習い卒業",max:2,per:1,costs:[724,1448]},
    revive:{name:"窯の加護",max:1,per:0.5,costs:[1861],radius:180,invuln:2},
    ultRate:{name:"奥義の心得",max:4,per:0.12,costs:[186,362,569,827]}
  }},
  endless:{spawnDecay:0.97,spawnFloor:0.12,hpGrowth:1.06,per:10,
    midbossEvery:240,midbossFirst:360,midbossHpScale:1.8,
    bossEvery:240,bossFirst:480,bossHpScale:2},
  save:{key:"hoshikuzu-survival-save",version:1,recordsMax:5},
  voice:{gain:0.9,duck:0.6,lines:{
    levelup:{cooldown:10},ult:{cooldown:0},bosswarn:{cooldown:0},midbosswarn:{cooldown:0},
    clear:{cooldown:0},death:{cooldown:0},revive:{cooldown:0},endless:{cooldown:0}
  }},
  evolutions: {
    senbei:{name:"巨大星煎餅ドリル", damage:34, sizeScale:1.8, returnScale:1.35, color:"#b97823"},
    vacuum:{name:"真空ドラム・改", damage:26, range:150, secondDelay:0.25, secondScale:0.6, color:"#698448"},
    marimba:{name:"マリンバ・ラプソディ", damage:19, extraCount:2, turnRate:3.5, color:"#8656a0"},
    orb:{name:"星屑コンステレーション", damage:25, count:6, range:84, color:"#445fa4"},
    laser:{name:"ツイン・カリカリビーム", damage:48, count:2, color:"#b75066"},
    sugar:{name:"粉糖ブリザード", damage:11, spread:Math.PI/2, range:120,
      slowScale:0.7, slowLife:1, color:"#428580"},
    arare:{name:"あられバラージ",extraCount:3,turnRate:4.2,blastRadius:46,blastScale:0.5,color:"#b97823"},
    okaki:{name:"おかき大艦隊",count:5,range:92,size:32,knockback:120,color:"#445fa4"}
  },
  v4: {bossEntry:1.5, entryClearance:76, crowWarning:0.5, burstLife:0.3, burstCapacity:40, levelupLife:0.6},
  weapons: {
    senbei: {name:"星煎餅ブーメラン", damage:12, interval:1.1, maxCount:3},
    vacuum: {name:"真空ドラム", damage:10, interval:2.6, range:110},
    marimba: {name:"液体金属マリンバ", damage:7, interval:0.45},
    orb: {name:"星屑オーブ", damage:9, spin:2.4, range:64, maxCount:4},
    laser: {name:"焼きたてレーザー", damage:22, interval:2.2, visibleFor:0.25},
    sugar: {name:"粉糖スプレー", damage:4, interval:0.2, range:90, spread:Math.PI/3},
    arare:{name:"あられミサイル",damage:14,interval:1.6,count:2,levelsPerExtra:2,speed:420,turnRate:3.2,life:2.2},
    okaki:{name:"おかき衛星",damage:10,count:2,extraCountLevel:4,range:78,spin:2,size:26,hitInterval:0.35,knockback:60}
  },
  passives:{
    slots:4, offerWeight:2,
    might:{name:"窯の火力",max:5,per:0.08},
    speed:{name:"軽い足取り",max:5,per:0.04},
    armor:{name:"厚手エプロン",max:5,per:0.93},
    magnet:{name:"星屑ポケット",max:5,per:18},
    hp:{name:"丈夫な体",max:5,per:20},
    xp:{name:"星屑の目利き",max:5,per:0.06}
  },
  kiwami:{
    might:{name:"火力の極み",per:1.03},
    speed:{name:"疾走の極み",per:1.02},
    hp:{name:"頑健の極み",per:15},
    magnet:{name:"吸引の極み",per:10},
    xp:{name:"目利きの極み",per:1.03},
    ult:{name:"奥義の極み",per:1.06}
  },
  endlessGrowth:{dustPerStep:50,mightPerStep:0.01},
  synergies:{
    drillFlame:{weapon:"senbei",passive:"might",level:5,name:"炎のドリル",
      effect:"星煎餅ブーメランの投射数 +1、帰還ヒットのダメージ +50%",extraCount:1,returnDamageMul:1.5},
    bigSuction:{weapon:"vacuum",passive:"magnet",level:5,name:"大吸引",
      effect:"真空ドラムの範囲 +30、パルス時に星屑を自機へ最大120px引き寄せる",rangeAdd:30,dustPull:120},
    noteEye:{weapon:"marimba",passive:"xp",level:5,name:"音色の目利き",
      effect:"音符で撃破時、12%の確率で値1の星屑を追加",dropChance:0.12,dust:1},
    ironWall:{weapon:"okaki",passive:"armor",level:5,name:"鉄壁の衛星",
      effect:"衛星サイズ +25%、6秒に1回まで接触ダメージを無効化",sizeMul:1.25,guardInterval:6},
    sonicArare:{weapon:"arare",passive:"speed",level:5,name:"音速あられ",
      effect:"ミサイル速度 +35%、撃破時に50%ダメージの子弾が別の敵へ1回分裂",speedMul:1.35,childScale:0.5}
  },
  fountains:{
    elite:{total:40,gems:[[5,4],[1,20]]},
    midboss:{total:150,gems:[[25,2],[5,10],[1,50]]},
    boss:{total:400,gems:[[25,4],[5,20],[1,200]]}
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
