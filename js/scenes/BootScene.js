"use strict";

Hoshikuzu.BootScene = class BootScene extends Phaser.Scene {
  constructor() { super("BootScene"); }

  create() {
    // Image elements use relative URLs without XHR or CORS under file://.
    const icons = ["senbei","vacuum","marimba","orb","laser","sugar","arare","okaki",
      "might","speed","armor","magnet","hp","xp","kiwami","resonance"];
    const names = ["player","player-pose2","enemy-slime","enemy-slime-pose2","enemy-golem",
      "enemy-charger","enemy-spitter","enemy-splitgolem","enemy-rice","enemy-crow","enemy-boss","enemy-midboss","item-onigiri","item-bomb","gem","bg-pattern","fx-burst",
      "fx-levelup","fx-note","face-normal","face-damage","face-happy","title",...icons.map(id => `icon-${id}`)];
    const optional = ["cutin-attack","cutin-triumph","prop-crates","prop-sacks","prop-kiln","prop-sign","prop-lantern"];
    const sheets = {
      "player-walk": {count:4,frameRate:8},
      "enemy-slime-walk": {count:4,frameRate:6},
      "enemy-golem-walk": {count:2,frameRate:3},
      "enemy-boss-walk": {count:4,columns:2,width:512,walkCount:2,frameRate:Hoshikuzu.DATA.presentation.bossAnim.frameRate}
    };
    Promise.all([...names,...optional,...Object.keys(sheets)].map(name => new Promise(resolve => {
      const image = new Image();
      image.onload = () => {
        try {
          if (sheets[name]) this.registerAnimation(name,image,sheets[name]);
          else {
            this.textures.addImage(name,image);
            if (name.startsWith("enemy-")) this.variant(name,image,"#fff","-flash");
            if (name === "enemy-golem") this.variant(name,image,Hoshikuzu.DATA.events.elite.tint,"-elite");
          }
        } catch (error) {
          Hoshikuzu.recordError("image",error);
        }
        resolve();
      };
      image.onerror = () => {
        Hoshikuzu.recordError("image",image.getAttribute("src"));
        resolve();
      };
      image.src = `assets/${name}.webp`;
    }))).then(() => {
      for (const name of names) {
        if (!this.textures.exists(name)) this.fallback(name);
      }
      this.registerEnemyShot();
      this.registerLightTextures();
      this.scene.start("GameScene");
    }).catch(error => Hoshikuzu.recordError("boot",error,true));
  }

  registerAnimation(name,image,{count,frameRate,columns = count,width,walkCount = count}) {
    const frameWidth = image.naturalWidth/columns, frameHeight = image.naturalHeight/(count/columns);
    if (!Number.isInteger(frameWidth) || frameWidth !== frameHeight || (width && image.naturalWidth !== width)) {
      throw new Error(`Invalid sprite sheet dimensions: ${name}`);
    }
    this.textures.addSpriteSheet(name,image,{frameWidth,frameHeight});
    const variants = [];
    if (name.startsWith("enemy-")) variants.push(this.variant(name,image,"#fff","-flash"));
    if (name === "enemy-golem-walk") {
      variants.push(this.variant(name,image,Hoshikuzu.DATA.events.elite.tint,"-elite"));
    }
    for (const texture of variants) {
      for (let frame = 0; frame < count; frame++) {
        texture.add(frame,0,frame%columns*frameWidth,Math.floor(frame/columns)*frameHeight,frameWidth,frameHeight);
      }
    }
    this.anims.create({
      key:name,
      frames:this.anims.generateFrameNumbers(name,{start:0,end:walkCount-1}),
      frameRate,
      repeat:-1
    });
  }

  fallback(name) {
    if (["bg-pattern","title","player-pose2","enemy-slime-pose2"].includes(name)) return;
    if (name.startsWith("icon-")) {
      const id = name.slice(5);
      const texture = this.textures.createCanvas(name,96,96);
      const ctx = texture.context;
      ctx.fillStyle = id in Hoshikuzu.DATA.weapons ? "#884356" :
        id in Hoshikuzu.DATA.passives ? "#39665a" : "#795726";
      ctx.beginPath();
      ctx.arc(48,48,44,0,2*Math.PI);
      ctx.fill();
      ctx.fillStyle = "#fff6e6";
      ctx.font = "bold 46px sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(id[0].toUpperCase(),48,48);
      texture.refresh();
      return;
    }
    if (name === "enemy-midboss") {
      const image = this.textures.get("enemy-golem").getSourceImage();
      const texture = this.variant("enemy-midboss",image,"rgba(66,37,30,0.58)","");
      this.variant(name,texture.getSourceImage(),"#fff","-flash");
      return;
    }
    const g = this.make.graphics({add:false});
    const ink = 0x3a2f2a, gold = 0xd9a441;
    const star = (radius,color) => {
      g.fillStyle(color).lineStyle(3,ink).beginPath();
      for (let i = 0; i < 10; i++) {
        const angle = i*Math.PI/5-Math.PI/2, r = i%2 ? radius*0.56 : radius;
        g.lineTo(48+Math.cos(angle)*r,48+Math.sin(angle)*r);
      }
      g.closePath().fillPath().strokePath();
    };
    if (name === "item-onigiri") {
      g.fillStyle(0xfff8df).lineStyle(3,ink).beginPath().moveTo(48,10)
        .lineTo(86,83).lineTo(10,83).closePath().fillPath().strokePath();
      g.fillStyle(ink).fillRect(35,57,26,26);
    } else if (name === "item-bomb") {
      star(35,0x433633);
      g.lineStyle(6,0xf7d58c).lineBetween(64,24,76,13);
      g.fillStyle(0xff9a3f).fillCircle(78,11,6);
      g.fillStyle(0xffebac).fillCircle(78,11,3);
    } else if (name === "fx-note") {
      g.fillStyle(0x795382).fillEllipse(34,70,31,22).fillRect(44,16,7,51).fillRect(48,16,20,9);
    } else if (name === "fx-levelup") {
      g.lineStyle(3,gold).strokeEllipse(48,78,72,20);
      g.fillStyle(0xedc566,0.44).fillRect(36,12,24,66);
    } else if (name.startsWith("enemy-")) {
      const colors = {charger:0xb76b40,spitter:0x794b39,splitgolem:0xa86d4e,slime:0x8d715f,golem:0xb48160,rice:0xede0aa,crow:0x353124,boss:0x543527};
      const type = name.slice(6);
      const block = type === "golem" || type === "boss" || type === "splitgolem";
      g.fillStyle(colors[type]).lineStyle(3,ink);
      if (block) g.fillRoundedRect(8,8,80,80,11).strokeRoundedRect(8,8,80,80,11);
      else g.fillEllipse(48,48,80,type === "rice" ? 88 : 64);
      g.fillStyle(0xfff6e6).fillCircle(32,46,4).fillCircle(64,46,4);
    } else if (name.startsWith("face-")) {
      g.fillStyle(name === "face-damage" ? 0xd98a9e : 0xffebc3).fillCircle(48,48,43);
      g.fillStyle(ink).fillCircle(33,42,4).fillCircle(63,42,4);
      g.lineStyle(4,ink).beginPath();
      if (name === "face-happy") g.arc(48,52,13,0,Math.PI);
      else if (name === "face-damage") g.arc(48,68,13,Math.PI,2*Math.PI);
      else g.moveTo(38,61).lineTo(58,61);
      g.strokePath();
    } else {
      star(43,gold);
      if (name === "player") g.fillStyle(ink).fillCircle(36,46,4).fillCircle(60,46,4);
    }
    g.generateTexture(name,96,96);
    if (name.startsWith("enemy-")) {
      const canvas = this.textures.get(name).getSourceImage();
      this.variant(name,canvas,"#fff","-flash");
      if (name === "enemy-golem") this.variant(name,canvas,Hoshikuzu.DATA.events.elite.tint,"-elite");
    }
    g.destroy();
  }

  registerEnemyShot() {
    const g = this.make.graphics({add:false});
    // Layer translucent discs to bake a soft orange halo around the bright core.
    for (let radius = 16; radius > 4; radius--) {
      g.fillStyle(0xff6930,0.065).fillCircle(16,16,radius);
    }
    g.fillStyle(0xffa346,0.94).fillCircle(16,16,6);
    g.fillStyle(0xffebbb).fillCircle(16,16,3);
    g.generateTexture("enemy-shot",32,32);
    g.destroy();
  }

  registerLightTextures() {
    const size = 128, center = size/2;
    const glow = this.textures.createCanvas("glow-dot",size,size);
    const gradient = glow.context.createRadialGradient(center,center,0,center,center,center);
    gradient.addColorStop(0,"#fff");
    gradient.addColorStop(1,"rgba(255,255,255,0)");
    glow.context.fillStyle = gradient;
    glow.context.fillRect(0,0,size,size);
    glow.refresh();

    const vignette = this.textures.createCanvas("snow-vignette",size,size);
    const edge = vignette.context.createRadialGradient(center,center,center*0.55,center,center,center);
    edge.addColorStop(0,"rgba(255,255,255,0)");
    edge.addColorStop(1,"rgba(255,255,255,0.42)");
    vignette.context.fillStyle = edge;
    vignette.context.fillRect(0,0,size,size);
    vignette.refresh();
  }

  variant(name,image,color,suffix) {
    const texture = this.textures.createCanvas(name+suffix,image.naturalWidth ?? image.width,image.naturalHeight ?? image.height);
    const ctx = texture.context;
    ctx.drawImage(image,0,0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = color;
    ctx.fillRect(0,0,texture.width,texture.height);
    texture.refresh();
    return texture;
  }
};
