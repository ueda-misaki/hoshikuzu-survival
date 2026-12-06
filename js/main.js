"use strict";

{
const H = Hoshikuzu;
H.query = new URLSearchParams(location.search);
H.presentationFlags ??= {anim:true};
H.presentationFlags.cutin ??= true;
const renderer = ["https:","http:"].includes(location.protocol) ? Phaser.AUTO : Phaser.CANVAS;
const {WORLD} = H.DATA;
document.documentElement.style.setProperty("--game-aspect",WORLD.viewWidth/WORLD.viewHeight);
document.documentElement.style.setProperty("--tile-fraction",320/WORLD.viewWidth);
const diagnostics = H.query.has("diagnostics");

window.__hoshikuzuDebug = Object.freeze({
  get state() {
    const game = H.gameplay, world = game?.world, hud = game?.hud;
    if (!hud || !world) return null;
    return {
      renderer:game.game.renderer?.type, mode:world.mode,
      phase:world.phase,time:world.time,hp:world.player.hp,maxHp:world.player.maxHp,kills:world.kills,
      level:world.level,xp:world.xp,player:{x:world.player.x,y:world.player.y},
      camera:{x:game.camera.scrollX,y:game.camera.scrollY,width:game.camera.width,height:game.camera.height},
      world:{width:world.width,height:world.height},
      scroll:{x:scrollX,y:scrollY,width:document.documentElement.scrollWidth,height:document.documentElement.scrollHeight},
      hud:{
        hp:Boolean(hud.hp?.visible),xp:Boolean(hud.bars?.visible),time:Boolean(hud.clock?.visible),
        level:Boolean(hud.level?.visible),kills:Boolean(hud.kills?.visible),combo:Boolean(hud.combo?.visible),
        face:Boolean(hud.face?.visible),mute:Boolean(hud.buttons.get("mute")?.group.visible),
        minimap:Boolean(hud.minimap?.visible && hud.mapDraws),mapDots:hud.mapDots,mapDraws:hud.mapDraws,
        boss:hud.boss?.visible,warning:hud.warning?.visible,rush:hud.rush?.visible
      },
      boss:world.boss?.active ? {hp:world.boss.hp,y:world.boss.y,ghost:world.visual.bossGhost} : null,
      events:{rush:world.rushStartedAt,elite:world.eliteSpawnedAt,boss:world.bossSpawnedAt},
      heals:world.heals.used,choices:[...(world.choices ?? [])],
      weapons:Array.from(world.enabled,([id,state]) => ({id,level:state.level,evolved:state.evolved})),
      shots:world.shots.items.filter(s => s.active).map(s => ({kind:s.kind,damage:s.damage,evolved:Boolean(s.evolution)})),
      selftest:hud.reportResults?.map(result => ({...result})),report:hud.report?.text,
      fatal:H.errors.fatal
    };
  },
  get field() {
    const field = H.gameplay?.world?.field;
    return field ? structuredClone(field) : null;
  },
  describeOffer(offer) {
    const world = H.gameplay?.world;
    return world ? H.describeOffer(world,offer) : null;
  },
  describeWeapon(id) {
    const world = H.gameplay?.world;
    return world ? H.describeWeapon(world,id) : null;
  },
  effectiveStats() {
    const world = H.gameplay?.world;
    return world ? H.effectiveStats(world) : null;
  },
  get count() { return H.errors.count; },
  get entries() { return H.errors.entries.map(entry => ({...entry})); },
  get data() { return JSON.parse(JSON.stringify(H.DATA)); },
  button(id) {
    const info = H.gameplay?.workshop?.buttons.get(id) ?? H.gameplay?.title?.buttons.get(id) ?? H.gameplay?.hud?.buttons.get(id);
    if (!info?.enabled) return null;
    for (let group = info.group; group; group = group.parentContainer) {
      if (!group.visible) return null;
    }
    const canvas = H.gameplay.game.canvas.getBoundingClientRect();
    return {x:canvas.left+info.x/WORLD.viewWidth*canvas.width,y:canvas.top+info.y/WORLD.viewHeight*canvas.height};
  },
  failFrame() { if (diagnostics) H.failNextFrame = true; },
  grantXp() {
    if (!diagnostics) return;
    const world = H.gameplay.world;
    if (world.phase === "playing" && world.game) world.xp += H.xpNeeded(world.level);
  }
});

try {
  if (H.errors.fatal) throw new Error("ゲームを読み込めませんでした。");
  class Game extends Phaser.Game {
    boot() {
      try {
        super.boot();
      } catch (error) {
        // AUTO probes support before Phaser creates the game's WebGL context.
        if (renderer === Phaser.AUTO && !this.renderer && (error.message === "WebGL unsupported" ||
          error.message === "Cannot create WebGL context, aborting.")) {
          if (this.canvas) Phaser.Display.Canvas.CanvasPool.remove(this.canvas);
          this.events.off(Phaser.Core.Events.BOOT,this.scale.boot,this.scale);
          this.config.renderType = Phaser.CANVAS;
          try { super.boot(); } catch (fallbackError) { H.recordError("boot",fallbackError,true); }
        } else H.recordError("boot",error,true);
      }
    }

    step(time,delta) {
      if (H.errors.fatal) return;
      try { super.step(time,delta); } catch (error) {
        H.gameplay?.sound?.stopMusic();
        H.recordError(H.gameplay ? "frame" : "boot",error,true);
      }
    }
  }

  H.game = new Game({
    type:renderer,parent:"game",width:WORLD.viewWidth,height:WORLD.viewHeight,
    transparent:true,audio:{noAudio:true},
    scale:{mode:Phaser.Scale.FIT,autoCenter:Phaser.Scale.CENTER_BOTH},
    input:{touch:{capture:true},mouse:{preventDefaultWheel:true}},
    scene:[H.BootScene,H.GameScene,H.UIScene,H.TitleScene,H.WorkshopScene]
  });
} catch (error) {
  if (!H.errors.fatal) H.recordError("boot",error,true);
}
}
