"use strict";

{
const {DATA, presentation:P, clamp, tau, enemyPose} = Hoshikuzu;
const anim = DATA.anim;
const stageColors = [0x40b9ae,0xff893e,0x334bb0];
const stageAlphas = [0.15,0.22,0.39];
const motionStyle = DATA.graphics.motion;
const bobFamily = {split:"slime",mini:"slime",midboss:"boss"};
const props = DATA.show?.props ?? {};
const {
  smokeCap = 0, smokeInterval = 1, smokeLife = 1, smokeRise = 0,
  motes = 0, moteSize = [0,0], moteDrift = 0, moteParallax = 1,
  lanternPositions = [], lanternGlowMax = 0, lanternPeriod = 1, lanternSway = 0
} = props;
const palettes = P.tintPhases[0]?.name ? P.tintPhases : [
  {until:60,name:"morning",color:0x000000,alpha:0},
  {until:120,name:"golden",color:0xd9a441,alpha:0.05},
  {until:200,name:"amber",color:0xc96a2e,alpha:0.08},
  {until:260,name:"dusk",color:0x6a3560,alpha:0.12},
  {until:Infinity,name:"night",color:0x1d1440,alpha:0.17}
];
const blendSeconds = DATA.show?.palette?.blendSeconds ?? 8;
const halfBlend = blendSeconds/2;

function mixColor(from,to,progress) {
  let color = 0;
  for (let shift = 0; shift <= 16; shift += 8) {
    const start = (from >> shift) & 255, end = (to >> shift) & 255;
    color |= Math.round(start+(end-start)*progress) << shift;
  }
  return color;
}

Hoshikuzu.paletteAt = function paletteAt(world,overrideName) {
  const {time} = world;
  const forced = palettes.find(phase => phase.name === overrideName);
  const index = palettes.findIndex(phase => time < phase.until);
  const target = forced ?? palettes[index] ?? palettes.at(-1);
  const {name,alpha:cap} = target;
  let {color,alpha} = target;
  if (!forced) {
    const boundary = palettes.findIndex((phase,i) =>
      i < palettes.length-1 && Math.abs(time-phase.until) < halfBlend);
    if (boundary >= 0) {
      const from = palettes[boundary], to = palettes[boundary+1];
      const blend = (time-from.until+halfBlend)/blendSeconds;
      color = mixColor(from.color,to.color,blend);
      alpha = from.alpha+(to.alpha-from.alpha)*blend;
    }
  }
  if (world.boss?.active) {
    const pulse = (1+Math.sin(time*tau/DATA.animation.breathPeriod))/2;
    alpha = name === "night" ? Math.max(cap-0.05,alpha-0.05*pulse) : alpha+0.03*pulse;
  }
  return {name,color,alpha:Math.min(alpha,cap)};
};

const GOLD = 0xd9a441;
const INK = 0x3a2f2a;
const slimeSize = 44;
const particleLimit = 180;
const numberLimit = 24;
const numberWindow = 0.1;
const frameWeight = 2/(30+1);
const numberStyle = DATA.juice?.numbers ?? {popFrom:0.6,popTime:0.08,bigDamage:40,bigColor:"#d9a441",bigFontSize:17};
const invulnBlink = DATA.juice?.invulnBlink ?? {};
const enemyArt = {
  slime:{size:slimeSize,walk:"slime"},
  split:{size:slimeSize*1.3,walk:"slime",tint:"rgba(75,36,20,0.42)"},
  mini:{size:slimeSize*0.55,walk:"slime"},
  golem:{size:84,walk:"golem"},
  charger:{size:46,pose:"enemy-charger"},
  spitter:{size:50,pose:"enemy-spitter"},
  splitgolem:{size:66,pose:"enemy-splitgolem"},
  minigolem:{size:84*(DATA.enemies.minigolem?.radius ?? 12)/DATA.enemies.golem.radius,
    pose:"enemy-golem",tint:"rgba(75,36,20,0.25)"},
  rice:{size:32},
  crow:{size:DATA.enemies.crow.size},
  midboss:{size:DATA.enemies.midboss.size},
  boss:{size:DATA.enemies.boss.size}
};

const [minBob,maxBob] = anim.enemyBobPx;
for (const [type,art] of Object.entries(enemyArt)) {
  art.hz = anim.enemyBobHz[bobFamily[type] ?? type];
  art.bob = minBob+(maxBob-minBob)*clamp((art.size-32)/52,0,1);
  art.phaseOffset = Array.from({length:DATA.limits.enemies},(_,index) => index/(art.hz*tau));
  // Include the full rotated sprite, elite scale, glow, bob, shake and hit/recoil offsets.
  art.cullRadius = Math.max(22,art.size*Math.max(1,DATA.events.elite.scale)*
    (1+anim.bossIdle.breath)*Math.SQRT1_2+art.bob+2*anim.flinch.distance+
    (DATA.enemies[type].warningShake ?? 0)+2);
}
const gemPhases = Array.from({length:DATA.limits.dust},(_,i) => sample((i+1)*14191));
const buildIconKeys = Object.fromEntries(Object.keys(anim.weaponColors).map(id => [id,`icon-${id}`]));
const buildIconCount = Object.keys(buildIconKeys).length-1;
const orbitOffsets = Array.from({length:buildIconCount+1},(_,count) =>
  Array.from({length:count},(_,i) => ({sin:Math.sin(i*tau/count),cos:Math.cos(i*tau/count)})));
const floatOffsets = Array.from({length:buildIconCount},(_,i) => ({sin:Math.sin(i),cos:Math.cos(i)}));

function bakeTint(textures,pose,tint,suffix = "-split") {
  const key = pose+suffix;
  if (!textures.exists(pose) || textures.exists(key)) return;
  const source = textures.get(pose), image = source.getSourceImage();
  const texture = textures.createCanvas(key,image.width,image.height);
  const ctx = texture.context;
  ctx.drawImage(image,0,0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = tint;
  ctx.fillRect(0,0,image.width,image.height);
  for (const name of source.getFrameNames()) {
    const {cutX,cutY,cutWidth,cutHeight} = source.get(name);
    texture.add(name,0,cutX,cutY,cutWidth,cutHeight);
  }
  texture.refresh();
}

const starPoints = Array.from({length:10},(_,i) => {
  const angle = i*Math.PI/5, scale = i%2 ? 0.56 : 1;
  return {x:Math.cos(angle)*scale,y:Math.sin(angle)*scale};
});

function star(graphics,x,y,r,angle,color,alpha = 1,outline = false) {
  graphics.fillStyle(color,alpha).beginPath();
  const cos = Math.cos(angle)*r, sin = Math.sin(angle)*r;
  for (const point of starPoints) {
    graphics.lineTo(x+(cos*point.x-sin*point.y),y+(sin*point.x+cos*point.y));
  }
  graphics.closePath().fillPath();
  if (outline) graphics.lineStyle(1,INK,alpha).strokePath();
}
function wedge(graphics,x,y,r,angle,spread,color,alpha = 1,outline = false) {
  graphics.fillStyle(color,alpha).beginPath().moveTo(x,y);
  graphics.arc(x,y,r,angle-spread/2,angle+spread/2).closePath().fillPath();
  if (outline) graphics.lineStyle(1,INK,alpha).strokePath();
}
function ring(graphics,x,y,r,color,alpha,width) {
  if (r > 0) graphics.lineStyle(width,color,alpha).strokeCircle(x,y,r);
}

function display(image,key,x,y,size,alpha = 1,angle = 0,sx = 1,sy = sx,frame) {
  if (image.texture.key !== key) image.setTexture(key,frame);
  else if (frame !== undefined && image.frame.name !== frame) image.setFrame(frame);
  const scale = size/Math.max(image.width,image.height);
  image.setPosition(x,y).setScale(scale*sx,scale*sy).setAlpha(alpha).setRotation(angle).setVisible(true);
}

function weaponColor(id,evolved) {
  return evolved ? anim.evolvedColor : anim.weaponColors[id].main;
}

// Sample Phaser's frames on the simulation clock so pauses and slow motion also hold the pose.
function animationFrame(animation,time,frameRate = animation.frameRate) {
  const index = Math.floor(time*frameRate)%animation.frames.length;
  return animation.frames[index].textureFrame;
}

function pool(scene,count,depth,number = false) {
  const group = scene.add.group({maxSize:count});
  const children = group.getChildren();
  for (let i = 0; i < count; i++) {
    const object = number ? scene.add.text(0,0,"",{
      fontFamily:"sans-serif",fontStyle:"bold",fontSize:DATA.feel.numbers.fontSize,color:"#3a2f2a",
      stroke:"#fff",strokeThickness:3
    }).setOrigin(0.5,1) : scene.add.image(0,0,"__WHITE");
    group.add(object.setDepth(depth).setVisible(false).setActive(false));
  }
  return children;
}

// Stable visual variations do not consume the simulation's random stream.
function sample(seed) {
  return (Math.imul(seed ^ (seed >>> 16),0x45d9f3b) >>> 0)/0x100000000;
}

function obstacleType(obstacle) {
  return obstacle.type ?? obstacle.kind;
}

function stateAt(states,id,index) {
  if (Array.isArray(states)) {
    const indexed = states[index];
    if (indexed && (indexed.id === id || indexed.id == null)) return indexed;
    return states.find(state => state.id === id);
  }
  return states instanceof Map ? states.get(id) : states?.[id];
}

function fieldPulse(time) {
  return 0.65+0.35*Math.sin(time*22);
}

function bakeTable(scene) {
  if (scene.textures.exists("table")) return;
  const art = scene.make.graphics({add:false});
  art.fillStyle(0x634934,0.22).fillEllipse(51,76,92,22);
  art.fillStyle(0x875b42).fillRoundedRect(3,34,94,44,6);
  art.fillStyle(0xb8855c).fillRoundedRect(3,24,94,33,6);
  art.lineStyle(3,0x986e50).lineBetween(7,41,93,41);
  art.fillStyle(0xf4d898).fillCircle(41,33,6).fillCircle(58,37,5);
  art.generateTexture("table",100,92);
  art.destroy();
}

function bakeWorkshopFloor(scene,width,height) {
  if (scene.textures.exists("workshop-floor")) return;
  const {size,marks,board,floor,joints,boards,wash:colors,flecks,scorchScale,dustScale} = DATA.graphics.field;
  const texture = scene.textures.createCanvas("workshop-floor",size,size);
  const ctx = texture.getContext();
  const ground = ctx.createLinearGradient(0,0,size,size);
  floor.forEach((color,index) => ground.addColorStop(index/(floor.length-1),color));
  ctx.fillStyle = ground;
  ctx.fillRect(0,0,size,size);
  ctx.save();
  ctx.scale(size/width,size/height);
  // Stagger the joints and vary the wash across individual boards.
  for (let y = 0; y < height; y += board) {
    for (let x = -(y/board%3)*board; x < width; x += board*3) {
      const tone = sample(x*2957+y*709);
      ctx.fillStyle = boards[Number(tone > 0.5)];
      ctx.fillRect(x,y,board*3-3,board-2);
      ctx.strokeStyle = joints;
      ctx.strokeRect(x,y,board*3,board);
    }
  }
  for (const {x,y,w = 76,h = 76,type} of DATA.field.obstacles) {
    const kiln = type === "kiln";
    const radius = w*(kiln ? scorchScale : dustScale);
    const wash = ctx.createRadialGradient(x,y+h*0.24,0,x,y+h*0.24,radius);
    wash.addColorStop(0,colors[Number(!kiln)]);
    wash.addColorStop(1,colors[2]);
    ctx.fillStyle = wash;
    ctx.fillRect(x-radius,y+h*0.24-radius,radius*2,radius*2);
  }
  for (let i = 1; i <= marks; i++) {
    const source = DATA.field.obstacles[i%DATA.field.obstacles.length];
    const spread = (source.w ?? 76)*(source.type === "kiln" ? 2 : 1.5);
    const x = i%3 ? source.x+(sample(i*8723)-0.5)*spread : sample(i*2371)*width;
    const y = i%3 ? source.y+(sample(i*3413)-0.3)*spread : sample(i*1117)*height;
    const radius = 1+sample(i*7919)*4;
    ctx.fillStyle = flecks[Number(i%4 === 0)];
    ctx.fillRect(x,y,radius*2,radius);
  }
  ctx.restore();
  texture.refresh();
}

class WorldView {
  constructor(scene,world) {
    const params = new URLSearchParams(location.search);
    if (params.has("perf")) this.measurePerformance();
    else if (params.has("demo")) window.__perfSplit ??= {};
    this.perfSplit = params.has("perf") || params.has("demo") ? window.__perfSplit : null;
    this.qualityLocked = this.perfSplit !== null && params.has("lockQualityLevel0");
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.camera.setBounds(0,0,world.width,world.height).setBackgroundColor(0xf7f0e1);
    this.lighting = new Hoshikuzu.WorkshopLight(scene,this.camera);
    this.bg = scene.add.tileSprite(0,0,world.width,world.height,
      scene.textures.exists("bg-pattern") ? "bg-pattern" : "__WHITE").setOrigin(0).setAlpha(0.18).setDepth(-10);
    this.bg.setTileScale(320/this.bg.frame.width,320/this.bg.frame.height);
    if (this.lighting.webgl) {
      bakeWorkshopFloor(scene,world.width,world.height);
      this.ground = scene.add.image(0,0,"workshop-floor").setOrigin(0)
        .setDisplaySize(world.width,world.height).setDepth(-9.75);
      this.bg.setVisible(false);
    }
    bakeTable(scene);
    this.floorMarks = scene.add.graphics().setDepth(-9);
    this.decals = [];
    this.decalCursor = 0;
    this.enemyTextures = new Map();
    this.aura = scene.add.graphics().setDepth(0.6);
    this.buildIcons = pool(scene,buildIconCount,3.5);
    // Keep icon coordinates in world space so their frames and pips share an origin.
    scene.add.container(0,0,this.buildIcons).setDepth(0.7);
    this.buildWeapons = [];
    this.g = scene.add.graphics().setDepth(1);
    this.glints = scene.add.graphics().setDepth(6.1);
    this.air = scene.add.graphics().setDepth(-8.8);
    this.screenLight = scene.add.rectangle(360,640,720,1280,0xffefc6,0)
      .setScrollFactor(0).setDepth(13);
    this.warnings = scene.add.graphics().setDepth(16);
    this.midbossGlow = scene.add.graphics().setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
    this.over = scene.add.graphics().setDepth(9);
    this.bombFlash = scene.add.graphics().setDepth(12).setScrollFactor(0);
    this.target = scene.add.zone(world.player.x,world.player.y,1,1);
    this.camera.startFollow(this.target,false,DATA.WORLD.cameraLerp,DATA.WORLD.cameraLerp);
    this.player = scene.add.image(0,0,"__WHITE").setDepth(8);
    this.bossWalk = scene.anims.get("enemy-boss-walk");
    this.playerWalk = scene.anims.get("player-walk");
    this.enemyWalk = {
      slime:scene.anims.get("enemy-slime-walk"),
      golem:scene.anims.get("enemy-golem-walk")
    };
    bakeTint(scene.textures,"enemy-slime",enemyArt.split.tint);
    bakeTint(scene.textures,"enemy-slime-walk",enemyArt.split.tint);
    bakeTint(scene.textures,"enemy-golem",enemyArt.minigolem.tint);
    for (const [suffix,color] of [["-marimba",anim.weaponColors.marimba.main],["-evolved",anim.evolvedColor]]) {
      bakeTint(scene.textures,"fx-note",`#${color.toString(16).padStart(6,"0")}`,suffix);
    }
    this.levelup = scene.add.image(0,0,"__WHITE").setDepth(10);
    this.enemies = pool(scene,DATA.limits.enemies,4);
    this.dissolves = pool(scene,DATA.limits.enemies,2);
    this.bursts = pool(scene,DATA.v4.burstCapacity,5);
    this.notes = pool(scene,P.noteCapacity,2);
    this.shotNotes = pool(scene,DATA.limits.shots,3);
    this.gems = pool(scene,DATA.limits.dust,6);
    this.gemGlows = pool(scene,DATA.limits.dust,5);
    this.ultGlows = pool(scene,DATA.ultimates.orb.count+12,0);
    for (const glow of this.gemGlows) glow.setBlendMode(Phaser.BlendModes.ADD);
    for (const glow of this.ultGlows) glow.setBlendMode(Phaser.BlendModes.ADD);
    this.falls = pool(scene,DATA.ultimates.orb.count*2,5);
    this.frost = pool(scene,DATA.limits.enemies,4.1);
    this.frostUsed = 0;
    this.ultGlowUsed = 0;
    this.gemGlowUsed = 0;
    this.revive = scene.add.image(0,0,"fx-levelup").setDepth(10);
    this.snow = pool(scene,60,12);
    for (let i = 0; i < this.snow.length; i++) {
      this.snow[i].setTexture("glow-dot").setScrollFactor(0)
        .setDisplaySize(4+sample(14191*(i+1))*12,4+sample(14191*(i+1))*12);
    }
    this.snowVignette = scene.add.image(0,0,"snow-vignette").setOrigin(0).setScrollFactor(0).setDepth(12)
      .setDisplaySize(this.camera.width,this.camera.height).setVisible(false);
    this.heals = pool(scene,DATA.limits.enemies,6);
    this.bombs = pool(scene,DATA.items.bomb.capacity,6);
    this.enemyShots = pool(scene,DATA.limits.enemyShots,7);
    this.numbers = pool(scene,DATA.feel.numbers.capacity,11,true);
    this.numberHits = [];
    this.numberGroups = Array.from({length:numberLimit},() => ({}));
    const mote = scene.make.graphics({add:false});
    star(mote,16,16,15,0,GOLD);
    mote.generateTexture("gold-particle",32,32);
    mote.destroy();
    Hoshikuzu.bakeWorkshopLight(scene.textures);
    const particleArt = scene.game.renderer.type === Phaser.WEBGL ? "workshop-light" : "gold-particle";
    this.particles = scene.add.particles(0,0,particleArt,{
      emitting:false,maxAliveParticles:particleLimit,
      lifespan:motionStyle.life,speed:{min:motionStyle.speedMin,max:motionStyle.speedMax},
      scale:{start:particleArt === "workshop-light" ? motionStyle.particleScale : 0.18,end:0},
      alpha:{start:0.8,end:0,ease:"Quad.Out"},tint:motionStyle.particleTint,
      rotate:{min:0,max:360}
    }).setDepth(7).setBlendMode(particleArt === "workshop-light" ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL);
    // Phaser counts reserved particles toward maxParticles, even when they are dead.
    this.particles.reserve(particleLimit);
    const {life,rise} = P.fountain;
    this.fountain = scene.add.particles(0,0,this.texture("gem"),{
      emitting:false,maxAliveParticles:particleLimit,
      lifespan:life*1000,gravityY:2*rise/life,
      speedX:{min:-rise/2,max:rise/2},speedY:{min:-rise,max:-rise*0.6},
      scale:{start:0.4,end:0.15},alpha:{start:1,end:0},rotate:{min:0,max:360}
    }).setDepth(8);
    this.fountain.reserve(particleLimit);
    this.createField();
    this.createFieldDecor();
    this.burstIds = new Uint32Array(DATA.v4.burstCapacity);
    this.reset(world);
  }

  createField() {
    const scene = this.scene, field = DATA.field;
    const textures = {kiln:"prop-kiln",crate:"prop-crates",sack:"prop-sacks",table:"table",sign:"prop-sign"};
    const floor = scene.add.graphics().setDepth(-9.5).setVisible(!this.ground);
    this.legacyFloor = floor;
    const tile = 160, {width,height} = this.camera.getBounds();
    for (let y = 0; y < height; y += tile) {
      const offset = (y/tile%2)*tile/2;
      for (let x = -offset; x < width; x += tile) {
        const shade = sample(Math.floor(x+1)*317+y*13);
        floor.fillStyle(0x89654f,0.025+shade*0.035).fillRect(x+1,y+1,tile-2,tile-2);
      }
      floor.lineStyle(1,0x89654f,0.09).lineBetween(0,y,width,y);
    }
    let kilnIndex = 0;
    this.obstacles = (field?.obstacles ?? []).map((obstacle,index) => {
      const {id,x,y,w,h} = obstacle, type = obstacleType(obstacle);
      const image = scene.add.image(x,y,textures[type]).setDepth(-6).setDisplaySize(w || 76,h || 76);
      const view = {id,index,type,image,contact:this.lighting.addShadow(x,y+(h ?? 76)*DATA.graphics.field.contactY,w ?? 76,h ?? 76)};
      if (type === "crate") {
        view.crack = scene.add.graphics({x,y}).setDepth(-5).setVisible(false);
        view.crack.lineStyle(2,0x392219).beginPath().moveTo(-w*0.24,-h*0.21)
          .lineTo(-w*0.07,-h*0.05).lineTo(-w*0.15,h*0.06).lineTo(w*0.12,h*0.19).strokePath();
      } else if (type === "kiln") {
        const {kilnWidth,kiln} = DATA.graphics.light;
        this.lighting.addSource(x,y+h*0.18,kilnWidth,kiln);
        const radius = field.kilnGimmick?.radius ?? 160;
        view.kilnIndex = kilnIndex++;
        view.warning = scene.add.circle(x,y,radius,0xf54831,0.13).setDepth(-8);
        view.wave = scene.add.circle(x,y,radius,0xffb047,0.22).setDepth(-7);
        view.flash = scene.add.image(x,y,"glow-dot").setDisplaySize(w*2.4,h*2.4).setTint(0xffc16a)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(-5);
      }
      return view;
    });
    this.vents = (field?.vents ?? []).map(({id,x,y},index) => {
      const marker = scene.add.circle(x,y,20,0x51382a).setStrokeStyle(3,0xb88358).setDepth(-8);
      const grate = scene.add.graphics({x,y}).setDepth(-7);
      grate.lineStyle(2,0xb88358).lineBetween(-14,0,14,0).lineBetween(0,-14,0,14)
        .lineBetween(-9,-10,-9,10).lineBetween(9,-10,9,10);
      const glow = scene.add.image(x,y,"glow-dot").setDisplaySize(70,70).setTint(0xffdc81)
        .setBlendMode(Phaser.BlendModes.ADD).setDepth(-6);
      const stars = Array.from({length:8},() => scene.add.image(x,y,"gold-particle").setDepth(6));
      return {id,index,x,y,marker,glow,stars};
    });
  }

  createFieldDecor() {
    const scene = this.scene;
    this.kilns = DATA.field.obstacles.filter(({type}) => type === "kiln");
    this.smoke = pool(scene,smokeCap,-5).map(image => ({
      image:image.setTexture("glow-dot").setTint(0xb6a399), bornAt:-Infinity, x:0, y:0
    }));
    this.motes = pool(scene,motes,-4);
    const [minSize,maxSize] = moteSize;
    for (let i = 0; i < this.motes.length; i++) {
      const size = minSize+(maxSize-minSize)*sample(4729*(i+1));
      this.motes[i].setTexture("glow-dot").setDisplaySize(size,size).setAlpha(0.68)
        .setTint(0xffe3a1).setBlendMode(Phaser.BlendModes.ADD).setScrollFactor(moteParallax);
    }
    this.lanterns = scene.textures.exists("prop-lantern")
      ? lanternPositions.map(({x,y}) => ({
        glow:scene.add.image(x,y+32,"glow-dot").setDisplaySize(112,112).setTint(0xffad52)
          .setBlendMode(Phaser.BlendModes.ADD).setDepth(-6),
        image:scene.add.image(x,y,"prop-lantern").setOrigin(0.5,0).setDepth(-5)
      }))
      : [];
    const {lanternWidth,lantern} = DATA.graphics.light;
    for (const {image} of this.lanterns) {
      image.setScale(64/image.height);
      this.lighting.addShadow(image.x,image.y+57,56,38);
      this.lighting.addSource(image.x,image.y+32,lanternWidth,lantern);
    }
  }

  syncFieldDecor(world,paletteOverride) {
    const {time,width,height} = world;
    if (this.lanterns.length) {
      const {alpha} = Hoshikuzu.paletteAt(world,paletteOverride);
      const glowAlpha = lanternGlowMax*clamp(alpha/palettes.at(-1).alpha,0,1);
      const sway = Math.sin(time/lanternPeriod*tau)*lanternSway;
      for (const {image,glow} of this.lanterns) {
        image.setRotation(sway);
        glow.setAlpha(glowAlpha);
      }
    }

    const ambient = !world.visual.reduced && this.qualityLevel < 2 && !this.densityLod;
    if (this.smoke.length && time >= this.nextSmokeAt) {
      const intervals = 1+Math.floor((time-this.nextSmokeAt)/smokeInterval);
      this.nextSmokeAt += intervals*smokeInterval;
      if (ambient) {
        for (const kiln of this.kilns) {
          const puff = this.smoke.find(item => time-item.bornAt >= smokeLife);
          if (!puff) break;
          puff.bornAt = time;
          puff.x = kiln.x;
          puff.y = kiln.y-kiln.h*0.28;
          puff.scrollX = this.camera.scrollX;
          puff.scrollY = this.camera.scrollY;
        }
      }
    }
    for (const puff of this.smoke) {
      const age = time-puff.bornAt;
      if (!ambient || age >= smokeLife) {
        if (!ambient) puff.bornAt = -Infinity;
        puff.image.setVisible(false);
        continue;
      }
      const progress = age/smokeLife;
      const depth = this.lighting.webgl && this.qualityLevel === 0 ? DATA.graphics.field.smokeParallax : 1;
      const drift = 1-depth;
      display(puff.image,"glow-dot",puff.x+(age*smokeRise+this.camera.scrollX-puff.scrollX)*drift,
        puff.y-age*smokeRise+(this.camera.scrollY-puff.scrollY)*drift,24+44*progress,0.32*(1-progress));
    }
    for (let i = 0; i < this.motes.length; i++) {
      const image = this.motes[i].setVisible(ambient);
      if (!ambient) continue;
      const phase = i*tau/this.motes.length;
      const x = sample(13883*(i+1))*width+time*moteDrift;
      const y = sample(27397*(i+1))*height+Math.sin(time/3+phase)*moteDrift;
      image.setPosition(Phaser.Math.Wrap(x,0,width),Phaser.Math.Wrap(y,0,height));
    }
  }

  syncLandingRings(world) {
    for (const landing of this.landings) {
      const enemy = world[landing.type], spawnedAt = world[landing.spawnKey];
      if (enemy?.entryLanded === true && landing.landed === false &&
          landing.enemy === enemy && landing.spawnedAt === spawnedAt) {
        const {landRingStars = 0,landRingSpeed = 0} = DATA.show?.intro ?? {};
        const count = Math.min(landRingStars,this.availableParticles());
        for (let i = 0; i < count; i++) {
          const particle = this.particles.emitParticleAt(enemy.x,enemy.y,1);
          if (!particle) break;
          const angle = i*tau/count;
          particle.velocityX = Math.cos(angle)*landRingSpeed;
          particle.velocityY = Math.sin(angle)*landRingSpeed;
        }
      }
      landing.enemy = enemy;
      landing.spawnedAt = spawnedAt;
      landing.landed = enemy?.entryLanded;
    }
  }

  syncField(world) {
    const {field,time} = world;
    const pulse = fieldPulse(time);
    const enhanced = !world.visual.reduced && this.qualityLevel < 2;
    for (const view of this.obstacles) {
      const {id,type,image} = view;
      if (type === "crate") {
        const crate = stateAt(field?.obstacles,id,view.index);
        const alive = crate?.alive !== false;
        const damaged = crate?.hp < (DATA.field.crate?.hp ?? 30);
        view.contact?.setVisible(alive);
        image.setVisible(alive).setTint(damaged ? 0x9d7c64 : 0xffffff);
        view.crack.setVisible(alive && damaged);
      } else if (type === "kiln") {
        const phase = stateAt(field?.kilns,id,view.kilnIndex)?.phase;
        const warning = phase === "telegraph";
        if (phase !== view.phase && (phase === "erupt" || (view.phase === "telegraph" && phase === "idle"))) {
          view.eruptAt = time;
          this.addDecal(image.x,image.y,true);
        }
        view.phase = phase;
        const progress = (time-view.eruptAt)/0.32;
        const erupting = progress >= 0 && progress < 1;
        image.setTint(warning ? 0xffad7a : 0xffffff);
        view.warning.setVisible(warning).setAlpha(warning ? pulse : 0);
        view.wave.setVisible(erupting && !world.visual.reduced);
        const radius = DATA.field.kilnGimmick.radius;
        if (warning) this.dangerRing(image.x,image.y,radius);
        if (erupting) {
          const scale = 0.38+0.87*progress;
          view.wave.setAlpha(1-progress).setScale(scale);
          if (!world.visual.reduced) ring(this.warnings,image.x,image.y,radius*scale,0xff8753,1-progress,5);
        }
        view.flash.setVisible(enhanced && (warning || erupting))
          .setAlpha(warning ? 0.66*pulse : Math.max(0,1-progress*2));
      }
    }
    for (const {id,index,x,y,marker,glow,stars} of this.vents) {
      const phase = stateAt(field?.vents,id,index)?.phase;
      const active = phase === "telegraph" || phase === "erupt";
      marker.setFillStyle(active ? 0xb47b38 : 0x51382a);
      glow.setVisible(active).setAlpha(pulse);
      if (active) ring(this.warnings,x,y,20,0xb88358,pulse,2);
      const count = world.visual.reduced || this.qualityLevel >= 3 ? 0 : this.qualityLevel === 2 ? 3 : stars.length;
      stars.forEach((spark,i) => {
        const visible = phase === "erupt" && i < count;
        spark.setVisible(visible);
        if (!visible) return;
        const travel = (time*2+i/stars.length)%1;
        const spread = (sample(5813*(i+1))-0.5)*88;
        spark.setPosition(x+spread*travel,y-90*travel).setScale(0.32*(1-travel/2))
          .setAlpha(1-travel).setRotation(travel*4+i);
      });
    }
  }

  toggleOverview(world,enabled = !this.overview) {
    this.overview = enabled;
    if (enabled) {
      this.camera.stopFollow().removeBounds()
        .setZoom(Math.min(this.camera.width/world.width,this.camera.height/world.height))
        .centerOn(world.width/2,world.height/2);
    } else {
      this.camera.setZoom(1).setBounds(0,0,world.width,world.height)
        .centerOn(world.player.x,world.player.y)
        .startFollow(this.target,false,DATA.WORLD.cameraLerp,DATA.WORLD.cameraLerp);
    }
    this.camera.preRender();
    return enabled;
  }

  reset(world) {
    this.decalCount = 0;
    this.decalCursor = 0;
    this.missileImpacts = [];
    this.missileSlots = new Set();
    this.evolved = new Set([...world.enabled].filter(([,state]) => state.evolved).map(([id]) => id));
    this.buildFlashes = [];
    this.auraOrbitTime = world.time;
    this.auraSampleAt = world.time;
    this.auraPaused = world.visual.reduced;
    this.synergyCursor = world.synergyEvents.length;
    this.ultimateWaves = [];
    this.blinkSeed = 1;
    this.blinkAt = world.time+anim.blinkInterval.min+sample(this.blinkSeed*14191)*(
      anim.blinkInterval.max-anim.blinkInterval.min);
    this.playerMotionTime = world.time;
    this.playerWalkTime = 0;
    this.playerLean = this.playerLift = 0;
    this.previousPoseAt = this.scene.time.now;
    this.previousPoseWorldTime = world.time;
    this.cameraCueAt = -Infinity;
    this.cameraCueDirection = 1;
    this.lightMidboss = null;
    this.target.setPosition(world.player.x,world.player.y);
    if (this.overview) this.toggleOverview(world,false);
    for (const view of this.obstacles) {
      view.phase = undefined;
      view.eruptAt = -Infinity;
    }
    this.camera.resetFX().centerOn(world.player.x,world.player.y);
    this.camera.preRender();
    this.particles.killAll();
    this.fountain.killAll();
    this.nextSmokeAt = world.time+smokeInterval;
    for (const puff of this.smoke) {
      puff.bornAt = -Infinity;
      puff.image.setVisible(false);
    }
    for (const mote of this.motes) mote.setVisible(false);
    this.landings = [
      {type:"boss",spawnKey:"bossSpawnedAt"},
      {type:"midboss",spawnKey:"midbossSpawnedAt"}
    ];
    this.fountainCursor = 0;
    this.resetNumberGroups();
    this.qualityLevel = 0;
    this.frameEma = undefined;
    this.lastFrameAt = undefined;
    this.slowMs = this.fastMs = 0;
    if (this.perfSplit) this.perfSplit.qualityLevel = this.qualityLevel;
    this.burstIds.fill(0);
    this.lastTrailAt = 0;
    this.boss = null;
    this.killedBoss = false;
    this.shake = 0;
    this.shakeAmplitude = 0;
    this.densityLod = false;
    this.level = world.level;
    this.lightCueAt = -Infinity;
    this.lightCast = null;
    this.lastUltimate = null;
    this.marimbaUntil = -Infinity;
    this.reviveAt = null;
    for (const fall of this.falls) {
      fall.target = null;
      fall.setVisible(false);
    }
  }

  sync(pool,objects,paint) {
    for (let i = 0; i < objects.length; i++) {
      const item = objects[i], object = pool[i];
      if (item.active) {
        if (!object.active) object.setActive(true);
        paint.call(this,object,item,i);
      } else if (object.active) {
        object.setActive(false).setVisible(false);
      }
    }
  }

  texture(name) { return this.scene.textures.exists(name) ? name : "__MISSING"; }

  updateDrawBounds(player) {
    const camera = this.camera;
    const {width,height,zoomX,zoomY,scrollX,scrollY,lerp,shakeEffect} = camera;
    const nextX = this.overview ? scrollX : camera.clampX(scrollX+(player.x-width/2-scrollX)*lerp.x);
    const nextY = this.overview ? scrollY : camera.clampY(scrollY+(player.y-height/2-scrollY)*lerp.y);
    const padX = 2+(shakeEffect.isRunning ? width*shakeEffect.intensity.x*camera.zoom/zoomX : 0);
    const padY = 2+(shakeEffect.isRunning ? height*shakeEffect.intensity.y*camera.zoom/zoomY : 0);
    const halfWidth = width/(2*zoomX), halfHeight = height/(2*zoomY);
    // Phaser updates its follow scroll after the scene update.
    this.drawLeft = Math.min(scrollX,nextX)+width/2-halfWidth-padX;
    this.drawRight = Math.max(scrollX,nextX)+width/2+halfWidth+padX;
    this.drawTop = Math.min(scrollY,nextY)+height/2-halfHeight-padY;
    this.drawBottom = Math.max(scrollY,nextY)+height/2+halfHeight+padY;
  }

  offscreen(x,y,radius) {
    return x+radius < this.drawLeft || x-radius > this.drawRight ||
      y+radius < this.drawTop || y-radius > this.drawBottom;
  }

  enemyTexture(pose,variant) {
    let variants = this.enemyTextures.get(pose);
    if (!variants) {
      variants = [this.texture(pose),this.texture(pose+"-flash"),
        this.texture(pose+"-elite"),this.texture(pose+"-split")];
      this.enemyTextures.set(pose,variants);
    }
    return variants[variant];
  }

  stageLight(world) {
    const {stage,time,heat,view} = world;
    const {x,y,width,height} = this.overview || !view
      ? {x:0,y:0,width:world.width,height:world.height} : view;
    const air = this.air.clear();
    const color = stageColors[stage];
    air.fillStyle(color,stageAlphas[stage]).fillRect(0,0,world.width,world.height);
    if (heat) {
      const t = 1-clamp((heat.at-time)/DATA.campaign.heat.warning,0,1);
      air.fillStyle(0xff5e25,0.25+t*0.4).fillCircle(heat.x,heat.y,DATA.campaign.heat.radius);
      air.fillStyle(0xfff4c7,0.65).fillCircle(heat.x,heat.y,DATA.campaign.heat.radius*t);
    }
    if (world.visual.reduced || this.qualityLevel > 1 || this.densityLod) return;
    for (let i=0;i<18;i++) {
      const u = (i*0.618+time*0.034)%1, v = i*0.423%1;
      if (stage === 2) {
        const period = DATA.campaign.flow.period;
        const travel = period-Math.abs(time%(period*2)-period);
        const px = x+(i*119+travel*DATA.campaign.flow.x)%width, py = y+height*v;
        air.lineStyle(2,0xc1dcff,0.6).lineBetween(px-31*world.flow,py,px,py);
        air.fillStyle(0xfffcdf,0.9).fillCircle(px,py,3);
      } else if (stage === 1) {
        air.fillStyle(0xffeb99,1-u).fillCircle(x+width*v+9*Math.sin(i+time*3),y+height*(1-u),3);
      } else {
        const px = x+u*width, py = y+height*v+8*Math.sin(i+time);
        air.lineStyle(2,0xffffff,0.45).lineBetween(px,py,px+24,py-4);
      }
    }
  }

  dangerRing(x,y,radius) {
    this.warnings.lineStyle(8,0xffffff).strokeCircle(x,y,radius)
      .lineStyle(4,0xe33827).strokeCircle(x,y,radius);
  }

  dangerLine(x,y,px,py) {
    this.warnings.lineStyle(7,0xffffff).lineBetween(x,y,px,py)
      .lineStyle(3,0xe33827).lineBetween(x,y,px,py);
  }

  enemy(image,enemy) {
    const world = this.world, g = this.g;
    const data = DATA.enemies[enemy.type], art = enemyArt[enemy.type], animation = DATA.animation;
    // A spitter's warning can reach the player even when the spitter is offscreen.
    if (enemy.type === "spitter" && !enemy.dummy && enemy.fireTimer <= 0.3) {
      const {x:px,y:py} = world.player;
      if (Math.hypot(px-enemy.x,py-enemy.y) <= data.fireRange) {
        this.dangerLine(enemy.x,enemy.y,px,py);
      }
    }
    if (enemy.charge?.phase === "windup" || (enemy.type === "boss" &&
        world.time >= enemy.dashStart-data.warning && world.time < enemy.dashStart)) {
      const angle = Math.atan2(world.player.y-enemy.y,world.player.x-enemy.x);
      const reach = data.dashSpeed*data.dashLife;
      this.dangerLine(enemy.x,enemy.y,enemy.x+Math.cos(angle)*reach,enemy.y+Math.sin(angle)*reach);
      this.dangerRing(enemy.x,enemy.y,enemy.radius);
    }
    if (enemy.burstWarnUntil > world.time) this.dangerRing(enemy.x,enemy.y,enemy.radius+16);
    if (enemy.support && !this.offscreen(enemy.x,enemy.y,DATA.campaign.aura.radius+2)) {
      ring(g,enemy.x,enemy.y,DATA.campaign.aura.radius,0x46efda,0.6,3);
      ring(g,enemy.x,enemy.y,enemy.radius+6,0x46efda,1,5);
    }
    if (this.offscreen(enemy.x,enemy.y,art.cullRadius)) {
      image.setVisible(false);
      return;
    }
    const {hz} = art;
    const cycle = this.enemyCycles && (enemy.moveX !== 0 || enemy.moveY !== 0);
    const walk = cycle ? this.enemyWalk[art.walk] : null;
    const walkTime = cycle ? world.time-enemy.spawnedAt+art.phaseOffset[enemy.index] : 0;
    const phase = walkTime*hz*tau;
    const wave = cycle ? Math.cos(phase) : 1;
    const bob = (wave-1)/2*art.bob;
    let angle = cycle ? wave*animation.tilt*enemy.moveX/Math.hypot(enemy.moveX,enemy.moveY) : 0;
    let scale = this.motion && !this.densityLod
      ? P.spawnScale+(1-P.spawnScale)*Phaser.Math.Easing.Cubic.Out(clamp((world.time-enemy.spawnedAt)/P.spawnLife,0,1)) : 1;
    if (this.motion && (enemy.type === "boss" || enemy.type === "midboss")) {
      angle += this.bossIdleAngle;
      scale *= this.bossIdleScale;
    }
    if (this.qualityLevel === 0 && !this.densityLod && enemy.type === "crow") {
      g.fillStyle(INK,0.24).fillEllipse(enemy.x,enemy.y+17,34,10);
    }
    const dashWarning = world.time >= enemy.dashStart-data.warning && world.time < enemy.dashStart;
    const burstWarning = enemy.type === "midboss" && enemy.burstWarnUntil > world.time;
    const bright = this.enemyWarningBright;
    const charge = enemy.type === "charger" ? enemy.charge : null;
    const chargeBright = charge?.phase === "windup" &&
      Math.floor(world.time*(data.windupHz ?? 8)*2)%2 === 0;
    if (this.motion && charge?.phase === "dash") angle = clamp(charge.dx,-1,1)*animation.tilt;
    const flash = enemy.flash > 0 || chargeBright || ((dashWarning || burstWarning) && bright);
    let pose = walk?.key ?? art.pose;
    if (!pose) {
      const preferred = enemyPose(world,enemy,phase);
      pose = this.scene.textures.exists(preferred) ? preferred : enemy.spriteName;
    }
    let frame = walk ? animationFrame(walk,walkTime,hz*walk.frames.length) : undefined;
    if (enemy.type === "boss" && this.bossWalk) {
      pose = this.bossWalk.key;
      const dashing = world.time >= enemy.dashStart && world.time < enemy.dashEnd;
      frame = dashWarning ? 2 : dashing ? 3 : cycle ? animationFrame(this.bossWalk,walkTime,hz*this.bossWalk.frames.length) : 0;
    }
    const key = this.enemyTexture(pose,flash ? 1 : enemy.elite ? 2 : art.tint ? 3 : 0);
    if (burstWarning) this.midbossGlow.fillStyle(0xff7936,bright ? 0.44 : 0.16)
      .fillCircle(enemy.x,enemy.y+bob,art.size*0.48);
    let x = enemy.x+(dashWarning ? this.enemyWarningWave*data.warningShake : 0);
    let y = enemy.y+bob;
    const {flinch} = anim;
    const hit = clamp(1-(world.time-enemy.hurtAt)/flinch.life,0,1);
    if (hit > 0) {
      const dx = enemy.vx || enemy.vy ? enemy.vx : enemy.x-world.player.x;
      const dy = enemy.vx || enemy.vy ? enemy.vy : enemy.y-world.player.y;
      const length = Math.hypot(dx,dy) || 1;
      x += dx/length*flinch.distance*hit;
      y += dy/length*flinch.distance*hit;
    }
    if (enemy.type === "spitter") {
      const recoil = clamp(1-(world.time-enemy.lastShotAt)/flinch.life,0,1);
      x -= enemy.lastShotVx/data.shotSpeed*flinch.distance*recoil;
      y -= enemy.lastShotVy/data.shotSpeed*flinch.distance*recoil;
    }
    if (chargeBright || (bright && (dashWarning || burstWarning))) {
      ring(this.warnings,enemy.x,enemy.y,art.size*0.48,0xf16d38,0.85,2);
    }
    const size = art.size*(enemy.elite ? DATA.events.elite.scale : 1);
    display(image,key,x,y,size,1,angle,scale,scale,frame);
    if (enemy.second || enemy.enraged) {
      ring(g,x,y,enemy.radius+9,enemy.second ? 0x78e1ff : 0xff5634,0.85,5);
    }
    if (this.whiteout && !flash) {
      const frost = this.enemyTexture(pose,1);
      if (frost !== "__MISSING") {
        display(this.frost[this.frostUsed++],frost,x,y,size,0.28,angle,scale,scale,frame);
      }
    }
  }

  dissolve(image,item) {
    if (this.offscreen(item.x,item.y,enemyArt[item.type].cullRadius)) {
      image.setVisible(false);
      return;
    }
    const progress = clamp((P.dissolveLife-item.life)/anim.deathSquash,0,1);
    if (progress >= 1) {
      image.setVisible(false);
      return;
    }
    const squash = Phaser.Math.Easing.Quadratic.Out(clamp(progress*3,0,1));
    const fade = 1-clamp((progress-0.2)/0.8,0,1);
    const art = enemyArt[item.type];
    const pose = art.pose ?? (this.scene.textures.exists(item.spriteName) ? item.spriteName : Hoshikuzu.enemySpriteNames[item.type]);
    display(image,this.enemyTexture(pose,item.elite ? 2 : art.tint ? 3 : 0),item.x,item.y,
      art.size*(item.elite ? DATA.events.elite.scale : 1),fade,progress*0.28,1+0.34*squash,1-0.65*squash);
  }

  burst(image,item,index) {
    if (this.offscreen(item.x,item.y,item.size*0.75)) {
      image.setVisible(false);
    } else {
      const progress = 1-item.life/DATA.v4.burstLife;
      display(image,this.texture("fx-burst"),item.x,item.y,item.size*(0.65+0.85*Phaser.Math.Easing.Cubic.Out(progress)),(1-progress)**2);
    }
    if (item.serial !== this.burstIds[index]) {
      this.burstIds[index] = item.serial;
      this.addDecal(item.x,item.y,false);
      if (!this.world.visual.reduced && !this.densityLod) this.emitParticles(this.particles,motionStyle.kill,item.x,item.y);
    }
  }

  note(image,item) {
    const key = this.world.enabled.get("marimba")?.evolved ? "fx-note-evolved" : "fx-note-marimba";
    display(image,this.texture(key),item.x,item.y-(P.noteLife-item.life)*P.noteRise,
      P.noteSize,item.life/P.noteLife);
  }

  gem(image,item,index) {
    if (this.offscreen(item.x,item.y,Math.max(item.size,P.glow.gemSize)/2+4)) {
      image.setVisible(false);
      return;
    }
    display(image,this.texture("gem"),item.x,item.y,item.size);
    if (this.motion && !this.densityLod) {
      const phase = (this.world.time*0.75+gemPhases[index])%1;
      const glint = Math.max(0,1-Math.abs(phase-0.5)*12);
      if (glint > 0) star(this.glints,item.x+item.size*0.2,item.y-item.size*0.25,4*glint,-Math.PI/2,
        0xffffff,0.65*glint);
    }
    if (this.glowsEnabled && !this.densityLod && this.qualityLevel < 3) {
      const glow = this.gemGlows[this.gemGlowUsed++];
      const luminous = this.lighting.webgl && this.qualityLevel < 2;
      const pulse = luminous ? motionStyle.gemBase+motionStyle.gemPulse*Math.cos(this.world.time*tau+gemPhases[index]*tau) : 1;
      display(glow,luminous ? "workshop-light" : "glow-dot",item.x,item.y,P.glow.gemSize,P.glow.alpha*pulse);
    }
  }
  heal(image,item) { display(image,this.texture("item-onigiri"),item.x,item.y,DATA.events.heal.size); }

  bomb(image,item) {
    const time = this.world.time;
    const alpha = item.expires-time <= 3 && Math.floor(time*8)%2 ? 0.35 : 1;
    display(image,"item-bomb",item.x,item.y+Math.sin(time*tau)*4,DATA.items.bomb.size,alpha);
  }

  enemyShot(image,shot,index) {
    const flicker = 1+0.12*Math.sin(this.world.time*tau*9+index);
    display(image,"enemy-shot",shot.x,shot.y,shot.radius*4,1,0,flicker);
  }

  number(text,item) {
    const damage = Math.round(item.damage);
    if (text.damage !== damage) {
      text.damage = damage;
      text.setText(`−${damage}`);
    }
    const big = item.damage >= numberStyle.bigDamage;
    if (text.bigDamage !== big) {
      text.bigDamage = big;
      text.setColor(big ? numberStyle.bigColor : "#3a2f2a");
      text.setFontSize(big ? numberStyle.bigFontSize : DATA.feel.numbers.fontSize);
    }
    const age = Number.isFinite(item.hitAt) ? this.world.time-item.hitAt : DATA.feel.numbers.life-item.life;
    const pop = clamp(age/numberStyle.popTime,0,1);
    text.setPosition(item.x,item.y).setAlpha(item.life/DATA.feel.numbers.life)
      .setScale(numberStyle.popFrom+(1-numberStyle.popFrom)*pop).setVisible(true);
  }

  resetNumberGroups() {
    this.seenNumbers = new WeakMap();
    for (const group of this.numberGroups) group.until = -Infinity;
  }

  drawNumbers(world) {
    if (this.qualityLevel < 3 || !world.showNumbers) {
      this.sync(this.numbers,world.numbers.items,this.number);
      if (!world.showNumbers) this.resetNumberGroups();
      return;
    }
    const hits = this.numberHits, groups = this.numberGroups;
    const {life,speed} = DATA.feel.numbers;
    hits.length = 0;
    for (const hit of world.numbers.items) {
      if (!hit.active || this.seenNumbers.get(hit) === hit.hitAt) continue;
      this.seenNumbers.set(hit,hit.hitAt);
      hits.push(hit);
    }
    hits.sort((a,b) => a.hitAt-b.hitAt);
    for (const hit of hits) {
      let group = groups.find(item => item.until > hit.hitAt && item.enemyId === hit.enemyId &&
        hit.hitAt-item.hitAt <= numberWindow+1e-9);
      if (group) {
        group.damage += hit.damage;
      } else {
        group = groups.find(item => item.until <= world.time);
        if (!group) continue;
        group.enemyId = hit.enemyId;
        group.hitAt = hit.hitAt;
        group.damage = hit.damage;
      }
      group.until = world.time+hit.life;
      group.x = hit.x;
      group.originY = hit.y+(life-hit.life)*speed;
    }
    for (let i = 0; i < this.numbers.length; i++) {
      const text = this.numbers[i], group = groups[i];
      if (group && group.until > world.time) {
        group.life = group.until-world.time;
        group.y = group.originY-(life-group.life)*speed;
        text.setActive(true);
        this.number(text,group);
      } else if (text.active) {
        text.setActive(false).setVisible(false);
      }
    }
  }

  addDecal(x,y,scorch) {
    const slot = this.decalCursor;
    this.decalCursor = (slot+1)%anim.decals.capacity;
    this.decalCount = Math.min(this.decalCount+1,anim.decals.capacity);
    const mark = this.decals[slot] ??= {commands:[]};
    const g = this.floorMarks, output = g.commandBuffer;
    const commands = mark.commands;
    commands.length = 0;
    mark.x = x;
    mark.y = y;
    mark.radius = scorch ? 85 : 13;
    mark.at = this.world.time;
    // Phaser's retained FILL_STYLE command is [opcode, color, alpha].
    // Change the two fill alphas in place so overlapping paths fade as before.
    g.commandBuffer = commands;
    try {
      mark.firstOpacity = scorch ? 0.23 : 0.24;
      g.fillStyle(scorch ? 0x654136 : 0x976d4e,mark.firstOpacity)
        .fillEllipse(x,y,scorch ? 170 : 25,scorch ? 136 : 13);
      mark.secondAlpha = commands.length+2;
      mark.secondOpacity = scorch ? 0.16 : 0.28;
      if (scorch) {
        g.fillStyle(0x44291f,mark.secondOpacity).fillEllipse(x-5,y+7,132,95);
      } else {
        g.fillStyle(0xb68c64,mark.secondOpacity).fillCircle(x+10,y+3,3).fillCircle(x-7,y-5,2);
      }
    } finally {
      g.commandBuffer = output;
    }
  }

  drawDecals(time) {
    const {capacity,life} = anim.decals;
    const output = this.floorMarks.commandBuffer;
    output.length = 0;
    const first = (this.decalCursor+capacity-this.decalCount)%capacity;
    for (let i = 0; i < this.decalCount; i++) {
      const mark = this.decals[(first+i)%capacity];
      const {commands,x,y,radius,at} = mark;
      const age = time-at;
      if (age >= life || this.offscreen(x,y,radius)) continue;
      const fade = 1-age/life;
      commands[2] = mark.firstOpacity*fade;
      commands[mark.secondAlpha] = mark.secondOpacity*fade;
      output.push(...commands);
    }
  }

  drawBuildAura(world) {
    const {player,time} = world, g = this.aura.clear();
    const config = anim.buildAura;
    const {iconSize,orbitRadius,orbitHz,bobHz,bobPx,evolvedFrame,passiveRing} = config;
    const weapons = this.buildWeapons;
    weapons.length = 0;
    for (const id of world.enabled.keys()) if (id !== "okaki") weapons.push(id);
    const offsets = orbitOffsets[weapons.length];
    const paused = world.visual.reduced || this.qualityLevel >= 3;
    // Skip the frame gap at either transition and resume from the held phase.
    if (!paused && !this.auraPaused) this.auraOrbitTime += time-this.auraSampleAt;
    this.auraSampleAt = time;
    this.auraPaused = paused;
    const orbit = this.auraOrbitTime*orbitHz*tau;
    const orbitCos = Math.cos(orbit), orbitSin = Math.sin(orbit);
    const float = !paused && this.motion && this.qualityLevel === 0;
    const floatAngle = time*bobHz*tau;
    const floatSin = float ? Math.sin(floatAngle) : 0;
    const floatCos = float ? Math.cos(floatAngle) : 0;
    const alpha = this.densityLod ? config.denseAlpha : config.alpha;
    const size = iconSize/2;
    for (let i = 0; i < this.buildIcons.length; i++) {
      const image = this.buildIcons[i];
      if (i >= weapons.length) {
        image.setVisible(false);
        continue;
      }
      const id = weapons[i], state = world.enabled.get(id);
      const offset = offsets[i], bob = floatOffsets[i];
      const dx = (orbitCos*offset.cos-orbitSin*offset.sin)*orbitRadius;
      const dy = (orbitSin*offset.cos+orbitCos*offset.sin)*orbitRadius+
        (floatSin*bob.cos+floatCos*bob.sin)*bobPx;
      const x = player.x+dx, y = player.y+dy;
      g.fillStyle(0x382b26,alpha*0.72).fillRoundedRect(x-size-2,y-size-2,iconSize+4,iconSize+4,4);
      if (state.evolved) g.lineStyle(evolvedFrame.width,evolvedFrame.color,alpha)
        .strokeRoundedRect(x-size-1,y-size-1,iconSize+2,iconSize+2,4);
      display(image,buildIconKeys[id],x,y,iconSize,alpha);
      for (let pip = 0; config.levelPips && pip < state.level; pip++) {
        const px = x+(pip-(state.level-1)/2)*4;
        g.fillStyle(INK,alpha).fillCircle(px,y+size+4,2);
        g.fillStyle(0xfff6d2,alpha).fillCircle(px,y+size+4,1.25);
      }
    }

    if (!world.passives.size) return;
    let r = 0, green = 0, b = 0;
    for (const id of world.passives.keys()) {
      const rgb = passiveRing.colors[id];
      r += (rgb >> 16)&255;
      green += (rgb >> 8)&255;
      b += rgb&255;
    }
    const n = world.passives.size;
    const color = (Math.round(r/n)<<16)|(Math.round(green/n)<<8)|Math.round(b/n);
    const y = player.y+P.footOffset;
    g.lineStyle(2,color,passiveRing.alpha).strokeEllipse(player.x,y,64,24);
    const count = paused ? 0
      : this.densityLod || this.qualityLevel === 2 ? passiveRing.particles/2 : passiveRing.particles;
    for (let i = 0; i < count; i++) {
      const angle = time*0.9+i*tau/count;
      g.fillStyle(color,passiveRing.alpha).fillCircle(player.x+Math.cos(angle)*32,y+Math.sin(angle)*12,1.5);
    }
  }

  buildEffects(world) {
    const suppressed = world.visual.reduced || this.qualityLevel >= 3;
    if (suppressed) this.buildFlashes.length = 0;
    for (const [id,state] of world.enabled) {
      if (!state.evolved) {
        this.evolved.delete(id);
        continue;
      }
      if (this.evolved.has(id)) continue;
      this.evolved.add(id);
      if (!suppressed) this.buildFlashes.push({at:world.time,life:DATA.show.evolutionBannerLife});
    }
    while (this.synergyCursor < world.synergyEvents.length) {
      this.synergyCursor++;
      if (!suppressed) this.buildFlashes.push({at:world.time,life:DATA.show.synergyFlashLife});
    }
    let kept = 0;
    for (const flash of this.buildFlashes) {
      const progress = (world.time-flash.at)/flash.life;
      if (progress >= 1) continue;
      this.buildFlashes[kept++] = flash;
      ring(this.g,world.player.x,world.player.y,24+66*progress,anim.evolvedColor,0.85*(1-progress),3);
    }
    this.buildFlashes.length = kept;
  }

  shots(world) {
    const {player,visual,time} = world, g = this.g;
    for (let i = 0; i < world.shots.items.length; i++) {
      const shot = world.shots.items[i], note = this.shotNotes[i];
      const {x,y,angle,age,life,kind} = shot;
      const noteVisible = shot.active && kind === "marimba";
      if (note.visible !== noteVisible) note.setVisible(noteVisible);
      if (this.missileSlots.delete(i) && !shot.active && kind === "arare" && age < life) {
        const radius = (shot.ultCast ? DATA.ultimates.arare : shot.evolution)?.blastRadius;
        if (radius) this.missileImpacts.push({x,y,radius,at:time,color:weaponColor("arare",true)});
      }
      if (!shot.active) continue;
      const id = kind === "ultdrill" ? "senbei" : kind;
      const {accent} = anim.weaponColors[id];
      const color = weaponColor(id,shot.evolution || shot.ultCast || kind === "ultdrill");
      const fade = clamp(1-age/life,0,1);
      if (kind === "marimba") {
        const key = color === anim.evolvedColor ? "fx-note-evolved" : "fx-note-marimba";
        display(note,this.texture(key),x,y,P.noteSize);
        const radius = 8+(age*24)%13;
        ring(g,x,y,radius,color,0.55*fade,2);
        ring(g,x,y,radius*0.7,accent,0.4*fade,1);
      } else if (kind === "arare") {
        this.missileSlots.add(i);
        const radius = shot.missileChild ? 3 : 4;
        for (let j = 1; j <= 3; j++) {
          g.fillStyle(accent,0.43/j).fillCircle(x-Math.cos(angle)*j*5,y-Math.sin(angle)*j*5,radius+j/2);
        }
        g.fillStyle(INK).fillCircle(x,y,radius+1);
        g.fillStyle(color).fillCircle(x,y,radius);
      } else if (kind === "vacuum") {
        const radius = shot.range*age/life;
        ring(g,x,y,radius,color,fade,4);
        g.fillStyle(accent,fade*0.8);
        for (let j = 0; j < 12; j++) {
          const a = j*0.77-age*14, r = radius*(1-j/15);
          g.fillCircle(x+Math.cos(a)*r,y+Math.sin(a)*r,2.5-j/8);
        }
      } else if (kind === "laser") {
        const sx = x-Math.sin(angle)*shot.offset, sy = y+Math.cos(angle)*shot.offset;
        const ex = x+Math.cos(angle)*shot.length, ey = y+Math.sin(angle)*shot.length;
        g.lineStyle(DATA.tuning.laserWidth*2,color,0.24*fade).lineBetween(sx,sy,ex,ey);
        g.lineStyle(6,color,0.9*fade).lineBetween(sx,sy,ex,ey);
        g.lineStyle(2,accent,fade).lineBetween(sx,sy,ex,ey);
      } else if (kind === "sugar") {
        const {range,spread} = shot.evolution ?? DATA.weapons.sugar;
        wedge(g,player.x,player.y,range,player.angle,spread,color,0.22*fade);
        for (let j = 1; j <= 13; j++) {
          const a = player.angle+Math.sin(j*4.7)*spread*0.45;
          const r = ((j*0.381+time*1.8)%1)*range;
          g.fillStyle(j%2 ? color : accent[j%accent.length],0.85*fade)
            .fillCircle(player.x+Math.cos(a)*r,player.y+Math.sin(a)*r,2);
        }
      } else if (kind === "senbei" || kind === "ultdrill") {
        const radius = kind === "ultdrill" ? DATA.ultimates.senbei.radius : 13*(shot.evolution?.sizeScale ?? 1);
        if (!visual.reduced && this.qualityLevel < 2) {
          for (let j = shot.ghostCount-1; j >= 0; j--) {
            const ghost = shot.ghosts[j];
            const strength = 1-j/shot.ghosts.length;
            g.fillStyle(color,P.senbeiGhostAlpha*strength).fillCircle(ghost.x,ghost.y,radius*(1+strength*motionStyle.ghostBloom));
            g.fillStyle(accent,P.senbeiGhostAlpha*strength*strength).fillCircle(ghost.x,ghost.y,radius*strength);
          }
        }
        const rotation = age*P.senbeiSpin;
        g.fillStyle(INK).fillCircle(x,y,radius+1);
        g.fillStyle(color).fillCircle(x,y,radius);
        wedge(g,x,y,radius*0.92,rotation,Math.PI/2,accent,0.65);
        star(g,x,y,radius*0.43,rotation,color,1,true);
        if (kind === "ultdrill") this.ultimateGlow(x,y);
      } else if (kind === "orb") {
        const radius = DATA.tuning.orbSize;
        const tangent = angle-Math.PI/2;
        const tailX = x-Math.cos(tangent)*18, tailY = y-Math.sin(tangent)*18;
        if (this.qualityLevel === 0 && !this.densityLod && !visual.reduced) {
          g.lineStyle(motionStyle.orbTrailWidth,color,motionStyle.orbTrailAlpha).lineBetween(x,y,tailX,tailY);
        }
        g.lineStyle(4,accent,0.75).lineBetween(x,y,tailX,tailY);
        g.fillStyle(INK).fillCircle(x,y,radius+1);
        g.fillStyle(color).fillCircle(x,y,radius);
        g.fillStyle(0xf8ffe6,0.85).fillCircle(x-radius/3,y-radius/3,radius/4);
      }
    }
    let kept = 0;
    for (const impact of this.missileImpacts) {
      const {x,y,radius,at,color} = impact;
      const age = time-at;
      if (age >= 0.24) continue;
      this.missileImpacts[kept++] = impact;
      const progress = age/0.24;
      ring(g,x,y,radius*progress,color,0.8*(1-progress),3);
    }
    this.missileImpacts.length = kept;
  }

  satellites(world) {
    const g = this.over;
    const guardAge = world.time-world.guardFlashAt;
    const bright = guardAge >= 0 && guardAge < 0.3 && Math.floor(guardAge*20)%2 === 0;
    const {satellites} = world.okaki;
    const color = weaponColor("okaki",world.enabled.get("okaki")?.evolved);
    if (satellites.length) {
      const {x,y} = world.player;
      ring(this.g,x,y,Math.hypot(satellites[0].x-x,satellites[0].y-y),color,0.36,1);
    }
    for (const {x,y,size} of satellites) {
      const radius = size/2;
      g.fillStyle(INK).fillCircle(x,y,radius);
      g.fillStyle(bright ? 0xfff9df : color).fillCircle(x,y,radius*0.9);
      ring(g,x,y,radius*0.7,anim.weaponColors.okaki.accent,0.85,2);
      g.fillStyle(INK,0.6).fillCircle(x-radius*0.28,y-radius*0.18,radius*0.11)
        .fillCircle(x+radius*0.26,y+radius*0.23,radius*0.09);
    }
  }

  ultimateGlow(x,y,size = P.glow.ultSize,fade = 1) {
    if (!this.glowsEnabled || this.ultGlowUsed === this.ultGlows.length) return;
    display(this.ultGlows[this.ultGlowUsed++],this.lighting.webgl && this.qualityLevel < 2
      ? "workshop-light" : "glow-dot",x,y,size,P.glow.alpha*fade);
  }

  shockwave(x,y,radius,fade) {
    ring(this.over,x,y,radius,0xd4a754,fade,12);
    ring(this.over,x,y,radius,0xfff6d2,fade,4);
  }

  starfalls(world) {
    const g = this.over, radius = DATA.ultimates.orb.radius;
    for (const target of world.ult.starfalls) {
      let free;
      let tracked = false;
      for (const fall of this.falls) {
        if (fall.target === target) {
          tracked = true;
          break;
        }
        if (!fall.target) free ??= fall;
      }
      if (!tracked && free) free.target = target;
    }
    // Sim removes the entries at impact. Retain the previously seen position for the burst.
    for (const fall of this.falls) {
      if (!fall.target) continue;
      const {x,y,at} = fall.target;
      const age = world.time-at;
      if (age < 0) {
        ring(g,x,y,radius,anim.evolvedColor,0.65,3);
        star(g,x,y,radius*0.45,-Math.PI/2,anim.weaponColors.orb.accent,0.48);
      } else if (age < DATA.v4.burstLife) {
        const progress = age/DATA.v4.burstLife;
        display(fall,"fx-burst",x,y,radius*(1+progress),1-progress);
        this.ultimateGlow(x,y,P.glow.ultSize,1-progress);
      } else {
        fall.target = null;
        fall.setVisible(false);
      }
    }
  }

  ultimateCast(cast,player) {
    const {weapon,t,duration,angle} = cast;
    const color = weaponColor(weapon,true);
    const fade = 1-clamp(t/duration,0,1);
    if (weapon === "vacuum") {
      const x = cast.x ?? player.x, y = cast.y ?? player.y;
      ring(this.over,x,y,DATA.ultimates.vacuum.range*(1-fade),color,fade*0.65,5);
      this.ultimateGlow(x,y,P.glow.ultSize,fade);
    } else if (weapon === "okaki") {
      ring(this.over,player.x,player.y,cast.radius,color,0.45+0.4*fade,6);
      ring(this.over,player.x,player.y,cast.radius,0xfff6d2,0.85,2);
    } else if (weapon === "laser") {
      const {length,width} = DATA.ultimates.laser;
      const x = player.x+Math.cos(angle)*length, y = player.y+Math.sin(angle)*length;
      this.over.lineStyle(width,color,0.85).lineBetween(player.x,player.y,x,y);
      this.over.lineStyle(width/3,anim.weaponColors.laser.accent,0.95).lineBetween(player.x,player.y,x,y);
      star(this.over,x,y,width,angle,0xfff7df,0.9);
      this.ultimateGlow(player.x,player.y);
      this.ultimateGlow(x,y);
    } else if (weapon === "sugar") {
      this.whiteout = true;
    }
  }

  ultimates(world) {
    const {ult,player} = world;
    this.whiteout = false;
    if (!ult) return;
    if (ult.lastFired !== this.lastUltimate) {
      this.lastUltimate = ult.lastFired;
      if (ult.lastFired) {
        if (!world.visual.reduced && !this.densityLod && this.qualityLevel < 2) {
          this.emitParticles(this.particles,motionStyle.ultimate,player.x,player.y);
        }
        this.ultimateWaves.push({x:player.x,y:player.y,at:ult.lastFired.at,weapon:ult.lastFired.weapon});
      }
      if (ult.lastFired?.weapon === "marimba") {
        this.marimbaX = player.x;
        this.marimbaY = player.y;
        const {count,perSecond} = DATA.ultimates.marimba;
        this.marimbaUntil = ult.lastFired.at+count/perSecond;
      }
    }
    if (ult.active) this.ultimateCast(ult.active,player);
    // The newest cast is active; older casts can still be ticking in parallel.
    if (ult.casts) for (const cast of ult.casts) {
      if (cast !== ult.active) this.ultimateCast(cast,player);
    }
    if (world.time < this.marimbaUntil) this.ultimateGlow(this.marimbaX,this.marimbaY,P.glow.ultSize/2);
    this.starfalls(world);
    const {radius,life} = anim.ultimateWave;
    let kept = 0;
    for (const wave of this.ultimateWaves) {
      const {x,y,at,weapon} = wave;
      const age = world.time-at;
      if (age >= life) continue;
      this.ultimateWaves[kept++] = wave;
      const progress = clamp(age/life,0,1);
      ring(this.g,x,y,radius*progress,anim.weaponColors[weapon].main,0.9*(1-progress),5);
    }
    this.ultimateWaves.length = kept;
  }

  snowfall(time,enabled) {
    const {width,height} = this.camera;
    const visible = this.whiteout && enabled;
    this.snowVignette.setVisible(visible);
    if (!visible && !this.snowVisible) return;
    this.snowVisible = visible;
    for (let i = 0; i < this.snow.length; i++) {
      const flake = this.snow[i];
      flake.setVisible(visible);
      if (!visible) continue;
      const x = (sample(22777*(i+1))+time*(0.025+i%4*0.008))%1;
      const y = (sample(13759*(i+1))+time*(0.12+i%5*0.035))%1;
      flake.setPosition(x*width,y*height).setAlpha(0.36+i%4*0.12);
    }
  }

  revival(world) {
    if (world.reviveAt !== this.reviveAt) {
      this.reviveAt = world.reviveAt;
      this.reviveX = world.player.x;
      this.reviveY = world.player.y;
    }
    const progress = this.reviveAt == null ? 1 : (world.time-this.reviveAt)/DATA.v4.levelupLife;
    this.revive.setVisible(progress < 1);
    if (progress >= 1) return;
    this.shockwave(this.reviveX,this.reviveY,DATA.meta.nodes.revive.radius*progress,1-progress);
    display(this.revive,"fx-levelup",this.reviveX,this.reviveY-18,118,1-progress,0,1+progress);
    this.ultimateGlow(this.reviveX,this.reviveY,P.glow.ultSize,1-progress);
  }

  updateQuality(now) {
    if (this.qualityLocked) return;
    const elapsed = now-this.lastFrameAt;
    this.lastFrameAt = now;
    if (!(elapsed > 0)) return;
    this.frameEma = this.frameEma === undefined ? elapsed : this.frameEma+(elapsed-this.frameEma)*frameWeight;
    this.slowMs = this.frameEma > 19 ? this.slowMs+elapsed : 0;
    this.fastMs = this.frameEma < 12 ? this.fastMs+elapsed : 0;
    const level = clamp(this.qualityLevel+(this.slowMs >= 500 ? 1 : this.fastMs >= 3000 ? -1 : 0),0,3);
    if (level !== this.qualityLevel) {
      this.qualityLevel = level;
      if (level === 3) this.resetNumberGroups();
      this.slowMs = this.fastMs = 0;
      if (this.perfSplit) this.perfSplit.qualityLevel = level;
      if (level === 2 && this.particles.getAliveParticleCount()+this.fountain.getAliveParticleCount() > particleLimit/2) {
        this.particles.killAll();
        if (this.fountain.getAliveParticleCount() > particleLimit/2) this.fountain.killAll();
      }
    }
  }

  availableParticles() {
    const limit = this.qualityLevel >= 2 ? particleLimit/2 : particleLimit;
    return limit-this.particles.getAliveParticleCount()-this.fountain.getAliveParticleCount();
  }

  emitParticles(emitter,count,x,y) {
    const available = this.availableParticles();
    if (available > 0) emitter.explode(Math.min(count,available),x,y);
  }

  drawFountains(world) {
    while (this.fountainCursor < world.fxEvents.length) {
      const event = world.fxEvents[this.fountainCursor++];
      if (event.type !== "fountain" || world.visual.reduced) continue;
      this.emitParticles(this.fountain,Math.ceil(Math.sqrt(event.total)),event.x,event.y);
    }
  }

  measurePerformance() {
    const split = window.__perfSplit ??= {};
    if (split.simMs === undefined) {
      Object.assign(split,{simMs:0,renderMs:0,frames:0});
      const advanceWorld = Hoshikuzu.advanceWorld;
      Hoshikuzu.advanceWorld = function (...args) {
        const start = performance.now();
        const result = advanceWorld.apply(this,args);
        split.simMs += performance.now()-start;
        return result;
      };
    }
    const render = this.render;
    this.render = function (world,paletteOverride) {
      const start = performance.now();
      render.call(this,world,paletteOverride);
      split.renderMs += performance.now()-start;
      split.frames++;
    };
  }

  previewLightCue() {
    this.lightCueAt = this.cameraCueAt = this.scene.time.now;
    this.cameraCueDirection = 1;
  }

  render(world,paletteOverride) {
    this.updateQuality(performance.now());
    this.world = world;
    this.stageLight(world);
    this.warnings.clear();
    if (world.heat) this.dangerRing(world.heat.x,world.heat.y,DATA.campaign.heat.radius);
    this.glints.clear();
    this.syncField(world);
    this.densityLod = this.densityLod
      ? world.enemies.used >= P.lodReleaseThreshold
      : world.enemies.used > P.lodThreshold;
    const cast = world.ult.lastFired;
    if (world.level > this.level || cast && this.lightCast !== cast) this.lightCueAt = this.scene.time.now;
    const entering = world.boss && this.boss !== world.boss ||
      world.midboss && this.lightMidboss !== world.midboss;
    if (entering || cast && this.lightCast !== cast) {
      this.cameraCueAt = this.scene.time.now;
      this.cameraCueDirection = entering ? -1 : 1;
    }
    this.lightMidboss = world.midboss;
    this.lightCast = cast;
    const lightAge = (this.scene.time.now-this.lightCueAt)/1000;
    const cue = Math.max(0,1-lightAge/DATA.graphics.light.pulseLife);
    const framingAge = (this.scene.time.now-this.cameraCueAt)/1000;
    const framing = Math.sin(Math.PI*clamp(framingAge/DATA.graphics.light.pulseLife,0,1));
    this.lighting.sync(world,paletteOverride,this.densityLod ? 2 : this.qualityLevel,cue*cue,
      this.overview ? 0 : framing*this.cameraCueDirection);
    this.syncFieldDecor(world,paletteOverride);
    const {visual,player} = world;
    const {x,y} = player, g = this.g.clear(), over = this.over.clear();
    this.midbossGlow.clear();
    this.bombFlash.clear();
    this.glowsEnabled = !visual.reduced;
    const oldFrost = this.frostUsed, oldUltGlows = this.ultGlowUsed, oldGemGlows = this.gemGlowUsed;
    this.frostUsed = this.ultGlowUsed = this.gemGlowUsed = 0;
    this.ultimates(world);
    this.revival(world);
    this.snowfall(world.time,!visual.reduced);
    this.motion = Hoshikuzu.presentationFlags?.anim !== false && !visual.reduced && this.qualityLevel < 3;
    if (world.time > this.playerMotionTime) {
      this.playerWalkTime = world.movingPlayer
        ? this.playerWalkTime+world.time-this.playerMotionTime : 0;
      this.playerMotionTime = world.time;
    }
    this.target.setPosition(x,y);
    this.bg.setAlpha(world.boss?.active && !visual.reduced ? 0.25+0.13*Math.sin(world.time*4) : 0.18);
    const arrival = world.boss && this.boss !== world.boss;
    const rage = world.boss?.enraged && !this.raging;
    this.raging = world.boss?.enraged;
    const bossFlash = world.bossDefeated && !this.killedBoss && !visual.reduced;
    if (arrival || rage || bossFlash || world.level > this.level) {
      this.lightStart = this.scene.time.now;
      this.screenLight.setFillStyle(rage ? 0xff6438 : arrival ? 0x172943 : 0xffefc6);
    }
    this.screenLight.setAlpha(visual.reduced ? 0 : 0.42*clamp(1-(this.scene.time.now-(this.lightStart ?? -Infinity))/350,0,1));
    if (world.level > this.level && !visual.reduced) {

      this.emitParticles(this.particles,32,x,y-18);
    }
    if (world.shakeEnabled !== false && !visual.reduced &&
        (world.shake > this.shake || (world.shake > 0 && world.shakeAmplitude > this.shakeAmplitude))) {
      this.camera.shake(DATA.feel.shake.life*1000,world.shakeAmplitude/DATA.WORLD.viewWidth,true);
      this.shakeAmplitude = world.shakeAmplitude;
    }
    if (world.shake <= 0) this.shakeAmplitude = 0;
    this.boss = world.boss;
    this.killedBoss = world.bossDefeated;
    this.level = world.level;
    this.shake = world.shake;
    if (!visual.reduced) {
      if (this.qualityLevel < 2) {
        if (world.movingPlayer && visual.trailAt > this.lastTrailAt) {
          this.emitParticles(this.particles,1,x,y+P.footOffset);
        }
        for (const trail of visual.trails.items) if (trail.active) {
          star(g,trail.x,trail.y,P.trailSize,world.time,GOLD,trail.life/P.trailLife);
        }
      }
      if (visual.laserCharge > 0) {
        const r = P.chargeRadius*visual.laserCharge;
        g.fillStyle(weaponColor("laser",world.enabled.get("laser")?.evolved),visual.laserCharge*0.22).fillCircle(x,y,r*1.25);
        g.fillStyle(anim.weaponColors.laser.accent,visual.laserCharge*P.chargeAlpha).fillCircle(x,y,r);
      }
      for (const p of visual.levelStars.items) if (p.active) {
        star(over,p.x,p.y-(P.levelLife-p.life)*P.levelStarSpeed,P.trailSize,world.time,GOLD,p.life/P.levelLife);
      }
    }
    this.lastTrailAt = visual.trailAt;
    this.updateDrawBounds(player);
    this.enemyCycles = this.motion && this.qualityLevel < 2 && !this.densityLod;
    const idle = world.time*anim.bossIdle.hz*tau;
    this.bossIdleAngle = Math.sin(idle)*anim.bossIdle.angle;
    this.bossIdleScale = 1+Math.cos(idle)*anim.bossIdle.breath;
    const warningHz = DATA.enemies.boss.blinkHz;
    this.enemyWarningBright = Math.floor(world.time*warningHz*2)%2 === 0;
    this.enemyWarningWave = Math.sin(world.time*warningHz*tau);
    this.sync(this.dissolves,visual.dissolves.items,this.dissolve);
    this.sync(this.notes,visual.notes.items,this.note);
    this.buildEffects(world);
    this.shots(world);
    this.satellites(world);
    this.sync(this.enemies,world.enemies.items,this.enemy);
    this.sync(this.bursts,world.bursts.items,this.burst);
    this.drawDecals(world.time);
    this.drawBuildAura(world);
    let activeStars = 0;
    for (const p of world.stars.items) {
      if (!p.active || (this.qualityLevel >= 2 && activeStars++%2 !== 0)) continue;
      star(over,p.x,p.y,4,p.angle,GOLD,p.life/p.maxLife);
    }
    this.sync(this.gems,world.dust.items,this.gem);
    for (let i = this.gemGlowUsed; i < oldGemGlows; i++) this.gemGlows[i].setVisible(false);
    for (let i = this.ultGlowUsed; i < oldUltGlows; i++) this.ultGlows[i].setVisible(false);
    for (let i = this.frostUsed; i < oldFrost; i++) this.frost[i].setVisible(false);
    this.sync(this.heals,world.heals.items,this.heal);
    this.sync(this.bombs,world.bombs.items,this.bomb);
    this.sync(this.enemyShots,world.enemyShots.items,this.enemyShot);
    this.drawNumbers(world);
    this.drawFountains(world);
    this.syncLandingRings(world);
    const attackAge = world.time-visual.attackAt;
    const attacking = attackAge < P.poseInterval;
    const attackPose = attacking && this.scene.textures.exists("player-pose2");
    const walk = this.motion && this.playerWalkTime > 0 && !attackPose ? this.playerWalk : null;
    const pose = walk?.key ?? (attackPose ? "player-pose2" : "player");
    const frame = walk ? animationFrame(walk,this.playerWalkTime) : undefined;
    const {time,movingPlayer} = world;
    const bob = this.motion && movingPlayer ? anim.playerBobPx*(1-Math.cos(this.playerWalkTime*anim.playerBobHz*tau)) : 0;
    const {hairSway,hurtSquash,blinkInterval} = anim;
    const tilt = this.motion ? clamp(visual.tilt/P.dashTilt,-1,1)*anim.playerTiltMax : 0;
    const sway = this.motion && this.qualityLevel === 0
      ? Math.sin(time*hairSway.hz*tau)*hairSway.angle*(movingPlayer ? hairSway.moveScale : 1) : 0;
    const hit = this.motion ? Phaser.Math.Easing.Quadratic.In(clamp(1-(time-player.hurtAt)/hurtSquash.life,0,1)) : 0;
    const poseDelta = clamp(Math.max((this.scene.time.now-this.previousPoseAt)/1000,
      time-this.previousPoseWorldTime),0,motionStyle.maxDelta);
    this.previousPoseWorldTime = time;
    this.previousPoseAt = this.scene.time.now;
    const response = this.motion ? 1-Math.exp(-motionStyle.response*poseDelta) : 1;
    this.playerLean += (tilt+sway-this.playerLean)*response;
    this.playerLift += (bob-this.playerLift)*response;
    if (time >= this.blinkAt+blinkInterval.life) {
      this.blinkAt = time+blinkInterval.min+sample(++this.blinkSeed*14191)*(blinkInterval.max-blinkInterval.min);
    }
    const blinking = this.motion && time >= this.blinkAt;
    const blink = blinking ? Math.sin((time-this.blinkAt)/blinkInterval.life*Math.PI) : 0;
    const blinkHz = invulnBlink.hz ?? 12;
    const alpha = time < player.invulnerableUntil && Math.floor(time*blinkHz*2)%2
      ? invulnBlink.minAlpha ?? invulnBlink.alphaMin ?? 0.35 : 1;
    const thrust = this.motion && attacking ? Math.sin(Math.PI*attackAge/P.poseInterval) : 0;
    if (time < world.dash.end) {
      const {x:dx,y:dy} = world.dash;
      for (const d of [-13,0,13]) {
        const sx = x-d*dy, sy = y+d*dx;
        over.lineStyle(d ? 3 : 6,d ? 0x172943 : 0xfaffeb,0.86)
          .lineBetween(sx-dx*77,sy-dy*77,sx-dx*20,sy-dy*20);
      }
    }
    display(this.player,this.texture(pose),x+Math.cos(player.angle)*thrust*4,y-this.playerLift+hit*5,56,alpha,this.playerLean,
      1+0.12*hit,1+(hurtSquash.scaleY-1)*hit-0.07*blink*(1-hit),frame);
    over.fillStyle(0xae6579,alpha).fillCircle(x+Math.cos(player.angle+tilt)*29,
      y-this.playerLift+Math.sin(player.angle+tilt)*29,3);
    const heal = world.healEffect/DATA.events.heal.effectLife;
    if (heal > 0) ring(over,x,y,24+(1-heal)*28,0x527541,heal,3);
    if (visual.bombLife > 0) {
      const {radius,effectLife} = DATA.items.bomb;
      const fade = clamp(visual.bombLife/effectLife,0,1);
      const r = (1-fade)*radius;
      ring(over,visual.bombX,visual.bombY,r,0xffad4b,fade,16);
      ring(over,visual.bombX,visual.bombY,r,0xffffff,fade,5);
      if (!visual.reduced) this.bombFlash.fillStyle(0xffffff,0.65*fade*fade)
        .fillRect(0,0,DATA.WORLD.viewWidth,DATA.WORLD.viewHeight);
    }
    if (!visual.reduced && world.fireFlash > 0) ring(over,x,y,28,0xffffff,world.fireFlash/DATA.feel.fireFlash,3);
    const levelup = world.levelup;
    this.levelup.setVisible(!visual.reduced && levelup.life > 0);
    if (this.levelup.visible) {
      const progress = 1-levelup.life/DATA.v4.levelupLife;
      display(this.levelup,this.texture("fx-levelup"),levelup.x,levelup.y-18-progress*26,118,
        1-progress,0,1+progress,1+progress*1.25);
    }
  }
}

Hoshikuzu.fieldObstacleType = obstacleType;
Hoshikuzu.fieldStateAt = stateAt;
Hoshikuzu.fieldPulse = fieldPulse;
Hoshikuzu.WorldView = WorldView;
}
