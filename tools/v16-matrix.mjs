// Node-only companion to the browser selftest. No Phaser or HUD assertions.
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';
import assert from 'node:assert/strict';
const events = new EventTarget();
Object.assign(globalThis,{window:globalThis,document:{getElementById:()=>({hidden:true})},HTMLScriptElement:class {},
  ErrorEvent:class extends Event { constructor(type,{message}) { super(type); this.message = message; } },
  addEventListener:events.addEventListener.bind(events),dispatchEvent:events.dispatchEvent.bind(events)});
for (const name of ['data','save','simulation','diagnostics','selftest']) {
  runInThisContext(readFileSync(new URL('../js/'+name+'.js',import.meta.url),'utf8'),{filename:name+'.js'});
}
const H = Hoshikuzu, {width,height,viewWidth,viewHeight,cameraLerp} = H.DATA.WORLD;
for (const stage of [0,1,2]) for (let seed = H.DATA.selftest.seed;seed < H.DATA.selftest.seed+3;seed++) {
  const results = [...H.runGameAssertions({injectError:true}),...H.checkEvolutions(),...H.checkWeaponLevels()];
  const w = H.createGame(width,height,H.selftestRandom(seed),{},{stage});
  w.view = {x:(width-viewWidth)/2,y:(height-viewHeight)/2,width:viewWidth,height:viewHeight};
  H.setPhase(w,'playing');
  const move = H.createAutopilot(H.selftestRandom(seed));
  let accumulator = 0;
  for (let i=0;i<1200 && w.phase==='playing';i++) {
    const {view,player} = w;
    view.x = H.clamp(view.x+(player.x-view.width/2-view.x)*cameraLerp,0,width-view.width);
    view.y = H.clamp(view.y+(player.y-view.height/2-view.y)*cameraLerp,0,height-view.height);
    accumulator = H.advanceWorld(w,1/60,accumulator,move,w.enabled,true);
  }
  const failures = results.filter(r=>!r.passed);
  console.log(JSON.stringify({stage,seed,time:w.time,phase:w.phase,checks:results.length,failures}));
  if (w.phase!=='clear' || failures.length) process.exitCode = 1;
  assert.equal(w.stage,stage);
}
