"use strict";

{
const save = window.HoshikuzuSave;
const H = Hoshikuzu, {DATA, weaponIds, label, button} = H;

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
    this.root = scene.add.container(0,0).setDepth(24);
    this.tabs = scene.add.container(0,0);
    this.content = scene.add.container(0,0);
    this.log = scene.add.container(0,0).setVisible(false);
    this.root.add([this.tabs,this.content,this.log]);
    this.root.add(label(scene,30,155,"星煎餅工房の武器調整室",21,"#6e5037",true));
    this.stats = label(scene,37,1208,"",19,"#fff6e6").setBackgroundColor("#4d372a").setPadding(7);
    this.root.add(this.stats);
    button(scene,this.tabs,"demo-toggle",95,1166,140,56,"操作を隠す",() => {
      this.expanded = !this.expanded;
      this.content.setVisible(this.expanded);
      for (const [id,info] of scene.buttons) {
        if (id.startsWith("tab-")) this.show(info,this.expanded);
      }
      scene.buttons.get("demo-toggle").name.setText(this.expanded ? "操作を隠す" : "操作を表示");
    },{size:18});
    for (const [i,id,title] of [[0,"weapons","武器"],[1,"events","イベント"],[2,"effects","演出"],[3,"v9","奥義・ほか"]]) {
      button(scene,this.tabs,`tab-${id}`,228+i*106,1166,100,56,title,() => this.open(id),{size:17});
    }
    button(scene,this.tabs,"demo-log",639,1166,114,56,"デバッグログ",() => {
      this.logOpen = !this.logOpen;
      this.log.setVisible(this.logOpen);
      this.open(this.selected);
      if (this.scene.report) this.scene.report.setVisible(false);
    },{size:17});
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
    group.removeAll(true);
    for (const [id,info] of scene.buttons) if (!info.group.scene) scene.buttons.delete(id);
    this.content.setVisible(this.expanded && !this.logOpen);
    if (this.logOpen) return;
    group.add(scene.add.rectangle(360,910,685,490,0xfff6e6,0.98).setStrokeStyle(2,0x987452));
    this.feedback = label(scene,32,1064,"",20).setWordWrapWidth(655);
    group.add(this.feedback);
    const add = (id,x,y,w,words,action,options = {}) =>
      button(scene,group,id,x,y,w,49,words,action,{size:19,...options});
    if (tab === "weapons") {
      this.levels ??= new Map(weaponIds.map(id => [id,1]));
      weaponIds.forEach((id,i) => {
        const y = 712+i*55, weapon = DATA.weapons[id], evolution = DATA.evolutions[id];
        group.add(label(scene,34,y,weapon.name,21,"#3a2f2a",true).setOrigin(0,0.5));
        const level = add(`demo-lv-${id}`,347,y,108,`Lv ${this.levels.get(id)}`,() => {
          const next = this.levels.get(id)%DATA.maxLevel+1;
          this.levels.set(id,next);
          level.name.setText(`Lv ${next}`);
        });
        add(`weapon-${id}`,456,y,95,"発動",() => this.fire(id,this.levels.get(id),false));
        add(`evolve-${id}`,594,y,161,"進化を発動",() => this.fire(id,DATA.maxLevel,true),
          {color:Number.parseInt(evolution.color.slice(1),16),textColor:"#fff6e6"});
      });
      add("stop",567,1116,220,"全武器を停止",() => {
        const world = this.world;
        world.commands.push(() => { world.enabled.clear(); world.shots.clear(); world.secondWaves.clear(); });
        this.feedback.setText("全武器を停止しました、先輩！");
      });
      this.feedback.setText("先輩、武器と Lv を選んで試してみましょう！");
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
      this.feedback.setText("フィールドをクリック／タップするとダミーを置けます。");
    } else if (tab === "v9") {
      this.openV9(add);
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
      if (Object.isFrozen(save.data)) {
        this.feedback.setText("セーブデータは読み取り専用です");
        return;
      }
      change(save.data);
      this.feedback.setText(save.save()
        ? `${caption} ／ 星屑 ${save.data.dust.toLocaleString("ja-JP")}` : "保存できませんでした");
    };
    add("demo-dust",126,862,220,"星屑 +10000",editMeta(data => {
      data.dust += 10000;
      data.totalDust += 10000;
    },"星屑を加算しました"));
    for (const [id,title,full] of [["max","メタ全開",true],["zero","メタ全消し",false]]) {
      add(`demo-meta-${id}`,full ? 360 : 594,862,220,title,editMeta(data => {
        for (const [node,config] of Object.entries(DATA.meta.nodes)) {
          data.nodes[node] = full ? config.max : 0;
        }
      },"次のランから反映します"));
    }
    const voiceCaption = on => `ボイス ${on ? "ON" : "OFF"}`;
    const voice = add("demo-voice-toggle",180,915,288,voiceCaption(save.data.settings.voice),
      () => voice.name.setText(voiceCaption(this.gameplay.toggleVoice())));
    const cutinCaption = () => `カットイン ${H.presentationFlags.cutin ? "ON" : "OFF"}`;
    const cutin = add("demo-cutin",520,915,288,cutinCaption(),() => {
      H.presentationFlags.cutin = !H.presentationFlags.cutin;
      cutin.name.setText(cutinCaption());
    });
    this.feedback.setY(1103);
    const sound = this.gameplay.sound;
    Object.keys(DATA.voice.lines).forEach((id,i) => {
      const control = add(`demo-voice-${id}`,100+i%4*173,970+Math.floor(i/4)*53,164,`${id} 再生`,() => {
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

  fire(id,level,evolved) {
    const world = this.world, weapon = DATA.weapons[id], evolution = DATA.evolutions[id];
    world.commands.push(() => {
      if (world.enabled.has(id) && world.enabled.get(id).evolved !== evolved) {
        for (const shot of world.shots.items) {
          if (shot.active && shot.kind === id) world.shots.release(shot);
        }
        if (id === "vacuum") world.secondWaves.clear();
      }
      H.fire(world,id,level,evolved);
      world.enabled.set(id,{level,evolved,next:world.time+(weapon.interval ?? Infinity)});
    });
    this.gameplay.sound?.start(false);
    this.feedback.setText(evolved ? `${evolution.name} 発動！ ダメージ ${evolution.damage}` :
      `${weapon.name} Lv ${level} 発動！ ダメージ ${H.damageAt(weapon,level)}`);
  }

  sync(world,time) {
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
