"use strict";

{
const H = Hoshikuzu;
const {viewWidth,viewHeight} = H.DATA.WORLD;
const version = "Ver 2.2.1";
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
      this.events.once("shutdown",() => { gameplay.title = null; });
      const root = this.add.container(0,0);
      root.add(this.add.rectangle(viewWidth/2,viewHeight/2,viewWidth,viewHeight,0x3a2f2a,0.61));
      root.add(this.add.rectangle(360,654,654,925,0xfff6e6,0.98).setStrokeStyle(3,0xb88857));
      const text = (y,words,size,bold = false) => root.add(
        H.label(this,360,y,words,size,"#513326",bold).setOrigin(0.5).setAlign("center").setWordWrapWidth(600)
      );
      text(240,"星屑サバイバル",52,true);
      text(294,"星煎餅工房を守ろう！",21);
      if (this.textures.exists("title")) root.add(this.add.image(360,490,"title").setDisplaySize(602,338.625));
      text(688,"WASD・矢印キー・ドラッグで移動。攻撃はおまかせ！",22);
      H.button(this,root,"start",360,768,418,68,"ゲーム開始",() => gameplay.begin("normal"));
      const {unlocked,records} = save.data.endless;
      const endless = H.button(this,root,"endless",360,848,418,65,"エンドレス",
        () => gameplay.begin("endless"),{color:unlocked ? 0xe9c675 : 0xc8c0b6});
      if (!unlocked) {
        endless.enabled = false;
        endless.background.disableInteractive();
        endless.group.setAlpha(0.65);
      }
      text(903,unlocked ? (records.length ? `ベスト ${records[0].seconds}秒` : "ベスト 未記録") : "クリアで解放",21);
      H.button(this,root,"workshop",172,969,164,58,"工房",() => {
        this.scene.start("WorkshopScene",{gameplay});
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
