"use strict";

{
const H = Hoshikuzu;
const {WORLD,meta} = H.DATA;
const save = window.HoshikuzuSave;
const percent = value => `${Number((value*100).toFixed(1))}%`;
const effects = {
  speed:["移動速度",(node,level) => percent(1+node.per*level)],
  magnet:["吸引半径",(node,level) => `+${node.per*level}px`],
  hp:["最大HP",(node,level) => `+${node.per*level}`],
  xp:["XP獲得",(node,level) => percent(1+node.per*level)],
  armor:["被ダメージ",(node,level) => percent(node.per**level)],
  startLevel:["開始時の3択",(node,level) => `${node.per*level}回`],
  revive:["復活（各ラン1回）",(node,level) => level ? `HP ${percent(node.per)}` : "なし"],
  ultRate:["奥義ゲージ加算",(node,level) => percent(1+node.per*level)]
};

H.WorkshopScene = class WorkshopScene extends Phaser.Scene {
  constructor() { super("WorkshopScene"); }

  create({gameplay}) {
    this.gameplay = gameplay;
    gameplay.workshop = this;
    this.events.once("shutdown",() => { gameplay.workshop = null; });
    this.buttons = new Map();
    this.confirmReset = false;
    this.root = this.add.container(0,0);
    const {viewWidth:w,viewHeight:h} = WORLD;
    this.root.add([
      this.add.rectangle(w/2,h/2,w,h,0x3a2f2a,0.74),
      this.add.rectangle(w/2,h/2,664,1196,0xfff6e6).setStrokeStyle(3,0xb88857)
    ]);
    this.text(360,96,"工房",46,true);
    this.balance = this.text(360,156,"",25,true);
    this.cards = this.add.container(0,0);
    this.root.add(this.cards);
    H.button(this,this.root,"workshop-back",173,1172,230,61,"タイトルへ",
      () => this.scene.start("TitleScene",{gameplay}));
    this.reset = H.button(this,this.root,"workshop-reset",547,1172,230,61,"データを消す",
      () => this.resetData(),{color:0xe5b4ae,size:22});
    this.notice = this.text(360,1113,"",22,true);
    this.refresh();
  }

  text(x,y,words,size,bold = false) {
    const label = H.label(this,x,y,words,size,"#513326",bold).setOrigin(0.5);
    this.root.add(label);
    return label;
  }

  refresh() {
    const {dust,totalDust,nodes,endless} = save.data;
    this.balance.setText(`星屑 ${dust.toLocaleString("ja-JP")}　／　累計 ${totalDust.toLocaleString("ja-JP")}`);
    this.cards.removeAll(true);
    Object.entries(meta.nodes).forEach(([id,node],index) => {
      const x = 199+(index%2)*322, y = 270+Math.floor(index/2)*161;
      const level = nodes[id], maxed = level >= node.max, cost = node.costs[level];
      const available = !maxed && dust >= cost;
      const [description,value] = effects[id];
      const current = value(node,level);
      const detail = maxed ? current : `${current} → ${value(node,level+1)}`;
      const cardText = (offset,words,size,bold = false) =>
        H.label(this,x,y+offset,words,size,"#513326",bold).setOrigin(0.5);
      this.cards.add([
        this.add.rectangle(x,y,302,146,0xf2e1d4).setStrokeStyle(2,0xc29b79),
        cardText(-51,node.name,24,true),
        cardText(-23,`Lv ${level}　${"●".repeat(level)}${"○".repeat(node.max-level)}`,19),
        cardText(5,`${description}  ${detail}`,17)
      ]);
      const buy = H.button(this,this.cards,`buy-${id}`,x,y+43,252,42,
        maxed ? "最大レベル" : `星屑 ${cost}${available ? "" : " ・ 不足"}`,() => {
          if (available && save.buy(id)) {
            this.gameplay.sound?.start(false);
            this.gameplay.sound?.play(new Set(["level"]));
            this.refresh();
          } else if (!this.tweens.isTweening(buy.group)) {
            this.tweens.add({targets:buy.group,x:x+5,yoyo:true,repeat:2,duration:45,onComplete:() => buy.group.setX(x)});
          }
        },{size:19,color:available ? 0xe9c675 : 0xd8ccc1});
      buy.enabled = available;
      if (!available) buy.background.input.cursor = "default";
    });
    const records = endless.records.slice(0,H.DATA.save.recordsMax);
    this.cards.add(H.label(this,360,843,"エンドレス記録",27,"#513326",true).setOrigin(0.5));
    const lines = records.length ? records.map(({seconds,kills,date},i) =>
      `${i+1}.　${seconds}秒　／　撃破 ${kills}体　／　${date}`) : ["まだ記録がありません"];
    lines.forEach((line,i) => {
      this.cards.add(H.label(this,360,887+i*40,line,22,"#513326").setOrigin(0.5));
    });
  }

  resetData() {
    if (!this.confirmReset) {
      this.confirmReset = true;
      this.notice.setText("もう一度押すと本当に消えます");
      return;
    }
    this.confirmReset = false;
    const reset = save.resetAll();
    this.notice.setText(reset ? "" : "セーブデータを消せませんでした");
    this.gameplay.sound?.setVoiceEnabled(save.data.settings.voice);
    this.refresh();
  }
};
}
