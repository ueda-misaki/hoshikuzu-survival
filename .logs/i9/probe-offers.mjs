import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = n => readFileSync(new URL('../../js/' + n + '.js', import.meta.url), 'utf8');
const ctx = vm.createContext({}); ctx.window = ctx;
vm.runInContext(read('data'), ctx, { filename: 'data.js' });
const H = structuredClone(ctx.Hoshikuzu);
const window = { Hoshikuzu: H };
H.recordError = (s, e) => { throw new Error(s + ': ' + e); };
vm.compileFunction(read('simulation'), ['Hoshikuzu'], { filename: 'simulation.js' })(H);

// Draft many level-ups from a fresh world, always picking choices[0]-independent:
// instead, at each draft record the offered set, then pick a random offered card.
let rngState = 1234567;
const rand = () => (rngState = (rngState * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const offered = {}, picked = {};
let drafts = 0;
for (let run = 0; run < 200; run++) {
  const world = H.createGame(720, 510, rand, {}, { mode: 'normal', mods: {} });
  for (let lv = 0; lv < 25; lv++) {
    world.xp = H.xpNeeded(world.level);
    H.checkLevel(world);
    if (world.phase !== 'upgrade') break;
    drafts++;
    for (const id of world.choices) offered[id] = (offered[id] ?? 0) + 1;
    const pickId = world.choices[Math.floor(rand() * world.choices.length)];
    picked[pickId] = (picked[pickId] ?? 0) + 1;
    H.chooseUpgrade(world, pickId);
  }
}
console.log('drafts:', drafts);
console.log('offered counts:', offered);
console.log('random-pick counts:', picked);
