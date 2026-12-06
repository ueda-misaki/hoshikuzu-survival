"use strict";

{
const {DATA, encounterStatus, Pool, eliteOptions, lines, checkLevel, collectHeals, dropDust, evolutionChoice, presentation, weaponIds, enemySpriteNames, tau, clamp, damageAt, createWorld, createGame, addEnemy, addDummy, bossEntering, strike, advanceWorld, updateVisualFrame, simulate, spawnEnemy, spawnBoss, spawnMidboss, startLines, startRing, addBomb, spawnIntervalAt, hpScaleAt, spawnElite, startRush, addHeal, xpNeeded, setPhase, speak, commentaryLine, chooseUpgrade, fire, selftestRandom, createAutopilot, autopilotUpgrade, bossResult, gameRecord} = Hoshikuzu;
const v12SpawnTypes = ["charger","spitter","splitgolem"];
const v12EnemyTypes = [...v12SpawnTypes,"minigolem"];

function observeV12Autoplay(results) {
  const hitStop = {name:"v12: 自動プレイ中のヒットストップ上限",passed:true};
  const unlock = {name:"v12: 自動プレイ中の新敵の出現時刻",passed:true};
  const collision = {name:"v12: 自動プレイ中の新敵の障害物非侵入",passed:true};
  results.push(hitStop,unlock,collision);
  Hoshikuzu.observeSelftestStep = world => {
    if (!world.game) return;
    if (!(world.hitStop <= DATA.feel.maxStop)) {
      Object.assign(hitStop,{passed:false,message:`t=${world.time}: ${world.hitStop}`});
    }
    for (const enemy of world.enemies.items) {
      if (!enemy.active || enemy.dummy || !v12EnemyTypes.includes(enemy.type)) continue;
      if (v12SpawnTypes.includes(enemy.type) && enemy.spawnedAt < DATA.enemies[enemy.type].unlock) {
        Object.assign(unlock,{passed:false,message:`${enemy.type}: t=${enemy.spawnedAt}`});
      }
      for (const item of world.field.obstacles) {
        if (item.decorative || item.alive === false || item.x < 0 || item.x > world.width ||
            item.y < 0 || item.y > world.height || clearsObstacle(enemy,enemy.radius,item)) continue;
        Object.assign(collision,{passed:false,message:`${enemy.type} が ${item.id} に侵入 (t=${world.time})`});
      }
    }
  };
}

function clearsObstacle(body, radius, item) {
  return Math.hypot(
    Math.max(0,Math.abs(body.x-item.x)-item.w/2),
    Math.max(0,Math.abs(body.y-item.y)-item.h/2)) >= radius-1e-7;
}

function checkEvolutions() {
  const expected = {senbei:34,vacuum:26,marimba:19,orb:25,laser:48,sugar:11,arare:34,okaki:24};
  return weaponIds.map(id => {
    const world = createWorld(720,510,() => 0);
    const {x,y} = world.player;
    const target = addDummy(world,"golem",x+(id === "orb" ? 84 : id === "okaki" ? 92 : 64),y);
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
      if (id === "arare") behavior = shots.length === 7;
      if (id === "okaki") behavior = world.okaki.satellites.length === 5;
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
  const legacyFixture = () => {
    const world = fixture();
    world.midbossSpawnedAt = world.linesStartedAt = world.ringStartedAt = 0;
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
    checkContent(check,legacyFixture,tick,assert);
    checkV8(check,fixture,tick,assert);
    checkV9(check,fixture,tick,assert);
    checkV10(check,tick,assert);
    checkV11(check,assert);
    return results;
  }

  const save = globalThis.HoshikuzuSave;
  if (save) {
    const {key,version} = DATA.save;
    const withStorage = test => {
      const previous = save._storage;
      const entries = new Map();
      save._storage = {
        getItem: id => entries.get(id) ?? null,
        setItem: (id,raw) => entries.set(id,raw)
      };
      try {
        save.load();
        test(entries);
      } finally {
        save._storage = previous;
        save.load();
      }
    };
    check("別タブが書いた新しいセーブを保護", () => withStorage(entries => {
      assert(save.save() && JSON.parse(entries.get(key)).version === version,"現行版の保存に失敗");
      const newer = JSON.stringify({version:99,dust:123});
      entries.set(key,newer);
      assert(save.save() === false && entries.get(key) === newer,"新しいセーブが保護されていない");
      entries.delete(key);
      assert(save.save() === false && !entries.has(key),"読み取り専用が維持されていない");
    }));
    check("破損バックアップキーはミリ秒と4桁の乱数", () => withStorage(entries => {
      const raw = "{broken";
      entries.set(key,raw);
      const before = Date.now();
      save.load();
      const after = Date.now();
      const prefix = `${key}-corrupt-`;
      const backup = [...entries.keys()].find(id => id.startsWith(prefix));
      const match = backup?.slice(prefix.length).match(/^(\d+)-\d{4}$/);
      assert(match && Number(match[1]) >= before && Number(match[1]) <= after &&
        entries.get(backup) === raw,"バックアップのキー形式または内容が不一致");
      assert(JSON.parse(entries.get(key)).version === version,"破損セーブが復旧していない");
    }));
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
  check("スローモーションは強化中に保持し、終了フェーズで解除", () => {
    const world = fixture();
    world.enabled.clear();
    world.visual.slowRemaining = presentation.slowLife;
    advanceWorld(world,presentation.slowLife+DATA.simulation.maxFrame,0,() => ({x:0,y:0}),world.enabled);
    assert(world.visual.slowRemaining === 0,"フレームの入力上限を超えた実時間でスローが終了しません");
    world.visual.slowRemaining = presentation.slowLife;
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    assert(world.phase === "upgrade" && world.visual.slowRemaining === presentation.slowLife,
      "レベルアップの一時停止でスローが消えました");
    setPhase(world,"defeat");
    assert(world.visual.slowRemaining === 0,"敗北時にスローが残りました");
  });
  const maxed = fixture();
  const ids = weaponIds;
  check("武器 Lv5・8種上限", () => {
    for (let i = 0; i < ids.length*6-1; i++) {
      maxed.xp += xpNeeded(maxed.level);
      checkLevel(maxed);
      chooseUpgrade(maxed,maxed.choices[0]);
      assert(maxed.enabled.size <= ids.length && [...maxed.enabled].every(([id,state]) =>
        ids.includes(id) && state.level >= 1 && state.level <= 5),"強化後に武器上限を超過");
    }
    assert(maxed.enabled.size === ids.length && ids.every(id => maxed.enabled.get(id)?.level === 5),
      "8種すべてが Lv5 に到達しません");
  });
  check("全武器最大時のステータス3択", () => {
    const world = fixture();
    for (const id of ids) world.enabled.set(id,{level:5,next:Infinity,evolved:true});
    world.xp = 5;
    checkLevel(world);
    assert(world.phase === "upgrade" && world.choices.length === 3 && new Set(world.choices).size === 3 &&
      world.choices.every(id => DATA.passives[id]?.max),
      "候補が異なるパッシブ3種になっていません");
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
    const world = fixture(() => 0.17);
    const {player} = world;
    addEnemy(world,"slime",player.x+140,player.y);
    const enemy = world.enemies.items[0];
    world.enabled.set("orb",{level:1,next:0});
    tick(world);
    const orb = world.shots.items.find(shot => shot.active && shot.kind === "orb");
    assert(orb?.damage === 9,"Lv1 オーブが生成されません");
    world.xp = xpNeeded(1)+xpNeeded(2);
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
  checkContent(check,legacyFixture,tick,assert);
  checkV8(check,fixture,tick,assert);
  checkV9(check,fixture,tick,assert);
  checkV10(check,tick,assert);
  checkV11(check,assert);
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
  observeV12Autoplay(results);
  return results;
}

function checkContent(check, fixture, tick, assert) {
  const step = DATA.simulation.step;
  const at = (world, time) => {
    world.ticks = Math.round(time/step)-1;
    world.time = world.ticks*step;
    tick(world);
  };
  check("ボスは240秒に1体・報酬400・生存中のみHPバー", () => {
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
      world.dust.items.reduce((sum,item) => sum+(item.active ? item.value : 0),0) === 400 &&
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
    while (world.enemies.used < DATA.limits.enemies-1) addEnemy(world,"slime",0,0);
    at(world,265.5);
    assert(world.enemies.used === DATA.limits.enemies,"召喚がプール上限を尊重しません");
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
  check("エリートは180秒に1体・噴水の合計40", () => {
    const world = fixture();
    world.enabled.clear();
    at(world,180-step);
    assert(world.enemies.used === 0,"早期出現");
    at(world,180);
    const elite = world.enemies.items[0];
    assert(elite.active && elite.elite && elite.hp === 140*2.4*12 &&
      elite.radius === 23*1.8,"エリートのHPまたはサイズが不一致");
    elite.x = -100;
    elite.y = world.height+100;
    strike(world,elite,elite.hp);
    tick(world);
    assert(world.eliteSpawnedAt === 180 && world.enemies.used === 0 && !world.heals.used && !world.bombs.used &&
      world.dust.items.reduce((sum,item) => sum+(item.active ? item.value : 0),0) === 40,
      "再出現、または撃破報酬が不一致");
    assert(world.dust.items.every(item => !item.active ||
      (item.x >= 0 && item.y <= world.height)),"報酬がアリーナの外です");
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

function checkV8(check, fixture, tick, assert) {
  const {step} = DATA.simulation;
  const {midboss,split} = DATA.enemies;
  const {bomb} = DATA.items;
  const active = pool => pool.items.filter(item => item.active);
  check("v8: 出現曲線の制御点・線形補間・範囲外", () => {
    for (const [points,read] of [[DATA.difficulty.spawnPoints,spawnIntervalAt],[DATA.difficulty.hpPoints,hpScaleAt]]) {
      for (const [i,[time,value]] of points.entries()) {
        assert(read(time) === value,"制御点が不一致");
        if (!i) continue;
        const [previous,previousValue] = points[i-1];
        assert(Math.abs(read((time+previous)/2)-(value+previousValue)/2) < 1e-9,"中点が不一致");
      }
      assert(read(-1) === points[0][1] && read(DATA.difficulty.duration+1) === points.at(-1)[1],"区間外の値が不一致");
    }
    for (let time = 0; time <= DATA.difficulty.duration; time++) {
      assert(spawnIntervalAt(time) >= DATA.difficulty.spawnMin,"スポーン間隔が下限未満");
    }
  });
  check("v8: 加速プレイでライン・中ボス・リングは時間窓内に1回", () => {
    const world = fixture();
    world.enabled.clear();
    world.player.invulnerableUntil = Infinity;
    let accumulator = 0;
    const advanceTo = time => {
      while (world.time < time) {
        accumulator = advanceWorld(world,step,accumulator,() => ({x:0,y:0}),world.enabled,true);
      }
    };
    advanceTo(118);
    assert(world.linesWarnAt === 118 && world.linesStartedAt === null,"ラインの予告時刻が不一致");
    advanceTo(199);
    assert(world.ringWarnAt === 199 && world.ringStartedAt === null,"リングの予告時刻が不一致");
    advanceTo(206);
    assert(world.linesWarnAt === null && world.ringWarnAt === null,"発火後も予告が残っています");
    assert(world.linesStartedAt >= 115 && world.linesStartedAt <= 125 && world.lineCounts.lines === 1 &&
      active(world.enemies).filter(enemy => enemy.type === "rice").length === 3*8+40 &&
      !startLines(world),"ライン発火回数・波数・時刻が不一致");
    assert(world.ringStartedAt >= 195 && world.ringStartedAt <= 205 && world.lineCounts.ring === 1 &&
      active(world.enemies).filter(enemy => enemy.type === "slime").length === 22 &&
      !startRing(world),"リング発火回数・個体数・時刻が不一致");
    assert(world.midbossSpawnedAt >= 145 && world.midbossSpawnedAt <= 155 && world.lineCounts.midboss === 1 &&
      active(world.enemies).filter(enemy => enemy.type === "midboss").length === 1 &&
      !spawnMidboss(world),"中ボス出現数または時刻が不一致");
  });
  check("v8: 中ボス登場無敵・放射・撃破報酬と敵弾上限", () => {
    const world = fixture();
    world.enabled.clear();
    world.player.invulnerableUntil = Infinity;
    const enemy = spawnMidboss(world);
    strike(world,enemy,enemy.hp);
    tick(world);
    assert(enemy.hp === 1000 && !world.enemyShots.used && bossEntering(world,enemy),"登場中に戦闘が発生");
    world.ticks = Math.round(enemy.entryEnd/step)-1;
    tick(world);
    world.ticks = Math.round(enemy.nextBurst/step)-1;
    tick(world);
    assert(enemy.burstWarnUntil > world.time && !world.enemyShots.used,"放射予告が不一致");
    world.ticks = Math.round(enemy.burstAt/step)-1;
    tick(world);
    const shots = active(world.enemyShots);
    assert(shots.length === 10 && shots.every((shot,i) =>
      Math.hypot(shot.vx-midboss.shotSpeed*Math.cos(i*tau/10),shot.vy-midboss.shotSpeed*Math.sin(i*tau/10)) < 1e-9),
      "放射の弾数・角度・速度が不一致");
    while (world.enemyShots.used < DATA.limits.enemyShots-1) {
      Object.assign(world.enemyShots.take(),{x:0,y:0,vx:0,vy:0,life:Infinity});
    }
    enemy.burstAt = world.time;
    tick(world);
    assert(world.enemyShots.used === 96 && active(world.enemyShots).length === 96,"敵弾プールの上限が不一致");
    strike(world,enemy,enemy.hp);
    const gem = active(world.dust)[0];
    assert(world.midbossDefeated && !world.midboss && !world.bombs.used &&
      gem?.value === 25 && gem.size === DATA.events.elite.gemSize,"中ボス撃破報酬が不一致");
  });
  check("v8: 敵弾は無敵時間を尊重し命中時に消滅", () => {
    const world = fixture();
    world.enabled.clear();
    const {player} = world;
    const shot = world.enemyShots.take();
    Object.assign(shot,{x:player.x,y:player.y,vx:0,vy:0,radius:midboss.shotRadius,damage:midboss.shotDamage,life:1});
    player.invulnerableUntil = 2*step;
    tick(world);
    assert(shot.active && player.hp === 100,"無敵中に命中");
    tick(world);
    assert(!shot.active && player.hp === 90 && world.visual.hpFlash > 0 && world.soundEvents.has("hurt"),"被弾経路が不一致");
    Object.assign(world.enemyShots.take(),{...shot,active:true,life:1});
    player.invulnerableUntil = world.time;
    player.hp = 1;
    tick(world);
    assert(world.phase === "defeat" && !world.enemyShots.used,"敵弾による敗北遷移が不一致");
  });
  check("v8: ボムの通常撃破・ボス級ダメージ・ジェム吸引", () => {
    const world = fixture();
    world.enabled.clear();
    const {x,y} = world.player;
    const regular = addEnemy(world,"slime",x+100,y);
    const dummy = addDummy(world,"slime",x+100,y);
    const far = addEnemy(world,"golem",x+bomb.radius+10,y);
    const boss = spawnBoss(world), enemy = spawnMidboss(world);
    const elite = addEnemy(world,"golem",x-100,y,eliteOptions);
    boss.entryEnd = 0;
    boss.x = x;
    boss.y = y+100;
    addBomb(world,x,y);
    tick(world);
    assert(!regular.active && dummy.active && far.active && world.kills === 1 && world.visual.combo === 1 &&
      world.soundEvents.has("kill"),"通常の撃破経路または対象範囲が不一致");
    assert(boss.hp === boss.maxHp-300 && elite.hp === elite.maxHp-300 && enemy.hp === enemy.maxHp,
      "ボス級ダメージまたは登場無敵が不一致");
    assert(active(world.dust).length === 1 && active(world.dust)[0].attracted && active(world.dust)[0].value === 1 &&
      world.visual.bombLife === bomb.effectLife && world.visual.slowRemaining === bomb.slowLife &&
      world.shakeAmplitude === bomb.shake && world.soundEvents.has("bomb"),"ボムの吸引・演出が不一致");
    boss.hp = 100;
    enemy.entryEnd = 0;
    enemy.x = x;
    enemy.y = y-100;
    world.xp = xpNeeded(world.level);
    addBomb(world,x,y);
    tick(world);
    assert(boss.active && boss.hp > 0 && enemy.hp === enemy.maxHp-300,"低HPのボスが死亡、または中ボスダメージが不一致");
    assert(world.phase === "upgrade" && world.visual.slowRemaining === bomb.slowLife,
      "ボムと同じティックのレベルアップでスローが消えました");
  });
  check("v8: 分裂は最大2体、ミニの再分裂・星屑なし", () => {
    // Draw slime, miss the charger roll, then hit the split roll.
    const rolls = [0,0.5,0];
    const world = fixture(() => rolls.shift() ?? 0), {x,y} = world.player;
    world.time = split.unlock;
    const enemy = spawnEnemy(world);
    assert(enemy.type === "split","解禁時の通常抽選で置換されません");
    enemy.x = x+100;
    enemy.y = y;
    strike(world,enemy,enemy.hp);
    const minis = active(world.enemies);
    assert(minis.length === 2 && minis.every(item => item.type === "mini" &&
      Math.abs(item.y-y) === split.miniOffset && item.x === x+100),"分裂個体数または位置が不一致");
    for (const mini of minis) strike(world,mini,mini.hp);
    assert(!world.enemies.used && world.dust.used === 1,"ミニが分裂、または星屑をドロップ");
    const full = addEnemy(world,"split",x+100,y);
    while (world.enemies.used < DATA.limits.enemies) addEnemy(world,"slime",x,y);
    strike(world,full,full.hp);
    assert(world.enemies.used === DATA.limits.enemies-1 && active(world.enemies).every(item => item.type !== "mini"),
      "満杯のプールにミニが出現");
  });
  check("v8: 遠方ジェムも全吸引・重み付け3択に重複なし", () => {
    const world = fixture(selftestRandom());
    const {x,y} = world.player;
    world.enabled.get("senbei").level = 4;
    world.enabled.set("vacuum",{level:3,next:Infinity,evolved:false});
    world.enabled.set("orb",{level:5,next:Infinity,evolved:false});
    dropDust(world,{type:"slime",x:0,y:0});
    dropDust(world,{type:"slime",x:x+200,y});
    for (let i = 0; i < 30; i++) {
      world.xp = xpNeeded(world.level);
      checkLevel(world);
      assert(world.choices.length === 3 && new Set(world.choices).size === 3 &&
        world.choices[0] === "evolve-orb" && active(world.dust).every(dust => dust.attracted),
        "候補の重複・進化枠・吸引フラグが不一致");
      setPhase(world,"playing");
    }
    world.enabled.clear();
    tick(world);
    const gem = active(world.dust)[1];
    assert(Math.abs(gem.x-(x+200-DATA.simulation.attractedSpeed*step)) < 1e-9,"吸引速度が不一致");
    for (let i = 0; i < 60; i++) tick(world);
    assert(!world.dust.used && world.xp === 2,"遠方ジェムの回収に失敗");
    dropDust(world,{type:"slime",x:0,y:0});
    assert(!active(world.dust)[0].attracted,"再利用したジェムが吸引状態");
  });
}

function checkV9(check, fixture, tick, assert) {
  const {endlessSpawnIntervalAt,endlessHpScaleAt,gainXp,hurtPlayer} = Hoshikuzu;
  const near = (a,b) => Math.abs(a-b) < 1e-9;
  const gameWith = (mods, mode) => createGame(2600,2600,() => 0,{}, {mods,mode});

  check("奥義ゲージと取得順ラウンドロビン", () => {
    const world = fixture();
    const {x,y} = world.player;
    const kill = () => {
      const enemy = addEnemy(world,"golem",x+200,y);
      strike(world,enemy,enemy.hp);
    };
    kill();
    assert(world.ult.charge === 0,"進化前の撃破で加算されました");
    world.enabled.set("laser",{evolved:true,next:Infinity});
    world.enabled.set("orb",{evolved:true,next:Infinity});
    world.enabled.get("senbei").next = Infinity;
    kill();
    assert(near(world.ult.charge,DATA.enemies.golem.dust*DATA.ultimates.gauge.chargePerDust),"撃破の加算量が違います");
    tick(world);
    assert(world.ult.firedCount === 0,"満タン前に発動しました");
    for (const [index,weapon] of ["laser","orb","laser"].entries()) {
      while (world.ult.charge < world.ult.max) kill();
      tick(world);
      assert(world.ult.charge === 0 && world.ult.firedCount === index+1 &&
        world.ult.lastFired.weapon === weapon && world.ult.lastFired.at === world.time,"発動後のゲージまたは順序が違います");
    }
  });

  check("奥義のボス級ダメージ上限は発動単位", () => {
    const world = fixture();
    world.enabled.clear();
    world.enabled.set("vacuum",{evolved:true,next:Infinity});
    const {x,y} = world.player;
    const enemies = [addDummy(world,"boss",x+100,y),addDummy(world,"midboss",x-100,y),
      addEnemy(world,"golem",x,y+100,{elite:true,dummy:true})];
    const fire = () => {
      world.ult.charge = world.ult.max;
      tick(world);
    };
    fire();
    fire();
    for (let i = 0; i < Math.ceil(DATA.ultimates.vacuum.duration/DATA.simulation.step); i++) tick(world);
    const cap = DATA.ultimates.gauge.bossDamageCap;
    assert(world.ult.capUsed === cap && enemies.reduce((sum,enemy) => sum+enemy.damage,0) === 2*cap,
      "重複発動のダメージ上限が独立していません");
  });

  check("メタ未購入の初期値は中立", () => {
    const world = gameWith({speedMul:1,magnetAdd:0,hpAdd:0,xpMul:1,armorMul:1,startLevel:0,revive:false,ultRateMul:1});
    const {hp,maxHp,speed,magnet} = world.player;
    assert(hp === DATA.player.hp && maxHp === hp && speed === DATA.player.speed &&
      magnet === DATA.player.magnet && world.phase === "title","初期値に差があります");
  });

  check("XP倍率は端数を保持し、実星屑量を変えない", () => {
    const world = gameWith({xpMul:2});
    gainXp(world,0.75);
    assert(world.xp === 1 && world.xpCarry === 0.5 && world.dustCollected === 0.75,"最初の端数が不正です");
    gainXp(world,0.25);
    assert(world.xp === 2 && world.xpCarry === 0 && world.dustCollected === 1,"端数を次の回収に加算できません");
  });

  check("復活は1回だけ、HP半分・無敵・ノックバック・敵弾解除", () => {
    const world = gameWith({revive:true,armorMul:0.5,hpAdd:20});
    const {player} = world;
    const enemy = addEnemy(world,"golem",player.x+50,player.y);
    setPhase(world,"playing");
    hurtPlayer(world,20);
    assert(player.hp === player.maxHp-10,"防具倍率が適用されません");
    world.time = player.invulnerableUntil;
    world.enemyShots.take();
    hurtPlayer(world,player.maxHp*2);
    assert(world.phase === "playing" && world.reviveUsed && world.reviveAt === world.time &&
      player.hp === player.maxHp/2 && enemy.vx > 0 && world.enemyShots.used === 0 &&
      player.invulnerableUntil === world.time+DATA.meta.nodes.revive.invuln,"復活処理が不正です");
    assert(!hurtPlayer(world,player.maxHp*2),"復活無敵中に被弾しました");
    world.time = player.invulnerableUntil;
    hurtPlayer(world,player.maxHp*2);
    assert(world.phase === "defeat","2回目の致死ダメージで敗北しません");
  });

  check("開始ドラフトは時刻0で2回選ぶ", () => {
    const world = gameWith({startLevel:2});
    assert(world.phase === "upgrade" && world.time === 0 && world.draftPending === 2 &&
      world.choices.length === DATA.growth.choices,"初回のドラフトが不正です");
    tick(world);
    assert(world.time === 0 && world.enemies.used === 0,"ドラフト中にsimが進みました");
    world.enabled.get("senbei").level = DATA.maxLevel;
    chooseUpgrade(world,world.choices.find(id => id !== "senbei"));
    assert(world.phase === "upgrade" && world.draftPending === 1 &&
      world.choices[0] === evolutionChoice("senbei"),"2回目のドラフトに進化候補がありません");
    chooseUpgrade(world,world.choices[0]);
    assert(world.phase === "playing" && world.time === 0 && world.level === 3 && world.draftPending === 0,
      "時刻0でドラフトが終了しません");
  });

  check("エンドレスの複利・下限と300秒継続", () => {
    assert(near(endlessSpawnIntervalAt(400),spawnIntervalAt(300)*0.97**10) &&
      near(endlessHpScaleAt(600),4.05*1.06**30) && endlessSpawnIntervalAt(900) === 0.12,
      "エンドレスの計算式が違います");
    const world = gameWith({}, "endless");
    setPhase(world,"playing");
    world.nextSpawn = Infinity;
    world.ticks = 300/DATA.simulation.step;
    tick(world);
    assert(world.phase === "playing" && world.time > 300 && world.endlessPassed300,"300秒を超えて継続しません");
  });

  check("エンドレス周期ボスの出現・重複抑止・HP倍率", () => {
    const world = gameWith({}, "endless");
    setPhase(world,"playing");
    world.nextSpawn = Infinity;
    world.bossSpawnedAt = world.midbossSpawnedAt = 0;
    const at = seconds => {
      world.ticks = Math.round(seconds/DATA.simulation.step)-1;
      tick(world);
    };
    at(360);
    assert(world.midbossSpawnedAt === 360 && world.midboss.maxHp === 1000,"360秒の中ボスが不正です");
    at(480);
    assert(world.bossSpawnedAt === 480 && world.boss.maxHp === 2400,"480秒のボスが不正です");
    at(600);
    assert(world.midbossSpawnedAt === 360 && world.endless.midbossCycle === 2,"中ボスが重複しました");
    strike(world,world.midboss,world.midboss.hp);
    strike(world,world.boss,world.boss.hp);
    at(720);
    at(840);
    assert(world.bossSpawnedAt === 720 && world.boss.maxHp === 2400*2 &&
      world.midbossSpawnedAt === 840 && near(world.midboss.maxHp,1000*1.8**2),"次周期のHP倍率が違います");
  });
}

function checkV10(check, tick, assert) {
  const {gainXp,hurtPlayer} = Hoshikuzu;
  const near = (a,b) => Math.abs(a-b) < 1e-9;
  const active = pool => pool.items.filter(item => item.active);
  const game = (mode = "normal", mods) => {
    const world = createGame(720,510,() => 0,{}, {mode,mods});
    world.enabled.clear();
    world.nextSpawn = Infinity;
    setPhase(world,"playing");
    return world;
  };
  const pick = (world,id) => {
    setPhase(world,"upgrade");
    world.choices = [id];
    chooseUpgrade(world,id);
  };
  const offer = world => {
    world.xp = xpNeeded(world.level);
    checkLevel(world);
    return world.choices;
  };

  check("v10: パッシブはメタと合成される", () => {
    const world = game("normal",{hpAdd:10,magnetAdd:12,armorMul:0.94});
    pick(world,"might");
    pick(world,"armor");
    pick(world,"magnet");
    const target = addDummy(world,"golem",100,100);
    strike(world,target,10);
    hurtPlayer(world,10);
    assert(near(target.damage,10.8) && near(world.player.hp,110-10*0.94*0.93) &&
      world.player.magnet === 100,"火力・防御・吸引の合成が不一致");
    const hp = world.player.hp;
    pick(world,"hp");
    pick(world,"kiwami-hp");
    assert(world.player.maxHp === 145 && near(world.player.hp,hp+35),"最大HPと回復が不一致");
  });

  check("v10: XPの端数と奥義の極みはメタ倍率と合成", () => {
    const world = game("normal",{xpMul:1.2,ultRateMul:1.12});
    pick(world,"xp");
    pick(world,"kiwami-xp");
    gainXp(world,25,1);
    const xp = 1.2*1.06*1.03;
    assert(world.xp === 1 && near(world.xpCarry,xp-1) && world.dustCollected === 25,
      "通貨がXPに混ざったか、XP倍率または端数が不一致");
    pick(world,"kiwami-ult");
    world.enabled.set("senbei",{level:5,evolved:true,next:Infinity});
    const elite = addEnemy(world,"golem",100,100,eliteOptions);
    strike(world,elite,elite.hp);
    assert(near(world.ult.charge,40*0.7*1.12*1.06),"撃破時の奥義ゲージ加算が不一致");
  });

  check("v10: パッシブは4種まで、所持済みはLv5まで提示", () => {
    const world = game();
    for (const id of weaponIds) world.enabled.set(id,{level:5,evolved:true});
    for (const id of ["might","speed","armor","magnet"]) pick(world,id);
    const choices = offer(world);
    assert(choices.length === 3 && choices.every(id => world.passives.has(id)) &&
      world.upgradeCandidates.every(id => world.passives.has(id)),"未所持の5種目が候補に入りました");
  });

  check("v10: 炎のドリルは進化とLv5が揃った瞬間に一度だけ発動", () => {
    const world = game();
    world.enabled.set("senbei",{level:5,evolved:false});
    for (let i = 0; i < 4; i++) pick(world,"might");
    pick(world,"evolve-senbei");
    fire(world,"senbei",5,true);
    assert(world.shots.used === 3 && !world.synergyEvents.length,"条件達成前に効果が出ました");
    world.shots.clear();
    pick(world,"might");
    fire(world,"senbei",5,true);
    pick(world,"kiwami-might");
    assert(world.shots.used === 4 && world.synergies.has("drillFlame") &&
      world.synergyEvents.join() === "drillFlame","発動時の効果またはイベントが不一致");
  });

  check("v10: プール枯渇時は極み3択、エンドレスLv20から1枠をローテーション", () => {
    const normal = game();
    for (const id of weaponIds) normal.enabled.set(id,{level:5,evolved:true});
    for (const id of ["might","speed","armor","magnet"]) normal.passives.set(id,5);
    const choices = offer(normal);
    assert(new Set(choices).size === 3 && choices.every(id => id.startsWith("kiwami-")),"枯渇時の提示が不一致");
    const endless = game("endless");
    endless.level = 18;
    assert(offer(endless).every(id => !id.startsWith("kiwami-")),"Lv19で極みが出ました");
    const rotation = [];
    for (let i = 0; i < 7; i++) {
      const cards = offer(endless).filter(id => id.startsWith("kiwami-"));
      assert(cards.length === 1,"極みが1枠ではありません");
      rotation.push(cards[0]);
      chooseUpgrade(endless,cards[0]);
    }
    assert(new Set(rotation.slice(0,6)).size === 6 && rotation[6] === rotation[0] &&
      endless.kiwami.get("might") === 2,"極みのローテーションまたは累積が不一致");
  });

  check("v10: エンドレスLv20で通常候補が1種なら極みで3択に補充", () => {
    const world = game("endless");
    world.level = 19;
    for (const id of weaponIds) world.enabled.set(id,{level:5,evolved:true});
    for (const id of ["might","speed","armor","magnet"]) world.passives.set(id,5);
    world.passives.set("might",4);
    world.kiwamiCursor = 5;
    assert(offer(world).join() === "might,kiwami-ult,kiwami-might" && world.kiwamiCursor === 1,
      "通常候補1種の補充または極みのローテーションが不一致");
  });

  check("v10: 共鳴はエンドレスのみ50星屑ごとに増加", () => {
    for (const mode of ["normal","endless"]) {
      const world = game(mode);
      for (const [dust,steps] of [[49,0],[1,1],[49,1],[1,2]]) {
        gainXp(world,dust,0);
        assert(world.resonanceSteps === (mode === "endless" ? steps : 0) && world.xp === 0,
          "共鳴段数または通貨とXPの分離が不一致");
      }
      const target = addDummy(world,"golem",100,100);
      strike(world,target,100);
      assert(near(target.damage,mode === "endless" ? 102 : 100),"共鳴のダメージが不一致");
    }
  });

  check("v10: 噴水の通貨・XP・ボムと満杯時の合算", () => {
    for (const [type,elite,total,count] of [["golem",true,40,24],["midboss",false,150,62],["boss",false,400,224]]) {
      const world = game();
      const enemy = addEnemy(world,type,100,100,{elite});
      strike(world,enemy,enemy.hp);
      const gems = active(world.dust);
      assert(gems.length === count && gems.reduce((sum,gem) => sum+gem.value,0) === total &&
        gems.every(gem => gem.xpValue === 1) && world.fxEvents.length === 1 &&
        world.fxEvents[0].type === "fountain" && world.fxEvents[0].total === total &&
        world.bombs.used === Number(type === "boss"),"噴水の内訳またはボムが不一致");
    }
    const full = game();
    while (full.bombs.used < DATA.items.bomb.capacity) addBomb(full,0,0);
    while (full.dust.used < DATA.limits.dust) dropDust(full,{type:"slime",x:0,y:0});
    const boss = addEnemy(full,"boss",100,100);
    strike(full,boss,boss.hp);
    const gems = active(full.dust);
    assert(full.heals.used === 1 && gems.length === 500 && full.xp === 0 &&
      gems.reduce((sum,gem) => sum+gem.value,0) === 900 &&
      gems.reduce((sum,gem) => sum+gem.xpValue,0) === 724,"満杯時の回復・星屑合算が不一致");
  });

  check("v10: 大吸引・音色の目利き・鉄壁の衛星の発動効果", () => {
    const vacuum = game();
    const {x,y} = vacuum.player;
    vacuum.enabled.set("vacuum",{level:5,evolved:false});
    for (let i = 0; i < 5; i++) pick(vacuum,"magnet");
    pick(vacuum,"evolve-vacuum");
    dropDust(vacuum,{type:"slime",x:x+200,y});
    dropDust(vacuum,{type:"slime",x:x+50,y});
    const inRange = addDummy(vacuum,"slime",x+175,y);
    fire(vacuum,"vacuum",5,true);
    assert(inRange.damage === 26 && active(vacuum.dust)[0].x === x+80 &&
      active(vacuum.dust)[1].x === x,"大吸引の範囲または引き寄せ距離が不一致");

    const notes = game();
    notes.enabled.set("marimba",{level:5,evolved:false});
    for (let i = 0; i < 5; i++) pick(notes,"xp");
    pick(notes,"evolve-marimba");
    notes.player.magnet = 0;
    addEnemy(notes,"slime",x+55,y);
    for (let i = 0; i < 12; i++) tick(notes);
    assert(notes.kills === 1 && active(notes.dust).filter(gem => gem.value === 1).length === 2,
      "音符による追加の星屑がありません");

    const shield = game();
    shield.enabled.set("okaki",{level:5,evolved:false});
    for (let i = 0; i < 5; i++) pick(shield,"armor");
    pick(shield,"evolve-okaki");
    fire(shield,"okaki",5,true);
    assert(shield.okaki.satellites[0].size === 40 && !hurtPlayer(shield,10) &&
      shield.guardFlashAt === 0 && shield.guardReadyAt === 6 && shield.player.hp === 100,
      "衛星サイズまたは最初の接触無効化が不一致");
    assert(hurtPlayer(shield,10) && near(shield.player.hp,100-10*0.93**5),"再使用待ち中に無効化されました");
    shield.time = 6;
    assert(!hurtPlayer(shield,10) && shield.guardFlashAt === 6,"6秒後に再使用できません");
  });

  check("v10: 大吸引のパルスは表示域外の星屑を動かさない", () => {
    const {width,height,viewWidth,viewHeight} = DATA.WORLD;
    const world = createWorld(width,height,() => 0);
    const {x,y} = world.player;
    const edgeX = x+viewWidth/2+64, edgeY = y-viewHeight/2-64;
    world.synergies.add("bigSuction");
    dropDust(world,{type:"slime",x:edgeX,y});
    dropDust(world,{type:"slime",x:edgeX+1,y});
    dropDust(world,{type:"slime",x,y:edgeY-1});
    fire(world,"vacuum",5,true);
    const [edge,outsideX,outsideY] = active(world.dust);
    assert(edge.x === edgeX-120 && outsideX.x === edgeX+1 && outsideX.y === y &&
      outsideY.x === x && outsideY.y === edgeY-1,"大吸引の表示域またはマージンが不一致");
  });

  check("v10: 音速あられは加速し、撃破から子弾を一度だけ生成", () => {
    const world = game();
    const {x,y} = world.player;
    world.enabled.set("arare",{level:5,evolved:false});
    for (let i = 0; i < 5; i++) pick(world,"speed");
    pick(world,"evolve-arare");
    world.enabled.get("arare").next = Infinity;
    const first = addEnemy(world,"slime",x+55,y);
    const second = addEnemy(world,"golem",x+150,y);
    second.hp = 1;
    addDummy(world,"golem",x+250,y);
    fire(world,"arare",5,true);
    const [missile,...otherShots] = active(world.shots);
    for (const shot of otherShots) world.shots.release(shot);
    tick(world);
    assert(near(missile.x-x,420*1.35/60),"シナジーの弾速が不一致");
    for (let i = 0; i < 5; i++) tick(world);
    const [child] = active(world.shots);
    assert(!first.active && world.shots.used === 1 && child.missileChild && child.target === second &&
      child.damage === 17,"撃破後の子弾が不一致");
    for (let i = 0; i < 20; i++) tick(world);
    assert(!second.active && world.shots.used === 0,"子弾から再分裂しました");
  });

  check("v10: 爆風で敵スロットが再利用されても音速あられの子弾は撃破位置から発射", () => {
    const world = game();
    const {x,y} = world.player;
    world.synergies.add("sonicArare");
    const first = addEnemy(world,"slime",x+24,y);
    const order = first.order;
    const second = addEnemy(world,"split",x+50,y);
    second.hp = 1;
    // Reserve an earlier shot slot so the child stays at its origin on this tick.
    const reserved = world.shots.take();
    fire(world,"arare",5,true);
    const [,missile,...otherShots] = active(world.shots);
    for (const shot of [reserved,...otherShots]) world.shots.release(shot);
    let origin;
    world.commands.push(() => { origin = {x:first.x,y:first.y}; });
    tick(world);
    const [child] = active(world.shots);
    assert(first.active && first.order !== order && first.type === "mini" && !second.active,
      "爆風による撃破で最初の敵スロットが再利用されませんでした");
    assert(!missile.active && world.shots.used === 1 && child.missileChild &&
      child.x === origin.x && child.y === origin.y && child.target === first && child.targetOrder === first.order,
      "子弾の発射位置または再利用されたスロットの追尾が不一致");
  });

  check("v10: ダメージ倍率の適用後に奥義のボス級上限を判定", () => {
    const world = game();
    const {x,y} = world.player;
    world.enabled.set("vacuum",{level:5,evolved:true,next:Infinity});
    for (let i = 0; i < 5; i++) pick(world,"might");
    pick(world,"kiwami-might");
    const enemy = addDummy(world,"boss",x+100,y);
    world.ult.charge = world.ult.max;
    for (let i = 0; i < 43; i++) tick(world);
    assert(enemy.damage === 700 && world.ult.capUsed === 700,"倍率適用後のボス級上限が不一致");
  });

  check("v10: あられは追尾を再取得し、進化で爆風、奥義で24発", () => {
    const world = game();
    const {x,y} = world.player;
    const first = addEnemy(world,"slime",x+50,y);
    const second = addDummy(world,"golem",x+95,y);
    pick(world,"arare");
    tick(world);
    assert(world.shots.used === 2 && active(world.shots).every(shot => shot.homing && shot.target === first),
      "初弾のロックが不一致");
    strike(world,first,first.hp);
    tick(world);
    assert(active(world.shots).every(shot => shot.target === second),"死亡後に再ロックしません");
    for (let i = 0; i < 18; i++) tick(world);
    assert(second.damage === 28,"通常弾が命中しません");
    for (let i = 0; i < 4; i++) pick(world,"arare");
    pick(world,"evolve-arare");
    const splash = addDummy(world,"golem",second.x,second.y+42);
    tick(world);
    assert(world.shots.used === 7,"進化弾数が不一致");
    for (let i = 0; i < 18; i++) tick(world);
    assert(splash.damage > 0,"進化の爆風が命中しません");
    world.ult.charge = world.ult.max;
    tick(world);
    const cast = world.ult.active;
    for (let i = 0; i < 72; i++) tick(world);
    assert(world.ult.lastFired.weapon === "arare" && cast.missilesFired === 24,"あられ奥義の発動数が不一致");
  });

  check("v10: おかきは命中と敵弾ブロック、進化と奥義で防衛", () => {
    const world = game();
    const {x,y} = world.player;
    pick(world,"okaki");
    const target = addDummy(world,"golem",x+78,y);
    tick(world);
    assert(target.damage === 10 && world.okaki.satellites.length === 2,"通常衛星が命中しません");
    const shot = (sx,sy) => Object.assign(world.enemyShots.take(),{x:sx,y:sy,vx:0,vy:0,radius:8,life:10});
    const blocked = shot(x+78,y);
    tick(world);
    assert(!blocked.active && target.damage === 10,"ブロックまたは再ヒット間隔が不一致");
    for (let i = 0; i < 4; i++) pick(world,"okaki");
    pick(world,"evolve-okaki");
    const remote = addDummy(world,"golem",x+220,y);
    const farShot = shot(10,10);
    world.ult.charge = world.ult.max;
    tick(world);
    assert(world.okaki.satellites.length === 5 && !farShot.active && world.ult.lastFired.weapon === "okaki",
      "進化または奥義発動時の敵弾消去が不一致");
    for (let i = 0; i < 150; i++) tick(world);
    assert(remote.damage >= 40 && world.ult.active === null,"拡大リングの命中または終了が不一致");
  });
}

function checkV11(check,assert) {
  const H = Hoshikuzu;
  const {width,height} = DATA.WORLD;
  const fixture = (options = {}) => {
    const world = createGame(width,height,H.selftestRandom(),{},options);
    setPhase(world,"playing");
    world.nextSpawn = Infinity;
    world.enabled.clear();
    return world;
  };
  const tick = (world,count = 1,move = {x:0,y:0}) => {
    for (let i = 0; i < count; i++) simulate(world,DATA.simulation.step,move,world.enabled);
  };
  const obstacle = (world,id) => world.field.obstacles.find(item => item.id === id);
  const clear = clearsObstacle;
  const near = (a,b) => Math.abs(a-b) < 1e-8;

  check("v11: 固体と木箱はプレイヤー・地上敵をブロックする", () => {
    for (const id of ["kiln1","table1","sack1","crateW1"]) {
      const world = fixture();
      const item = obstacle(world,id);
      const radius = DATA.simulation.playerRadius;
      Object.assign(world.player,{x:item.x-item.w/2-radius-4,y:item.y});
      for (const type of ["slime","boss","midboss","golem",...v12EnemyTypes]) {
        const enemy = addEnemy(world,type,item.x,item.y,type === "golem" ? eliteOptions : undefined);
        assert(clear(enemy,enemy.radius,item),`${type} のスポーンが ${id} に重なった`);
      }
      const crow = addEnemy(world,"crow",item.x,item.y);
      assert(crow.x === item.x && crow.y === item.y,"カラスがスポーン時に押し出された");
      world.enemies.release(crow);
      world.player.invulnerableUntil = Infinity;
      for (let i = 0; i < 36; i++) {
        tick(world,1,{x:1,y:0});
        assert(clear(world.player,radius,item),`プレイヤーが ${id} に侵入した`);
        for (const enemy of world.enemies.items) {
          if (enemy.active) assert(clear(enemy,enemy.radius,item),`${enemy.type} が ${id} に侵入した`);
        }
      }
      assert(world.player.x < item.x,"障害物を通過しました");
    }
  });

  check("v11: 窯の予告・噴火範囲・HP曲線・装甲", () => {
    const world = fixture({mods:{armorMul:0.8,mightMul:2}});
    const kiln = obstacle(world,"kiln1");
    const inside = addDummy(world,"boss",kiln.x+159,kiln.y);
    const outside = addDummy(world,"boss",kiln.x+161,kiln.y);
    for (const enemy of [inside,outside]) enemy.nextSummon = enemy.nextDash = Infinity;
    world.passives.set("armor",2);
    Object.assign(world.player,{x:kiln.x,y:kiln.y-159});
    tick(world,38*60);
    assert(world.field.kilns.kiln1.phase === "telegraph" && !inside.damage,"予告前に噴火しました");
    tick(world,119);
    assert(!inside.damage && world.player.hp === 100,"予告中にダメージが発生しました");
    tick(world);
    assert(world.field.kilns.kiln1.phase === "erupt","40秒で噴火しません");
    assert(near(inside.damage,DATA.field.kilnGimmick.enemyBaseDamage*hpScaleAt(40)) && inside.vx === 260 && outside.damage === 0,
      "噴火の半径・ダメージ・ノックバックが不一致");
    assert(near(world.player.hp,100-25*0.8*0.93**2) && world.player.invulnerableUntil > 40,"被弾経路が不一致");
    tick(world);
    assert(world.field.kilns.kiln1.phase === "idle","窯が待機に戻りません");
  });

  check("v11: 噴出口は1回に値1のジェムを設定数生成する", () => {
    const world = fixture();
    const vent = DATA.field.vents[0];
    const {period,gemCount} = DATA.field.ventGimmick;
    tick(world,period*60);
    assert(world.field.vents.vent1.phase === "erupt" && world.dust.used === 0,"噴出開始時刻が不一致");
    tick(world,36);
    assert(world.dust.used === Math.floor(gemCount/2),"噴出の中間点でジェム数が不一致");
    tick(world,36);
    assert(world.field.vents.vent1.phase === "idle" && world.field.vents.vent1.spawned === gemCount &&
      world.dust.used === gemCount,"噴出1回のジェム数が不一致");
    for (const gem of world.dust.items) {
      if (gem.active) assert(gem.value === 1 && gem.xpValue === 1 &&
        Math.hypot(gem.x-vent.x,gem.y-vent.y) <= 100,"ジェムの位置または値が不一致");
    }
  });

  check("v11: 木箱は破壊までブロックし、値1のジェムを3個落とす", () => {
    const world = fixture();
    const item = obstacle(world,"crateE1");
    Object.assign(world.player,{x:item.x-70,y:item.y,angle:0});
    fire(world,"laser",1);
    assert(item.alive && item.hp === 8,"レーザーの木箱ダメージが不一致");
    tick(world,25,{x:1,y:0});
    assert(clear(world.player,DATA.simulation.playerRadius,item) && world.player.x < item.x,"生存中の木箱を通過");
    fire(world,"laser",1);
    assert(!item.alive && item.hp === 0 && world.dust.used === 3 &&
      world.dust.items.filter(gem => gem.active).every(gem => gem.value === 1),"破壊ドロップが不一致");
    tick(world,24,{x:1,y:0});
    assert(world.player.x > item.x,"破壊済みの木箱でブロックされた");
  });

  check("v11: カードと詳細表示が実効値・実ダメージと一致する", () => {
    const world = fixture({mode:"endless",mods:{mightMul:1.1,speedMul:1.12,armorMul:0.8,magnetAdd:25,
      hpAdd:12,xpMul:1.15,ultRateMul:1.12}});
    for (const id of ["might","speed","armor","magnet","hp","xp","kiwami-might","kiwami-ult","laser"]) {
      for (let i = 0; i < (id === "laser" ? 1 : 2); i++) {
        world.choices = [id];
        setPhase(world,"upgrade");
        chooseUpgrade(world,id);
      }
    }
    world.resonanceSteps = 3;
    const might = 1.1*1.16*1.03**2*1.03;
    const stats = H.effectiveStats(world);
    const expected = {mightPct:might*100,speedPx:165*1.12*1.08,speedPct:1.12*1.08*100,
      damageTakenPct:0.8*0.93**2*100,magnetPx:131,maxHp:152,xpPct:1.15*1.12*100,
      ultRatePct:1.12*1.06**2*100,resonancePct:3};
    assert(Object.entries(expected).every(([id,value]) => near(stats[id],value)),"実効ステータスの合成が不一致");
    assert(near(stats.speedPx,world.player.speed) && stats.magnetPx === world.player.magnet &&
      stats.maxHp === world.player.maxHp,"プレイヤーのステータスと不一致");
    const offer = H.describeOffer(world,"magnet");
    assert(offer.rows[0].now === "131 px" && offer.rows[0].next === "149 px（+18 px）" &&
      world.player.magnet === 131,"パッシブの差分表示またはプレビューの副作用");
    const weapon = H.describeWeapon(world,"laser");
    const target = addDummy(world,"golem",world.player.x+120,world.player.y);
    fire(world,"laser",1);
    assert(near(weapon.damage,22*might) && near(weapon.damage,target.lastDamage) &&
      near(weapon.dps,22*might/2.2) && near(stats.weapons[0].damage,weapon.damage),"武器の表示と実ダメージが不一致");
    const upgrade = H.describeOffer(world,"laser");
    assert(Number(upgrade.rows[0].next) === Number((28*might).toFixed(2)),"強化後ダメージ表示が不一致");
    world.enabled.set("senbei",{level:5,evolved:true});
    world.passives.set("might",4);
    assert(H.describeOffer(world,"might").note.includes("シナジー発動: 炎のドリル"),"シナジー予告がありません");
  });
}

function checkWeaponLevels() {
  const expectedDamage = {
    senbei:[12,15,19,23,29], vacuum:[10,13,16,20,24], marimba:[7,9,11,14,17],
    orb:[9,11,14,18,22], laser:[22,28,34,43,54], sugar:[4,5,6,8,10],
    arare:[14,18,22,27,34], okaki:[10,13,16,20,24]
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
