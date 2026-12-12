// Headless simulation timing, excluding Phaser, GPU and frame pacing.
import {join} from 'node:path';
import {readFileSync} from 'node:fs';
import {compileFunction} from 'node:vm';
import assert from 'node:assert/strict';
function load(ref) {
  const read = file => ref ? readFileSync(join(ref,'js',file+'.js'),'utf8') :
    readFileSync(new URL('../js/'+file+'.js',import.meta.url),'utf8');
  const H = {};
  compileFunction(read('data').replace('window.Hoshikuzu = {};',''),['Hoshikuzu'])(H);
  compileFunction(read('simulation'),['Hoshikuzu'])(H);
  return H;
}
function bench(H) {
  const w = H.createWorld(2600,2600,H.selftestRandom());
  w.view = {x:940,y:660,width:720,height:1280};
  w.time = 240;
  w.moving = true;
  w.enabled = new Map(['senbei','vacuum','laser','sugar'].map(id=>[id,{level:3,next:0}]));
  for (let i=0;i<150;i++) {
    const a = i*Math.PI*(3-Math.sqrt(5)), r = 120*Math.sqrt((i+0.5)/150);
    assert.ok(H.addDummy(w,'slime',1300+r*Math.cos(a),1300+r*Math.sin(a)));
  }
  assert.ok(H.spawnBoss(w,{hpScale:100}));
  const ms = [];
  for (let i=0;i<1800;i++) {
    const move = {x:Math.cos(i/60*2),y:Math.sin(i/60*2)};
    const start = performance.now();
    H.simulate(w,1/60,move,w.enabled);
    if (i>=300) ms.push(performance.now()-start);
    w.soundEvents.clear();
  }
  assert.ok(w.boss && w.enemies.used>=151);
  return ms;
}
assert.ok(process.argv[2],'Pass a directory containing js from d4d0c5d');
const games = {v3:load(process.argv[2]),v4:load()};
const times = {v3:[],v4:[]};
for (let i=0;i<5;i++) for (const id of i%2 ? ['v4','v3'] : ['v3','v4']) {
  const samples = bench(games[id]);
  if (i) times[id].push(...samples);
}
for (const [id,ms] of Object.entries(times)) {
  ms.sort((a,b)=>a-b);
  console.log(JSON.stringify({id,n:ms.length,medianMs:ms[ms.length/2],p95Ms:ms[ms.length*0.95]}));
}
