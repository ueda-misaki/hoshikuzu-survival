"use strict";

{
const H = Hoshikuzu;
const {DATA, clamp} = H;
const size = DATA.WORLD;
const vibrationPatterns = DATA.juice?.vibrate ?? {hurt:[30],boss:[50,30,50]};
const save = window.HoshikuzuSave;

function localDate() {
  const date = new Date();
  return [date.getFullYear(),date.getMonth()+1,date.getDate()]
    .map((part,index) => String(part).padStart(index === 0 ? 4 : 2,"0")).join("-");
}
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
      this.stage = [0,1,2].includes(Number(H.query.get("stage"))) ? Number(H.query.get("stage")) : 0;
      save.load();
      this.sound = this.selftest ? null : H.setupSound(H.recordError);
      this.sound?.setVoiceEnabled(save.data.settings.voice);
      this.nextIntensityUpdate = -Infinity;
      this.lineCounts = {};
      this.world = this.newWorld();
      this.renderWorld = new H.WorldView(this,this.world);
      this.camera = this.renderWorld.camera;
      this.syncView();
      this.setupControls();
      H.gameplay = this;
      if (this.demo || H.query.has("diagnostics")) {
        window.__hoshikuzuBuild = Object.freeze({
          describeOffer: offer => H.describeOffer?.(this.world,offer),
          effectiveStats: () => H.effectiveStats?.(this.world)
        });
      }
      this.scene.launch("UIScene",{gameplay:this});
      if (this.selftest) {
        this.assertions = [...H.runGameAssertions({injectError:true}),...H.checkEvolutions(),...H.checkWeaponLevels()];
        if (!this.demo) this.begin();
      }
    } catch (error) {
      H.recordError("boot",error,true);
    }
  }

  newWorld(mode) {
    const random = this.selftest ? H.selftestRandom(this.seed) : Math.random;
    const sandbox = this.demo && !mode;
    const world = sandbox ? H.createWorld(size.width,size.height,random,{stage:this.stage})
      : H.createGame(size.width,size.height,random,this.lineCounts,{mode,stage:this.stage,starter:this.selftest ? undefined : this.starter,mods:mode && !this.selftest ? save.mods() : undefined});
    world.view = {x:0,y:0,width:size.viewWidth,height:size.viewHeight};
    if (sandbox) {
      world.enabled = new Map();
      world.phase = "playing";
      world.level = 1;
      world.kills = 0;
    }
    return world;
  }

  syncView() {
    if (this.renderWorld.overview) return;
    const view = this.world.view;
    view.x = clamp(this.camera.scrollX,0,this.world.width-view.width);
    view.y = clamp(this.camera.scrollY,0,this.world.height-view.height);
  }

  begin(mode = this.world.mode, restartDemo = false) {
    if (save.needsReset && !this.demo && !this.selftest) return;
    if (this.world.phase === "playing" && !(this.demo && restartDemo)) return;
    if (this.scene.isActive("TitleScene")) this.scene.stop("TitleScene");
    this.resetDrag();
    this.buildDetails = false;
    this.world = this.newWorld(mode);
    this.runRecorded = false;
    if (this.world.phase === "title") {
      H.setPhase(this.world,"playing");
      H.speak(this.world,"playing");
    }
    this.accumulator = 0;
    this.nextIntensityUpdate = -Infinity;
    this.updateSoundIntensity(this.time.now);
    this.renderWorld.reset(this.world);
    this.syncView();
    this.pilot = this.selftest ? H.createAutopilot(H.selftestRandom(this.seed)) : null;
    this.sound?.setLowHp(false);
    this.sound?.stopVoice();
    this.sound?.start(true);
    if (this.world.phase === "upgrade") this.sound?.playVoice("levelup");
    if (mode === "endless") this.sound?.playVoice("endless");
  }

  showTitle() {
    this.resetDrag();
    this.buildDetails = false;
    this.world = this.newWorld();
    this.renderWorld.reset(this.world);
    this.syncView();
  }

  toggleVoice() {
    save.settings = {voice:!save.data.settings.voice};
    const {voice} = save.data.settings;
    this.sound?.setVoiceEnabled(voice);
    return voice;
  }

  toggleVibration() {
    save.settings = {vibrate:!save.settings.vibrate};
    return save.settings.vibrate === true;
  }

  consumeHaptics(events) {
    if (!events?.size) return;
    try {
      if (save.settings.vibrate !== true || typeof navigator.vibrate !== "function" ||
          document.visibilityState !== "visible") return;
      const pattern = events.has("boss") ? vibrationPatterns.boss :
        events.has("hurt") ? vibrationPatterns.hurt : null;
      if (pattern) navigator.vibrate(pattern);
    } catch (error) {
      H.recordError("vibrate",error);
    } finally {
      events.clear();
    }
  }

  finishRun(world) {
    const cleared = world.phase === "clear", died = world.phase === "defeat";
    if (this.runRecorded || !world.game || (!cleared && !died)) return;
    this.runRecorded = true;
    if (!this.selftest) {
      const endlessRecord = world.mode === "endless" && died
        ? {seconds:Math.floor(world.time),kills:world.kills,level:world.level,date:localDate()}
        : undefined;
      save.earn({dust:world.dustCollected,cleared,died,time:world.time,endlessRecord});
    }
    this.sound?.playVoice(cleared ? "clear" : "death");
  }

  setBuildDetails(open) {
    if (open && (this.world.phase !== "playing" || !H.effectiveStats)) return;
    this.resetDrag();
    this.accumulator = 0;
    this.buildDetails = open;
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
      this.sound?.stopVoice();
    });
    canvas.setAttribute("aria-label","星煎餅工房のフィールド");
    listen(window,"keydown",event => {
      const key = event.key.toLowerCase();
      if (event.ctrlKey || event.altKey || event.metaKey) return;
      if (this.scene.isActive("TitleScene") && this.world.phase === "title" && !event.repeat &&
          (key.length === 1 || key === "enter" || Object.prototype.hasOwnProperty.call(directions,key))) {
        this.begin();
      }
      if (!event.repeat && (this.world.phase === "clear" || this.world.phase === "defeat") &&
          !this.selftest && (key === "enter" || key === " ")) {
        event.preventDefault();
        this.begin();
        return;
      }
      if (key === " " && this.world.phase === "playing" && !this.buildDetails) {
        event.preventDefault();
        if (!event.repeat) this.world.dash.queued = true;
        return;
      }
      if (this.world.phase === "upgrade" && event.repeat) return;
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
      if (event.button !== 0) return;
      window.getSelection()?.removeAllRanges();
      if (this.world.phase !== "playing" || this.buildDetails) return;
      const rect = canvas.getBoundingClientRect();
      const x = (event.clientX-rect.left)*size.viewWidth/rect.width;
      const y = (event.clientY-rect.top)*size.viewHeight/rect.height;
      const dash = DATA.campaign.dash;
      if (!this.hud?.demoPanel?.expanded && Math.hypot(x-dash.x,y-dash.y) <= dash.radius) {
        this.world.dash.queued = true;
        return;
      }
      if (pointer || this.hud?.blocksPointer(x,y)) return;
      pointer = {id:event.pointerId,x:event.clientX,y:event.clientY,dx:0,dy:0,dragged:false};
      this.sound?.start(this.world.game);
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
      if (this.demo && !this.world.game && !pointer.dragged) {
        const rect = canvas.getBoundingClientRect(), {view} = this.world;
        const x = (event.clientX-rect.left)*view.width/rect.width;
        const y = (event.clientY-rect.top)*view.height/rect.height;
        if (this.renderWorld.overview) {
          const point = this.camera.getWorldPoint(x,y);
          if (point.x >= 0 && point.x <= this.world.width && point.y >= 0 && point.y <= this.world.height) {
            this.hud.demoPanel.addAt(point.x,point.y);
          }
        } else this.hud.demoPanel.addAt(view.x+x,view.y+y);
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

  choose(id,branch) {
    if (!id) return;
    const version = this.world.choiceVersion;
    H.chooseUpgrade(this.world,id,branch);
    if (this.world.choiceVersion !== version) this.sound?.playVoice("levelup");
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
      const previousHurtAt = world.player.hurtAt, previousBossDefeated = world.bossDefeated;
      this.syncView();
      H.updateVisualFrame(world,elapsed);
      if (world.phase === "playing" && !this.buildDetails) {
        const {level,reviveAt} = world;
        const previousWarning = world.midboss?.burstWarnUntil;
        this.accumulator = H.advanceWorld(world,elapsed,this.accumulator ?? 0,
          this.pilot ?? this.readMove,world.enabled,Boolean(this.pilot));
        const warning = world.midboss?.burstWarnUntil;
        // Keep the encounter cue tied to midboss timing and play field telegraphs too.
        if (!world.heat && !world.boss?.enraged) world.soundEvents.delete("warn");
        const fieldWarning = world.soundEvents.delete("fieldWarn");
        if (fieldWarning || (warning > world.time && warning !== previousWarning)) world.soundEvents.add("warn");
        this.updateSoundIntensity(time);
        if (world.level !== level) this.sound?.playVoice("levelup");
        if (world.reviveAt !== reviveAt) this.sound?.playVoice("revive");
      }
      let haptics = world.haptics;
      if (!haptics && (previousHurtAt !== world.player.hurtAt || previousBossDefeated !== world.bossDefeated)) {
        haptics = new Set();
        if (previousHurtAt !== world.player.hurtAt) haptics.add("hurt");
        if (world.bossDefeated && !previousBossDefeated) haptics.add("boss");
      }
      this.consumeHaptics(haptics);
      const {pickupCount} = world;
      world.pickupCount = 0;
      if (this.sound) {
        try {
          this.sound.setLowHp((world.phase === "playing" || world.phase === "upgrade") &&
            world.heartbeatEnabled !== false && world.player.hp/world.player.maxHp < DATA.presentation.lowHp,world.time);
          if (world.soundEvents.delete("synergy")) world.soundEvents.add("level");
          if (pickupCount > 0) this.sound.notePickups?.(pickupCount,world.time);
          this.sound.play(world.soundEvents);
        } catch (error) {
          world.soundEvents.clear();
          H.recordError("audio.play",error);
        }
      } else world.soundEvents.clear();
      this.renderWorld.render(world,this.presentationOverride?.palette);
      this.hud.sync(world,time,elapsed);
      this.finishRun(world);
    } catch (error) {
      this.sound?.stopMusic();
      H.recordError("frame",error,true);
    }
  }
}

H.GameScene = GameScene;
}
