"use strict";

window.Hoshikuzu = {};
Hoshikuzu.DATA = {
  campaign:{
    stages:["工房前庭","窯場","星空の出荷場"],
    phases:["開幕","中盤イベント","クライマックス","ボス決戦"],
    at:[0,90,180,240], frequency:[1.08,1.12,1.24,1.32],
    speed:[1,1.02,1.07,1.1], power:[1,1.04,1.14,1.22],
    dash:{speed:660,life:0.16,guard:0.3,cooldown:3,x:607,y:812,radius:74},
    heat:{first:12,every:8,warning:1.4,radius:90,damage:12},
    flow:{period:6,x:80,y:45}, aura:{radius:160,speed:1.18},
    second:220, unlockDust:100,rerolls:2,exclusions:1,
    branches:{
      senbei:{name:"一閃星煎餅",damage:48,sizeScale:1.1},
      vacuum:{name:"遠雷の大太鼓",damage:19,range:205},
      marimba:{name:"追星の独奏",extraCount:0,turnRate:7,damage:28},
      orb:{name:"八重星環",count:8,range:60,damage:20},
      laser:{name:"一点焼成",count:1,damage:90},
      sugar:{name:"粉雪の尾",range:180,spread:Math.PI/3,damage:14},
      arare:{name:"大輪あられ",extraCount:1,blastRadius:82},
      okaki:{name:"おかき三重盾",count:3,size:52,knockback:210}
    }
  },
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
    tintPhases:[{until:60,name:"morning",color:0x000000,alpha:0},
      {until:120,name:"golden",color:0xd9a441,alpha:0.05},
      {until:200,name:"amber",color:0xc96a2e,alpha:0.08},
      {until:260,name:"dusk",color:0x6a3560,alpha:0.12},
      {until:Infinity,name:"night",color:0x1d1440,alpha:0.17}],
    finalPhaseFrom:270, cutin:{life:0.8,widthRatio:0.35},
    fountain:{life:0.7,rise:260},
    glow:{gemSize:34,ultSize:220,alpha:0.55}, bossAnim:{frameRate:5}
  },
  anim: {
    playerTiltMax:0.10, playerBobPx:2, playerBobHz:6,
    hurtSquash:{scaleY:0.82,life:0.12},
    blinkInterval:{min:2.8,max:4.6,life:0.12},
    hairSway:{angle:0.06,hz:1.7,moveScale:1.6},
    enemyBobHz:{slime:2.2,rice:3.4,golem:1.1,crow:5,charger:2.6,spitter:0.9,
      splitgolem:1.3,minigolem:3.8,boss:0.8},
    enemyBobPx:[1.5,3],
    flinch:{life:0.10,distance:3}, deathSquash:0.16,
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
    evolvedColor:0xffd700,
    ultimateWave:{radius:260,life:0.45},
    decals:{capacity:40,life:20},
    buildAura:{
      iconSize:20,orbitRadius:46,orbitHz:0.11,bobPx:2,bobHz:0.9,alpha:0.9,denseAlpha:0.75,
      evolvedFrame:{color:0xffd700,width:2},levelPips:true,
      passiveRing:{alpha:0.35,particles:8,colors:{
        might:0xe89b44,speed:0xcd8c80,armor:0x9da479,magnet:0xba857f,hp:0xdd8290,xp:0xd88898
      }}
    }
  },
  hud: {
    ghostFollow:1.6,ghostColor:0xffffff,ghostAlpha:0.55,healFlashLife:0.25,
    xpShineAt:0.15,bossTicks:0.25,pipSize:5,
    numberStyle:{weight:700,strokeWidth:3,strokeColor:"#3a2410"}
  },
  show: {
    evolutionBannerLife:1.1,synergyFlashLife:0.5,calloutLife:2.2,resultsRevealStep:0.09,
    intro:{
      bannerLife:1.5, bannerFadeIn:0.2, bannerFadeOut:0.3,
      bannerFontSize:54, bannerSubFontSize:22, letterboxRatio:0.085,
      landShake:6, landRingStars:14, landRingSpeed:190,
      endlessBannerLife:0.9, endlessLetterbox:false, endlessBannerScale:0.8, hpBarSlideSeconds:0.35,
      subtitles:{midboss:"工房の窯を守る番人",boss:"焦げの王、工房に迫る"}
    },
    palette:{blendSeconds:8},
    props:{
      smokeInterval:0.9, smokeLife:2.4, smokeCap:24, smokeRise:46,
      motes:26, moteSize:[3,6], moteDrift:7, moteParallax:0.5,
      lanternSway:0.07, lanternPeriod:3.4, lanternGlowMax:0.5,
      lanternPositions:[{x:460,y:460},{x:2140,y:460},{x:460,y:2140},{x:2140,y:2140}]
    },
    bookend:{
      titleBobAmplitude:6, titleBobPeriod:3.2, titleSparkles:10, sceneFadeSeconds:0.25,
      clearBeatLife:1.6, clearStars:42, clearBrightenAlpha:0.32, clearBanner:"クリア！",
      gameoverBeatLife:1.4, gameoverDimAlpha:0.55, countUpSeconds:0.9,
      levelEdgeLife:0.45, levelEdgeAlpha:0.45
    },
    stamps:[
      {id:"master",label:"窯元マイスター"},
      {id:"keeper",label:"窯守り"},
      {id:"shokunin",label:"工房職人",minLevel:12},
      {id:"minarai",label:"新人見習い"}
    ]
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
    speed:{name:"足腰強化",max:5,per:0.03,costs:[135,248,406,609,858]},
    magnet:{name:"星屑マグネット",max:5,per:12,costs:[135,248,406,609,858]},
    hp:{name:"体力増強",max:5,per:10,costs:[169,317,507,733,1017]},
    xp:{name:"星屑の目利き",max:5,per:0.04,costs:[169,317,507,733,1017]},
    armor:{name:"工房エプロン",max:4,per:0.94,costs:[282,564,903,1298]},
    startLevel:{name:"見習い卒業",max:2,per:1,costs:[790,1580]},
    revive:{name:"窯の加護",max:1,per:0.5,costs:[2031],radius:180,invuln:2},
    ultRate:{name:"奥義の心得",max:4,per:0.12,costs:[203,395,621,903]}
  }},
  endless:{spawnDecay:0.97,spawnFloor:0.12,hpGrowth:1.06,per:10,
    midbossEvery:240,midbossFirst:360,midbossHpScale:1.8,
    bossEvery:240,bossFirst:480,bossHpScale:2},
  save:{key:"hoshikuzu-survival-save",version:2,recordsMax:5},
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
    charger:{name:"堅焼きダッシュ", hp:26, speed:64, contact:10, dust:2, radius:14, size:46,
      unlock:70, chance:0.06, range:340, windup:0.7, windupHz:8, dashSpeed:280, dashLife:0.55,
      stun:0.3, rest:1.6, restSpeed:0.4},
    spitter:{name:"醤油だれ壺", hp:34, speed:42, contact:8, dust:3, radius:16, size:50,
      unlock:160, chance:0.06, near:220, far:300, fireInitial:1.6, fireInterval:3.6, fireRange:460,
      shotSpeed:160, shotRadius:7, shotDamage:7, shotLife:3},
    splitgolem:{name:"三つ割りゴーレム", hp:95, speed:30, contact:14, dust:4, radius:20, size:66,
      unlock:130, chance:0.12, childCount:3, childOffset:16},
    minigolem:{name:"小ゴーレム", hp:24, speed:36, contact:10, dust:1, radius:12},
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
  juice: {
    hitStop:{elite:0.05, ult:0.04},
    shake:{eliteKill:3, bossKill:10, kiln:6, kilnRange:340, ult:3},
    burstScale:{mediumRadius:20, largeRadius:40, small:1, medium:1.5, large:2},
    numbers:{bigDamage:40, bigFontSize:17, bigColor:"#d9a441", popFrom:0.6, popTime:0.08},
    pickup:{ladderWindow:1.0, ladderMaxStep:8},
    heartbeat:{freq:55, firstLife:0.11, firstVolume:0.045, secondDelay:0.17, secondLife:0.09, secondVolume:0.032},
    ultPunch:{slowLife:0.25, slowRate:0.3},
    invulnBlink:{hz:12, minAlpha:0.35},
    vibrate:{hurt:[30], boss:[50,30,50]}
  },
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
  },
  field:{
    obstacles:[
      {id:"kiln1",type:"kiln",x:680,y:660,w:110,h:110},
      {id:"kiln2",type:"kiln",x:1960,y:720,w:110,h:110},
      {id:"kiln3",type:"kiln",x:1720,y:1980,w:110,h:110},
      {id:"table1",type:"table",x:1020,y:1010,w:150,h:80},
      {id:"table4",type:"table",x:1620,y:1620,w:150,h:80},
      {id:"sack1",type:"sack",x:420,y:1250,w:100,h:90},
      {id:"sack2",type:"sack",x:2180,y:1280,w:100,h:90},
      {id:"sack3",type:"sack",x:1250,y:420,w:100,h:90},
      {id:"sack4",type:"sack",x:1330,y:2180,w:100,h:90},
      {id:"crateW1",type:"crate",x:560,y:1560,w:64,h:64},
      {id:"crateW2",type:"crate",x:632,y:1560,w:64,h:64},
      {id:"crateW3",type:"crate",x:596,y:1492,w:64,h:64},
      {id:"crateE1",type:"crate",x:1956,y:1532,w:64,h:64},
      {id:"crateE2",type:"crate",x:2028,y:1532,w:64,h:64},
      {id:"crateE3",type:"crate",x:1992,y:1464,w:64,h:64},
      {id:"crateN1",type:"crate",x:1330,y:760,w:64,h:64},
      {id:"crateN2",type:"crate",x:1402,y:760,w:64,h:64},
      {id:"crateN3",type:"crate",x:1366,y:692,w:64,h:64},
      {id:"sign1",type:"sign",x:1150,y:1180,decorative:true},
      {id:"sign2",type:"sign",x:1480,y:1470,decorative:true}
    ],
    crate:{hp:30,gems:3,gemValue:1,onigiriChance:0.10},
    kilnGimmick:{period:40,offsetPerIndex:13,telegraph:2.0,radius:160,
      enemyBaseDamage:85,playerDamage:25,knockback:260,crateDamage:150},
    vents:[
      {id:"vent1",x:1830,y:1830},
      {id:"vent2",x:700,y:1420},
      {id:"vent3",x:900,y:2050}
    ],
    ventGimmick:{period:56,offsetPerIndex:16,telegraph:1.5,eruptDuration:1.2,gemCount:8,spreadRadius:100}
  }
};

