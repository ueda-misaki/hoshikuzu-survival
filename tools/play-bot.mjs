// v11: 障害物スタック解消を追加（ボット側のバグ修正）
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import vm from 'node:vm';
import { getHeapStatistics } from 'node:v8';

// PLAN v7: nearest dust, density-weighted kiting and a fixed upgrade priority.
const POLICY = {
  threatRadius: 140, magnetMargin: 20, gemWeight: 1,
  repulsionScale: 100, heavyThreatMultiplier: 3, edgeMargin: 100, edgeWeight: 2,
  decisionTicks: 6, sampleSeconds: 10, deathBinSeconds: 30
};

function steer(world, move) {
  const { player, width, height } = world;
  // Prefer the closest gem within the magnet radius plus margin, then the closest outside.
  let inRange, inRangeSquared = (player.magnet + POLICY.magnetMargin) ** 2;
  let outsideSquared = Infinity, outside;
  for (const gem of world.dust.items) {
    if (!gem.active) continue;
    const squared = (gem.x - player.x) ** 2 + (gem.y - player.y) ** 2;
    if (squared < inRangeSquared) {
      inRange = gem;
      inRangeSquared = squared;
    } else if (squared < outsideSquared) {
      outside = gem;
      outsideSquared = squared;
    }
  }
  const gem = inRange ?? outside;
  const idleAngle = world.time * 0.35;
  move.x = Math.cos(idleAngle);
  move.y = Math.sin(idleAngle);
  if (gem) {
    const dx = gem.x - player.x, dy = gem.y - player.y;
    const distance = Math.hypot(dx, dy) || 1;
    move.x = POLICY.gemWeight * dx / distance;
    move.y = POLICY.gemWeight * dy / distance;
  }
  for (const enemy of world.enemies.items) {
    if (!enemy.active) continue;
    const dx = player.x - enemy.x, dy = player.y - enemy.y;
    const squared = dx * dx + dy * dy;
    if (squared === 0 || squared >= POLICY.threatRadius ** 2) continue;
    const heavy = enemy.type === 'boss' || enemy.elite;
    const weight = POLICY.repulsionScale * (heavy ? POLICY.heavyThreatMultiplier : 1) / squared;
    move.x += dx * weight;
    move.y += dy * weight;
  }
  const edgePush = (position, extent) => POLICY.edgeWeight * (
    Math.max(0, 1 - position / POLICY.edgeMargin) -
    Math.max(0, 1 - (extent - position) / POLICY.edgeMargin)
  );
  move.x += edgePush(player.x, width);
  move.y += edgePush(player.y, height);
}

// Preserve the weapon and passive priorities, then consider the remaining three passives.
const upgradePriorities = ['arare', 'okaki', 'might', 'armor', 'xp', 'speed', 'magnet', 'hp'];
const newWeapons = new Set(upgradePriorities.slice(0, 2));

const heapCheckpoints = [300, 450, 600, 750, 900];

