"use strict";

Hoshikuzu.BootScene = class BootScene extends Phaser.Scene {
  constructor() { super("BootScene"); }

  create() {
    // Image elements use relative URLs without XHR or CORS under file://.
    const names = ["player","player-pose2","enemy-slime","enemy-slime-pose2","enemy-golem",
      "enemy-rice","enemy-crow","enemy-boss","item-onigiri","gem","bg-pattern","fx-burst",
      "fx-levelup","fx-note","face-normal","face-damage","face-happy","title"];
    Promise.all(names.map(name => new Promise(resolve => {
      const image = new Image();
      image.onload = () => {
        try {
          this.textures.addImage(name,image);
          if (name.startsWith("enemy-")) this.variant(name,image,"#fff","-flash");
          if (name === "enemy-golem") this.variant(name,image,Hoshikuzu.DATA.events.elite.tint,"-elite");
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
      this.scene.start("GameScene");
    }).catch(error => Hoshikuzu.recordError("boot",error,true));
  }

  fallback(name) {
    if (["bg-pattern","title","player-pose2","enemy-slime-pose2"].includes(name)) return;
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
    } else if (name === "fx-note") {
      g.fillStyle(0x795382).fillEllipse(34,70,31,22).fillRect(44,16,7,51).fillRect(48,16,20,9);
    } else if (name === "fx-levelup") {
      g.lineStyle(3,gold).strokeEllipse(48,78,72,20);
      g.fillStyle(0xedc566,0.44).fillRect(36,12,24,66);
    } else if (name.startsWith("enemy-")) {
      const colors = {slime:0x8d715f,golem:0xb48160,rice:0xede0aa,crow:0x353124,boss:0x543527};
      const type = name.slice(6);
      const block = type === "golem" || type === "boss";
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

  variant(name,image,color,suffix) {
    const texture = this.textures.createCanvas(name+suffix,image.naturalWidth ?? image.width,image.naturalHeight ?? image.height);
    const ctx = texture.context;
    ctx.drawImage(image,0,0);
    ctx.globalCompositeOperation = "source-atop";
    ctx.fillStyle = color;
    ctx.fillRect(0,0,image.naturalWidth,image.naturalHeight);
    texture.refresh();
  }
};
