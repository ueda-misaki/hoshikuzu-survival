// QA: a progressed Ver 2.0.0-era v1 save must load, buy, earn and persist
// under the Ver 2.1.0 code (save.js is byte-identical; DATA.save.version is 1).
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const read = n => readFileSync(new URL('../../js/' + n + '.js', import.meta.url), 'utf8');
const ctx = vm.createContext({}); ctx.window = ctx;
vm.runInContext(read('data'), ctx, { filename: 'data.js' });
const H = structuredClone(ctx.Hoshikuzu);
const window = { Hoshikuzu: H };
vm.compileFunction(read('save'), ['window'], { filename: 'save.js' })(window);
const save = window.HoshikuzuSave;

const store = new Map();
save._storage = {
  getItem: k => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: k => store.delete(k)
};
const key = H.DATA.save.key;
// A plausible progressed 2.0.0 save: dust banked, 3 nodes partially bought,
// endless unlocked with one record, voice turned off.
const nodeIds = Object.keys(H.DATA.meta.nodes);
const fixture = {
  version: 1, dust: 2500, totalDust: 9000,
  nodes: Object.fromEntries(nodeIds.map((id, i) => [id, i < 3 ? 2 : 0])),
  stats: { runs: 12, clears: 7, deaths: 5, bestTime: 300 },
  endless: { unlocked: true, records: [{ seconds: 640, kills: 900, level: 40, date: '2026-12-05' }] },
  settings: { voice: false }
};
store.set(key, JSON.stringify(fixture));
const loaded = structuredClone(save.load()); // snapshot: load() returns a live view
const checks = {
  dustPreserved: loaded.dust === 2500,
  totalDustPreserved: loaded.totalDust === 9000,
  nodesPreserved: nodeIds.every(id => loaded.nodes[id] === fixture.nodes[id]),
  endlessUnlocked: loaded.endless.unlocked === true,
  recordPreserved: loaded.endless.records[0]?.seconds === 640,
  voicePreserved: loaded.settings.voice === false,
  statsPreserved: loaded.stats.runs === 12 && loaded.stats.clears === 7
};
const nodeId = nodeIds.find(id => loaded.nodes[id] < H.DATA.meta.nodes[id].max);
const cost = H.DATA.meta.nodes[nodeId].costs[loaded.nodes[nodeId]];
checks.buyWorks = save.buy(nodeId) === true && save.data.dust === 2500 - cost;
save.earn({ dust: 400, cleared: false, died: true, time: 200 });
checks.earnWorks = save.data.dust === 2500 - cost + 400 && save.data.stats.runs === 13;
const reloaded = save.load();
checks.roundTrip = reloaded.dust === save.data.dust && reloaded.nodes[nodeId] === loaded.nodes[nodeId] + 1;
console.log(JSON.stringify(checks, null, 1));
console.log(Object.values(checks).every(Boolean) ? 'OLD-SAVE QA: ALL PASS' : 'OLD-SAVE QA: FAIL');