function run(H, seed, options, maxSeconds) {
  const { WORLD, simulation } = H.DATA;
  // createGame wraps createWorld and supplies progression, weapons and encounters.
  const world = H.createGame(WORLD.width, WORLD.height, H.selftestRandom(seed), {}, options);
  if (world.phase === 'title') H.setPhase(world, 'playing');
  const move = { x: 0, y: 0 };
  const positionHistory = [];
  const tangent = { x: 0, y: 0 };
  let escapeUntil = 0;
  let escapeSide = 1;
  const samples = [];
  const evolvedWeapons = new Set();
  let firstEvolutionAt = null, lv10Seconds = null;
  let bossKillSeconds = null, midbossKillSeconds = null, firstUltAt = null;
  const heapSamples = [];
  const sampleEndless = () => {
    const seconds = heapCheckpoints[heapSamples.length];
    if (options.mode === 'endless' && world.time >= seconds) {
      heapSamples.push({ seconds, heapUsed: getHeapStatistics().used_heap_size, level: world.level, kills: world.kills });
    }
  };
  let passiveKindsAt300 = null;
  let previousDamage = world.damage;
  let nextSample = 0;
  const sample = () => {
    if (world.time < nextSample) return;
    if (nextSample === 300) passiveKindsAt300 = world.passives.size;
    samples.push({
      seconds: nextSample, level: world.level, hp: world.player.hp,
      enemies: world.enemies.used,
      dps: nextSample === 0 ? null : (world.damage - previousDamage) / POLICY.sampleSeconds,
      kills: world.kills
    });
    previousDamage = world.damage;
    nextSample += POLICY.sampleSeconds;
  };
  const resolveUpgrades = () => {
    while (world.phase === 'upgrade') {
      const choices = world.choices;
      const legacyWeapons = choices.filter(id => H.DATA.weapons[id] && !newWeapons.has(id));
      const choice = choices.find(id => id.startsWith('evolve-')) ??
        legacyWeapons.find(id => !world.enabled.has(id)) ??
        legacyWeapons[0] ??
        upgradePriorities.find(id => choices.includes(id)) ?? choices[0];
      H.chooseUpgrade(world, choice);
      for (const [id, state] of world.enabled) {
        if (!state.evolved) {
          evolvedWeapons.delete(id);
        } else if (!evolvedWeapons.has(id)) {
          evolvedWeapons.add(id);
          firstEvolutionAt ??= world.time;
        }
      }
    }
  };
  resolveUpgrades();
  sample();
  while (world.phase === 'playing' && (options.mode === 'normal' || world.time < maxSeconds)) {
    if (world.ticks % POLICY.decisionTicks === 0) {
      steer(world, move);
      if (world.time >= escapeUntil) {
        const { x, y } = world.player;
        while (positionHistory.length > 1 && positionHistory[1].time <= world.time - 1 + 1e-9) {
          positionHistory.shift();
        }
        const first = positionHistory[0];
        if (Math.hypot(move.x, move.y) < 1e-9) {
          positionHistory.length = 0;
        } else if (first && world.time - first.time >= 1 - 1e-9 &&
            positionHistory.every(point => Math.hypot(x - point.x, y - point.y) < 6)) {
          tangent.x = -move.y * escapeSide;
          tangent.y = move.x * escapeSide;
          escapeSide *= -1;
          escapeUntil = world.time + 0.5;
          positionHistory.length = 0;
        } else {
          positionHistory.push({ x, y, time: world.time });
        }
      }
    }
    H.simulate(world, simulation.step, world.time < escapeUntil - 1e-9 ? tangent : move, world.enabled);
    firstUltAt ??= world.ult.lastFired?.at ?? null;
    if (world.bossDefeated && bossKillSeconds === null) {
      bossKillSeconds = world.time - world.bossSpawnedAt;
    }
    if (world.midbossDefeated && midbossKillSeconds === null) {
      midbossKillSeconds = world.time - world.midbossSpawnedAt;
    }
    resolveUpgrades();
    sampleEndless();
    if (world.level >= 10) lv10Seconds ??= world.time;
    world.soundEvents.clear();
    world.synergyEvents.length = 0;
    world.fxEvents.length = 0;
    sample();
  }
  const died = world.phase === 'defeat';
  return {
    seed, cleared: world.phase === 'clear', level: world.level, heapSamples, passiveKindsAt300,
    dustCollected: world.dustCollected, ults: world.ult.firedCount, firstUltAt,
    survivalSeconds: world.time, died, deathSeconds: died ? world.time : null,
    // simulate applies contact damage but does not retain the attacker.
    deathCause: died ? '不明' : null, samples, kills: world.kills,
    firstEvolutionAt, lv10Seconds, evolutionCount: evolvedWeapons.size,
    bossReached: world.bossSpawnedAt !== null, bossKilled: world.bossDefeated, bossKillSeconds,
    midbossReached: world.midbossSpawnedAt !== null, midbossKilled: world.midbossDefeated, midbossKillSeconds,
    passives: Object.fromEntries(world.passives),
    weapons: Object.fromEntries(Array.from(world.enabled, ([id, { level, evolved }]) => [id, { level, evolved }]))
  };
}

function quantile(sorted, fraction) {
  if (!sorted.length) return null;
  const index = (sorted.length - 1) * fraction;
  const lower = Math.floor(index);
  return sorted[lower] + (sorted[Math.ceil(index)] - sorted[lower]) * (index - lower);
}

function median(values) {
  return quantile(values.filter(value => value !== null).sort((a, b) => a - b), 0.5);
}

