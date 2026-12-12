"use strict";

{
const H = Hoshikuzu;
const {viewWidth,viewHeight} = H.DATA.WORLD;
const version = "Ver 4.0.0";
const paper = H.DATA.graphics.paper;
const {titleBobAmplitude = 6,titleBobPeriod = 3.2,titleSparkles = 10,sceneFadeSeconds = 0.25} =
  H.DATA.show?.bookend ?? {};
const save = window.HoshikuzuSave;

H.TitleScene = class TitleScene extends Phaser.Scene {
  constructor() { super("TitleScene"); }

  create({gameplay}) {
    try {
      if (gameplay.world.phase !== "title") {
        this.scene.stop();
        return;
      }
      gameplay.title = this;
      this.buttons = new Map();
      const listeners = new AbortController();
      this.events.once("shutdown",() => {
        listeners.abort();
        gameplay.title = null;
      });
      window.addEventListener("storage",event => {
        if (leaving || (event.key !== null && event.key !== H.DATA.save.key)) return;
        save.load();
        this.scene.restart({gameplay});
      },{signal:listeners.signal});
      let leaving = false;
      const lockTitle = () => {
        if (leaving) return false;
        leaving = true;
        for (const info of this.buttons.values()) info.background.disableInteractive();
        return true;
      };
      const begin = mode => {
        if (!lockTitle()) return;
        gameplay.sound?.start(false);
        gameplay.begin(mode);
        gameplay.cameras.main.fadeIn(sceneFadeSeconds*1000,58,47,42);
      };
      const root = this.add.container(0,0);
      root.add(this.add.rectangle(viewWidth/2,viewHeight/2,viewWidth,viewHeight,paper.night,paper.overlayAlpha));
      root.add(H.paperPanel?.(this,360,654,654,925) ??
        this.add.rectangle(360,654,654,925,paper.sheet,0.98).setStrokeStyle(3,paper.edge));
      const text = (y,words,size,bold = false) => {
        const item = H.label(this,360,y,words,size,`#${paper.ink.toString(16)}`,bold).setOrigin(0.5).setAlign("center").setWordWrapWidth(600);
        root.add(item);
        return item;
      };
      if (save.needsReset) {
        text(440,"旧バージョンの記録があります",34,true);
        text(570,"Ver 4 では星屑・強化・記録・設定をすべて初期化します。引き継ぎはできません。",26);
        text(695,"残しておく場合は、このまま画面を閉じてください。",20);
        const status = text(870,"",20);
        H.button(this,root,"confirm-reset",360,790,490,72,"初期化して新しく始める",async () => {
          const reset = await save.confirmReset();
          if (listeners.signal.aborted) return;
          if (reset || !save.needsReset) this.scene.restart({gameplay});
          else status.setText("保存できませんでした。記録を確認して再読込してください。");
        });
        return;
      }
      const heading = text(240,"星屑サバイバル",52,true).setScale(0.9);
      this.tweens.add({targets:heading,scale:1,duration:340,ease:"Cubic.Out"});
      text(294,"星煎餅工房を守ろう！",21);
      if (this.textures.exists("title")) {
        const art = this.add.container(360,490,[
          this.add.rectangle(0,0,612,350,paper.night).setStrokeStyle(2,paper.edge),
          this.add.image(0,0,"title").setDisplaySize(602,338.625)
        ]);
        if (this.game.renderer.type === Phaser.WEBGL) {
          const {x,y,toX,toY,w,h,alpha,peak} = paper.titleGlow;
          const glow = this.add.image(x,y,"workshop-light").setDisplaySize(w,h)
            .setTint(H.DATA.graphics.light.kiln).setBlendMode(Phaser.BlendModes.ADD).setAlpha(alpha);
          art.add(glow);
          this.tweens.add({targets:glow,x:toX,y:toY,alpha:peak,
            duration:paper.titlePeriod*1000,ease:"Sine.InOut",yoyo:true,repeat:-1});
        }
        root.add(art);
        this.tweens.add({targets:art,y:490+titleBobAmplitude,duration:titleBobPeriod*250,ease:"Sine.Out",
          onComplete:() => this.tweens.add({targets:art,y:490-titleBobAmplitude,duration:titleBobPeriod*500,
            ease:"Sine.InOut",yoyo:true,repeat:-1})});
        const sparkle = paper.sparkle;
        for (let i = 0; i < titleSparkles; i++) {
          const angle = i*H.tau/titleSparkles;
          const x = Math.cos(angle)*sparkle.x, y = Math.sin(angle)*sparkle.y;
          const star = H.label(this,x,y,"✦",12+i%3*3,"#fff4cd").setOrigin(0.5).setAlpha(0);
          art.add(star);
          this.tweens.add({targets:star,x:x+sparkle.driftX,y:y+sparkle.driftY,alpha:sparkle.alpha,duration:520+i%3*90,delay:i*163,
            hold:80,yoyo:true,repeat:-1,repeatDelay:420+i%4*240,ease:"Sine.InOut"});
        }
      }
      text(685,"矢印・WASD・ドラッグで移動　Space・右下でダッシュ",19);
      gameplay.stage ??= 0;
      const stageName = () => "舞台  " + H.DATA.campaign.stages[gameplay.stage]+"  ›";
      const stage = H.button(this,root,"stage",211,727,292,52,stageName(),() => {
        gameplay.stage = (gameplay.stage+1)%3;
        stage.name.setText(stageName());
      },{size:21});
      const count = Math.min(H.weaponIds.length,1+Math.floor(save.data.totalDust/H.DATA.campaign.unlockDust));
      let index = Math.max(0,H.weaponIds.slice(0,count).indexOf(gameplay.starter));
      gameplay.starter = H.weaponIds[index];
      const captionWeapon = () => H.DATA.weapons[gameplay.starter].name+"  ›";
      const weapon = H.button(this,root,"starter",510,727,292,52,captionWeapon(),() => {
        index = (index+1)%count;
        gameplay.starter = H.weaponIds[index];
        weapon.name.setText(captionWeapon());
      },{size:19});
      text(1098,count === H.weaponIds.length ? "初期武器をすべて解放！" :
        "初期武器 "+count+"/8　次の解放まで星屑 "+Math.ceil(count*H.DATA.campaign.unlockDust-save.data.totalDust),18);
      const selectedColor = 0xf8d78a, idleColor = 0xe9c675;
      const start = H.button(this,root,"start",360,791,418,60,"ゲーム開始",
        () => begin("normal"),{color:selectedColor});
      const {unlocked,records} = save.data.endless;
      const endless = H.button(this,root,"endless",360,857,418,56,"エンドレス",
        () => begin("endless"),{color:unlocked ? idleColor : 0xc8c0b6});
      if (!unlocked) {
        endless.enabled = false;
        endless.background.disableInteractive();
        endless.group.setAlpha(0.65);
      }
      let selectedMode = "normal";
      window.addEventListener("keydown",event => {
        if (event.repeat || event.ctrlKey || event.altKey || event.metaKey || gameplay.world.phase !== "title") return;
        const select = ["ArrowLeft","ArrowRight","Tab"].includes(event.key);
        if (!select && event.key.length !== 1 && event.key !== "Enter" && !event.key.startsWith("Arrow")) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (select) {
          if (unlocked) {
            selectedMode = selectedMode === "normal" ? "endless" : "normal";
            start.background.setFillStyle(selectedMode === "normal" ? selectedColor : idleColor);
            endless.background.setFillStyle(selectedMode === "endless" ? selectedColor : idleColor);
          }
          return;
        }
        begin(selectedMode);
      },{capture:true,signal:listeners.signal});
      text(903,unlocked ? (records.length ? `ベスト ${records[0].seconds}秒` : "ベスト 未記録") : "クリアで解放",21);
      H.button(this,root,"workshop",172,969,164,58,"工房",() => {
        if (!lockTitle()) return;
        const camera = this.cameras.main;
        camera.once("camerafadeoutcomplete",() => this.scene.start("WorkshopScene",{gameplay}));
        camera.fadeOut(sceneFadeSeconds*1000,58,47,42);
      });
      const caption = on => `ボイス ${on ? "ON" : "OFF"}`;
      const voice = H.button(this,root,"voice",360,969,176,58,caption(save.data.settings.voice),
        () => voice.name.setText(caption(gameplay.toggleVoice())),{size:22});
      const vibrationCaption = on => `バイブ ${on ? "ON" : "OFF"}`;
      const vibration = H.button(this,root,"vibration",548,969,164,58,vibrationCaption(save.settings.vibrate === true),
        () => vibration.name.setText(vibrationCaption(gameplay.toggleVibration())),{size:22});
      H.button(this,root,"demo-link",360,1052,244,60,"武器調整デモ",() => { location.search = "?demo"; },{size:22});
      root.add(H.label(this,viewWidth-30,viewHeight-56,"ボイス: AivisSpeech: まお",16,"#d8c7b5").setOrigin(1));
      root.add(H.label(this,viewWidth-30,viewHeight-28,version,22,"#fff6e6").setOrigin(1));
    } catch (error) {
      H.recordError("boot",error,true);
    }
  }
};
}
