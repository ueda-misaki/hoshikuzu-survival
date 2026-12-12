"use strict";

{
const save = window.HoshikuzuSave;
const H = Hoshikuzu, {DATA, weaponIds, label, button} = H;
const passiveIds = Object.keys(DATA.passives).filter(id => DATA.passives[id].max);
const kiwamiIds = Object.keys(DATA.kiwami);

class DemoPanel {
  constructor(scene) {
    this.scene = scene;
    this.gameplay = scene.gameplay;
    this.enemyIndex = 0;
    this.enemyIds = ["slime","golem","rice","crow","boss"];
    this.expanded = true;
    this.logOpen = false;
    this.selected = "weapons";
    this.lastLogCount = -1;
    this.passiveIndex = this.kiwamiIndex = 0;
    this.passiveLevel = 1;
    this.root = scene.add.container(0,0).setDepth(24);
    this.tabs = scene.add.container(0,0);
    this.content = scene.add.container(0,0);
    this.log = scene.add.container(0,0).setVisible(false);
    this.root.add([this.tabs,this.content,this.log]);
    this.root.add(label(scene,30,155,"星煎餅工房の武器調整室",21,"#6e5037",true));
    this.stats = label(scene,37,1208,"",19,"#fff6e6").setBackgroundColor("#4d372a").setPadding(7);
    this.root.add(this.stats);
    button(scene,this.tabs,"demo-toggle",91,1166,140,56,"操作を隠す",() => {
      this.expanded = !this.expanded;
      if (!this.expanded && this.gameplay.renderWorld.overview) {
        this.gameplay.renderWorld.toggleOverview(this.world,false);
        this.open(this.selected);
      }
      this.content.setVisible(this.expanded);
      for (const [id,info] of scene.buttons) {
        if (id.startsWith("tab-")) this.show(info,this.expanded);
      }
      scene.buttons.get("demo-toggle").name.setText(this.expanded ? "操作を隠す" : "操作を表示");
    },{size:18});
    for (const [i,id,title] of [[0,"weapons","武器"],[1,"events","イベント"],[2,"effects","演出"],[3,"v9","奥義"],[4,"build","ビルド"],[5,"field","地形"],[6,"show","時間帯"]]) {
      button(scene,this.tabs,`tab-${id}`,189+i*62,1166,60,56,title,() => this.open(id),{size:17});
    }
    button(scene,this.tabs,"demo-log",669,1166,94,56,"デバッグログ",() => {
      this.logOpen = !this.logOpen;
      this.log.setVisible(this.logOpen);
      this.open(this.selected);
      if (this.scene.report) this.scene.report.setVisible(false);
    },{size:15});
    this.log.add(scene.add.rectangle(360,728,680,822,0x403028,0.98).setStrokeStyle(2,0xd9a441));
    this.logText = label(scene,32,330,"",17,"#fff6e6").setLineSpacing(6);
    this.log.add(this.logText);
    if (scene.gameplay.selftest) button(scene,this.tabs,"demo-test",106,320,156,49,"自己検証",() => {
      scene.report.setVisible(!scene.report.visible);
    },{size:19});
    this.open("weapons");
  }

  get world() { return this.gameplay.world; }

  show(info,visible) {
    info.enabled = visible;
    info.group.setVisible(visible);
    if (visible) info.background.setInteractive({useHandCursor:true});
    else info.background.disableInteractive();
  }

  addAt(x,y) {
    const type = this.enemyIds[this.enemyIndex];
    this.world.commands.push(() => H.addDummy(this.world,type,x,y));
  }

  open(tab) {
    const scene = this.scene, group = this.content;
    this.selected = tab;
    if ((tab !== "field" || this.logOpen) && this.gameplay.renderWorld.overview) {
      this.gameplay.renderWorld.toggleOverview(this.world,false);
    }
    group.removeAll(true);
    for (const [id,info] of scene.buttons) if (!info.group.scene) scene.buttons.delete(id);
    this.content.setVisible(this.expanded && !this.logOpen);
    if (this.logOpen) return;
    const eventPanel = tab === "events";
    group.add(scene.add.rectangle(360,eventPanel ? 850 : 910,685,eventPanel ? 610 : 490,0xfff6e6,0.98)
      .setStrokeStyle(2,0x987452));
    this.feedback = label(scene,32,1064,"",20).setWordWrapWidth(655);
    group.add(this.feedback);
    const add = (id,x,y,w,words,action,options = {}) =>
      button(scene,group,id,x,y,w,49,words,action,{size:19,...options});
    if (tab === "weapons") {
      this.levels ??= new Map(weaponIds.map(id => [id,1]));
      weaponIds.forEach((id,i) => {
        const y = 703+i*50, weapon = DATA.weapons[id], evolution = DATA.evolutions[id];
        group.add(label(scene,34,y,weapon.name,21,"#3a2f2a",true).setOrigin(0,0.5));
        const level = add(`demo-lv-${id}`,347,y,108,`Lv ${this.levels.get(id)}`,() => {
          const next = this.levels.get(id)%DATA.maxLevel+1;
          this.levels.set(id,next);
          level.name.setText(`Lv ${next}`);
        });
        add(`weapon-${id}`,456,y,95,"発動",() => this.fire(id,this.levels.get(id),false));
        add(`evolve-b-${id}`,641,y,82,"進化B",() => this.fire(id,DATA.maxLevel,true,"B"),{color:0x9bded9,size:17});
        add(`evolve-${id}`,551,y,82,"進化A",() => this.fire(id,DATA.maxLevel,true),
          {color:Number.parseInt(evolution.color.slice(1),16),textColor:"#fff6e6"});
      });
      add("stop",567,1111,220,"全武器を停止",() => {
        const world = this.world;
        world.commands.push(() => { world.enabled.clear(); world.shots.clear(); world.secondWaves.clear(); });
        this.feedback.setText("全武器を停止しました、先輩！");
      });
      this.feedback.setY(1090).setWordWrapWidth(405);
      this.feedback.setText("武器と Lv を選んで試してみましょう！");
    } else if (tab === "events") {
      const events = [
        ["boss","ボス召喚",world => {
          if (!world.boss) { world.bossSpawnedAt = null; world.bossDefeated = false; }
          return H.spawnBoss(world);
        }],
        ["rush","米粒ラッシュ発火",world => {
          if (world.time >= world.rushEnd) world.rushStartedAt = null;
          return H.startRush(world);
        }],
        ["elite","エリート出現",world => {
          if (!world.enemies.items.some(enemy => enemy.active && enemy.elite)) world.eliteSpawnedAt = null;
          return H.spawnElite(world);
        }],
        ["crow","カラス出現",world => H.spawnEnemy(world,"crow")],
        ["heal","おにぎり出現",world => {
          const {player} = world, {demoMissingHp,demoOffset} = DATA.events.heal;
          const direction = player.x < world.width/2 ? 1 : -1;
          const item = H.addHeal(world,player.x+direction*demoOffset,player.y);
          if (item) player.hp = player.maxHp-demoMissingHp;
          return item;
        }],
        ["midboss","中ボス召喚",world => {
          if (!world.midboss) { world.midbossSpawnedAt = null; world.midbossDefeated = false; }
          return H.spawnMidboss(world);
        }],
        ["lines","ラッシュライン",world => {
          if (!world.linesWavesLeft) { world.linesStartedAt = null; world.linesSide = null; }
          return H.startLines(world);
        }],
        ["ring","包囲リング",world => {
          world.ringStartedAt = null;
          return H.startRing(world);
        }],
        ["bomb","ボム設置",world => {
          const {player} = world;
          const direction = player.x < world.width/2 ? 1 : -1;
          return H.addBomb(world,player.x+direction*DATA.items.bomb.dropOffset,player.y);
        }]
      ];
      events.forEach(([id,words,action],i) => add(`demo-${id}`,180+i%2*340,702+Math.floor(i/2)*55,288,words,() => {
        const world = this.world;
        this.gameplay.sound?.start(false);
        world.commands.push(() => {
          const message = action(world) ? words+"！" : "出現中、または上限です。";
          if (this.selected === "events" && !this.logOpen) this.feedback.setText(message);
        });
      }));
      const enemy = add("enemy-type",178,980,275,DATA.enemies[this.enemyIds[this.enemyIndex]].name,() => {
        this.enemyIndex = (this.enemyIndex+1)%this.enemyIds.length;
        enemy.name.setText(DATA.enemies[this.enemyIds[this.enemyIndex]].name);
      });
      add("dummy-add",392,980,118,"追加",() => {
        const {player} = this.world;
        this.addAt(player.x+64,player.y);
      });
      const moving = add("moving",530,980,134,this.world.moving ? "移動中" : "静止中",() => {
        this.world.moving = !this.world.moving;
        moving.name.setText(this.world.moving ? "移動中" : "静止中");
      });
      add("clear",177,1035,275,"全削除",() => {
        const world = this.world;
        world.commands.push(() => {
          world.enemies.clear();
          world.crowWarnings.clear();
          world.boss = world.midboss = null;
          world.enemyShots.clear();
          world.bombs.clear();
          world.linesWavesLeft = 0;
          world.rushEnd = 0;
        });
      });
      const newEnemies = [
        ["charger","堅焼きダッシュ"],["spitter","醤油だれ壺"],
        ["splitgolem","三つ割りゴーレム"],["minigolem","小ゴーレム"]
      ];
      newEnemies.forEach(([id,caption],i) => add(`demo-${id}`,111+i*166,1090,158,caption,() => {
        if (!DATA.enemies[id]) {
          this.feedback.setText(`${caption}は統合待ちです。`);
          return;
        }
        const world = this.world;
        this.gameplay.sound?.start(false);
        world.commands.push(() => {
          const {player} = world;
          const offset = id === "spitter" ? 260 : 180;
          const x = player.x+(player.x < world.width/2 ? offset : -offset);
          const spawned = H.addEnemy(world,id,x,player.y);
          this.eventFeedback(spawned ? `${caption}が出現しました。` : "敵の出現上限です。");
        });
      },{size:16}));
      this.addFeelControls(add);
      this.feedback.setY(1120).setFontSize(17);
      this.feedback.setText("フィールドをクリック／タップするとダミーを置けます。");
    } else if (tab === "show") {
      const world = this.world;
      DATA.campaign.phases.forEach((name,i) => add("demo-phase-"+i,105+170*i,1041,157,name,() => {
        world.time = DATA.campaign.at[i];
        world.ticks = Math.round(world.time/DATA.simulation.step);
        world.chapter = i;
        if (i === 1) H.stageEvent(world);
        this.feedback.setText(name);
      }));
      const stage = add("demo-stage",520,984,288,DATA.campaign.stages[world.stage],() => {
        world.stage = (world.stage+1)%3;
        world.heat = null;
        stage.name.setText(DATA.campaign.stages[world.stage]);
      });
      add("demo-gimmick",104,1098,157,"地形発動",() => {
        if (world.stage === 2) {
          for (let i=0;i<10;i++) H.dropDust(world,{x:world.player.x-260+i*24,y:world.player.y+125},1);
        } else H.stageEvent(world);
      });
      add("demo-dash",274,1098,157,"ダッシュ",() => {world.dash.queued = true;});
      add("demo-second",444,1098,157,"第二窯番",() => H.spawnSecond(world));
      add("demo-rage",614,1098,157,"王・半減",() => {
        const king = world.boss || H.spawnBoss(world);
        if (king) king.hp = king.maxHp/2;
      });
      this.feedback.setY(635);
      const palettes = [
        ["morning","朝"],["golden","金色"],["amber","琥珀"],["dusk","宵"],["night","夜工房"],[null,"自動に戻す"]
      ];
      for (const [i,[phase,caption]] of palettes.entries()) {
        add(`demo-palette-${phase ?? "auto"}`,130+i%3*230,714+Math.floor(i/3)*62,208,caption,() => {
          (this.gameplay.presentationOverride ??= {}).palette = phase;
          this.feedback.setText(caption);
        });
      }
      add("demo-clear-beat",180,860,288,"クリア演出",() => scene.playRunBeat("clear"));
      add("demo-gameover-beat",520,860,288,"ゲームオーバー演出",() => scene.playRunBeat("defeat"));
      const view = this.gameplay.renderWorld;
      if (view?.lighting?.webgl) {
        add("demo-light",180,922,288,"照明を切り替え",() => {
          view.lighting.previewDisabled = !view.lighting.previewDisabled;
          this.feedback.setText(view.lighting.previewDisabled ? "従来の色調" : "工房の照明");
        });
        add("demo-ground",520,922,288,"床を切り替え",() => {
          const show = !view.ground.visible;
          view.ground.setVisible(show);
          view.bg.setVisible(!show);
          view.legacyFloor.setVisible(!show);
          this.feedback.setText(show ? "工房の床" : "従来の床");
        });
      }
      if (view?.particles) add("demo-light-particles",180,984,288,"発光粒子を試す",() => {
        const {x,y} = this.world.player;
        view.emitParticles(view.particles,DATA.graphics.motion.ultimate,x,y);
        view.previewLightCue();
        this.feedback.setText(view.camera.hasPostPipeline ? "発光粒子とカメラの光" : "発光粒子");
      });
    } else if (tab === "v9") {
      this.openV9(add);
    } else if (tab === "field") {
      this.openField(add,group);
    } else if (tab === "build") {
      this.openBuild(add);
    } else {
      const toggles = [
        ["damage-numbers","ダメージ数字","showNumbers"],
        ["hit-stop","ヒットストップ","hitStopEnabled"],
        ["show-combo","コンボ表示","showCombo"],
        ["slow-motion","スローモーション","slowEnabled"],
        ["effects","エフェクト","reduced"]
      ];
      toggles.forEach(([id,words,key],i) => {
        const world = this.world;
        const state = key in world.visual ? world.visual : world;
        const caption = () => `${words} ${key === "reduced" ? (state[key] ? "控えめ" : "通常") : (state[key] ? "ON" : "OFF")}`;
        const control = add(id,180+i%2*340,721+Math.floor(i/2)*63,288,caption(),() => {
          const on = state[key] = !state[key];
          if (!on && key === "slowEnabled") world.visual.slowRemaining = 0;
          if (on && key === "reduced") {
            world.visual.trails.clear();
            this.gameplay.renderWorld.particles.killAll();
            for (const shot of world.shots.items) shot.ghostCount = 0;
          }
          if (!on && key === "showNumbers") world.numbers.clear();
          if (!on && key === "hitStopEnabled") world.hitStop = 0;
          control.name.setText(caption());
        });
      });
      const animation = add("demo-anim",520,847,288,`アニメーション ${H.presentationFlags.anim ? "ON" : "OFF"}`,() => {
        const on = H.presentationFlags.anim = !H.presentationFlags.anim;
        animation.name.setText(`アニメーション ${on ? "ON" : "OFF"}`);
      });
      const sound = this.gameplay.sound;
      const layers = sound?.layerState?.();
      for (const [i,name] of ["percussion","bass","melody","sparkle"].entries()) {
        const available = typeof layers?.[name] === "boolean" && typeof sound?.setLayer === "function";
        const caption = on => `${name} ${on ? "ON" : "OFF"}`;
        const control = add(`demo-layer-${name}`,180+i%2*340,910+Math.floor(i/2)*63,288,
          available ? caption(layers[name]) : `${name} —`,() => {
            const on = !sound.layerState()[name];
            sound.setLayer(name,on);
            control.name.setText(caption(sound.layerState()[name]));
          });
        if (!available) {
          control.enabled = false;
          control.background.disableInteractive();
          control.group.setAlpha(0.5);
        }
      }
      const musicCaption = () => this.musicPlaying ? "音楽を停止" : "音楽を再生";
      const music = add("demo-music",180,1036,288,musicCaption(),() => {
        if (this.musicPlaying) sound.stopMusic();
        else sound.start(true);
        this.musicPlaying = !this.musicPlaying;
        music.name.setText(musicCaption());
      });
      for (const [i,phase,caption] of [
        [0,"normal","音楽:通常"],[1,"tension","音楽:後半"],[2,"boss","音楽:ボス"],[3,null,"音楽:自動"]
      ]) {
        const phaseButton = add(`demo-music-${phase ?? "auto"}`,105+i*170,1116,154,caption,() => {
          sound.setPhase(phase);
          if (!this.musicPlaying) {
            sound.start(true);
            this.musicPlaying = true;
            music.name.setText(musicCaption());
          }
        });
        if (!sound) {
          phaseButton.enabled = false;
          phaseButton.background.disableInteractive();
          phaseButton.group.setAlpha(0.5);
        }
      }
      if (!sound) {
        music.enabled = false;
        music.background.disableInteractive();
        music.group.setAlpha(0.5);
      }
    }
  }

  openField(add,group) {
    for (const [id,words] of [
      ["kilns","窯を噴火させる"],
      ["vents","噴出口を噴出させる"]
    ]) {
      add(`demo-${id}`,id === "kilns" ? 180 : 520,703,288,words,() => {
        const world = this.world, states = world.field?.[id];
        if (!states) {
          this.feedback.setText("フィールドのシミュレーションを読み込んでいません");
          return;
        }
        this.gameplay.sound?.start(false);
        world.commands.push(() => H.triggerFieldTelegraphs(world,id));
        this.feedback.setText(words+"！");
      });
    }
    const view = this.gameplay.renderWorld;
    const overview = add("demo-overview",360,1110,288,view.overview ? "通常表示に戻す" : "レイアウト全景",() => {
      view.toggleOverview(this.world);
      this.open("field");
    });
    if (view.overview) {
      for (const child of [...group.list]) if (child !== overview.group) child.destroy();
      for (const [id,info] of this.scene.buttons) if (!info.group.scene) this.scene.buttons.delete(id);
    }
  }

  openBuild(add) {
    const passiveId = () => passiveIds[this.passiveIndex];
    const kiwamiId = () => kiwamiIds[this.kiwamiIndex];
    const passive = add("demo-passive-select",171,705,276,DATA.passives[passiveId()].name,() => {
      this.passiveIndex = (this.passiveIndex+1)%passiveIds.length;
      passive.name.setText(DATA.passives[passiveId()].name);
    });
    const level = add("demo-passive-level",389,705,134,`Lv ${this.passiveLevel}`,() => {
      this.passiveLevel = this.passiveLevel%DATA.passives[passiveId()].max+1;
      level.name.setText(`Lv ${this.passiveLevel}`);
    });
    add("demo-passive-grant",570,705,204,"指定 Lv まで付与",() => {
      const world = this.world, id = passiveId(), targetLevel = this.passiveLevel;
      this.gameplay.sound?.start(false);
      world.commands.push(() => {
        const current = world.passives.get(id) ?? 0;
        if (!current && world.passives.size >= DATA.passives.slots) {
          this.feedback.setText("パッシブ枠が満杯です");
          return;
        }
        for (let n = current; n < targetLevel; n++) this.grant(world,id);
        this.feedback.setText(`${DATA.passives[id].name} Lv ${world.passives.get(id)}`);
      });
    });
    const kiwami = add("demo-kiwami-select",171,758,276,DATA.kiwami[kiwamiId()].name,() => {
      this.kiwamiIndex = (this.kiwamiIndex+1)%kiwamiIds.length;
      kiwami.name.setText(DATA.kiwami[kiwamiId()].name);
    });
    add("demo-kiwami-grant",389,758,134,"極み付与",() => {
      const id = kiwamiId(), world = this.world;
      world.commands.push(() => {
        this.grant(world,`kiwami-${id}`);
        this.feedback.setText(`${DATA.kiwami[id].name} ×${world.kiwami.get(id)}`);
      });
    });
    add("demo-v10-endless",570,758,204,"エンドレス開始",() => this.gameplay.begin("endless",true));
    add("demo-resonance",171,811,276,"共鳴 +1段（エンドレス）",() => {
      const world = this.world;
      if (world.mode !== "endless") {
        this.feedback.setText("エンドレスを開始してください");
        return;
      }
      world.commands.push(() => H.gainXp(world,DATA.endlessGrowth.dustPerStep,0));
    });
    this.resonance = label(this.scene,327,799,"",19);
    this.synergyStatus = label(this.scene,32,904,"",19).setLineSpacing(4);
    this.content.add([this.resonance,this.synergyStatus]);
    Object.entries(DATA.fountains).forEach(([id,{total}],i) => {
      const title = ["エリート","中ボス","ボス"][i];
      add(`demo-fountain-${id}`,137+223*i,865,208,`${title}噴水 +${total}`,() => {
        const world = this.world;
        world.commands.push(() => {
          const {x,y} = world.player;
          world.fxEvents.push({type:"fountain",x,y,total});
        });
      },{size:17});
    });
    add("demo-build-early",180,1060,288,"序盤（武器1〜2）",() => this.applyBuildPreset(false));
    add("demo-build-full",520,1060,288,"フルビルド（全武器＋進化＋パッシブ）",
      () => this.applyBuildPreset(true),{size:15});
    this.feedback.setY(1100);
  }

  applyBuildPreset(full) {
    // Start each comparison with the same empty sandbox and camera position.
    this.gameplay.showTitle();
    const world = this.world;
    world.commands.push(() => {
      const ids = full ? weaponIds : ["senbei","marimba"];
      for (const [i,id] of ids.entries()) {
        world.enabled.set(id,{level:full ? DATA.maxLevel : i+1,evolved:false,next:Infinity});
        if (full) {
          this.grant(world,`evolve-${id}`);
          world.enabled.get(id).next = Infinity;
        }
      }
      if (full) {
        for (const id of passiveIds.slice(0,DATA.passives.slots)) {
          for (let level = 0; level < DATA.passives[id].max; level++) this.grant(world,id);
        }
        H.fire(world,"okaki",DATA.maxLevel,true);
      }
    });
    this.feedback.setText(full ? "フルビルドを適用しました" : "序盤ビルドを適用しました");
  }

  grant(world,id,branch) {
    const {phase,choices,draftPending,xp} = world;
    world.phase = "upgrade";
    world.choices = [id];
    world.draftPending = 0;
    // The test pick should leave any pending XP for the regular simulation step.
    world.xp = 0;
    try {
      H.chooseUpgrade(world,id,branch);
    } finally {
      world.xp = xp;
      world.phase = phase;
      world.choices = choices;
      world.draftPending = draftPending;
    }
  }

  eventFeedback(message) {
    if (this.selected === "events" && !this.logOpen) this.feedback.setText(message);
  }

  addFeelControls(add) {
    const {gameplay} = this;
    add("demo-hurt",180,558,288,"被弾シミュレーション",() => {
      const world = this.world;
      gameplay.sound?.start(false);
      world.commands.push(() => {
        const {player,visual} = world;
        const damage = DATA.enemies.slime.contact;
        if (world.game) {
          if (!H.hurtPlayer(world,damage)) this.eventFeedback("被弾が無効になりました。");
          else this.eventFeedback("接触ダメージが発生しました。");
          return;
        }
        // Sandbox worlds do not accept gameplay damage or enter defeat.
        if (world.time < player.invulnerableUntil) {
          this.eventFeedback("無敵時間中です。");
          return;
        }
        player.hp = Math.max(1,player.hp-damage);
        player.hurtAt = world.time;
        player.invulnerableUntil = world.time+DATA.player.invulnerability;
        visual.damage = DATA.presentation.faceDamage;
        visual.hpFlash = DATA.presentation.hpFlash;
        world.shakeAmplitude = world.shake > 0 ? Math.max(world.shakeAmplitude,DATA.feel.shake.amplitude)
          : DATA.feel.shake.amplitude;
        world.shake = DATA.feel.shake.life;
        world.soundEvents.add("hurt");
        world.haptics?.add("hurt");
        this.eventFeedback("接触ダメージが発生しました。");
      });
    });
    add("demo-low-hp",520,558,288,"低HP化",() => {
      const world = this.world;
      gameplay.sound?.start(false);
      world.commands.push(() => {
        world.player.hp = world.player.maxHp*0.2;
        this.eventFeedback("HP を最大の 20% にしました。");
      });
    });
    const toggles = [
      ["shake","シェイク",() => this.world.shakeEnabled !== false,() => {
        this.world.shakeEnabled = this.world.shakeEnabled === false;
        if (!this.world.shakeEnabled) gameplay.camera.shakeEffect.reset();
      }],
      ["heartbeat","心拍 SE",() => this.world.heartbeatEnabled !== false,() => {
        this.world.heartbeatEnabled = this.world.heartbeatEnabled === false;
      }],
      ["vibration","バイブ",() => save.settings.vibrate === true,() => gameplay.toggleVibration()]
    ];
    toggles.forEach(([id,title,enabled,toggle],i) => {
      const caption = () => `${title} ${enabled() ? "ON" : "OFF"}`;
      const control = add(`demo-${id}`,137+i*223,614,208,caption(),() => {
        toggle();
        control.name.setText(caption());
        if (id === "vibration" && typeof save.settings.vibrate !== "boolean") {
          this.eventFeedback("バイブ設定は統合待ちです。");
        }
      });
    });
  }

  openV9(add) {
    add("demo-ult-fill",180,703,288,"ゲージ満タン",() => {
      const world = this.world;
      const evolved = Array.from(world.enabled.values()).some(state => state.evolved);
      if (evolved) {
        this.gameplay.sound?.start(false);
        world.ult.charge = world.ult.max;
      }
      this.feedback.setText(evolved ? "奥義ゲージ満タン" : "先に武器を進化させてください");
    });
    add("demo-endless",520,703,288,"エンドレス開始",() => this.gameplay.begin("endless",true));
    weaponIds.forEach((id,i) => {
      add(`demo-ult-${id}`,126+i%3*234,756+Math.floor(i/3)*53,220,
        `${DATA.weapons[id].name} 奥義発動`,() => this.castUltimate(id),{size:15});
    });
    const editMeta = (change,caption) => () => {
      if (save.needsReset || Object.isFrozen(save.data)) {
        this.feedback.setText("セーブデータは読み取り専用です");
        return;
      }
      change(save.data);
      this.feedback.setText(save.save()
        ? `${caption} ／ 星屑 ${save.data.dust.toLocaleString("ja-JP")}` : "保存できませんでした");
    };
    add("demo-dust",126,913,220,"星屑 +10000",editMeta(data => {
      data.dust += 10000;
      data.totalDust += 10000;
    },"星屑を加算しました"));
    for (const [id,title,full] of [["max","メタ全開",true],["zero","メタ全消し",false]]) {
      add(`demo-meta-${id}`,full ? 360 : 594,913,220,title,editMeta(data => {
        for (const [node,config] of Object.entries(DATA.meta.nodes)) {
          data.nodes[node] = full ? config.max : 0;
        }
      },"次のランから反映します"));
    }
    const voiceCaption = on => `ボイス ${on ? "ON" : "OFF"}`;
    const voice = add("demo-voice-toggle",180,965,288,voiceCaption(save.data.settings.voice),
      () => voice.name.setText(voiceCaption(this.gameplay.toggleVoice())));
    const cutinCaption = () => `カットイン ${H.presentationFlags.cutin ? "ON" : "OFF"}`;
    const cutin = add("demo-cutin",520,965,288,cutinCaption(),() => {
      H.presentationFlags.cutin = !H.presentationFlags.cutin;
      cutin.name.setText(cutinCaption());
    });
    this.feedback.setY(1127);
    const sound = this.gameplay.sound;
    Object.keys(DATA.voice.lines).forEach((id,i) => {
      const control = add(`demo-voice-${id}`,100+i%4*173,1018+Math.floor(i/4)*50,164,`${id} 再生`,() => {
        sound.start(false);
        sound.playVoice(id);
      },{size:16});
      if (!sound) {
        control.enabled = false;
        control.background.disableInteractive();
        control.group.setAlpha(0.5);
      }
    });
  }

  castUltimate(id) {
    const world = this.world;
    world.commands.push(() => {
      for (const state of world.enabled.values()) state.evolved = false;
      const state = world.weaponStates?.[id] ?? world.enabled.get(id) ?? {next:Infinity};
      Object.assign(state,{level:DATA.maxLevel,evolved:true});
      world.enabled.set(id,state);
      world.ult.charge = world.ult.max;
    });
    this.gameplay.sound?.start(false);
    this.feedback.setText(DATA.ultimates[id].name);
  }

  fire(id,level,evolved,branch = "A") {
    const world = this.world, weapon = DATA.weapons[id], evolution = branch === "B" ? DATA.campaign.branches[id] : DATA.evolutions[id];
    world.commands.push(() => {
      if (world.enabled.has(id) && (world.enabled.get(id).evolved !== evolved || world.enabled.get(id).branch !== branch)) {
        for (const shot of world.shots.items) {
          if (shot.active && shot.kind === id) world.shots.release(shot);
        }
        if (id === "vacuum") world.secondWaves.clear();
      }
      const state = world.weaponStates?.[id] ?? {};
      Object.assign(state,{level,evolved:false,next:world.time+(weapon.interval ?? Infinity)});
      world.enabled.set(id,state);
      if (evolved) this.grant(world,`evolve-${id}`,branch);
      H.fire(world,id,level,evolved);
      state.next = world.time+(weapon.interval ?? Infinity);
    });
    this.gameplay.sound?.start(false);
    this.feedback.setText(evolved ? `${evolution.name} 発動！` :
      `${weapon.name} Lv ${level} 発動！ ダメージ ${H.damageAt(weapon,level)}`);
  }

  sync(world,time) {
    if (this.selected === "build" && !this.logOpen && this.expanded) {
      this.resonance.setText(world.mode === "endless" ? `共鳴 ${world.resonanceSteps} 段` : "共鳴はエンドレス専用");
      this.synergyStatus.setText(Object.entries(DATA.synergies).map(([id,config]) => {
        const evolved = world.enabled.get(config.weapon)?.evolved;
        const level = world.passives.get(config.passive) ?? 0;
        return `${config.name} ／ 進化 ${evolved ? "済" : "未"} × ${DATA.passives[config.passive].name} ${level}/${config.level}${world.synergies.has(id) ? "  発動中" : ""}`;
      }));
    }
    if (this.logOpen && this.lastLogCount !== H.errors.count) {
      this.lastLogCount = H.errors.count;
      const entries = H.errors.entries.slice().reverse().map(entry =>
        `${entry.time.slice(11,19)} [${entry.type}] ${entry.message.replace(/\s+/g," ").slice(0,58)}`);
      this.logText.setText([`デバッグログ  ${H.errors.count} 件`,...entries]);
    }
    if (time < (this.statsAt ?? 0)) return;
    this.statsAt = time+250;
    this.stats.setText(`FPS ${Math.round(this.scene.game.loop.actualFps)}  敵数 ${world.enemies.used}  敵プール ${world.enemies.used}/${DATA.limits.enemies}  弾プール ${world.shots.used}/${DATA.limits.shots}\n星屑プール ${world.dust.used}/${DATA.limits.dust}  命中 ${world.hits}  累積ダメージ ${world.damage}`);
  }
}

H.DemoPanel = DemoPanel;
}