function summarize(runs, H, mode) {
  const duration = mode === 'endless' ? Math.max(...runs.map(run => run.survivalSeconds)) : H.DATA.difficulty.duration;
  const deathsByTime = Array.from({ length: Math.max(1, Math.ceil(duration / POLICY.deathBinSeconds)) }, (_, index) => ({
    start: index * POLICY.deathBinSeconds, end: (index + 1) * POLICY.deathBinSeconds, count: 0
  }));
  const deathsByCause = {};
  for (const run of runs.filter(run => run.died)) {
    // Include a death at the exact duration in the final bin.
    const index = Math.min(Math.floor(run.deathSeconds / POLICY.deathBinSeconds), deathsByTime.length - 1);
    deathsByTime[index].count++;
    deathsByCause[run.deathCause] = (deathsByCause[run.deathCause] ?? 0) + 1;
  }
  const progression = Array.from({ length: Math.floor(duration / POLICY.sampleSeconds) + 1 }, (_, index) => {
    const samples = runs.flatMap(run => run.samples[index] ?? []);
    const levels = samples.map(sample => sample.level).sort((a, b) => a - b);
    const hp = samples.map(sample => sample.hp).sort((a, b) => a - b);
    return {
      seconds: index * POLICY.sampleSeconds, count: samples.length, levelMedian: quantile(levels, 0.5),
      hpQ1: quantile(hp, 0.25), hpMedian: quantile(hp, 0.5), hpQ3: quantile(hp, 0.75),
      enemyMedian: median(samples.map(sample => sample.enemies)),
      dpsMedian: median(samples.map(sample => sample.dps)),
      killsMedian: median(samples.map(sample => sample.kills))
    };
  });
  const weaponAcquisition = Object.fromEntries(H.weaponIds.map(id => [
    id, runs.filter(run => Object.hasOwn(run.weapons, id)).length / runs.length
  ]));
  const passiveAcquisition = Object.fromEntries(Object.keys(H.DATA.passives)
    .filter(id => H.DATA.passives[id].max)
    .map(id => [id, runs.filter(run => Object.hasOwn(run.passives, id)).length / runs.length]));
  const passiveKinds = run => Object.keys(run.passives).length;
  const passiveKindsMedian = median(runs.map(passiveKinds));
  const passiveKindsAt300Median = median(runs.map(run => run.passiveKindsAt300));
  const evolution = {
    firstEvolutionMedian: median(runs.map(run => run.firstEvolutionAt)),
    twoOrMoreRate: runs.filter(run => run.evolutionCount >= 2).length / runs.length,
    meanCount: runs.reduce((sum, run) => sum + run.evolutionCount, 0) / runs.length
  };
  const reached = runs.filter(run => run.bossReached);
  const boss = {
    reachedRate: reached.length / runs.length,
    killRateAmongReached: reached.length ? reached.filter(run => run.bossKilled).length / reached.length : null,
    killSecondsMedian: median(reached.map(run => run.bossKillSeconds))
  };
  const unlock = H.DATA.enemies.midboss.unlock;
  const eligible = runs.filter(run => run.survivalSeconds > unlock ||
    (run.survivalSeconds === unlock && !run.died));
  const midbossReached = eligible.filter(run => run.midbossReached);
  const midboss = {
    reachedRate: eligible.length ? midbossReached.length / eligible.length : null,
    reachedDenominator: eligible.length,
    killRateAmongReached: midbossReached.length ? midbossReached.filter(run => run.midbossKilled).length / midbossReached.length : null,
    killSecondsMedian: median(midbossReached.map(run => run.midbossKillSeconds))
  };
  const lv10MedianSeconds = median(runs.map(run => run.lv10Seconds));
  const cleared = runs.filter(run => run.cleared);
  const summary = {
    deathsByTime, deathsByCause, progression, lv10MedianSeconds, weaponAcquisition, evolution, boss, midboss,
    passiveAcquisition, passiveKindsMedian, passiveKindsAt300Median,
    clearRate: cleared.length / runs.length, deathSecondsMedian: median(runs.map(run => run.deathSeconds)),
    dustMedian: median(runs.map(run => run.dustCollected)), ultsPerRunMedian: median(runs.map(run => run.ults)),
    clearedUltsMedian: median(cleared.map(run => run.ults)), firstUltMedian: median(runs.map(run => run.firstUltAt))
  };
  if (mode === 'endless') {
    summary.survivalMedian = median(runs.map(run => run.survivalSeconds));
    summary.heapSamples = heapCheckpoints.map(seconds => {
      const samples = runs.flatMap(run => run.heapSamples.filter(sample => sample.seconds === seconds));
      return { seconds, count: samples.length, heapUsedMedian: median(samples.map(sample => sample.heapUsed)),
        levelMedian: median(samples.map(sample => sample.level)), killsMedian: median(samples.map(sample => sample.kills)) };
    });
  }
  return summary;
}

