"use strict";

{
const H = Hoshikuzu;
const {DATA, presentation:P, clamp, tau} = H;
const {viewWidth:W,viewHeight:V,mapInterval} = DATA.WORLD;
const hudStyle = DATA.hud;
const show = DATA.show;
const paper = DATA.graphics.paper;
const buildFade = 0.18;
const ink = paper.ink;
const cream = 0xfff6e6;
const gold = 0xd9a441;
const pink = 0xb75066;
const dashRed = 0xf33951;
// SCHEMA v13 defaults keep this scene usable before the field changes are integrated.
const intro = DATA.show?.intro ?? {
  bannerLife:1.5, bannerFadeIn:0.2, bannerFadeOut:0.3, bannerFontSize:54,
  bannerSubFontSize:22, letterboxRatio:0.085, landShake:6,
  endlessBannerLife:0.9, endlessBannerScale:0.8, hpBarSlideSeconds:0.35,
  subtitles:{midboss:"工房の窯を守る番人",boss:"焦げの王、工房に迫る"}
};
const bookend = DATA.show?.bookend ?? {
  clearBeatLife:1.6, clearStars:42, clearBrightenAlpha:0.32, clearBanner:"クリア！",
  gameoverBeatLife:1.4, gameoverDimAlpha:0.55, countUpSeconds:0.9,
  levelEdgeLife:0.45, levelEdgeAlpha:0.45
};
const stampLabels = {master:"窯元マイスター",keeper:"窯守り",shokunin:"工房職人",minarai:"新人見習い"};
const stampLife = 0.3;
// Sim numbers the edges clockwise from the top.
const lineEdges = [
  {x:W/2,y:12,dx:0,dy:1},{x:W-12,y:V/2,dx:-1,dy:0},
  {x:W/2,y:V-12,dx:0,dy:-1},{x:12,y:V/2,dx:1,dy:0}
];

function label(scene,x,y,words,size = 24,color = "#172943",bold = false) {
  return scene.add.text(x,y,words,{
    fontFamily:'"Hiragino Sans","Noto Sans CJK JP",sans-serif',
    fontSize:size,color,fontStyle:bold ? "bold" : ""
  });
}

function paperPanel(scene,x,y,w,h) {
  const g = scene.add.graphics({x:x-w/2,y:y-h/2});
  const {radius,inset,drop,opacity,edgeAlpha,innerAlpha,dropAlpha} = paper;
  g.fillStyle(paper.night,dropAlpha).fillRoundedRect(0,drop,w,h,radius);
  g.fillStyle(paper.sheet,opacity).fillRoundedRect(0,0,w,h,radius);
  g.lineStyle(2,paper.edge,edgeAlpha).strokeRoundedRect(0,0,w,h,radius);
  g.lineStyle(1,paper.edge,innerAlpha).strokeRoundedRect(inset,inset,w-inset*2,h-inset*2,radius-inset);
  g.fillStyle(paper.highlight,paper.highlightAlpha).fillRect(18,9,w-36,2);
  return g;
}

function button(scene,parent,id,x,y,w,h,words,action,options = {}) {
  const background = scene.add.rectangle(0,0,w,h,options.color ?? 0xe9c675)
    .setStrokeStyle(2,paper.edge,0.9).setInteractive({useHandCursor:true});
  const name = label(scene,0,0,words,options.size ?? 26,options.textColor ?? "#172943",true).setOrigin(0.5);
  const group = scene.add.container(x,y,[background,name]);
  parent.add(group);
  let pressed = null, downX = 0, downY = 0;
  background.on("pointerdown",pointer => {
    pressed = pointer.id;
    downX = pointer.x;
    downY = pointer.y;
    background.setAlpha(0.77);
  });
  background.on("pointerout",() => {
    pressed = null;
    background.setAlpha(1);
  });
  background.on("pointerup",pointer => {
    const threshold = DATA.tuning.dragThreshold*W/scene.scale.displaySize.width;
    const activate = pressed === pointer.id && Math.hypot(pointer.x-downX,pointer.y-downY) < threshold;
    pressed = null;
    background.setAlpha(1);
    if (!activate) return;
    try { action(); } catch (error) { H.recordError("input",error); }
  });
  const info = {x,y,w,h,group,background,name,enabled:true};
  scene.buttons.set(id,info);
  return info;
}

function bar(graphics,x,y,w,h,fraction,color,ghost = fraction,ghostColor = 0xe8b282,ghostAlpha = 1) {
  graphics.fillStyle(0x4c332b).fillRoundedRect(x,y,w,h,h/2);
  if (ghost > 0) graphics.fillStyle(ghostColor,ghostAlpha).fillRoundedRect(x+2,y+2,(w-4)*ghost,h-4,Math.min((w-4)*ghost/2,(h-4)/2));
  if (fraction > 0) graphics.fillStyle(color).fillRoundedRect(x+2,y+2,(w-4)*fraction,h-4,Math.min((w-4)*fraction/2,(h-4)/2));
}

function bossBar(graphics,hp,max,ghost,color) {
  bar(graphics,68,181,584,22,hp/max,color,Math.max(hp,ghost)/max,0xfff1dc);
  for (let tick = hudStyle.bossTicks; tick < 1; tick += hudStyle.bossTicks) {
    graphics.fillStyle(ink,0.75).fillRect(70+580*tick-1,183,2,8);
  }
}

function arrow(graphics,x,y,dx,dy) {
  graphics.fillStyle(0xe33827).lineStyle(3,0xffffff).beginPath().moveTo(x+dx*8,y+dy*8)
    .lineTo(x-dx*6+dy*7,y-dy*6-dx*7).lineTo(x-dx*6-dy*7,y-dy*6+dx*7)
    .closePath().fillPath().strokePath();
}

function makeVignette(scene) {
  const texture = scene.textures.createCanvas("vignette",360,640);
  const ctx = texture.context;
  const radius = Math.hypot(360,640)/2;
  const tint = ctx.createRadialGradient(180,320,radius*P.vignetteInner,180,320,radius);
  tint.addColorStop(0,"rgba(148,25,49,0)");
  tint.addColorStop(0.62,"rgba(148,25,49,0.35)");
  tint.addColorStop(1,"rgba(148,25,49,1)");
  ctx.fillStyle = tint;
  ctx.fillRect(0,0,360,640);
  texture.refresh();
  return scene.add.image(W/2,V/2,"vignette").setDisplaySize(W,V).setAlpha(0);
}

function makeBuild(scene,x,y,size,showEmpty = true) {
  const root = scene.add.container(x,y);
  const rows = [scene.add.container(),scene.add.container(0,size+6)];
  root.add(rows);
  return {root,rows,icons:[[],[]],size,showEmpty};
}

function syncBuild(scene,build,world) {
  const {rows,icons,size} = build;
  const slots = build.showEmpty ? Math.max(0,DATA.passives.slots-world.passives.size) : 0;
  const signature = [Array.from(world.enabled.keys()).join(","),Array.from(world.passives.keys()).join(","),slots].join("/");
  if (build.signature !== signature) {
    build.signature = signature;
    for (const row of rows) row.removeAll(true);
    const ids = [Array.from(world.enabled.keys()),[...world.passives.keys(),...Array(slots).fill(null)]];
    ids.forEach((row,index) => {
      icons[index] = row.map((id,i) => {
        const x = i*(size+6)+size/2;
        const frame = scene.add.rectangle(x,0,size,size,ink,id ? 0.9 : 0)
          .setStrokeStyle(1,cream,0.42);
        if (!id) {
          rows[index].add(frame);
          return null;
        }
        const glow = scene.add.image(x,0,"glow-dot").setDisplaySize(size+20,size+20)
          .setTint(0xffd478).setAlpha(0.65).setVisible(false);
        const image = scene.add.image(x,0,`icon-${id}`).setDisplaySize(size,size);
        const border = scene.add.rectangle(x,0,size,size,0,0);
        const badge = index === 1 ? scene.add.graphics() :
          label(scene,x+size/2,size/2,"",build.showEmpty ? (size === 54 ? 18 : 12) : 14,"#fff6e6",true)
            .setOrigin(1,1).setBackgroundColor("#49362e").setPadding(2,0);
        const group = scene.add.container(0,0,[glow,frame,image,border,badge]);
        rows[index].add(group);
        return {id,border,glow,badge,x,group};
      });
    });
  }
  const active = Array.from(world.synergies,id => DATA.synergies[id]);
  for (let row = 0; row < rows.length; row++) {
    for (const icon of icons[row]) {
      if (!icon) continue;
      const state = row === 0 ? world.enabled.get(icon.id) : null;
      const synergized = active.some(entry => icon.id === (row === 0 ? entry.weapon : entry.passive));
      icon.glow.setVisible(synergized);
      icon.border.setVisible(synergized || Boolean(state?.evolved))
        .setStrokeStyle(synergized ? 3 : 2,synergized ? 0xffdc77 : gold);
      if (row === 0) {
        icon.badge.setText(build.showEmpty ? `Lv ${state.level}` :
          `${state.evolved ? "✦ " : ""}Lv${state.level}`);
      } else {
        const level = world.passives.get(icon.id);
        if (icon.level === level) continue;
        icon.level = level;
        const diameter = hudStyle.pipSize, spacing = diameter+0.5;
        const y = size/2-diameter/2-1;
        icon.badge.clear().lineStyle(1,ink).fillStyle(cream);
        for (let i = 0; i < level; i++) {
          const x = icon.x+(i-(level-1)/2)*spacing;
          icon.badge.fillCircle(x,y,diameter/2).strokeCircle(x,y,diameter/2);
        }
      }
    }
  }
}

class UIScene extends Phaser.Scene {
  constructor() { super("UIScene"); }

  create({gameplay}) {
    try {
      this.gameplay = gameplay;
      gameplay.hud = this;
      this.buttons = new Map();
      this.encounter = {};
      this.phaseTint = this.add.rectangle(W/2,V/2,W,V,0,0).setScrollFactor(0).setDepth(-1);
      this.vignette = makeVignette(this);
      this.edge = this.add.graphics();
      this.dashEdge = this.add.rectangle(0,0,1,1,dashRed).setVisible(false);
      this.hud = this.add.container(0,0);
      this.hud.add(paperPanel(this,360,81,680,124));
      this.ultBar = this.add.graphics();
      this.ultLabel = label(this,108,124,"",16,"#172943",true);
      this.bars = this.add.graphics();
      this.hud.add(this.bars);
      this.hp = label(this,107,33,"",26,"#172943",true);
      this.level = label(this,107,98,"",21);
      this.clock = label(this,473,32,"",32,"#172943",true).setOrigin(0.5,0);
      this.kills = label(this,678,101,"",24).setOrigin(1,0);
      this.combo = label(this,680,295,"",37,"#a53e50",true).setOrigin(1,0).setStroke("#fff6e6",4);
      this.face = this.add.image(66,79,"face-normal").setDisplaySize(65,65);
      const mute = button(this,this.hud,"mute",630,62,126,56,"ミュート",() => {
        const muted = gameplay.sound?.toggle();
        if (!muted && gameplay.world.phase === "playing") gameplay.sound?.start(gameplay.world.game);
        mute.name.setText(muted ? "ミュート解除" : "ミュート");
      },{size:17});
      this.hud.add([this.hp,this.level,this.clock,this.kills,this.combo,this.face,this.ultBar,this.ultLabel]);
      this.boss = label(this,360,158,DATA.enemies.boss.name,27,"#fff6e6",true).setOrigin(0.5).setBackgroundColor("#6e3944").setPadding(12,5);
      this.bossBar = this.add.graphics();
      this.midboss = label(this,360,158,DATA.enemies.midboss.name,27,"#fff6e6",true)
        .setOrigin(0.5).setBackgroundColor("#6e3944").setPadding(12,5);
      this.midbossBar = this.add.graphics();
      this.bossVitals = this.add.container(0,0,[this.bossBar,this.boss]).setDepth(-0.5);
      this.midbossVitals = this.add.container(0,0,[this.midbossBar,this.midboss]).setDepth(-0.5);
      this.midbossHistory = new Float64Array(Math.round(P.bossGhostDelay/DATA.simulation.step)+1);
      this.dashWarning = label(this,652,208,"突進！",32,"#fff6e6",true).setOrigin(1,0)
        .setBackgroundColor("#9b263a").setPadding(12,4).setVisible(false);
      this.crowWarnings = this.add.graphics().setDepth(15);
      this.warning = label(this,360,197,"警告：大焦げゴーレム王が近づいている！",28,"#fff6e6",true)
        .setOrigin(0.5).setBackgroundColor("#963f50").setPadding(17,10);
      this.rush = label(this,360,252,"米粒ラッシュ！",26,"#fff6e6",true).setOrigin(0.5)
        .setBackgroundColor("#285369").setPadding(15,8);
      this.linesWarning = this.eventBanner("ラッシュライン 接近！");
      this.ringWarning = this.eventBanner("包囲リング 接近！");
      this.midbossWarning = this.eventBanner("窯番ゴーレム あらわる！");
      this.milestone = this.eventBanner(`${DATA.difficulty.duration}秒突破！まだまだいけるよ`).setDepth(12);
      this.cutin = this.add.container(W,465).setDepth(14).setVisible(false);
      this.cutinImage = this.add.image(0,0,"face-normal").setOrigin(0,0.5);
      this.cutinLabel = label(this,W*P.cutin.widthRatio/2,0,"",19,"#fff6e6",true)
        .setOrigin(0.5).setAlign("center").setWordWrapWidth(W*P.cutin.widthRatio-22)
        .setBackgroundColor("#6e3944").setPadding(9,5);
      this.cutin.add([this.cutinImage,this.cutinLabel]);
      this.mapBackground = this.add.graphics();
      this.mapField = this.add.container(532,1000);
      this.mapKilns = [];
      this.mapCrates = new Map();
      const mapScale = 148/DATA.WORLD.width;
      for (const obstacle of DATA.field?.obstacles ?? []) {
        const {id,x,y,w,h} = obstacle;
        const type = H.fieldObstacleType(obstacle);
        if (type === "sign") continue;
        const block = this.add.rectangle(x*mapScale,y*mapScale,w*mapScale,h*mapScale,
          type === "crate" ? 0x9b6b49 : 0x503528);
        this.mapField.add(block);
        if (type === "crate") this.mapCrates.set(id,block);
        if (type === "kiln") this.mapKilns.push({id,block,index:this.mapKilns.length});
      }
      const dash = DATA.campaign.dash;
      const rim = this.add.circle(0,0,dash.radius,0x172943,0.88).setStrokeStyle(4,0xa6f7e6);
      this.dashText = label(this,0,0,"",23,"#fff9e4",true).setOrigin(0.5);
      this.dashDial = this.add.container(dash.x,dash.y,[rim,this.dashText]);
      this.chapterLabel = label(this,22,177,"",19,"#ffffff",true).setBackgroundColor("#172943").setPadding(8,4);
      this.minimap = this.add.graphics();
      this.mapLabel = label(this,532,0,"マップ",20,"#fff6e6",true);
      this.mapBoss = this.add.circle(0,0,6,0xfa5464).setStrokeStyle(1,cream).setVisible(false);
      this.mapMidboss = this.add.circle(0,0,5,0xffa85c).setStrokeStyle(1,cream).setVisible(false);
      this.mapPlayer = this.add.circle(0,0,4,0xffffff).setStrokeStyle(1,ink);
      const {weight,strokeColor,strokeWidth} = hudStyle.numberStyle;
      for (const number of gameplay.renderWorld.numbers) {
        number.setFontStyle(String(weight)).setStroke(strokeColor,strokeWidth);
      }
      this.nextMap = 0;
      this.comment = label(this,33,1093,"",22,"#fff6e6",true)
        .setBackgroundColor("#533b30").setPadding(10,6).setWordWrapWidth(640);
      const buildHud = this.add.container();
      this.buildButton = button(this,buildHud,"build-details",261,1199,474,114,"",
        () => this.gameplay.setBuildDetails(true),{color:ink});
      this.buildButton.background.setFillStyle(ink,0.36);
      this.build = makeBuild(this,24,1169,54);
      this.kiwamiChip = label(this,498,60,"",19,"#ffe3a6",true).setOrigin(1,0.5)
        .setBackgroundColor("#49362e").setPadding(8,4);
      this.resonanceChip = this.add.container(498,29);
      this.resonanceLabel = label(this,0,0,"",19,"#ffe3a6",true).setOrigin(1,0.5)
        .setBackgroundColor("#49362e").setPadding(33,4,8,4);
      this.resonanceIcon = this.add.image(0,0,"icon-resonance").setDisplaySize(24,24);
      this.resonanceChip.add([this.resonanceLabel,this.resonanceIcon]);
      this.buildChips = this.add.container(0,1169,[this.kiwamiChip,this.resonanceChip]);
      this.synergyBanner = this.eventBanner("").setY(223).setDepth(22);
      this.fountainPop = label(this,0,0,"",26,"#ffdf88",true).setStroke("#49362e",5)
        .setOrigin(0,0.5).setDepth(22).setVisible(false);
      this.root = this.add.container(0,0).setDepth(20);
      this.overlay = this.add.container(0,0);
      this.root.add(this.overlay);
      this.createShowLayers();
      if (gameplay.demo) {
        this.demoPanel = new H.DemoPanel(this);
        // The demo heading occupies the left side of the encounter HUD.
        for (const name of [this.boss,this.midboss]) name.setOrigin(1,0.5).setX(652);
        this.warning.setOrigin(1,0.5).setX(W-22).setScale(Math.min(1,432/this.warning.width));
      }
      if (gameplay.selftest) {
        this.report = label(this,30,309,"",18,"#fff6e6").setBackgroundColor("#49362e")
          .setPadding(10).setWordWrapWidth(640).setDepth(30).setLineSpacing(2);
        this.report.setVisible(!gameplay.demo);
      }
      this.sync(gameplay.world,0,0);
    } catch (error) {
      H.recordError("boot",error,true);
    }
  }

  createShowLayers() {
    const bandHeight = V*intro.letterboxRatio;
    this.introBands = this.add.container(0,0,[
      this.add.rectangle(0,-bandHeight,W,bandHeight,ink,0.88).setOrigin(0),
      this.add.rectangle(0,V,W,bandHeight,ink,0.88).setOrigin(0)
    ]).setVisible(false);
    this.introName = label(this,0,-22,"",intro.bannerFontSize,"#fff6e6",true)
      .setOrigin(0.5).setStroke("#172943",8);
    this.introSubtitle = label(this,0,27,"",intro.bannerSubFontSize,"#ffe3a6",true)
      .setOrigin(0.5).setBackgroundColor("rgba(81,51,38,0.66)").setPadding(12,5);
    const rule = this.add.graphics();
    rule.lineStyle(2,paper.edge,0.86).lineBetween(-228,53,228,53);
    rule.lineStyle(1,paper.sheet,0.55).lineBetween(-164,57,164,57);
    this.introBanner = this.add.container(W/2,V*0.29,[rule,this.introName,this.introSubtitle])
      .setDepth(13).setVisible(false);
    this.beatOverlay = this.add.rectangle(W/2,V/2,W,V,cream).setDepth(17).setVisible(false);
    this.beatBanner = label(this,W/2,V*0.32,bookend.clearBanner,62,"#fff6e6",true)
      .setOrigin(0.5).setStroke("#8e5632",8).setDepth(18).setVisible(false);
    this.levelEdge = this.add.graphics().setDepth(21);
    this.discoveryEdge = this.add.graphics();
    this.discoveries = [
      [show.evolutionBannerLife,22,14,0,"#fff6e6"],
      [show.synergyFlashLife,W-22,14,1,"#ffe3a6"],
      [show.calloutLife,30,0,0,"#fff6e6"],
      [show.calloutLife,267,0,0,"#fff6e6"]
    ].map(([life,x,y,anchor,color]) => ({
      life,queue:[],at:-Infinity,
      text:label(this,x,y,"",18,color,true).setOrigin(anchor,0.5)
        .setStroke("#49362e",3).setDepth(14).setVisible(false)
    }));
    this.bossIntro = this.runBeat = null;

    const listeners = new AbortController();
    this.game.canvas.addEventListener("pointerdown",() => this.dismissShow(),{signal:listeners.signal});
    window.addEventListener("keydown",event => {
      if (!event.repeat) this.dismissShow(event);
    },{capture:true,signal:listeners.signal});
    this.events.once("shutdown",() => listeners.abort());
  }

  dismissShow(event) {
    if (this.bossIntro && !this.bossIntro.dismissed) {
      this.bossIntro.dismissed = true;
      this.introDismissedAt = this.frameTime;
    }
    if (!this.runBeat) return;
    this.runBeat.skipped = true;
    // GameScene otherwise treats Enter and Space on the terminal phase as retry.
    if (this.runBeat.holdsResult && (event?.key === "Enter" || event?.key === " ")) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }

  playRunBeat(kind,holdsResult = false) {
    const world = this.gameplay.world;
    this.runBeat = {kind,holdsResult,world,startedAt:this.frameTime,skipped:false};
    if (kind === "clear" && !world.visual.reduced) {
      const view = this.gameplay.renderWorld;
      view.previewLightCue();
      view.emitParticles(view.particles,bookend.clearStars,world.player.x,world.player.y);
    }
  }

  syncRunBeat(world,time) {
    const terminal = world.phase === "clear" || world.phase === "defeat";
    if (terminal && this.finishedWorld !== world) {
      this.finishedWorld = world;
      this.gameplay.sound?.stopMusic();
      this.playRunBeat(world.phase,true);
    }
    const beat = this.runBeat;
    const clear = beat?.kind === "clear";
    const life = clear ? bookend.clearBeatLife : bookend.gameoverBeatLife;
    const progress = beat ? (time-beat.startedAt)/(life*1000) : 1;
    const active = Boolean(beat && beat.world === world && !beat.skipped && progress < 1);
    this.beatOverlay.setVisible(active);
    this.beatBanner.setVisible(active && clear);
    if (active) {
      const alpha = clear ? bookend.clearBrightenAlpha*Math.sin(Math.PI*progress) : bookend.gameoverDimAlpha*progress;
      this.beatOverlay.setFillStyle(clear ? 0xffedbe : 0x211a20,alpha);
      if (clear) this.beatBanner.setAlpha(Math.min(1,progress*8,(1-progress)*5));
    } else {
      this.runBeat = null;
    }
  }

  showStamp(world) {
    const clear = world.phase === "clear";
    const id = clear && world.bossDefeated ? "master" : clear || world.bossDefeated ? "keeper" :
      world.midbossDefeated || world.level >= 12 ? "shokunin" : "minarai";
    const configured = DATA.show?.stamps?.[id] ?? DATA.show?.stamps?.find?.(stamp => stamp.id === id);
    const words = configured?.label ?? (typeof configured === "string" ? configured : stampLabels[id]);
    this.resultStamp = {id,label:words};
    const seal = this.add.circle(0,0,63,0xfff6e6,0.8).setStrokeStyle(4,0xa53e50);
    const ring = this.add.circle(0,0,55,0,0).setStrokeStyle(1,0xa53e50);
    const name = label(this,0,0,words,17,"#a53e50",true).setOrigin(0.5).setWordWrapWidth(98).setAlign("center");
    this.stamp = this.add.container(592,754,[seal,ring,name]).setRotation(-0.17).setScale(1.7).setAlpha(0);
    this.overlay.add(this.stamp);
  }

  startBossIntro(world,id,time) {
    const light = world.mode === "endless" && (world.endless?.[`${id}Cycle`] ?? 0) >= 2;
    this.bossIntro = {id,startedAt:time,dismissed:false,light};
    this.introName.setText(world[id]?.second ? "星釉の窯番" : DATA.enemies[id].name);
    this.introSubtitle.setText(intro.subtitles?.[id] ?? "");
    this.introBanner.setScale(light ? intro.endlessBannerScale : 1);
  }

  syncBossIntro(time) {
    const state = this.bossIntro;
    let opacity = 0, slide = 0;
    if (state) {
      const age = (time-state.startedAt)/1000;
      const life = state.light ? intro.endlessBannerLife : intro.bannerLife;
      const fadeStart = state.dismissed ? Math.min(life-intro.bannerFadeOut,
        (this.introDismissedAt-state.startedAt)/1000) : life-intro.bannerFadeOut;
      const fade = clamp(1-(age-fadeStart)/intro.bannerFadeOut,0,1);
      if (age >= life || (state.dismissed && fade === 0)) {
        this.bossIntro = null;
      } else {
        const dismissAge = (this.introDismissedAt-state.startedAt)/1000;
        slide = clamp((state.dismissed ? dismissAge : age)/intro.bannerFadeIn,0,1);
        opacity = slide*fade;
      }
    }
    this.introBanner.setRotation(-0.04*(1-slide));
    this.introBanner.setVisible(opacity > 0).setAlpha(opacity);
    this.introBands.setVisible(opacity > 0 && !state?.light).setAlpha(opacity);
    const bandOffset = slide*V*intro.letterboxRatio;
    this.introBands.list[0].setY(bandOffset-V*intro.letterboxRatio);
    this.introBands.list[1].setY(V-bandOffset);
  }

  syncBossVitals(time) {
    for (const [id,group,label] of [
      ["boss",this.bossVitals,this.boss],["midboss",this.midbossVitals,this.midboss]
    ]) {
      if (!label.visible) {
        this.vitalsAt[id] = undefined;
        continue;
      }
      this.vitalsAt[id] ??= time;
      const progress = clamp((time-this.vitalsAt[id])/(intro.hpBarSlideSeconds*1000),0,1);
      group.setY(-203*(1-progress)**3);
    }
  }

  eventBanner(words) {
    return label(this,W/2,252,words,26,"#fff6e6",true).setOrigin(0.5)
      .setBackgroundColor("#285369").setPadding(15,8).setVisible(false);
  }

  syncEventWarnings(world,warnings,rush) {
    const lines = world.linesWarnAt !== null, ring = world.ringWarnAt !== null;
    const entering = world.midboss?.active && H.bossEntering(world,world.midboss);
    let y = rush ? 302 : 252;
    this.linesWarning.setVisible(lines).setY(y);
    if (lines) {
      const edge = lineEdges[world.linesSide];
      if (edge) arrow(warnings,edge.x,edge.y,edge.dx,edge.dy);
      y += 50;
    }
    this.ringWarning.setVisible(ring).setY(y);
    if (ring) y += 50;
    this.midbossWarning.setVisible(Boolean(entering)).setY(y);
    this.milestone.setY(entering ? y+50 : y);
  }

  syncPhaseTint(world) {
    this.phaseTintInfo = H.paletteAt(world,this.gameplay.presentationOverride?.palette);
    const {color,alpha} = this.phaseTintInfo;
    this.phaseTint.setFillStyle(color,this.gameplay.renderWorld.camera.hasPostPipeline ? 0 : alpha);
  }

  syncMidbossBar(world) {
    const midboss = world.midboss, stats = DATA.enemies.midboss;
    const active = Boolean(midboss?.active);
    const visible = active && !world.boss?.active && !H.bossEntering(world,midboss);
    this.midboss.setText(midboss?.second ? "星釉の窯番" : stats.name).setVisible(visible);
    this.midbossBar.clear().setVisible(visible);
    if (!active) {
      this.midbossTracked = null;
      return;
    }
    const history = this.midbossHistory;
    const tick = Math.round(world.time/DATA.simulation.step);
    if (this.midbossWorld !== world || this.midbossTracked !== midboss ||
        this.midbossSpawnedAt !== world.midbossSpawnedAt || tick < this.midbossTick) {
      history.fill(midboss.maxHp ?? stats.hp);
      this.midbossWorld = world;
      this.midbossTracked = midboss;
      this.midbossSpawnedAt = world.midbossSpawnedAt;
      this.midbossTick = tick;
    }
    // Use the boss bar's fixed-step delay. Hold the last sample across skipped render frames.
    const lastHp = history[this.midbossTick%history.length];
    for (let at = Math.max(this.midbossTick+1,tick-history.length+1); at < tick; at++) {
      history[at%history.length] = lastHp;
    }
    history[tick%history.length] = midboss.hp;
    this.midbossTick = tick;
    if (visible) {
      bossBar(this.midbossBar,midboss.hp,midboss.maxHp ?? stats.hp,history[(tick+1)%history.length],pink);
    }
  }

  blocksPointer(x,y) {
    if (this.demoPanel?.expanded && !this.gameplay.renderWorld.overview && y >= 674) return true;
    if (this.demoPanel?.logOpen && y >= 300) return true;
    for (const info of this.buttons.values()) {
      if (!info.enabled || !info.group.visible || !info.group.parentContainer?.visible) continue;
      if (Math.abs(x-info.x) <= info.w/2 && Math.abs(y-info.y) <= info.h/2) return true;
    }
    return false;
  }

  pick(id,branch = "A") {
    if (this.excluding) {
      if (H.redraw(this.gameplay.world,id)) this.excluding = false;
      return;
    }
    this.gameplay.choose(id,branch);
  }

  upgradeKey(key,shift) {
    if (this.gameplay.selftest) return false;
    const {choices} = this.gameplay.world;
    if (/^[123]$/.test(key)) {
      this.pick(choices[Number(key)-1]);
    } else if (key === "enter" || key === " ") {
      if (!this.excluding) this.pick(choices[this.selectedChoice ?? 0]);
    } else if (key === "b") {
      const id = choices[this.selectedChoice ?? 0];
      if (!this.excluding && id?.startsWith("evolve-")) this.pick(id,"B");
    } else if (key === "tab" || key === "arrowup" || key === "arrowdown") {
      const previous = this.selectedChoice ?? 0;
      this.buttons.get(`choice-${previous}`)?.background.setStrokeStyle(2,0x694935,0.7);
      const direction = key === "arrowup" || shift ? -1 : 1;
      this.selectedChoice = (previous+direction+choices.length)%choices.length;
      this.buttons.get(`choice-${this.selectedChoice}`)?.background.setStrokeStyle(4,0x8e3f52);
    } else return false;
    return true;
  }

  panel(y,h) {
    this.overlay.add(this.add.rectangle(W/2,V/2,W,V,ink,0.61));
    this.overlay.add(paperPanel(this,W/2,y,654,h));
  }

  centered(y,words,size,color,bold) {
    const text = label(this,W/2,y,words,size,color,bold).setOrigin(0.5);
    text.setAlign("center").setWordWrapWidth(600);
    this.overlay.add(text);
    return text;
  }

  phase(world) {
    this.overlay.removeAll(true);
    this.overlay.setAlpha(1);
    this.buildTransition = null;
    for (const [id,info] of this.buttons) if (!info.group.scene) this.buttons.delete(id);
    this.resultText = this.resultStamp = this.stamp = this.resultIcons = null;
    this.rank = null;
    this.resultAge = 0;
    this.resultAt = null;
    this.selectedChoice = 0;
    const phase = this.gameplay.buildDetails ? "build-details" : this.runBeat?.holdsResult ? "beat" : world.phase;
    this.overlay.setVisible(phase !== "title" && phase !== "playing" && phase !== "beat" && !(this.gameplay.selftest && phase === "upgrade"));
    if (phase === "title") {
      this.scene.launch("TitleScene",{gameplay:this.gameplay});
    } else if (phase === "upgrade" && !this.gameplay.selftest) {
      this.excluding = false;
      this.panel(640,1136);
      const reroll = button(this,this.overlay,"reroll",202,1157,276,64,"再抽選 ×"+world.rerolls,() => {
        H.redraw(world);
      },{size:22});
      const exclude = button(this,this.overlay,"exclude",518,1157,276,64,"除外 ×"+world.exclusions,() => {
        if (!world.exclusions) return;
        this.excluding = !this.excluding;
        exclude.name.setText(this.excluding ? "除外をやめる" : "除外 ×"+world.exclusions);
        prompt.setText(this.excluding ? "除外する札をタップ（極みを除く）" : world.line);
      },{size:22});
      if (!world.rerolls) reroll.group.setAlpha(0.45);
      if (!world.exclusions) exclude.group.setAlpha(0.45);
      this.centered(117,`レベルアップ！ Lv ${world.level}`,40,"#172943",true);
      const prompt = this.centered(165,world.line,24);
      const build = makeBuild(this,67,216,28);
      this.overlay.add(build.root);
      syncBuild(this,build,world);
      let descriptionY = 271;
      const descriptions = this.add.container(67,descriptionY);
      this.overlay.add(descriptions);
      const pairs = this.pairs(world);
      if (pairs) {
        const hint = label(this,0,0,pairs,17,"#185c66",true).setWordWrapWidth(580);
        descriptions.add(hint);
        descriptionY += hint.height+6;
      }
      for (const key of world.synergies) {
        const {name,effect} = DATA.synergies[key];
        const description = label(this,0,descriptionY-271,`${name}: ${effect}`,18).setWordWrapWidth(586);
        descriptions.add(description);
        descriptionY += description.height+5;
      }
      const offers = world.choices.map(id => {
        const evolved = id.startsWith("evolve-"), kiwami = id.startsWith("kiwami-");
        const key = evolved || kiwami ? id.slice(7) : id;
        const config = evolved ? DATA.evolutions[key] : kiwami ? DATA.kiwami[key] :
          DATA.weapons[key] ?? DATA.passives[key];
        const level = world.enabled.get(key)?.level ?? world.passives.get(key) ?? 0;
        const offer = H.describeOffer?.(world,id) ?? {
          title:evolved ? config.name : kiwami ? `${config.name}（累積 ×${world.kiwami.get(key) ?? 0}）` :
            `${config.name} ${level ? `Lv ${level+1} に強化` : "を取得"}`,
          rows:[],note:""
        };
        if (evolved) return {id,evolved,key,offer,height:184};
        const rows = offer.rows.map(({label,now,next}) => {
          const value = next == null || next === "" ? now :
            now == null || now === "" || now === "—" ? next : `${now} → ${next}`;
          return `${label} ${value ?? ""}`;
        });
        const body = label(this,-205,0,rows.join("\n"),19).setLineSpacing(3).setWordWrapWidth(475);
        const synergy = offer.note?.startsWith("シナジー発動:");
        const note = label(this,-205,0,offer.note ?? "",17,synergy ? "#ffe3a6" : "#172943",synergy)
          .setWordWrapWidth(475);
        if (synergy) note.setBackgroundColor("#62462d").setPadding(4,2);
        const height = Math.max(126,60+body.height+(offer.note ? note.height+8 : 0));
        return {id,evolved,kiwami,key,offer,body,note,height};
      });
      const total = offers.reduce((sum,{height}) => sum+height+14,0)-14;
      let top = 1105-total;
      descriptions.setScale(Math.min(1,(top-279)/Math.max(1,descriptionY-271)));
      offers.forEach(({id,evolved,kiwami,key,offer,body,note,height},i) => {
        if (evolved) {
          for (const branch of ["A","B"]) {
            const alt = branch === "B";
            const info = H.describeOffer(world,id,branch);
            const card = button(this,this.overlay,"choice-"+i+(alt ? "-b" : ""),alt ? 511 : 209,
              top+height/2,288,height,branch+"  "+info.title,() => this.pick(id,branch),
              {size:18,color:alt ? 0xa7e2db : 0xffdf99});
            card.name.setY(-66);
            if (card.name.width > 266) card.name.setScale(266/card.name.width);
            const effects = info.rows.map(row => row.label+" "+row.next);
            if (info.note) effects.unshift("★ "+info.note.split("—")[0]);
            const summary = label(this,0,15,effects.join("\n"),17,"#172943").setOrigin(0.5).setAlign("center");
            summary.setScale(Math.min(1,264/summary.width,116/summary.height));
            card.group.add(summary);
          }
          top += height+14;
          return;
        }
        const choice = button(this,this.overlay,`choice-${i}`,360,top+height/2,590,height,offer.title,
          () => this.pick(id),{size:24});
        const y = -height/2;
        choice.name.setOrigin(0,0).setPosition(-205,y+10).setWordWrapWidth(evolved ? 394 : 475);
        body.setY(y+47);
        note.setY(height/2-note.height-9);
        choice.group.add([this.add.image(-251,y+37,`icon-${kiwami ? "kiwami" : key}`).setDisplaySize(54,54),body,note]);
        top += height+14;
      });
    } else if (phase === "build-details") {
      this.showBuildDetails(world);
      this.buildTransition = {at:this.frameTime,opening:true};
    } else if (phase === "clear" || phase === "defeat") {
      this.panel(645,594);
      const endless = world.mode === "endless";
      this.centered(417,endless ? "エンドレス 結果" : phase === "clear" ? "工房防衛クリア！" :
        "ゲームオーバー",43,"#172943",true);
      const rank = endless ? (world.endlessPassed300 ? `${DATA.difficulty.duration}秒突破！` : "次はもっと遠くへ！")
        : world.bossDefeated ? "工房防衛成功！" : phase === "clear" ? "守りきった！" : "次は守る！";
      this.rank = this.centered(483,rank,38,"#a53e50",true)
        .setStroke("#e4ba85",4).setPadding(10).setRotation(-0.09);
      this.resultText = this.centered(548,"",30);
      this.centered(596,H.bossResult(world),24,"#8e3f52",true);
      this.centered(641,!endless && world.bossDefeated ? "先輩、王さままで追い返せましたっ！" : world.line,24);
      const build = makeBuild(this,70,713,44,false);
      this.overlay.add(build.root);
      syncBuild(this,build,world);
      this.resultIcons = build.icons.flat().map(({group}) => group.setVisible(false));
      this.showStamp(world);
      if (!this.gameplay.selftest) {
        button(this,this.overlay,"retry",220,869,270,72,"もう一回！",() => this.gameplay.begin());
        if (!this.gameplay.demo) button(this,this.overlay,"return-title",500,869,250,72,"タイトルへ",
          () => this.gameplay.showTitle());
      }
    }
  }

  pairs(world) {
    return Object.entries(DATA.synergies).filter(([,p]) =>
      world.enabled.has(p.weapon) || world.passives.has(p.passive) || world.choices.includes(p.weapon) || world.choices.includes(p.passive)
    ).map(([key,p]) => (world.synergies.has(key) ? "★" : "◇")+
      DATA.weapons[p.weapon].name+"進化 × "+DATA.passives[p.passive].name+
      " "+(world.passives.get(p.passive) ?? 0)+"/"+p.level+" → "+p.name).join("\n");
  }

  showBuildDetails(world) {
    const stats = H.effectiveStats(world);
    this.panel(640,1060);
    const hint = this.centered(192,this.pairs(world),18,"#185c66",true);
    if (hint.height > 120) hint.setScale(120/hint.height);
    this.centered(282,"ビルド詳細",38,"#172943",true);
    const number = H.displayNumber;
    const percent = value => `${number(value)}%`;
    const values = [
      ["火力",percent(stats.mightPct)],
      ["速度",`${number(stats.speedPx)} px/s（${percent(stats.speedPct)}）`],
      ["接触被ダメ",percent(stats.damageTakenPct)],
      ["吸引半径",`${number(stats.magnetPx)} px`],
      ["最大HP",H.playerMaxHpDisplay(world)],
      ["XP",percent(stats.xpPct)],
      ["奥義チャージ",percent(stats.ultRatePct)]
    ];
    if (world.mode === "endless") {
      values.push(["共鳴",`${stats.resonancePct < 0 ? "" : "+"}${percent(stats.resonancePct)}`]);
    }
    values.forEach(([name,value],i) => {
      const x = 64+i%2*303, y = 326+Math.floor(i/2)*53;
      this.overlay.add([
        this.add.rectangle(x+145,y+20,290,45,0xf3e3cb),
        label(this,x+10,y,name,19,"#172943",true),
        label(this,x+278,y+1,String(value),19).setOrigin(1,0)
      ]);
    });
    this.overlay.add(label(this,64,553,"武器",24,"#172943",true));
    for (const [i,{id,level,evolved,damage,dps}] of stats.weapons.entries()) {
      const name = (evolved ? H.evolutionFor(world,id) : DATA.weapons[id]).name;
      const y = 596+i*43;
      this.overlay.add([
        label(this,64,y,`${name} Lv${level}`,21),
        label(this,655,y,`ダメージ${number(damage)}・DPS約${number(dps)}`,21).setOrigin(1,0)
      ]);
    }
    if (!stats.weapons.length) this.overlay.add(label(this,64,596,"武器なし",21));
    button(this,this.overlay,"build-close",360,1002,230,60,"閉じる",
      () => this.gameplay.setBuildDetails(false));
  }

  map(world,time) {
    const overview = this.gameplay.renderWorld.overview;
    const playing = world.phase === "playing" && !this.gameplay.buildDetails;
    const wait = world.dash.ready-world.time;
    this.dashDial.setVisible(playing && !this.demoPanel?.expanded).setAlpha(wait > 0 ? 0.58 : 1);
    this.dashText.setText(wait > 0 ? wait.toFixed(1) : "ダッシュ");
    this.chapterLabel.setVisible(playing && !this.gameplay.demo && !this.warning.visible && !this.midbossWarning.visible).setText(DATA.campaign.stages[world.stage]+"  ·  "+DATA.campaign.phases[world.chapter]);
    const x = 532, y = this.gameplay.demo && this.demoPanel?.expanded && !overview ? 469 : 933, size = 148;
    this.mapBackground.setVisible(!overview);
    this.mapField.setVisible(!overview);
    this.minimap.setVisible(!overview);
    this.mapLabel.setVisible(!overview);
    this.mapPlayer.setVisible(!overview).setAlpha(world.visual.reduced ? 1 : 0.8+0.2*Math.cos(time*tau/1000));
    for (const {id,alive} of world.field?.obstacles ?? []) {
      if (alive !== undefined) this.mapCrates.get(id)?.setVisible(alive);
    }
    for (const {id,block,index} of this.mapKilns) {
      const warning = H.fieldStateAt(world.field?.kilns,id,index)?.phase === "telegraph";
      block.setFillStyle(warning ? 0xe94b41 : 0x503528).setAlpha(warning ? H.fieldPulse(world.time) : 1);
    }
    if (this.mapField.y !== y || !this.mappedWorld) {
      this.mapField.setY(y);
      this.mapBackground.clear().fillStyle(0x49343b,0.94).fillRoundedRect(x-8,y-32,size+16,size+40,12)
        .lineStyle(2,0xd5a0ae).strokeRoundedRect(x-8,y-32,size+16,size+40,12);
      this.mapLabel.setY(y-29);
    } else if (time < this.nextMap && this.mappedWorld === world) return;
    this.mappedWorld = world;
    this.nextMap = time+mapInterval;
    const g = this.minimap.clear();
    const sx = size/world.width, sy = size/world.height;
    g.lineStyle(1,0xffedc2,0.55).strokeRect(x+world.view.x*sx,y+world.view.y*sy,world.view.width*sx,world.view.height*sy);
    g.fillStyle(0xb59272);
    let dots = 0;
    for (const enemy of world.enemies.items) {
      if (!enemy.active || enemy.type === "boss" || enemy.type === "midboss") continue;
      g.fillCircle(x+clamp(enemy.x,0,world.width)*sx,y+clamp(enemy.y,0,world.height)*sy,2);
      dots++;
    }
    this.mappedBoss = world.boss;
    if (this.mappedBoss?.active) {
      this.mapBoss.setPosition(x+clamp(world.boss.x,0,world.width)*sx,y+clamp(world.boss.y,0,world.height)*sy);
      dots++;
    }
    this.mappedMidboss = world.midboss;
    if (world.midboss?.active) {
      this.mapMidboss.setPosition(x+clamp(world.midboss.x,0,world.width)*sx,y+clamp(world.midboss.y,0,world.height)*sy);
      dots++;
    }
    this.mapPlayer.setPosition(x+world.player.x*sx,y+world.player.y*sy);
    this.mapDots = dots+1;
    this.mapDraws = (this.mapDraws ?? 0)+1;
  }

  showCutin(key,words,time) {
    if (!H.presentationFlags.cutin || !this.textures.exists(key)) return;
    this.cutinImage.setTexture(key);
    const width = W*P.cutin.widthRatio;
    const height = width*this.cutinImage.height/this.cutinImage.width;
    this.cutinImage.setDisplaySize(width,height);
    this.cutinLabel.setText(words).setY(height/2-12);
    this.cutinAt = time;
  }

  syncRunPresentation(world,time,warning) {
    if (this.presentationWorld !== world) {
      this.presentationWorld = world;
      this.cutinAt = this.milestoneUntil = -Infinity;
      this.announcedBoss = this.announcedMidboss = this.lastCast = null;
      this.lastBosses = {};
      this.landed = {};
      this.spawnTimes = {};
      this.vitalsAt = {};
      this.bossIntro = null;
      this.defeatedBosses = {};
      this.passed300 = false;
    }
    const {sound} = this.gameplay;
    if (warning && this.announcedBoss !== world.bossSpawnedAt) {
      this.announcedBoss = world.bossSpawnedAt;
      sound?.playVoice("bosswarn");
    }
    if (this.midbossWarning.visible && this.announcedMidboss !== world.midbossSpawnedAt) {
      this.announcedMidboss = world.midbossSpawnedAt;
      sound?.playVoice("midbosswarn");
    }
    // 同一パスで両方が発火した場合はボスの登場を優先する。
    for (const id of ["midboss","boss"]) {
      const enemy = world[id];
      const spawnedAt = world[`${id}SpawnedAt`];
      if (spawnedAt != null && this.spawnTimes[id] !== spawnedAt) {
        this.spawnTimes[id] = spawnedAt;
        this.landed[id] = false;
        this.startBossIntro(world,id,time);
      }
      if (enemy?.active && enemy.entryLanded && !this.landed[id]) {
        this.landed[id] = true;
        sound?.play(new Set(["kill"]));
        if (world.shakeEnabled !== false && !world.visual.reduced) {
          const camera = this.gameplay.camera;
          const cap = DATA.juice?.shake?.bossKill ?? intro.landShake;
          const amplitude = Math.min(cap,Math.max(intro.landShake,world.shake > 0 ? world.shakeAmplitude : 0))/W;
          if (!camera.shakeEffect.isRunning || camera.shakeEffect.intensity.x < amplitude) {
            camera.shake(DATA.feel.shake.life*1000,amplitude,true);
          }
        }
      }
      const defeated = world[`${id}Defeated`];
      if (!world[id] && defeated && (!this.defeatedBosses[id] || this.lastBosses[id]?.hp <= 0)) {
        this.showCutin("cutin-triumph",`${DATA.enemies[id].name} 撃破！`,time);
      }
      this.lastBosses[id] = world[id];
      this.defeatedBosses[id] = defeated;
    }
    this.syncBossIntro(time);
    this.syncBossVitals(time);
    const cast = world.ult.lastFired;
    if (cast && this.lastCast !== cast) {
      this.showCutin("cutin-attack",DATA.ultimates[cast.weapon].name,time);
      sound?.playVoice("ult");
      this.lastCast = cast;
    }
    const age = (time-this.cutinAt)/1000;
    this.cutin.setVisible(H.presentationFlags.cutin && age < P.cutin.life);
    if (this.cutin.visible) {
      const progress = age/P.cutin.life;
      const slide = Math.min(1,progress*5,(1-progress)*5);
      const ease = Phaser.Math.Easing.Cubic.Out(slide);
      this.cutin.setX(W-W*P.cutin.widthRatio*ease).setAlpha(ease).setRotation(-0.06*ease).setScale(0.88+0.12*ease);
      this.cutinImage.setTint(paper.cutinTint);
    }
    if (world.mode === "endless" && world.endlessPassed300 && !this.passed300) {
      this.passed300 = true;
      this.milestoneUntil = time+DATA.v4.bossEntry*1000;
    }
    this.milestone.setVisible(time < this.milestoneUntil);
  }

  syncBuildHud(world) {
    const visible = world.phase === "playing" && !this.gameplay.buildDetails && !this.gameplay.renderWorld.overview;
    const y = this.demoPanel ? 545 : 1169;
    this.buildButton.y = y+30;
    this.buildButton.group.setY(y+30).setVisible(visible);
    const interactive = visible && Boolean(H.effectiveStats) && !this.demoPanel?.logOpen;
    if (interactive !== this.buildButton.enabled) {
      this.buildButton.enabled = interactive;
      if (interactive) this.buildButton.background.setInteractive({useHandCursor:true});
      else this.buildButton.background.disableInteractive();
    }
    this.build.root.setVisible(visible).setY(y);
    this.buildChips.setVisible(visible).setY(y);
    if (!visible) return;
    syncBuild(this,this.build,world);
    let kiwami = 0;
    for (const count of world.kiwami.values()) kiwami += count;
    this.kiwamiChip.setText(`✦ 極み ×${kiwami}`).setVisible(kiwami > 0);
    this.resonanceChip.setVisible(world.mode === "endless");
    if (this.resonanceWorld !== world || this.resonanceSteps !== world.resonanceSteps) {
      this.resonanceWorld = world;
      this.resonanceSteps = world.resonanceSteps;
      this.resonancePct = world.mode === "endless" ? H.effectiveStats?.(world)?.resonancePct : undefined;
    }
    const bonus = this.resonancePct;
    this.resonanceLabel.setText(bonus === undefined ? `共鳴 ${world.resonanceSteps}段` : `共鳴 +${bonus}%`);
    this.resonanceIcon.setX(14-this.resonanceLabel.width);
  }

  syncBuildEvents(world,time) {
    if (this.eventWorld !== world) {
      this.eventWorld = world;
      this.synergyCursor = this.fountainCursor = 0;
      this.synergyUntil = this.fountainAt = -Infinity;
    }
    if (time >= this.synergyUntil && this.synergyCursor < world.synergyEvents.length) {
      const id = world.synergyEvents[this.synergyCursor++];
      this.synergyBanner.setText(`シナジー発動！ ${DATA.synergies[id].name}`);
      this.synergyUntil = time+1600;
    }
    this.synergyBanner.setVisible(time < this.synergyUntil);
    if (time-this.fountainAt >= P.fountain.life*1000) {
      while (this.fountainCursor < world.fxEvents.length) {
        const event = world.fxEvents[this.fountainCursor++];
        if (event.type !== "fountain") continue;
        this.fountainAt = time;
        this.fountainPop.setText(`+${event.total}`);
        break;
      }
    }
    const age = (time-this.fountainAt)/1000;
    const progress = Math.min(1,age/P.fountain.life);
    this.fountainPop.setVisible(progress < 1).setAlpha(1-progress)
      .setPosition(this.level.x+this.level.width+12,this.level.y+12-24*progress);
    const pulse = Math.min(1,age/P.popLife);
    this.level.setScale(pulse < 1 ? 1+P.popScale*Math.sin(Math.PI*pulse) : 1);
  }

  syncDiscoveries(world,time,dashWarning) {
    const [evolution,synergy,kiln,vent] = this.discoveries;
    if (this.discoveryWorld !== world) {
      this.discoveryWorld = world;
      this.evolutionsSeen = new Set();
      this.synergiesSeen = new Set();
      this.kilnPhases = new Map();
      this.kilnSeen = this.ventSeen = false;
      for (const cue of this.discoveries) {
        cue.queue.length = 0;
        cue.at = -Infinity;
      }
    }
    for (const [id,state] of world.enabled) {
      if (!state.evolved || this.evolutionsSeen.has(id)) continue;
      this.evolutionsSeen.add(id);
      evolution.queue.push(`${H.evolutionFor(world,id).name} 進化！`);
    }
    for (const id of world.synergies) {
      if (this.synergiesSeen.has(id)) continue;
      this.synergiesSeen.add(id);
      synergy.queue.push(DATA.synergies[id].name);
    }
    if (!this.kilnSeen && world.field) {
      for (const [id,{phase}] of Object.entries(world.field.kilns)) {
        // Eruption lasts one fixed step, so the render can first see the return to idle.
        if (phase === "erupt" || (phase === "idle" && this.kilnPhases.get(id) === "telegraph")) {
          this.kilnSeen = true;
          kiln.queue.push("窯が噴火したよ！");
          break;
        }
        this.kilnPhases.set(id,phase);
      }
    }
    if (!this.ventSeen && world.field && Object.values(world.field.vents).some(
      state => state.phase === "erupt" || state.spawned > 0
    )) {
      this.ventSeen = true;
      vent.queue.push("星屑が吹き出したよ！");
    }
    const visible = this.build.root.visible;
    const calloutY = this.buildButton.y+68;
    kiln.text.setY(calloutY);
    vent.text.setY(calloutY);
    this.discoveryEdge.clear();
    for (const cue of this.discoveries) {
      if (visible && cue.queue.length && time-cue.at >= cue.life*1000) {
        cue.text.setText(cue.queue.shift());
        cue.at = time;
      }
      const progress = (time-cue.at)/(cue.life*1000);
      const glow = cue === evolution ? 0.18 : cue === synergy ? 0.24 : 0;
      cue.text.setVisible(visible && progress < 1)
        .setAlpha(clamp((1-progress)*4,0,1)*(glow ? 1 : 0.85));
      if (cue.text.visible && glow && !world.visual.reduced && !dashWarning) {
        this.discoveryEdge.lineStyle(8,0xffd700,glow*(1-progress)).strokeRect(0,0,W,V);
      }
    }
  }

  sync(world,time,elapsed) {
    this.frameTime = time;
    this.syncRunBeat(world,time);
    const holdsResult = Boolean(this.runBeat?.holdsResult);
    if (this.holdsResult !== holdsResult || this.shownBuildDetails !== this.gameplay.buildDetails || this.shownPhase !== world.phase || this.choiceVersion !== world.choiceVersion || this.shownWorld !== world) {
      const closingBuild = this.shownBuildDetails && !this.gameplay.buildDetails &&
        this.shownWorld === world && world.phase === "playing" && !holdsResult;
      this.holdsResult = holdsResult;
      this.shownPhase = world.phase;
      this.shownBuildDetails = this.gameplay.buildDetails;
      this.choiceVersion = world.choiceVersion;
      this.shownWorld = world;
      if (closingBuild) {
        const close = this.buttons.get("build-close");
        close.enabled = false;
        close.background.disableInteractive();
        this.buildTransition = {at:time,opening:false,alpha:this.overlay.alpha};
      } else {
        this.phase(world);
      }
    }
    if (this.buildTransition) {
      const {at,opening,alpha} = this.buildTransition;
      const progress = world.visual.reduced ? 1 : clamp((time-at)/(buildFade*1000),0,1);
      this.overlay.setAlpha(opening ? Math.max(0.05,progress) : alpha*(1-progress));
      if (progress === 1) {
        this.buildTransition = null;
        if (!opening) this.phase(world);
      }
    }
    const {visual,player} = world;
    const remaining = Math.ceil(DATA.difficulty.duration-world.time);
    const endless = world.mode === "endless";
    const urgent = !endless && !this.gameplay.demo && remaining <= P.countdown;
    const seconds = Math.floor(world.time);
    const clock = endless ? [Math.floor(seconds/60),seconds%60].map(value =>
      String(value).padStart(2,"0")).join(":") : this.gameplay.demo ? `${seconds}秒`
      : urgent ? `あと${remaining}秒` : `${seconds} / ${DATA.difficulty.duration}秒`;
    const terminal = world.phase === "clear" || world.phase === "defeat";
    this.demoPanel?.root.setVisible(!this.gameplay.buildDetails && !terminal && (!world.game || world.phase === "playing"));
    if (urgent && remaining !== this.remaining) this.clockPop = P.popLife;
    this.remaining = remaining;
    this.clockPop = Math.max(0,(this.clockPop ?? 0)-elapsed);
    this.clock.setText(clock)
      .setColor(urgent ? "#a53e50" : "#172943")
      .setScale(urgent ? 1+P.popScale*Math.sin(Math.PI*this.clockPop/P.popLife) : 1);
    if (this.hpWorld !== world) {
      this.displayHp = visual.displayHp;
      this.displayXp = visual.displayXp;
      this.hpWorld = world;
      this.lastHudReviveAt = null;
      this.hpGhost = this.previousHp = player.hp;
      this.healAt = -Infinity;
    }
    const revived = world.reviveAt !== this.lastHudReviveAt;
    this.lastHudReviveAt = world.reviveAt;
    if (revived) {
      this.displayHp = this.hpGhost = player.hp;
      this.healAt = -Infinity;
    } else {
      this.displayHp = player.hp === 0 ? 0 : this.displayHp+(player.hp-this.displayHp)*P.hpFollow;
      if (player.hp > this.previousHp) {
        this.healAt = time;
        this.hpGhost = player.hp;
      } else {
        this.hpGhost = player.hp+(this.hpGhost-player.hp)*Math.exp(-hudStyle.ghostFollow*elapsed);
      }
    }
    this.previousHp = player.hp;
    const needed = H.xpNeeded(world.level), fraction = clamp(world.xp/needed,0,1);
    this.displayXp += (fraction-this.displayXp)*P.xpFollow;
    this.hp.setText(`HP ${H.playerHpDisplay(world)}/${H.playerMaxHpDisplay(world)}`);
    this.level.setText(`Lv ${world.level} ・ 星屑 ${world.xp}/${needed}`);
    this.kills.setText(`撃破 ${world.kills}`);
    this.syncBuildHud(world);
    this.syncBuildEvents(world,time);
    this.bars.clear();
    bar(this.bars,108,69,306,16,clamp(this.displayHp/player.maxHp,0,1),
      visual.hpFlash > 0 && !visual.reduced ? 0xffefe3 : 0xc45c72,
      clamp(this.hpGhost/player.maxHp,0,1),hudStyle.ghostColor,hudStyle.ghostAlpha);
    if (time-this.healAt < hudStyle.healFlashLife*1000 && !visual.reduced) {
      this.bars.lineStyle(2,0x86db78).strokeRoundedRect(108,69,306,16,8);
      this.bars.fillStyle(0x86db78,0.45).fillRect(110,71,302*clamp(this.displayHp/player.maxHp,0,1),12);
    }
    if (fraction >= P.xpGlow) this.bars.fillStyle(0xffd870,0.32).fillRoundedRect(325,100,237,23,9);
    bar(this.bars,330,105,227,13,this.displayXp,fraction >= P.xpGlow ? 0xffd870 : 0x90a36d);
    if (fraction >= 1-hudStyle.xpShineAt && !visual.reduced) {
      const width = 223*this.displayXp;
      const scan = (time%1000)/1000*(width+12)-12;
      const left = Math.max(0,scan), right = Math.min(width,scan+12);
      if (right > left) this.bars.fillStyle(0xffffff,0.45).fillRect(332+left,108,right-left,7);
    }
    const evolved = Array.from(world.enabled.values()).some(state => state.evolved);
    const charge = clamp(world.ult.charge/world.ult.max,0,1);
    this.ultLabel.setText(evolved ? "奥義" : "奥義 ・ 進化で解放").setAlpha(evolved ? 1 : 0.5);
    this.ultBar.clear().setAlpha(evolved ? 1 : 0.5);
    if (evolved) {
      this.ultBar.fillStyle(0xffcb61,0.65*charge**4).fillRoundedRect(321,123,245,19,9);
    }
    bar(this.ultBar,330,127,227,11,charge,0xe9a145);
    const face = visual.damage > 0 ? "face-damage" : visual.happy > 0 ? "face-happy" : "face-normal";
    if (face !== this.face.texture.key && this.textures.exists(face)) this.face.setTexture(face).setDisplaySize(65,65);
    this.combo.setVisible(visual.showCombo && visual.combo > 0);
    if (this.combo.visible) this.combo.setText(`${visual.combo}コンボ`)
      .setScale(1+P.popScale*Math.sin(Math.PI*visual.comboPop/P.popLife));
    const status = H.encounterStatus(world,this.encounter);
    this.syncPhaseTint(world);
    this.syncMidbossBar(world);
    this.warning.setVisible(status.warning);
    this.rush.setVisible(status.rush);
    this.boss.setText(world.boss?.enraged ? "大焦げゴーレム王・紅蓮" : DATA.enemies.boss.name).setVisible(status.boss);
    this.bossBar.clear().setVisible(status.boss);
    const boss = world.boss, bossData = DATA.enemies.boss;
    const dashWarning = world.phase === "playing" && status.boss &&
      world.time >= boss.dashStart-bossData.warning && world.time < boss.dashStart;
    const dashBright = dashWarning && Math.floor(world.time*bossData.blinkHz*2)%2 === 0;
    this.dashEdge.setVisible(dashWarning);
    this.dashWarning.setVisible(dashWarning);
    if (dashWarning) {
      const dx = (boss.x-player.x)/W, dy = (boss.y-player.y)/V;
      const thickness = 20;
      if (Math.abs(dx) >= Math.abs(dy)) {
        this.dashEdge.setPosition(dx < 0 ? thickness/2 : W-thickness/2,V/2).setDisplaySize(thickness,V);
      } else {
        this.dashEdge.setPosition(W/2,dy < 0 ? thickness/2 : V-thickness/2).setDisplaySize(W,thickness);
      }
      this.dashEdge.setAlpha(dashBright ? 0.88 : 0.23);
    }
    if (status.boss) {
      bossBar(this.bossBar,boss.hp,boss.maxHp ?? bossData.hp,visual.bossGhost,dashBright ? dashRed : pink);
    }
    const warnings = this.crowWarnings.clear();
    for (const warning of world.crowWarnings.items) if (warning.active) {
      const dx = Math.cos(warning.angle), dy = Math.sin(warning.angle);
      const x = dx > 0.5 ? 12 : dx < -0.5 ? W-12 : clamp(warning.x-warning.flightLeft,12,W-12);
      const y = dy > 0.5 ? 12 : dy < -0.5 ? V-12 : clamp(warning.y-warning.flightTop,12,V-12);
      arrow(warnings,x,y,dx,dy);
    }
    this.syncEventWarnings(world,warnings,status.rush);
    this.syncRunPresentation(world,time,status.warning);
    this.syncDiscoveries(world,time,dashWarning);
    const low = !visual.reduced && player.hp/player.maxHp < P.lowHp;
    this.vignette.setAlpha(low ? (1+Math.cos(world.time*tau/P.vignettePeriod))/2*P.vignetteAlpha : 0);
    this.edge.clear();
    if (!visual.reduced && visual.hpFlash > 0) this.edge.lineStyle(22,0xbd3148,
      0.62*visual.hpFlash/P.hpFlash).strokeRect(0,0,W,V);
    if (!visual.reduced && visual.levelFlash > 0) {
      const fade = visual.levelFlash/P.levelLife;
      this.edge.lineStyle(P.levelRingWidth*fade,0xfff3c2,fade*P.levelRingAlpha).strokeRect(0,0,W,V);
    }
    this.levelEdge.clear();
    if (this.levelWorld !== world) this.levelEdgeAt = -Infinity;
    if (visual.levelFlash > 0 && (this.levelWorld !== world || world.level !== this.glowLevel ||
        visual.levelFlash > this.previousLevelFlash)) this.levelEdgeAt = time;
    this.levelWorld = world;
    this.glowLevel = world.level;
    this.previousLevelFlash = visual.levelFlash;
    const glow = 1-(time-this.levelEdgeAt)/(bookend.levelEdgeLife*1000);
    if (!visual.reduced && glow > 0) {
      for (let width = 24; width >= 4; width -= 4) {
        this.levelEdge.lineStyle(width,0xffd466,bookend.levelEdgeAlpha*glow/6).strokeRect(0,0,W,V);
      }
    }
    this.comment.setText(H.commentaryLine(world));
    this.comment.setVisible(Boolean(this.comment.text) && !this.gameplay.demo && world.phase === "playing");
    this.map(world,time);
    this.mapBoss.setVisible(!this.gameplay.renderWorld.overview && Boolean(boss?.active && this.mappedBoss === boss)).setAlpha(dashWarning && !dashBright ? 0.25 : 1);
    this.mapMidboss.setVisible(!this.gameplay.renderWorld.overview && Boolean(world.midboss?.active && this.mappedMidboss === world.midboss));
    this.demoPanel?.sync(world,time);
    if (this.resultText) {
      this.resultAt ??= time;
      const previousAge = this.resultAge;
      this.resultAge = (time-this.resultAt)/1000;
      this.resultIcons.forEach((icon,index) => {
        icon.setVisible(visual.reduced || this.resultAge >= index*show.resultsRevealStep);
      });
      const progress = clamp(this.resultAge/bookend.countUpSeconds,0,1);
      const landing = clamp(this.resultAge/stampLife,0,1);
      this.stamp.setScale(1+0.7*(1-landing)**2).setAlpha(Math.min(1,landing*5));
      if (previousAge < stampLife && this.resultAge >= stampLife) this.gameplay.sound?.play(new Set(["level"]));
      this.resultText.setText(H.gameRecord(world,progress));
      this.rank.setScale(1+0.42*Math.max(0,1-progress*4)).setAlpha(Math.min(1,progress*8));
    }
    if (this.report && (!this.reportAt || time >= this.reportAt || this.reportPhase !== world.phase)) {
      this.reportAt = time+250;
      this.reportPhase = world.phase;
      this.updateReport(world);
    }
  }

  updateReport(world) {
    const checks = this.gameplay.assertions;
    if (!checks) return;
    if (!this.gameplay.demo) {
      const view = this.gameplay.renderWorld;
      const moved = Math.hypot(view.target.x-world.width/2,view.target.y-world.height/2);
      const camera = this.gameplay.camera;
      const dx = camera.scrollX-(world.width-W)/2, dy = camera.scrollY-(world.height-V)/2;
      const playerDx = world.player.x-world.width/2, playerDy = world.player.y-world.height/2;
      this.followed ||= moved > 80 && Math.hypot(dx,dy) > 10 && dx*playerDx+dy*playerDy > 0;
    }
    const live = [
      {name:"ワールドクランプ",passed:this.clamped ??= H.checkWorldClamp()},
      {name:"ミニマップ描画",passed:this.mapDraws > 0 && this.mapDots > 0}
    ];
    if (!this.gameplay.demo) live.unshift({name:"カメラ追従",passed:Boolean(this.followed)});
    this.reportResults = [...checks,...live];
    const done = world.phase === "clear" || world.phase === "defeat" || this.gameplay.demo;
    const failures = this.reportResults.filter(result => !result.passed);
    const mode = this.gameplay.demo ? "デモ自己検証" : `自動プレイ ${done ? "完走" : "実行中"}`;
    this.report.setText(`シード ${this.gameplay.seed} ／ ${mode}\n`+
      `${H.gameRecord(world)} ／ ヒットストップ ${world.pausedTime.toFixed(2)}秒\n`+
      `${world.bossSpawnedAt === null ? "ボス出現未到達" : `ボス出現 ${world.bossSpawnedAt.toFixed(1)}秒`}\n`+
      `不変条件 ${this.reportResults.length-failures.length}/${this.reportResults.length} PASS\n`+
      (failures.length ? failures.map(failure => `FAIL ${failure.name} ${failure.message ?? ""}`).join("\n")+"\n" : "")+
      `致命的エラーなし ／ 非致命的ログ ${H.errors.nonFatal}件`);
  }
}

Object.assign(H,{UIScene,label,button,paperPanel});
}
