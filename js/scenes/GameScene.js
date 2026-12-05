"use strict";

{
const H = Hoshikuzu;
const {DATA, clamp} = H;
const size = DATA.WORLD;
const INTENSITY_INTERVAL_MS = 250, INTENSITY_RADIUS_SQUARED = 320**2;
const INTENSITY_ENEMY_CAP = 18;
const directions = {
  a:[-1,0],arrowleft:[-1,0],d:[1,0],arrowright:[1,0],
  w:[0,-1],arrowup:[0,-1],s:[0,1],arrowdown:[0,1]
};

class GameScene extends Phaser.Scene {
  constructor() { super("GameScene"); }

  create() {
    try {
      this.demo = H.query.has("demo");
      this.selftest = H.query.has("selftest");
      this.seed = Number(H.query.get("seed") ?? DATA.selftest.seed);
      this.sound = this.selftest ? null : H.setupSound(H.recordError);
      this.nextIntensityUpdate = -Infinity;
      this.lineCounts = {};
      this.world = this.newWorld();
      this.renderWorld = new H.WorldView(this,this.world);
      this.camera = this.renderWorld.camera;
      this.syncView();
      this.setupControls();
      H.gameplay = this;
      this.scene.launch("UIScene",{gameplay:this});
      if (this.selftest) {
        this.assertions = [...H.runGameAssertions({injectError:true}),...H.checkEvolutions(),...H.checkWeaponLevels()];
        if (!this.demo) this.begin();
      }
    } catch (error) {
      H.recordError("boot",error,true);
    }
  }

  newWorld() {
    const random = this.selftest ? H.selftestRandom(this.seed) : Math.random;
    const world = this.demo ? H.createWorld(size.width,size.height,random)
      : H.createGame(size.width,size.height,random,this.lineCounts);
    world.view = {x:0,y:0,width:size.viewWidth,height:size.viewHeight};
    if (this.demo) {
      world.enabled = new Map();
      world.phase = "playing";
      world.level = 1;
      world.kills = 0;
    }
    return world;
  }

  syncView() {
    const view = this.world.view;
    view.x = clamp(this.camera.scrollX,0,this.world.width-view.width);
    view.y = clamp(this.camera.scrollY,0,this.world.height-view.height);
  }

  begin() {
    if (this.world.phase === "playing") return;
    if (this.scene.isActive("TitleScene")) this.scene.stop("TitleScene");
    this.resetDrag();
    this.world = this.newWorld();
    H.setPhase(this.world,"playing");
    H.speak(this.world,"playing");
    this.accumulator = 0;
    this.nextIntensityUpdate = -Infinity;
    this.updateSoundIntensity(this.time.now);
    this.renderWorld.reset(this.world);
    this.syncView();
    this.pilot = this.selftest ? H.createAutopilot(H.selftestRandom(this.seed)) : null;
    this.sound?.start(true);
  }

  setupControls() {
    const canvas = this.game.canvas;
    const held = new Set(), move = {x:0,y:0};
    let pointer = null;
    this.resetDrag = () => {
      const id = pointer?.id;
      pointer = null;
      move.x = 0;
      move.y = 0;
      if (id !== undefined && canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
    };
    const abort = new AbortController();
    const listen = (target,type,handler) => target.addEventListener(type,handler,{signal:abort.signal});
    this.events.once("shutdown",() => {
      abort.abort();
      this.sound?.stopMusic();
    });
    canvas.setAttribute("aria-label","星煎餅工房のフィールド");
    listen(window,"keydown",event => {
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (this.world.phase === "title" && !event.repeat &&
          (key.length === 1 || key === "enter" || Object.prototype.hasOwnProperty.call(directions,key))) {
        this.begin();
      }
      if (!event.repeat && (this.world.phase === "clear" || this.world.phase === "defeat") &&
          !this.selftest && (key === "enter" || key === " ")) {
        event.preventDefault();
        this.begin();
        return;
      }
      if (this.world.phase === "upgrade" && this.hud?.upgradeKey(key,event.shiftKey)) {
        event.preventDefault();
        return;
      }
      if (!Object.prototype.hasOwnProperty.call(directions,key)) return;
      event.preventDefault();
      held.add(key);
    });
    listen(window,"keyup",event => held.delete(event.key.toLowerCase()));
    listen(window,"blur",() => { held.clear(); pointer = null; });
    listen(canvas,"pointerdown",event => {
      if (pointer || event.button !== 0) return;
      window.getSelection()?.removeAllRanges();
      if (this.world.phase !== "playing") return;
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX-rect.left)*size.viewWidth/rect.width;
      const y = (event.clientY-rect.top)*size.viewHeight/rect.height;
      if (this.hud?.blocksPointer(x,y)) return;
      pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,dx:0,dy:0,dragged:false};
      this.sound?.start(!this.demo);
      try { canvas.setPointerCapture(event.pointerId); } catch { /* Synthetic or inactive pointer. */ }
    });
    listen(window,"pointermove",event => {
      if (pointer?.id !== event.pointerId) return;
      pointer.dx = event.clientX-pointer.x;
      pointer.dy = event.clientY-pointer.y;
      pointer.dragged ||= Math.hypot(pointer.dx,pointer.dy) >= DATA.tuning.dragThreshold;
    });
    listen(window,"pointerup",event => {
      if (pointer?.id !== event.pointerId) return;
      if (this.demo && !pointer.dragged) {
        const rect = canvas.getBoundingClientRect(), {view} = this.world;
        this.hud.demoPanel.addAt(view.x+(event.clientX-rect.left)*view.width/rect.width,
          view.y+(event.clientY-rect.top)*view.height/rect.height);
      }
      pointer = null;
    });
    for (const type of ["pointercancel","lostpointercapture"]) listen(window,type,event => {
      if (pointer?.id === event.pointerId) pointer = null;
    });
    this.readMove = () => {
      move.x = 0;
      move.y = 0;
      for (const key of held) {
        move.x += directions[key][0];
        move.y += directions[key][1];
      }
      if (pointer?.dragged) {
        move.x = pointer.dx;
        move.y = pointer.dy;
      }
      return move;
    };
  }

  choose(id) {
    if (!id) return;
    H.chooseUpgrade(this.world,id);
    this.accumulator = 0;
  }

  updateSoundIntensity(time) {
    if (!this.sound || time < this.nextIntensityUpdate) return;
    this.nextIntensityUpdate = time+INTENSITY_INTERVAL_MS;
    try {
      const {player,enemies,boss} = this.world;
      let nearby = 0;
      for (const enemy of enemies.items) {
        if (!enemy.active || enemy.hp <= 0) continue;
        const dx = enemy.x-player.x, dy = enemy.y-player.y;
        if (dx*dx+dy*dy > INTENSITY_RADIUS_SQUARED) continue;
        nearby++;
        if (nearby === INTENSITY_ENEMY_CAP) break;
      }
      this.sound.setIntensity(Math.min(1,nearby/INTENSITY_ENEMY_CAP),Boolean(boss?.active),this.world.time);
    } catch (error) {
      H.recordError("audio.setIntensity",error);
    }
  }

  update(time,delta) {
    if (H.errors.fatal || !this.renderWorld || !this.hud) return;
    try {
      if (H.failNextFrame) {
        H.failNextFrame = false;
        throw new Error("診断用メインループエラー");
      }
      const elapsed = this.previousTime === undefined ? delta/1000 : Math.max(0,(time-this.previousTime)/1000);
      this.previousTime = time;
      const world = this.world;
      this.syncView();
      H.updateVisualFrame(world,elapsed);
      if (world.phase === "playing") {
        const previousWarning = world.midboss?.burstWarnUntil;
        this.accumulator = H.advanceWorld(world,elapsed,this.accumulator ?? 0,
          this.pilot ?? this.readMove,world.enabled,Boolean(this.pilot));
        const warning = world.midboss?.burstWarnUntil;
        // The audio cue is reserved for the midboss; visual warnings are independent.
        world.soundEvents.delete("warn");
        if (warning > world.time && warning !== previousWarning) world.soundEvents.add("warn");
        this.updateSoundIntensity(time);
      }
      if (this.sound) {
        try { this.sound.play(world.soundEvents); } catch (error) {
          world.soundEvents.clear();
          H.recordError("audio.play",error);
        }
      } else world.soundEvents.clear();
      this.renderWorld.render(world);
      this.hud.sync(world,time,elapsed);
    } catch (error) {
      this.sound?.stopMusic();
      H.recordError("frame",error,true);
    }
  }
}

H.GameScene = GameScene;
}
