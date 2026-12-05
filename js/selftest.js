"use strict";

{
const {DATA, encounterStatus, Pool, eliteOptions, lines, checkLevel, collectHeals, dropDust, evolutionChoice, presentation, weaponIds, enemySpriteNames, tau, clamp, damageAt, createWorld, createGame, addEnemy, addDummy, bossEntering, strike, advanceWorld, updateVisualFrame, simulate, spawnEnemy, spawnBoss, spawnElite, startRush, addHeal, xpNeeded, setPhase, speak, commentaryLine, chooseUpgrade, growthChoices, fire, selftestRandom, createAutopilot, autopilotUpgrade, bossResult, gameRecord} = Hoshikuzu;
function checkEvolutions() {
  const expected = {senbei:34,vacuum:26,marimba:19,orb:25,laser:48,sugar:11};
  return weaponIds.map(id => {
    const world = createWorld(720,510,() => 0);
    const {x,y} = world.player;
    const target = addDummy(world,"golem",x+(id === "orb" ? 84 : 64),y);
    const enabled = new Map();
    const step = DATA.simulation.step;
    const move = {x:0,y:0};
    fire(world,id,5,true);
    const shots = world.shots.items.filter(shot => shot.active);
    let behavior = true;
    if (id === "vacuum") {
      behavior = target.damage === 26 && world.secondWaves.used === 1;
      for (let i = 0; i < 14; i++) simulate(world,step,move,enabled);
      behavior &&= target.damage === 26;
      simulate(world,step,move,enabled);
      behavior &&= target.damage === 42 && target.lastDamage === 16 && target.vx === 320;
    } else {
      if (id === "laser") {
        behavior = shots.length === 2 && shots.every(shot => shot.damage === 48) && target.damage === 96;
      }
      if (id === "sugar") behavior = target.slowUntil === 1;
      if (id === "marimba") behavior = shots.length === 7;
      if (id === "orb") behavior = shots.length === 6 &&
        shots.every(shot => Math.abs(Math.hypot(shot.x-x,shot.y-y)-84) < 1e-9);
      for (let i = 0; i < 30 && !target.damage; i++) simulate(world,step,move,enabled);
    }
    const single = id === "vacuum" ? shots[0]?.damage : target.lastDamage;
    return {name:DATA.evolutions[id].name,passed:behavior && single === expected[id],
      message:"進化の単発ダメージまたは特殊効果が不一致"};
  });
}

function runGameAssertions({contentOnly = false, injectError = false} = {}) {
  const fixture = (random = () => 0) => {
    const world = createGame(720,510,random,{});
    setPhase(world,"playing");
    world.nextSpawn = Infinity;
    return world;
  };
  const tick = (world, x = 0) => simulate(world,1/60,{x,y:0},world.enabled);
  const assert = (condition, message) => {
    if (!condition) throw new Error(message);
  };
  const results = [];
  const check = (name, test) => {
    try {
      test();
      results.push({name,passed:true});
    } catch (error) {
      results.push({name,passed:false,message:error.message});
    }
  };

  if (contentOnly) {
    checkContent(check,fixture,tick,assert);
    return results;
  }

  if (injectError) check("非致命的エラーはログのみ", () => {
    const before = Hoshikuzu.errors.nonFatal;
    window.dispatchEvent(new ErrorEvent("error",{message:"selftest: 非致命的エラー"}));
    assert(Hoshikuzu.errors.nonFatal === before+1 && !Hoshikuzu.errors.fatal && document.getElementById("error").hidden,
      "非致命的エラーの記録またはバナー表示が不一致");
  });
  check("スローモーション中も1/60固定・300秒でクリア", () => {
    const world = fixture();
    world.enabled.clear();
    world.hitStopEnabled = false;
    world.ticks = 17998;
    world.time = world.ticks/60;
    world.bossSpawnedAt = world.eliteSpawnedAt = 0;
    const target = addEnemy(world,"golem",0,0,eliteOptions);
    strike(world,target,target.hp);
    assert(DATA.simulation.step === 1/60 && world.visual.slowRemaining === presentation.slowLife,
      "エリート撃破時の時間倍率設定が不一致");
    const move = {x:1,y:0}, input = () => move;
    const x = world.player.x;
    const accumulator = advanceWorld(world,0.06,0,input,world.enabled);
    assert(world.ticks === 17999 && Math.abs(world.player.x-x-DATA.player.speed/60) < 1e-9 &&
      world.visual.slowRemaining > 0,"スロー中の固定ステップが不一致");
    advanceWorld(world,0.06,accumulator,input,world.enabled);
    assert(world.phase === "clear" && world.time === 300 && world.ticks === 18000,
      "スロー中のクリア遷移または時間上限が不一致");
  });
  check("スローモーションは実時間とフェーズ遷移で終了", () => {
    const world = fixture();
    world.enabled.clear();
    world.visual.slowRemaining = presentation.slowLife;
    advanceWorld(world,presentation.slowLife+DATA.simulation.maxFrame,0,() => ({x:0,y:0}),world.enabled);
    assert(world.visual.slowRemaining === 0,"フレームの入力上限を超えた実時間でスローが終了しません");
    world.visual.slowRemaining = presentation.slowLife;
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    assert(world.phase === "upgrade" && world.visual.slowRemaining === 0,
      "レベルアップの一時停止にスローが持ち越されました");
  });
  const maxed = fixture();
  const ids = ["senbei","vacuum","marimba","orb","laser","sugar"];
  check("武器 Lv5・6種上限", () => {
    for (let i = 0; i < 35; i++) {
      maxed.xp += 5 + i*4;
      checkLevel(maxed);
      chooseUpgrade(maxed,maxed.choices[0]);
      assert(maxed.enabled.size <= 6 && [...maxed.enabled].every(([id,state]) =>
        ids.includes(id) && state.level >= 1 && state.level <= 5),"強化後に武器上限を超過");
    }
    assert(maxed.enabled.size === 6 && ids.every(id => maxed.enabled.get(id)?.level === 5),
      "6種すべてが Lv5 に到達しません");
  });
  check("全武器最大時のステータス3択", () => {
    const world = fixture();
    for (const id of ids) world.enabled.set(id,{level:5,next:Infinity,evolved:true});
    world.xp = 5;
    checkLevel(world);
    assert(world.phase === "upgrade" && world.choices.slice().sort().join(",") === "hp,magnet,speed",
      "候補がステータス3種と一致しません");
  });
  check("進化はLv5から各武器1回・3択に必ず提示", () => {
    const world = fixture();
    const id = evolutionChoice("senbei");
    const state = {level:4,next:Infinity,evolved:false};
    world.enabled.set("senbei",state);
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    assert(world.choices.length === 3 && !world.choices.includes(id),"Lv4で進化が提示されました");
    world.choices.push(id);
    chooseUpgrade(world,id);
    assert(!state.evolved,"Lv4で進化しました");
    setPhase(world,"playing");
    state.level = 5;
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    assert(world.choices.length === 3 && world.choices.includes(id),"進化候補がありません");
    chooseUpgrade(world,id);
    assert(state.evolved && state.level === 5,"進化が適用されません");
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    assert(!world.choices.includes(id) && !world.choices.includes("senbei"),"進化後も候補に残りました");
    world.choices.push(id);
    state.next = Infinity;
    chooseUpgrade(world,id);
    assert(state.next === Infinity,"2回目の進化が発生しました");
  });
  check("強化中の sim 凍結", () => {
    const world = fixture(() => 0.4);
    const {player} = world;
    addEnemy(world,"slime",player.x+140,player.y);
    const enemy = world.enemies.items[0];
    world.enabled.set("orb",{level:1,next:0});
    tick(world);
    const orb = world.shots.items.find(shot => shot.active && shot.kind === "orb");
    assert(orb?.damage === 9,"Lv1 オーブが生成されません");
    world.xp = 14;
    checkLevel(world);
    const snapshot = () => JSON.stringify([world.time,world.ticks,player,enemy,orb,world.shots.used]);
    const frozen = snapshot();
    tick(world,1);
    chooseUpgrade(world,"orb");
    tick(world,1);
    assert(world.phase === "upgrade" && world.enabled.get("orb").level === 2 && snapshot() === frozen,
      "連続の強化待ち中に sim が進行しました");
    chooseUpgrade(world,"orb");
    assert(world.phase === "playing" && snapshot() === frozen,"再開前にオーブが変化しました");
    tick(world,1);
    const orbiters = world.shots.items.filter(shot => shot.active && shot.kind === "orb");
    assert(world.ticks === 2 && orbiters.length === 3 && orbiters.every(shot =>
      shot.damage === 14 && Math.abs(Math.hypot(shot.x-player.x,shot.y-player.y)-64) < 1e-9),
      "再開直後の tick で Lv3 オーブが周回位置に生成されません");
  });
  check("星屑501個目で最古を回収", () => {
    const world = fixture();
    dropDust(world,{type:"golem",x:1,y:0});
    for (let i = 2; i <= 500; i++) dropDust(world,{type:"slime",x:i,y:0});
    assert(world.dust.used === 500 && world.xp === 0,"500個の時点でプールまたは XP が不正");
    dropDust(world,{type:"slime",x:501,y:0});
    const active = world.dust.items.filter(dust => dust.active);
    assert(world.dust.used === 500 && active.length === 500 && world.xp === 5 &&
      active.every(dust => dust.x !== 1) && active.some(dust => dust.x === 501),
      "最古の星屑を XP に加算し、501個目を保持できません");
  });
  check("300秒到達でクリア", () => {
    const world = fixture();
    world.ticks = 17998;
    tick(world);
    assert(world.phase === "playing" && world.time < 300,"300秒より前にクリアしました");
    world.player.hp = 1;
    addEnemy(world,"slime",world.player.x,world.player.y);
    tick(world);
    tick(world);
    assert(world.phase === "clear" && world.time === 300 && world.ticks === 18000 &&
      world.player.hp === 1,"300秒到達時にクリアが優先されません");
  });
  check("致死接触が星屑回収より先", () => {
    const world = fixture();
    const {x,y} = world.player;
    world.player.hp = 1;
    world.xp = 4;
    addEnemy(world,"slime",x,y);
    dropDust(world,{type:"slime",x,y});
    tick(world);
    assert(world.phase === "defeat" && world.player.hp === 0 && world.xp === 4 &&
      world.dust.used === 1,"敗北 tick に星屑回収または強化が発生しました");
  });
  checkContent(check,fixture,tick,assert);
  check("進化レーザーは近い2体を狙う", () => {
    const world = fixture();
    const {x,y} = world.player;
    const far = addDummy(world,"golem",x+140,y);
    const near = addDummy(world,"golem",x+64,y);
    const middle = addDummy(world,"golem",x+100,y);
    fire(world,"laser",5,true);
    assert(near.damage === 48 && middle.damage === 48 && far.damage === 0,
      "距離順で最も近い2体に命中しません");
  });
  check("進化スプレーは移動速度を1秒間0.7倍にする", () => {
    const world = fixture();
    world.enabled.clear();
    world.moving = true;
    const {x,y} = world.player;
    const target = addDummy(world,"golem",x+110,y);
    tick(world);
    const normalDistance = x+110-target.x;
    const before = target.x;
    fire(world,"sugar",5,true);
    target.vx = target.vy = 0; // 鈍足だけを測るため、命中時のノックバックを除く。
    tick(world);
    assert(normalDistance > 0 && Math.abs((before-target.x)/normalDistance-0.7) < 1e-9,
      "鈍足中の実移動速度が通常の0.7倍になりません");
    for (let i = 0; i < 58; i++) tick(world);
    const beforeExpiry = target.x;
    tick(world);
    assert(Math.abs(beforeExpiry-target.x-normalDistance) < 1e-9,
      "命中から1秒後に通常の移動速度へ戻りません");
  });
  check("進化マリンバは毎秒3.5ラジアン以内で旋回する", () => {
    const world = fixture();
    world.enabled.clear();
    const {x,y} = world.player;
    addDummy(world,"golem",x,y+100);
    fire(world,"marimba",5,true);
    const shot = world.shots.items.find(shot => shot.active);
    const initialAngle = shot.angle;
    tick(world);
    const turn = shot.angle-initialAngle;
    assert(turn > 0 && Math.abs(turn-3.5*DATA.simulation.step) < 1e-9,
      "進行方向外の敵へ旋回しないか、旋回角が上限と一致しません");
  });
  return results;
}

function checkContent(check, fixture, tick, assert) {
  const step = DATA.simulation.step;
  const at = (world, time) => {
    world.ticks = Math.round(time/step)-1;
    world.time = world.ticks*step;
    tick(world);
  };
  check("ボスは240秒に1体・報酬40・生存中のみHPバー", () => {
    const world = fixture();
    at(world,239);
    assert(world.boss === null && !encounterStatus(world).boss,"早期出現またはHPバー表示");
    world.ticks = 240/step-1;
    tick(world);
    const boss = world.boss;
    assert(world.bossSpawnedAt === 240 && boss?.hp === 2400 && boss.y < 0 &&
      !encounterStatus(world).boss,"出現・固定HP・HPバーが不一致");
    at(world,241.5);
    assert(encounterStatus(world).boss && world.boss.hp === 2400,"登場後にHPバーが出ません");
    strike(world,boss,2400);
    tick(world);
    assert(world.boss === null && world.bossDefeated && !encounterStatus(world).boss && world.dust.used > 1 &&
      world.dust.items.reduce((sum,item) => sum+(item.active ? item.value : 0),0) === 40 &&
      bossResult(world) === "ボス撃破！","再出現・報酬・結果・HPバーが不一致");
  });
  check("ボスの突進予告・直進・子分召喚上限", () => {
    const world = fixture();
    world.enabled.clear();
    at(world,240);
    const boss = world.boss;
    at(world,241.5);
    at(world,247.5);
    const x = boss.x, y = boss.y;
    at(world,248.2-step);
    assert(boss.x === x && boss.y === y && !boss.dashAimed,"予告中に移動");
    at(world,248.2);
    const heading = boss.headingY;
    world.player.x += 100;
    tick(world);
    assert(boss.dashAimed && boss.headingY === heading &&
      Math.abs(Math.hypot(boss.moveX,boss.moveY)-260) < 1e-9,"突進方向または速度が不一致");
    at(world,249);
    assert(Math.abs(Math.hypot(boss.moveX,boss.moveY)-34) < 1e-9,"突進が0.8秒で終了しません");
    const beforeSummon = world.enemies.used;
    at(world,253.5);
    assert(world.enemies.used === beforeSummon+4,"子分の最小数が不一致");
    while (world.enemies.used < 299) addEnemy(world,"slime",0,0);
    at(world,265.5);
    assert(world.enemies.used === 300,"召喚がプール上限を尊重しません");
  });
  check("米粒ラッシュは85〜95秒に1回・0.25秒間隔", () => {
    const world = fixture();
    world.enabled.clear();
    world.player.invulnerableUntil = Infinity;
    const {start,earliest,latest,duration,interval} = DATA.events.rush;
    at(world,start-step);
    assert(world.rushStartedAt === null,"早期発火");
    at(world,start);
    assert(world.rushStartedAt >= earliest && world.rushStartedAt <= latest &&
      world.enemies.used === 1 && world.lineCounts.rush === 1,"初回発火なし");
    speak(world,"hit");
    speak(world,"upgrade");
    assert(commentaryLine(world) === lines.rush[0],"同じステップの実況でラッシュのセリフが消えました");
    at(world,start+interval-step);
    assert(world.enemies.used === 1,"追加スポーンが早すぎます");
    tick(world);
    assert(world.enemies.used === 2,"0.25秒経過時の追加スポーンなし");
    while (world.time < start+2-step) tick(world);
    assert(commentaryLine(world) === lines.rush[0],"ラッシュのセリフの表示が2秒未満です");
    tick(world);
    assert(commentaryLine(world) === world.line,"通常の実況表示に戻りません");
    while (world.time < start+duration+step) tick(world);
    assert(world.enemies.used === duration/interval && world.lineCounts.rush === 1 &&
      !startRush(world),"追加湧きの総数または発火回数が不一致");
  });
  check("エリートは180秒に1体・大ジェム15とおにぎり", () => {
    const world = fixture();
    world.enabled.clear();
    at(world,180-step);
    assert(world.enemies.used === 0,"早期出現");
    at(world,180);
    const elite = world.enemies.items[0];
    assert(elite.active && elite.elite && elite.hp === 140*(1+180/150)*12 &&
      elite.radius === 23*1.8,"エリートのHPまたはサイズが不一致");
    elite.x = -100;
    elite.y = world.height+100;
    strike(world,elite,elite.hp);
    tick(world);
    assert(world.eliteSpawnedAt === 180 && world.enemies.used === 0 && world.heals.used === 1 &&
      world.dust.items[0].value === 15,"再出現、または撃破報酬が不一致");
    const cornerDrop = world.heals.items.find(item => item.active);
    assert(cornerDrop?.x === 0 && cornerDrop.y === world.height,"おにぎりがアリーナの外です");
    world.player.x = DATA.simulation.playerRadius;
    world.player.y = world.height-DATA.simulation.playerRadius;
    world.player.hp = 50;
    collectHeals(world);
    assert(world.heals.used === 0 && world.player.hp === 80,"可動範囲の角から取得できません");
    const inside = addEnemy(world,"golem",world.width/2,world.height/2,{elite:true});
    strike(world,inside,inside.hp);
    const insideDrop = world.heals.items.find(item => item.active);
    assert(insideDrop?.x === inside.x && insideDrop.y === inside.y,"アリーナ内の死亡位置が変わりました");
  });
  check("おにぎりは接触で+30・上限クランプ・20秒で消滅", () => {
    const world = fixture();
    const {player} = world;
    player.hp = 50;
    const remote = addHeal(world,player.x+player.magnet-1,player.y);
    const x = remote.x;
    tick(world);
    assert(remote.active && remote.x === x && player.hp === 50,"吸引が発生");
    addHeal(world,player.x,player.y);
    tick(world);
    assert(player.hp === 80 && world.healEffect > 0 && world.lineCounts.heal === 1,"回復量または演出が不一致");
    addHeal(world,player.x,player.y);
    tick(world);
    assert(player.hp === player.maxHp,"最大HPを超過");
    at(world,20);
    assert(world.heals.used === 0,"20秒で消滅しません");
  });
  check("カラスは150秒から20%・方向固定・退出時のドロップなし", () => {
    const world = fixture();
    world.enabled.clear();
    world.player.invulnerableUntil = Infinity;
    world.time = 149;
    assert(spawnEnemy(world).type !== "crow" && !world.crowWarnings.used,"解禁前に出現");
    world.time = 150;
    assert(spawnEnemy(world)?.at === 150.5 && world.crowWarnings.used === 1,"解禁時に抽選されません");
    world.random = () => DATA.enemies.crow.chance;
    assert(spawnEnemy(world).type !== "crow" && world.crowWarnings.used === 1,"抽選の上端が不一致");
    at(world,150.5-step);
    assert(!world.enemies.items.some(enemy => enemy.active && enemy.type === "crow"),"警告中に出現");
    tick(world);
    const crow = world.enemies.items.find(enemy => enemy.active && enemy.type === "crow");
    assert(crow && !world.crowWarnings.used,"警告終了時に出現しません");
    const x = crow.headingX, y = crow.headingY;
    world.player.x += 100;
    while (crow.active && world.time < 156) tick(world);
    assert(crow.headingX === x && crow.headingY === y && !crow.active &&
      world.dust.used === 0,"再追尾、退出失敗、または退出時ドロップ");
  });
  check("ボス登場中は無敵・接触なし・HPバー非表示", () => {
    const world = fixture();
    at(world,240);
    const boss = world.boss;
    assert(boss?.active && bossEntering(world,boss) && Number.isFinite(boss.entryTo),
      "240秒でボスが登場フェーズに入りません");
    world.player.y = boss.entryTo;
    at(world,241.5-step);
    strike(world,boss,100);
    assert(boss.hp === 2400 && world.player.hp === 100 && !encounterStatus(world).boss && encounterStatus(world).warning &&
      boss.dashStart === Infinity && boss.nextSummon === 253.5,"登場中に戦闘が発生しました");
    tick(world);
    assert(boss.y === boss.entryTo && encounterStatus(world).boss && !encounterStatus(world).warning,"降下終了時の表示が不一致");
    assert(boss.y-DATA.enemies.boss.size/2 >= 70,"着地したボスの頭がHPバーに重なります");
  });
  check("ボス未撃破でも300秒でクリア", () => {
    const world = fixture();
    at(world,240);
    at(world,300);
    assert(world.boss?.active && world.phase === "clear" &&
      bossResult(world) === "ボスは倒せなかったけど生き残った！","未撃破クリアの結果が不一致");
  });
}

function checkWeaponLevels() {
  const expectedDamage = {
    senbei:[12,15,19,23,29], vacuum:[10,13,16,20,24], marimba:[7,9,11,14,17],
    orb:[9,11,14,18,22], laser:[22,28,34,43,54], sugar:[4,5,6,8,10]
  };
  const results = [];
  for (const [id,damage] of Object.entries(expectedDamage)) {
    for (let level = 1; level <= 5; level++) {
      const world = createWorld(720,510,() => 0);
      const {x,y} = world.player;
      addDummy(world,"slime",x+64,y);
      fire(world,id,level);
      const enabled = new Map();
      for (let i = 0; i < 30; i++) simulate(world,DATA.simulation.step,{x:0,y:0},enabled);
      const target = world.enemies.items[0];
      results.push({name:`発動 ${id} Lv ${level}`,passed:world.enemies.used === 1 && target.active &&
        world.hits >= 1 && target.lastDamage === damage[level-1]});
    }
  }
  return results;
}

function checkWorldClamp() {
  const {width,height} = DATA.WORLD;
  const fixture = createWorld(width,height,() => 0), r = DATA.simulation.playerRadius;
  fixture.player.x = width-r;
  fixture.player.y = height-r;
  const enabled = new Map();
  simulate(fixture,DATA.simulation.step,{x:1,y:1},enabled);
  if (fixture.player.x !== width-r || fixture.player.y !== height-r) return false;
  fixture.player.x = fixture.player.y = r;
  simulate(fixture,DATA.simulation.step,{x:-1,y:-1},enabled);
  return fixture.player.x === r && fixture.player.y === r;
}

Hoshikuzu.checkWorldClamp = checkWorldClamp;
Hoshikuzu.checkWeaponLevels = checkWeaponLevels;
Hoshikuzu.runGameAssertions = runGameAssertions;
Hoshikuzu.checkEvolutions = checkEvolutions;
}
