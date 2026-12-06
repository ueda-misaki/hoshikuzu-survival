"use strict";

{
const {DATA, presentation:P, clamp, tau, enemyBobPhase, enemyPose} = Hoshikuzu;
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

function bakeSplitTint(textures,pose,tint) {
  if (!textures.exists(pose) || textures.exists(pose+"-split")) return;
  const source = textures.get(pose), image = source.getSourceImage();
  const texture = textures.createCanvas(pose+"-split",image.width,image.height);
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

function star(graphics,x,y,r,angle,color,alpha = 1,outline = false) {
  graphics.fillStyle(color,alpha).beginPath();
  for (let i = 0; i < 10; i++) {
    const a = angle+i*Math.PI/5, size = i%2 ? r*0.56 : r;
    graphics.lineTo(x+Math.cos(a)*size,y+Math.sin(a)*size);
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

// Sample Phaser's frames on the simulation clock so pauses and slow motion also hold the pose.
function animationFrame(animation,time) {
  const index = Math.floor(time*animation.frameRate)%animation.frames.length;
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
    this.bg = scene.add.tileSprite(0,0,world.width,world.height,
      scene.textures.exists("bg-pattern") ? "bg-pattern" : "__WHITE").setOrigin(0).setAlpha(0.18).setDepth(-10);
    this.bg.setTileScale(320/this.bg.frame.width,320/this.bg.frame.height);
    bakeTable(scene);
    this.g = scene.add.graphics().setDepth(1);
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
    bakeSplitTint(scene.textures,"enemy-slime",enemyArt.split.tint);
    bakeSplitTint(scene.textures,"enemy-slime-walk",enemyArt.split.tint);
    bakeSplitTint(scene.textures,"enemy-golem",enemyArt.minigolem.tint);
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
    this.particles = scene.add.particles(0,0,"gold-particle",{
      emitting:false,maxAliveParticles:particleLimit,
      lifespan:420,speed:{min:22,max:95},scale:{start:0.18,end:0},alpha:{start:0.8,end:0},
      rotate:{min:0,max:360}
    }).setDepth(7);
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
    let kilnIndex = 0;
    this.obstacles = (field?.obstacles ?? []).map((obstacle,index) => {
      const {id,x,y,w,h} = obstacle, type = obstacleType(obstacle);
      const image = scene.add.image(x,y,textures[type]).setDepth(-6).setDisplaySize(w || 76,h || 76);
      const view = {id,index,type,image};
      if (type === "crate") {
        view.crack = scene.add.graphics({x,y}).setDepth(-5).setVisible(false);
        view.crack.lineStyle(2,0x392219).beginPath().moveTo(-w*0.24,-h*0.21)
          .lineTo(-w*0.07,-h*0.05).lineTo(-w*0.15,h*0.06).lineTo(w*0.12,h*0.19).strokePath();
      } else if (type === "kiln") {
        const radius = field.kilnGimmick?.radius ?? 160;
        view.kilnIndex = kilnIndex++;
        view.warning = scene.add.circle(x,y,radius,0xf54831,0.13).setStrokeStyle(4,0xe44235).setDepth(-8);
        view.wave = scene.add.circle(x,y,radius,0xffb047,0.22).setStrokeStyle(5,0xff8753).setDepth(-7);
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
    for (const {image} of this.lanterns) image.setScale(64/image.height);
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
      display(puff.image,"glow-dot",puff.x,puff.y-age*smokeRise,24+44*progress,0.32*(1-progress));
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
        image.setVisible(alive).setTint(damaged ? 0x9d7c64 : 0xffffff);
        view.crack.setVisible(alive && damaged);
      } else if (type === "kiln") {
        const phase = stateAt(field?.kilns,id,view.kilnIndex)?.phase;
        const warning = phase === "telegraph";
        if (phase !== view.phase && (phase === "erupt" || (view.phase === "telegraph" && phase === "idle"))) {
          view.eruptAt = time;
        }
        view.phase = phase;
        const progress = (time-view.eruptAt)/0.32;
        const erupting = progress >= 0 && progress < 1;
        image.setTint(warning ? 0xffad7a : 0xffffff);
        view.warning.setVisible(warning).setAlpha(warning ? pulse : 0);
        view.wave.setVisible(erupting && !world.visual.reduced);
        if (erupting) view.wave.setAlpha(1-progress).setScale(0.38+0.87*progress);
        view.flash.setVisible(enhanced && (warning || erupting))
          .setAlpha(warning ? 0.66*pulse : Math.max(0,1-progress*2));
      }
    }
    for (const {id,index,x,y,marker,glow,stars} of this.vents) {
      const phase = stateAt(field?.vents,id,index)?.phase;
      const active = phase === "telegraph" || phase === "erupt";
      marker.setFillStyle(active ? 0xb47b38 : 0x51382a);
      glow.setVisible(active).setAlpha(pulse);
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
    this.playerMotionTime = world.time;
    this.playerWalkTime = 0;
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
        object.setActive(true);
        paint.call(this,object,item,i);
      } else if (object.active) {
        object.setActive(false).setVisible(false);
      }
    }
  }

  texture(name) { return this.scene.textures.exists(name) ? name : "__MISSING"; }

  enemy(image,enemy) {
    const world = this.world, g = this.g;
    const data = DATA.enemies[enemy.type], art = enemyArt[enemy.type], animation = DATA.animation;
    const moving = enemy.moveX || enemy.moveY;
    const walk = this.animEnabled && moving ? this.enemyWalk[art.walk] : null;
    let bob = 0, angle = 0, sx = 1, sy = 1;
    let phase;
    if (!this.densityLod) {
      phase = enemyBobPhase(world,enemy);
      const stride = Math.hypot(enemy.moveX,enemy.moveY);
      bob = stride ? Math.sin(phase)*animation.bob : 0;
      angle = stride ? enemy.moveX/stride*animation.tilt : 0;
      const pop = P.spawnScale+(1-P.spawnScale)*clamp((world.time-enemy.spawnedAt)/P.spawnLife,0,1);
      const hit = Math.max(0,1-(world.time-enemy.hurtAt)/animation.squashLife);
      const breath = enemy.type === "boss" && !(this.animEnabled && this.bossWalk) ? 1+Math.sin(world.time*tau/animation.breathPeriod)*animation.breath : 1;
      sx = pop*breath*(1+(animation.squashX-1)*hit);
      sy = pop*breath*(1+(animation.squashY-1)*hit);
      if (this.qualityLevel === 0 && enemy.type === "crow") g.fillStyle(INK,0.24).fillEllipse(enemy.x,enemy.y+17,34,10);
    }
    const dashWarning = world.time >= enemy.dashStart-data.warning && world.time < enemy.dashStart;
    const burstWarning = enemy.type === "midboss" && enemy.burstWarnUntil > world.time;
    const blinkHz = DATA.enemies.boss.blinkHz;
    const bright = Math.floor(world.time*blinkHz*2)%2 === 0;
    const charge = enemy.type === "charger" ? enemy.charge : null;
    const chargeBright = charge?.phase === "windup" &&
      Math.floor(world.time*(data.windupHz ?? 8)*2)%2 === 0;
    if (charge?.phase === "dash") angle = clamp(charge.dx,-1,1)*animation.tilt;
    const flash = enemy.flash > 0 || chargeBright || ((dashWarning || burstWarning) && bright);
    let pose = walk?.key ?? art.pose;
    if (!pose) {
      const preferred = enemyPose(world,enemy,phase);
      pose = this.scene.textures.exists(preferred) ? preferred : enemy.spriteName;
    }
    let frame = walk ? animationFrame(walk,world.time-enemy.spawnedAt) : undefined;
    if (enemy.type === "boss" && this.animEnabled && this.bossWalk) {
      pose = this.bossWalk.key;
      const dashing = world.time >= enemy.dashStart && world.time < enemy.dashEnd;
      frame = dashWarning ? 2 : dashing ? 3 : moving ? animationFrame(this.bossWalk,world.time-enemy.spawnedAt) : 0;
    }
    const key = pose+(flash ? "-flash" : enemy.elite ? "-elite" : art.tint ? "-split" : "");
    if (burstWarning) this.midbossGlow.fillStyle(0xff7936,bright ? 0.44 : 0.16)
      .fillCircle(enemy.x,enemy.y+bob,art.size*0.48);
    let x = enemy.x+(dashWarning ? Math.sin(world.time*blinkHz*tau)*data.warningShake : 0);
    let y = enemy.y+bob;
    if (enemy.type === "spitter") {
      const age = world.time-enemy.lastShotAt;
      if (age >= 0 && age < 0.08) {
        const recoil = 2*(1-age/0.08)/data.shotSpeed;
        x -= enemy.lastShotVx*recoil;
        y -= enemy.lastShotVy*recoil;
      }
    }
    display(image,this.texture(key),x,y,art.size*(enemy.elite ? DATA.events.elite.scale : 1),1,angle,sx,sy,frame);
    if (this.whiteout && !flash && this.scene.textures.exists(pose+"-flash")) {
      const overlay = this.frost[this.frostUsed++];
      display(overlay,pose+"-flash",image.x,image.y,art.size*(enemy.elite ? DATA.events.elite.scale : 1),
        0.28,angle,sx,sy,frame);
    }
  }

  dissolve(image,item) {
    const fade = item.life/P.dissolveLife;
    const art = enemyArt[item.type];
    const pose = art.pose ?? (this.scene.textures.exists(item.spriteName) ? item.spriteName : Hoshikuzu.enemySpriteNames[item.type]);
    display(image,this.texture(pose+(item.elite ? "-elite" : art.tint ? "-split" : "")),item.x,item.y,
      art.size*(item.elite ? DATA.events.elite.scale : 1),fade,0,1+(1-fade)*(P.dissolveScale-1));
  }

  burst(image,item,index) {
    const progress = 1-item.life/DATA.v4.burstLife;
    display(image,this.texture("fx-burst"),item.x,item.y,item.size*(0.65+0.85*progress),1-progress);
    if (item.serial !== this.burstIds[index]) {
      this.burstIds[index] = item.serial;
      if (!this.world.visual.reduced && !this.densityLod) this.emitParticles(this.particles,8,item.x,item.y);
    }
  }

  note(image,item) {
    display(image,this.texture("fx-note"),item.x,item.y-(P.noteLife-item.life)*P.noteRise,
      P.noteSize,item.life/P.noteLife);
  }

  gem(image,item) {
    display(image,this.texture("gem"),item.x,item.y,item.size);
    if (this.glowsEnabled && !this.densityLod && this.qualityLevel < 3) {
      display(this.gemGlows[this.gemGlowUsed++],"glow-dot",item.x,item.y,P.glow.gemSize,P.glow.alpha);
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

  shots(world) {
    const {player,visual} = world, g = this.g;
    for (let i = 0; i < world.shots.items.length; i++) {
      const shot = world.shots.items[i], note = this.shotNotes[i];
      note.setVisible(shot.active && shot.kind === "marimba");
      if (!shot.active) continue;
      const {x,y,angle,age,life} = shot;
      if (shot.kind === "marimba") {
        display(note,this.texture("fx-note"),x,y,P.noteSize);
      } else if (shot.kind === "arare") {
        const radius = shot.missileChild ? 3 : 4;
        const tail = radius*3;
        g.lineStyle(2,0xe4b55e,0.85).lineBetween(x,y,x-Math.cos(angle)*tail,y-Math.sin(angle)*tail);
        g.fillStyle(INK).fillCircle(x,y,radius+1);
        g.fillStyle(0xfffdf5).fillCircle(x,y,radius);
      } else if (shot.kind === "vacuum") {
        ring(g,x,y,shot.range*age/life,0x697c54,1-age/life,5);
      } else if (shot.kind === "laser") {
        const sx = x-Math.sin(angle)*shot.offset, sy = y+Math.cos(angle)*shot.offset;
        const ex = x+Math.cos(angle)*shot.length, ey = y+Math.sin(angle)*shot.length;
        g.lineStyle(DATA.tuning.laserWidth*2,0xb75066,1-age/life).lineBetween(sx,sy,ex,ey);
        g.lineStyle(3,0xfff5c8,1-age/life).lineBetween(sx,sy,ex,ey);
      } else if (shot.kind === "sugar") {
        const {range,spread} = shot.evolution ?? DATA.weapons.sugar;
        wedge(g,player.x,player.y,range,player.angle,spread,0xd98a9e,0.4);
        g.fillStyle(0xfff9ed);
        for (let j = 1; j <= 13; j++) {
          const a = player.angle+Math.sin(j*4.7)*spread*0.45;
          const r = ((j*0.381+world.time*1.8)%1)*range;
          g.fillCircle(player.x+Math.cos(a)*r,player.y+Math.sin(a)*r,2);
        }
      } else if (shot.kind === "ultdrill") {
        wedge(g,x,y,DATA.ultimates.senbei.radius,age*P.senbeiSpin,2*Math.PI/3,GOLD,1,true);
        this.ultimateGlow(x,y);
      } else if (shot.kind === "senbei") {
        const radius = 13*(shot.evolution?.sizeScale ?? 1);
        if (!visual.reduced && this.qualityLevel < 2) {
          for (let j = shot.ghostCount-1; j >= 0; j--) {
            const ghost = shot.ghosts[j];
            wedge(g,ghost.x,ghost.y,radius,ghost.angle,2*Math.PI/3,GOLD,P.senbeiGhostAlpha*(1-j/shot.ghosts.length));
          }
        }
        wedge(g,x,y,radius,age*P.senbeiSpin,2*Math.PI/3,GOLD,1,true);
      } else {
        star(g,x,y,DATA.tuning.orbSize,age*15,0xc58ba8,1,true);
      }
    }
  }

  satellites(world) {
    const g = this.over;
    const guardAge = world.time-world.guardFlashAt;
    const bright = guardAge >= 0 && guardAge < 0.3 && Math.floor(guardAge*20)%2 === 0;
    for (const {x,y,size} of world.okaki.satellites) {
      const radius = size/2;
      g.fillStyle(INK).fillCircle(x,y,radius);
      g.fillStyle(bright ? 0xfff9df : 0xc2833d).fillCircle(x,y,radius*0.9);
      ring(g,x,y,radius*0.7,0xf1c182,0.85,2);
      g.fillStyle(0x925e32,0.85).fillCircle(x-radius*0.28,y-radius*0.18,radius*0.11)
        .fillCircle(x+radius*0.26,y+radius*0.23,radius*0.09);
    }
  }

  ultimateGlow(x,y,size = P.glow.ultSize,fade = 1) {
    if (!this.glowsEnabled || this.ultGlowUsed === this.ultGlows.length) return;
    display(this.ultGlows[this.ultGlowUsed++],"glow-dot",x,y,size,P.glow.alpha*fade);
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
        ring(g,x,y,radius,0x9f608f,0.65,3);
        star(g,x,y,radius*0.45,-Math.PI/2,0x6c416d,0.48);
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
    const fade = 1-clamp(t/duration,0,1);
    if (weapon === "vacuum") {
      const x = cast.x ?? player.x, y = cast.y ?? player.y;
      this.shockwave(x,y,DATA.ultimates.vacuum.range*(1-fade),fade);
      this.ultimateGlow(x,y,P.glow.ultSize,fade);
    } else if (weapon === "okaki") {
      ring(this.over,player.x,player.y,cast.radius,0xd9a441,0.45+0.4*fade,6);
      ring(this.over,player.x,player.y,cast.radius,0xfff6d2,0.85,2);
    } else if (weapon === "laser") {
      const {length,width} = DATA.ultimates.laser;
      const x = player.x+Math.cos(angle)*length, y = player.y+Math.sin(angle)*length;
      this.over.lineStyle(width,0xc45680,0.85).lineBetween(player.x,player.y,x,y);
      this.over.lineStyle(width/3,0xfff7df,0.95).lineBetween(player.x,player.y,x,y);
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
    this.render = function (world) {
      const start = performance.now();
      render.call(this,world);
      split.renderMs += performance.now()-start;
      split.frames++;
    };
  }

  render(world,paletteOverride) {
    this.updateQuality(performance.now());
    this.world = world;
    this.syncField(world);
    this.densityLod = this.densityLod
      ? world.enemies.used >= P.lodReleaseThreshold
      : world.enemies.used > P.lodThreshold;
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
    this.animEnabled = Hoshikuzu.presentationFlags?.anim !== false;
    if (world.time > this.playerMotionTime) {
      this.playerWalkTime = world.movingPlayer
        ? this.playerWalkTime+world.time-this.playerMotionTime : 0;
      this.playerMotionTime = world.time;
    }
    this.target.setPosition(x,y);
    this.bg.setAlpha(world.boss?.active && !visual.reduced ? 0.25+0.13*Math.sin(world.time*4) : 0.18);
    if (world.boss && this.boss !== world.boss && !visual.reduced) this.camera.fadeIn(520,73,37,41);
    const bossFlash = world.bossDefeated && !this.killedBoss && !visual.reduced;
    if (bossFlash) this.camera.flash(350,255,239,183,true);
    if (world.level > this.level && !visual.reduced) {
      if (!bossFlash) this.camera.flash(280,255,243,194,true);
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
        g.fillStyle(0xff8bb1,visual.laserCharge*0.22).fillCircle(x,y,r*1.25);
        g.fillStyle(0xfff5c8,visual.laserCharge*P.chargeAlpha).fillCircle(x,y,r);
      }
      for (const p of visual.levelStars.items) if (p.active) {
        star(over,p.x,p.y-(P.levelLife-p.life)*P.levelStarSpeed,P.trailSize,world.time,GOLD,p.life/P.levelLife);
      }
    }
    this.lastTrailAt = visual.trailAt;
    this.sync(this.dissolves,visual.dissolves.items,this.dissolve);
    this.sync(this.notes,visual.notes.items,this.note);
    this.shots(world);
    this.satellites(world);
    this.sync(this.enemies,world.enemies.items,this.enemy);
    this.sync(this.bursts,world.bursts.items,this.burst);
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
    const walk = this.animEnabled && this.playerWalkTime > 0 && !attackPose ? this.playerWalk : null;
    const pose = walk?.key ?? (attackPose ? "player-pose2" : "player");
    const frame = walk ? animationFrame(walk,this.playerWalkTime) : undefined;
    const attackBob = this.animEnabled && this.playerWalk && attacking
      ? Math.sin(Math.PI*attackAge/P.poseInterval)*DATA.animation.bob : 0;
    const {squashLife,squashX,squashY} = DATA.animation;
    const hit = Math.max(0,1-(world.time-player.hurtAt)/squashLife);
    const blinkHz = invulnBlink.hz ?? 12;
    const alpha = world.time < player.invulnerableUntil && Math.floor(world.time*blinkHz*2)%2
      ? invulnBlink.minAlpha ?? invulnBlink.alphaMin ?? 0.35 : 1;
    display(this.player,this.texture(pose),x,y-attackBob,56,alpha,visual.tilt,
      1+(squashX-1)*hit,1+(squashY-1)*hit,frame);
    over.fillStyle(0xae6579,alpha).fillCircle(x+Math.cos(player.angle+visual.tilt)*29,
      y-attackBob+Math.sin(player.angle+visual.tilt)*29,3);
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
