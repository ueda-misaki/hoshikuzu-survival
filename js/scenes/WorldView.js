"use strict";

{
const {DATA, presentation:P, clamp, tau, enemyBobPhase, enemyPose} = Hoshikuzu;
const GOLD = 0xd9a441;
const INK = 0x3a2f2a;
const slimeSize = 44;
const enemyArt = {
  slime:{size:slimeSize,walk:"slime"},
  split:{size:slimeSize*1.3,walk:"slime",tint:"rgba(75,36,20,0.42)"},
  mini:{size:slimeSize*0.55,walk:"slime"},
  golem:{size:84,walk:"golem"},
  rice:{size:32},
  crow:{size:DATA.enemies.crow.size},
  midboss:{size:DATA.enemies.midboss.size},
  boss:{size:DATA.enemies.boss.size}
};

function bakeSplitTint(textures,pose) {
  if (!textures.exists(pose) || textures.exists(pose+"-split")) return;
  const source = textures.get(pose), image = source.getSourceImage();
  const texture = textures.createCanvas(pose+"-split",image.width,image.height);
  const ctx = texture.context;
  ctx.drawImage(image,0,0);
  ctx.globalCompositeOperation = "source-atop";
  ctx.fillStyle = enemyArt.split.tint;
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

function props(scene) {
  const art = scene.make.graphics({add:false});
  const types = ["crate","table","sack"];
  for (const type of types) {
    art.clear().fillStyle(0x634934,0.22).fillEllipse(51,76,92,22);
    if (type === "sack") {
      art.fillStyle(0xbc9f77).fillRoundedRect(23,26,56,55,16);
      art.fillStyle(0xd7bc91).fillRoundedRect(26,25,47,48,15).fillEllipse(49,26,30,14);
      art.lineStyle(3,0x92724d).lineBetween(34,30,64,30);
      art.fillStyle(0xf2deae).fillEllipse(50,53,22,18);
    } else {
      const table = type === "table";
      const width = table ? 94 : 64, x = (100-width)/2;
      art.fillStyle(0x875b42).fillRoundedRect(x,34,width,44,6);
      art.fillStyle(0xb8855c).fillRoundedRect(x,24,width,33,6);
      art.lineStyle(3,0x986e50).lineBetween(x+4,41,x+width-4,41);
      if (table) art.fillStyle(0xf4d898).fillCircle(41,33,6).fillCircle(58,37,5);
      else art.lineStyle(4,0x754e35).lineBetween(x+9,55,x+width-8,74);
    }
    art.generateTexture(type,100,92);
  }
  art.destroy();
  for (let i = 0; i < 42; i++) {
    scene.add.image(105+i*389%2390,105+i*613%2390,types[i%3]).setDepth(-8)
      .setScale(0.7+i%5*0.12).setRotation((i%7-3)*0.12).setAlpha(0.62);
  }
}

class WorldView {
  constructor(scene,world) {
    this.scene = scene;
    this.camera = scene.cameras.main;
    this.camera.setBounds(0,0,world.width,world.height).setBackgroundColor(0xf7f0e1);
    this.bg = scene.add.tileSprite(0,0,world.width,world.height,
      scene.textures.exists("bg-pattern") ? "bg-pattern" : "__WHITE").setOrigin(0).setAlpha(0.18).setDepth(-10);
    this.bg.setTileScale(320/this.bg.frame.width,320/this.bg.frame.height);
    props(scene);
    this.g = scene.add.graphics().setDepth(1);
    this.midbossGlow = scene.add.graphics().setDepth(3).setBlendMode(Phaser.BlendModes.ADD);
    this.over = scene.add.graphics().setDepth(9);
    this.bombFlash = scene.add.graphics().setDepth(12).setScrollFactor(0);
    this.target = scene.add.zone(world.player.x,world.player.y,1,1);
    this.camera.startFollow(this.target,false,DATA.WORLD.cameraLerp,DATA.WORLD.cameraLerp);
    this.player = scene.add.image(0,0,"__WHITE").setDepth(8);
    this.playerWalk = scene.anims.get("player-walk");
    this.enemyWalk = {
      slime:scene.anims.get("enemy-slime-walk"),
      golem:scene.anims.get("enemy-golem-walk")
    };
    bakeSplitTint(scene.textures,"enemy-slime");
    bakeSplitTint(scene.textures,"enemy-slime-walk");
    this.levelup = scene.add.image(0,0,"__WHITE").setDepth(10);
    this.enemies = pool(scene,DATA.limits.enemies,4);
    this.dissolves = pool(scene,DATA.limits.enemies,2);
    this.bursts = pool(scene,DATA.v4.burstCapacity,5);
    this.notes = pool(scene,P.noteCapacity,2);
    this.shotNotes = pool(scene,DATA.limits.shots,3);
    this.gems = pool(scene,DATA.limits.dust,6);
    this.heals = pool(scene,DATA.limits.enemies,6);
    this.bombs = pool(scene,DATA.items.bomb.capacity,6);
    this.enemyShots = pool(scene,DATA.limits.enemyShots,7);
    this.numbers = pool(scene,DATA.feel.numbers.capacity,11,true);
    const mote = scene.make.graphics({add:false});
    star(mote,16,16,15,0,GOLD);
    mote.generateTexture("gold-particle",32,32);
    mote.destroy();
    this.particles = scene.add.particles(0,0,"gold-particle",{
      emitting:false,maxParticles:180,maxAliveParticles:180,
      lifespan:420,speed:{min:22,max:95},scale:{start:0.18,end:0},alpha:{start:0.8,end:0},
      rotate:{min:0,max:360}
    }).setDepth(7);
    this.particles.reserve(180);
    this.burstIds = new Uint32Array(DATA.v4.burstCapacity);
    this.reset(world);
  }

  reset(world) {
    this.playerMotionTime = world.time;
    this.playerWalkTime = 0;
    this.target.setPosition(world.player.x,world.player.y);
    this.camera.resetFX().centerOn(world.player.x,world.player.y);
    this.camera.preRender();
    this.particles.killAll();
    this.burstIds.fill(0);
    this.lastTrailAt = 0;
    this.boss = null;
    this.killedBoss = false;
    this.shake = 0;
    this.densityLod = false;
    this.level = world.level;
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
      const breath = enemy.type === "boss" ? 1+Math.sin(world.time*tau/animation.breathPeriod)*animation.breath : 1;
      sx = pop*breath*(1+(animation.squashX-1)*hit);
      sy = pop*breath*(1+(animation.squashY-1)*hit);
      if (enemy.type === "crow") g.fillStyle(INK,0.24).fillEllipse(enemy.x,enemy.y+17,34,10);
    }
    const dashWarning = world.time >= enemy.dashStart-data.warning && world.time < enemy.dashStart;
    const burstWarning = enemy.type === "midboss" && enemy.burstWarnUntil > world.time;
    const blinkHz = DATA.enemies.boss.blinkHz;
    const bright = Math.floor(world.time*blinkHz*2)%2 === 0;
    const flash = enemy.flash > 0 || ((dashWarning || burstWarning) && bright);
    let pose = walk?.key;
    if (!walk) {
      const preferred = enemyPose(world,enemy,phase);
      pose = this.scene.textures.exists(preferred) ? preferred : enemy.spriteName;
    }
    const key = pose+(flash ? "-flash" : enemy.elite ? "-elite" : art.tint ? "-split" : "");
    const frame = walk ? animationFrame(walk,world.time-enemy.spawnedAt) : undefined;
    if (burstWarning) this.midbossGlow.fillStyle(0xff7936,bright ? 0.44 : 0.16)
      .fillCircle(enemy.x,enemy.y+bob,art.size*0.48);
    display(image,this.texture(key),enemy.x+(dashWarning ? Math.sin(world.time*blinkHz*tau)*data.warningShake : 0),
      enemy.y+bob,art.size*(enemy.elite ? DATA.events.elite.scale : 1),1,angle,sx,sy,frame);
  }

  dissolve(image,item) {
    const fade = item.life/P.dissolveLife;
    const art = enemyArt[item.type];
    const pose = this.scene.textures.exists(item.spriteName) ? item.spriteName : Hoshikuzu.enemySpriteNames[item.type];
    display(image,this.texture(pose+(item.elite ? "-elite" : art.tint ? "-split" : "")),item.x,item.y,
      art.size*(item.elite ? DATA.events.elite.scale : 1),fade,0,1+(1-fade)*(P.dissolveScale-1));
  }

  burst(image,item,index) {
    const progress = 1-item.life/DATA.v4.burstLife;
    display(image,this.texture("fx-burst"),item.x,item.y,item.size*(0.65+0.85*progress),1-progress);
    if (item.serial !== this.burstIds[index]) {
      this.burstIds[index] = item.serial;
      if (!this.world.visual.reduced && !this.densityLod) this.particles.explode(8,item.x,item.y);
    }
  }

  note(image,item) {
    display(image,this.texture("fx-note"),item.x,item.y-(P.noteLife-item.life)*P.noteRise,
      P.noteSize,item.life/P.noteLife);
  }

  gem(image,item) { display(image,this.texture("gem"),item.x,item.y,item.size); }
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
    text.setPosition(item.x,item.y).setAlpha(item.life/DATA.feel.numbers.life).setVisible(true);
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
      } else if (shot.kind === "senbei") {
        const radius = 13*(shot.evolution?.sizeScale ?? 1);
        if (!visual.reduced) {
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

  render(world) {
    this.world = world;
    this.densityLod = this.densityLod
      ? world.enemies.used >= P.lodReleaseThreshold
      : world.enemies.used > P.lodThreshold;
    const {visual,player} = world;
    const {x,y} = player, g = this.g.clear(), over = this.over.clear();
    this.midbossGlow.clear();
    this.bombFlash.clear();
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
      this.particles.explode(32,x,y-18);
    }
    if (world.shake > this.shake && !visual.reduced) {
      this.camera.shake(DATA.feel.shake.life*1000,world.shakeAmplitude/DATA.WORLD.viewWidth,true);
    }
    this.boss = world.boss;
    this.killedBoss = world.bossDefeated;
    this.level = world.level;
    this.shake = world.shake;
    if (!visual.reduced) {
      if (world.movingPlayer && visual.trailAt > this.lastTrailAt) this.particles.emitParticleAt(x,y+P.footOffset,1);
      for (const trail of visual.trails.items) if (trail.active) {
        star(g,trail.x,trail.y,P.trailSize,world.time,GOLD,trail.life/P.trailLife);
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
    this.sync(this.enemies,world.enemies.items,this.enemy);
    this.sync(this.bursts,world.bursts.items,this.burst);
    for (const p of world.stars.items) if (p.active) star(over,p.x,p.y,4,p.angle,GOLD,p.life/p.maxLife);
    this.sync(this.gems,world.dust.items,this.gem);
    this.sync(this.heals,world.heals.items,this.heal);
    this.sync(this.bombs,world.bombs.items,this.bomb);
    this.sync(this.enemyShots,world.enemyShots.items,this.enemyShot);
    this.sync(this.numbers,world.numbers.items,this.number);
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
    const alpha = world.time < player.invulnerableUntil && Math.floor(world.time*20)%2 ? 0.45 : 1;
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

Hoshikuzu.WorldView = WorldView;
}
