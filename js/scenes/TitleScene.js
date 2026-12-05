"use strict";

{
const H = Hoshikuzu;
const {viewWidth,viewHeight} = H.DATA.WORLD;
const version = "Ver 1.7.0";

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
      root.add(this.add.rectangle(360,632,654,742,0xfff6e6,0.98).setStrokeStyle(3,0xb88857));
      const text = (y,words,size,bold = false) => root.add(
        H.label(this,360,y,words,size,"#513326",bold).setOrigin(0.5).setAlign("center").setWordWrapWidth(600)
      );
      text(295,"星屑サバイバル",52,true);
      text(342,"星煎餅工房を守ろう！",21);
      if (this.textures.exists("title")) root.add(this.add.image(360,522,"title").setDisplaySize(602,338.625));
      text(730,"星煎餅工房、防衛開始！",35,true);
      text(777,"先輩、星煎餅を動かして５分間守りきりましょう！",23);
      H.button(this,root,"start",360,863,418,84,"ゲーム開始",() => gameplay.begin());
      text(950,"WASD・矢印キー・ドラッグで移動。攻撃はおまかせ！",22);
      H.button(this,root,"demo-link",360,1052,244,60,"武器調整デモ",() => { location.search = "?demo"; },{size:22});
      root.add(H.label(this,viewWidth-30,viewHeight-28,version,22,"#fff6e6").setOrigin(1));
    } catch (error) {
      H.recordError("boot",error,true);
    }
  }
};
}