// v15 presentation only. See SCHEMA.md, グラフィック刷新 (v15).
Hoshikuzu.DATA.graphics = {
  light: {
    phases:[
      {angle:-0.9,length:0.25,exposure:1.06,color:0xffe8cb},
      {angle:-0.3,length:0.38,exposure:1.02,color:0xffdba1},
      {angle:0.4,length:0.58,exposure:0.94,color:0xffc392},
      {angle:0.9,length:0.78,exposure:0.82,color:0xd9b2cd},
      {angle:1.3,length:0.4,exposure:0.72,color:0xabb9ef}
    ],
    kiln:0xff973e, lantern:0xffc06a, kilnWidth:250, lanternWidth:210,
    alphaMin:0.22, alphaMax:0.58, flicker:0.08, flickerRate:4.8,
    vignette:0.19, pulse:0.22, pulseLife:0.65, fallbackQuality:2, gradientSize:128, framing:0.035, pan:0.008,
    gradeMix:0.36, sideLight:0.1, edgeStart:0.15, edgeEnd:0.53,
    glowStops:[[0,1],[0.28,0.7],[0.63,0.2],[1,0]],
    groundAspect:0.74, wickScale:0.25, pulseColor:[1,0.74,0.44]
  },
  field:{
    size:768,marks:390,board:128,shadow:0x30252e,shadowWidth:1.24,shadowHeight:0.32,
    shadowAlpha:0.71,castAlpha:0.37,contactY:0.33,smokeParallax:0.86,
    floor:["#e4ccb0","#f3dfbd","#dfb99a"],
    joints:"rgba(112,73,51,0.11)", boards:["rgba(97,53,38,0.035)","rgba(255,249,220,0.15)"],
    wash:["rgba(92,51,38,0.43)","rgba(255,245,198,0.42)","rgba(134,76,40,0)"],
    flecks:["rgba(160,99,62,0.17)","rgba(255,248,203,0.8)"],
    scorchScale:1.7,dustScale:0.9
  },
  motion:{
    response:18,maxDelta:0.1,kill:8,ultimate:24,life:420,speedMin:22,speedMax:95,
    particleScale:0.14,particleTint:[0xffdf9d,0xffa95c,0xfff5db],
    gemBase:0.7,gemPulse:0.3,ghostBloom:0.25,orbTrailWidth:9,orbTrailAlpha:0.22
  },
  paper:{
    ink:0x172943,sheet:0xf1faf6,edge:0x285369,night:0x10253d,
    radius:15,inset:6,drop:5,opacity:0.98,edgeAlpha:0.85,innerAlpha:0.39,dropAlpha:0.25,
    highlight:0xffffff,highlightAlpha:0.65,overlayAlpha:0.89,cutinTint:0xe2fff8,
    sparkle:{x:258,y:135,driftX:12,driftY:-19,alpha:0.8},
    titlePeriod:4.8,titleGlow:{x:-140,y:38,toX:120,toY:-40,w:306,h:242,alpha:0.25,peak:0.5}
  }
};