function main() {
  let count = 30, out, profile = 'zero', mode = 'normal', maxSeconds = 900;
  const args = process.argv.slice(2);
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--out' && args[i + 1] && !args[i + 1].startsWith('--')) out = args[++i];
    else if (args[i] === '--runs' && /^[1-9]\d*$/.test(args[i + 1] ?? '')) count = Number(args[++i]);
    else if (args[i] === '--profile' && ['zero', 'max'].includes(args[i + 1])) profile = args[++i];
    else if (args[i] === '--mode' && ['normal', 'endless'].includes(args[i + 1])) mode = args[++i];
    else if (args[i] === '--max-seconds' && /^\d+(?:\.\d+)?$/.test(args[i + 1] ?? '')) maxSeconds = Number(args[++i]);
    else throw new Error('Usage: node tools/play-bot.mjs [--profile zero|max] [--mode normal|endless] [--runs 30] [--max-seconds 900] [--out path]');
  }
  if (!Number.isSafeInteger(count)) throw new Error('--runs must be a positive safe integer');
  if (!Number.isFinite(maxSeconds) || maxSeconds <= 0) throw new Error('--max-seconds must be positive and finite');
  const readScript = name => readFileSync(new URL('../js/' + name + '.js', import.meta.url), 'utf8');
  const context = vm.createContext({});
  context.window = context;
  vm.runInContext(readScript('data'), context, { filename: 'data.js' });
  // Use a local browser namespace and keep the simulation in the bot's V8 context.
  const H = structuredClone(context.Hoshikuzu);
  const window = { Hoshikuzu: H };
  H.recordError = (source, error) => { throw new Error(source + ': ' + error); };
  vm.compileFunction(readScript('simulation'), ['Hoshikuzu'], { filename: 'simulation.js' })(H);
  vm.compileFunction(readScript('save'), ['window'], { filename: 'save.js' })(window);
  const save = window.HoshikuzuSave;
  if (profile === 'max') {
    for (const [id, node] of Object.entries(H.DATA.meta.nodes)) save.data.nodes[id] = node.max;
  }
  const options = { mode, mods: save.mods() };
  const start = performance.now();
  const runs = Array.from({ length: count }, (_, index) => run(H, (H.DATA.selftest.seed + index) >>> 0, options, maxSeconds));
  const summary = summarize(runs, H, mode);
  const runtimeSeconds = (performance.now() - start) / 1000;
  const deathCauseNote = '不明: sim は致死打を与えた敵を保持しない';
  const result = { profile, mode, maxSeconds: mode === 'endless' ? maxSeconds : null, runtimeSeconds, deathCauseNote, policy: POLICY, summary, runs };
  if (out) writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
  console.log(`${count} runs in ${runtimeSeconds.toFixed(2)}s; ${runs.filter(run => run.cleared).length} cleared`);
  console.log(deathCauseNote);
  console.table(summary.deathsByTime);
  console.log('Deaths by cause:', summary.deathsByCause);
  console.log('Progression (survivor-conditioned: runs that reached each sample time)');
  console.table(summary.progression);
  console.log('Lv10 median seconds:', summary.lv10MedianSeconds);
  console.log('Weapon acquisition:', summary.weaponAcquisition);
  console.log('Passive acquisition:', summary.passiveAcquisition);
  console.log('Passive kinds median:', summary.passiveKindsMedian);
  console.log('Passive kinds median (300s survivors):', summary.passiveKindsAt300Median);
  console.log('Evolution:', summary.evolution);
  console.log('Boss:', summary.boss);
  console.log('Midboss:', summary.midboss);
  const { clearRate, deathSecondsMedian, dustMedian, ultsPerRunMedian, clearedUltsMedian, firstUltMedian,
    survivalMedian, heapSamples } = summary;
  console.log({ clearRate, deathSecondsMedian, dustMedian, ultsPerRunMedian, clearedUltsMedian, firstUltMedian });
  if (mode === 'endless') {
    console.log('Survival median seconds:', survivalMedian);
    console.table(heapSamples);
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
