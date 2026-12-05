import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';
import { audioPath, bandEdges, binHz, decode, loudness, PHASES, SAMPLE_RATE, spectrum, spectrumBins }
  from './loop-process.mjs';

const PHASE_SECONDS = 12;
const CLOCK_STEP_MS = 10;
const SE_GAP_MS = 1000;
const SE_TRIALS = 50;
const STRESS_HZ = 6;
const STRESS_EFFECTS = ['kill', 'hit', 'pickup', 'hit', 'kill', 'hurt'];
// PLAN.md v7「事前登録する数値目標」A1–A5.
const LIMITS = { highDb: 6, bassDb: 4, centroidPercent: 25, rmsDb: 3,
  voices: 24, pitchPercent: 3, gainPercent: 15 };
const APPROXIMATION = 'Fundamental only: time-averaged frequency; energy = peak gain² × duration. ' +
  'Peak gain uses the product of individual gain-node peaks; harmonics, envelope integration and interference are omitted. Buffer sources count as voices only.';
const source = readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');

function parameter(value) {
  const events = [];
  const record = type => (value, time) => events.push({ type, value, time });
  return {
    value, events, setValueAtTime: record('set'), exponentialRampToValueAtTime: record('exponential'),
    linearRampToValueAtTime: record('linear'),
    cancelScheduledValues(time) {
      for (let i = events.length - 1; i >= 0; i--) if (events[i].time >= time) events.splice(i, 1);
    }
  };
}

function recorder() {
  let now = 0, timerId = 0;
  const timers = new Map(), sources = [], pending = new Set();
  const node = kind => ({
    kind, connections: new Set(), connectionHistory: new Set(),
    connect(target) {
      this.connections.add(target);
      this.connectionHistory.add(target);
      return target;
    },
    disconnect() { this.connections.clear(); }
  });
  function scheduledSource(kind, properties) {
    const source = Object.assign(node(kind), {
      ...properties, starts: [], stops: [],
      start(time = now / 1000) { this.starts.push(time); pending.add(this); },
      stop(time = now / 1000) { this.stops.push(time); }
    });
    sources.push(source);
    return source;
  }
  const destination = node('destination');
  class AudioContext {
    state = 'running';
    destination = destination;
    get currentTime() { return now / 1000; }
    resume() { return Promise.resolve(); }
    createGain() { return Object.assign(node('gain'), { gain: parameter(1) }); }
    sampleRate = 48_000;
    createOscillator() {
      return scheduledSource('oscillator', { type: 'sine', frequency: parameter(440) });
    }
    createBuffer(channels, length) {
      const samples = Array.from({ length: channels }, () => new Float32Array(length));
      return { getChannelData: channel => samples[channel] };
    }
    createBiquadFilter() { return Object.assign(node('filter'), { frequency: parameter(350) }); }
    createBufferSource() { return scheduledSource('buffer', { type: 'buffer' }); }
  }
  const context = vm.createContext({
    Hoshikuzu: {}, window: { AudioContext },
    setInterval(callback, interval) {
      const id = ++timerId;
      timers.set(id, { callback, interval, next: now + interval });
      return id;
    },
    clearInterval(id) { timers.delete(id); }
  });
  // Read the production SE definitions inside their script scope without changing the game API.
  const instrumented = source.replace(/\}\s*$/, 'Hoshikuzu.effectDefinitions = SOUND_EFFECTS;\n}');
  vm.runInContext(instrumented, context, { filename: 'js/audio.js' });
  const sound = context.Hoshikuzu.setupSound((where, error) => { throw new Error(where + ': ' + error); });
  function advance(milliseconds) {
    const target = now + milliseconds;
    while (now < target) {
      now = Math.min(target, now + CLOCK_STEP_MS);
      for (const source of pending) {
        if ((source.stops.at(-1) ?? Infinity) > now / 1000) continue;
        pending.delete(source);
        source.onended?.();
      }
      for (const [id, timer] of timers) {
        while (timers.has(id) && timer.next <= now) {
          timer.next += timer.interval;
          timer.callback();
        }
      }
    }
  }
  return { sound, sources, advance, effects: context.Hoshikuzu.effectDefinitions };
}

function curve({ value, events }) {
  const points = events.slice().sort((a, b) => a.time - b.time);
  function valueAt(time, leftLimit = false) {
    let previous = { value, time: 0 };
    for (const point of points) {
      if (point.time < time || (!leftLimit && point.time === time)) {
        previous = point;
        continue;
      }
      if (point.type === 'set' || point.time <= previous.time) return previous.value;
      const fraction = (time - previous.time) / (point.time - previous.time);
      if (point.type === 'linear') return previous.value + (point.value - previous.value) * fraction;
      return previous.value * (point.value / previous.value) ** fraction;
    }
    return previous.value;
  }
  const cuts = (start, end) => [start, ...new Set(points.map(p => p.time).filter(t => t > start && t < end)), end];
  return {
    peak(start, end) {
      return Math.max(...cuts(start, end).flatMap(time =>
        time === end ? [valueAt(time, true)] : [valueAt(time), ...(time === start ? [] : [valueAt(time, true)])]));
    },
    mean(start, end) {
      const times = cuts(start, end);
      let integral = 0;
      for (let i = 1; i < times.length; i++) {
        const left = valueAt(times[i - 1]), right = valueAt(times[i], true);
        const next = points.find(point => point.time >= times[i]);
        const average = next?.type === 'exponential' && left !== right
          ? (right - left) / Math.log(right / left) : (left + right) / 2;
        integral += average * (times[i] - times[i - 1]);
      }
      return integral / (end - start);
    },
    valueAt
  };
}

function gainPaths(node, visited = new Set()) {
  if (node.kind === 'destination') return [[]];
  if (visited.has(node)) return [];
  const nextVisited = new Set([...visited, node]);
  return [...node.connectionHistory].flatMap(target =>
    gainPaths(target, nextVisited).map(path => node.kind === 'gain' ? [node, ...path] : path));
}

function note(source, from, until) {
  const scheduledStart = source.starts[0];
  const start = Math.max(from, scheduledStart ?? Infinity);
  const end = Math.min(until, source.stops.at(-1) ?? Infinity);
  if (end <= start) return null;
  const paths = gainPaths(source);
  if (!paths.length) return null;
  const labels = new Set();
  let peakGain = 0;
  for (const path of paths) {
    const named = path.slice(1).map(node => node.label).filter(Boolean);
    if (named.length) named.forEach(label => labels.add(label));
    else labels.add(path.length > 2 ? 'music' : 'master');
    peakGain += path.reduce((gain, node) => gain * curve(node.gain).peak(start, end), 1);
  }
  const frequency = source.frequency && curve(source.frequency);
  return {
    start, end, wave: source.type, startHz: frequency?.valueAt(scheduledStart),
    meanHz: frequency?.mean(start, end), peakGain, buses: [...labels]
  };
}

function summarize(notes, seconds) {
  const energy = { bass: 0, mid: 0, high: 0, sparkle: 0 };
  const voicesByBus = {};
  const edges = [];
  let total = 0, weightedHz = 0;
  for (const { start, end, meanHz, peakGain, buses } of notes) {
    for (const bus of buses) voicesByBus[bus] = (voicesByBus[bus] ?? 0) + 1;
    edges.push([start, 1], [end, -1]);
    if (meanHz === undefined) continue;
    const value = peakGain ** 2 * (end - start);
    const band = meanHz < 250 ? 'bass' : meanHz < 2000 ? 'mid' : meanHz <= 8000 ? 'high' : 'sparkle';
    energy[band] += value;
    total += value;
    weightedHz += value * meanHz;
  }
  edges.sort(([a, deltaA], [b, deltaB]) => a - b || deltaA - deltaB);
  let active = 0, maxPolyphony = 0;
  for (const [, delta] of edges) {
    active += delta;
    maxPolyphony = Math.max(maxPolyphony, active);
  }
  return {
    seconds, bands: Object.fromEntries(Object.entries(energy).map(([band, value]) => {
      const ratio = total ? value / total : 0;
      return [band, { ratio, dB: ratio ? 10 * Math.log10(ratio) : null }];
    })),
    centroidHz: total ? weightedHz / total : null,
    rms: Math.sqrt(total / seconds), maxPolyphony, voicesByBus, notes
  };
}

function stats(values) {
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return {
    mean, standardDeviation: Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / values.length),
    min: Math.min(...values), max: Math.max(...values)
  };
}

function measureEffect(name) {
  const { sound, advance, sources, effects } = recorder();
  const effect = effects?.[name];
  if (!effect?.wave) throw new Error(`No primary oscillator for SE "${name}"`);
  sound.start(false);
  const trials = [];
  for (let i = 0; i < SE_TRIALS; i++) {
    const first = sources.length;
    sound.play(new Set([name]));
    advance(SE_GAP_MS);
    const voices = sources.slice(first).map(oscillator => note(oscillator, 0, Infinity)).filter(Boolean);
    if (!voices.length) throw new Error(`No routed oscillator for SE "${name}" in trial ${i + 1}`);
    trials.push(voices.slice(0, effect.repeatAt ? 2 : 1).map(({ startHz, peakGain }) => ({ startHz, peakGain })));
  }
  const voices = trials.flat();
  const deviations = {
    startHz: stats(voices.map(voice => 100 * (voice.startHz / effect.from - 1))),
    peakGain: stats(voices.map(voice => 100 * (voice.peakGain / effect.volume - 1)))
  };
  const within = ({ min, max, standardDeviation }, limit) =>
    min >= -limit && max <= limit && standardDeviation > 0;
  return {
    name, trials, startHz: stats(voices.map(voice => voice.startHz)),
    peakGain: stats(voices.map(voice => voice.peakGain)),
    baseline: { startHz: effect.from, peakGain: effect.volume }, deviations,
    pass: within(deviations.startHz, LIMITS.pitchPercent) && within(deviations.peakGain, LIMITS.gainPercent)
  };
}

function measurePhase(settings, stress = false) {
  // Each phase gets a fresh clock and scheduler so it starts without prior voices.
  const { sound, advance, sources } = recorder();
  sound.start(true);
  if (settings.length) sound.setIntensity(...settings);
  if (stress) {
    const interval = 1000 / STRESS_HZ;
    for (let i = 0; i < PHASE_SECONDS * STRESS_HZ; i++) {
      sound.play(new Set([STRESS_EFFECTS[i % STRESS_EFFECTS.length]]));
      advance(interval);
    }
  } else {
    advance(PHASE_SECONDS * 1000);
  }
  const report = summarize(sources.map(source => note(source, 0, PHASE_SECONDS)).filter(Boolean), PHASE_SECONDS);
  sound.stopMusic?.();
  return report;
}

const verdict = pass => pass ? 'PASS' : 'FAIL';
const fixed = value => value.toFixed(2);

function phaseGoals({ calm, combat, boss }, stress) {
  const high = phase => phase.bands.high.ratio + phase.bands.sparkle.ratio;
  const ratioDb = (after, before) => 10 * Math.log10(after / before);
  const highDb = high(calm) > 0 ? ratioDb(high(combat), high(calm)) : null;
  const percussion = [calm, combat].map(phase => phase.voicesByBus.percussion ?? 0);
  const a1 = percussion[0] === 0 && percussion[1] > 0 &&
    (highDb === null ? high(combat) > 0 : highDb >= LIMITS.highDb);
  const bassDb = ratioDb(boss.bands.bass.ratio, combat.bands.bass.ratio);
  const centroidPercent = 100 * (combat.centroidHz / calm.centroidHz - 1);
  const phases = [calm, combat, boss];
  const rms = phases.map(phase => phase.rms);
  const rmsDb = 20 * Math.log10(Math.max(...rms) / Math.min(...rms));
  const voices = Math.max(...phases.map(phase => phase.maxPolyphony), stress?.maxPolyphony ?? 0);
  const goals = {
    A1: a1, A2: bassDb >= LIMITS.bassDb, A3: centroidPercent >= LIMITS.centroidPercent,
    A4: rmsDb <= LIMITS.rmsDb && voices <= LIMITS.voices
  };
  const highChange = highDb === null
    ? `0 → ${fixed(100 * high(combat))}%${high(combat) > 0 ? ' (OFF→ON)' : ''}, finite dB difference undefined`
    : `${fixed(highDb)} dB`;
  console.log(`A1 ${verdict(goals.A1)} high+sparkle ${highChange} (target ≥ +${LIMITS.highDb} dB), percussion voices ${percussion.join(' → ')}`);
  console.log(`A2 ${verdict(goals.A2)} bass ratio boss/combat ${fixed(bassDb)} dB (target ≥ +${LIMITS.bassDb} dB)`);
  console.log(`A3 ${verdict(goals.A3)} centroid ${fixed(centroidPercent)}% (target ≥ +${LIMITS.centroidPercent}%)`);
  const coverage = stress ? 'music + SE' : 'music only, run --stress for SE';
  const a4Verdict = goals.A4 && !stress ? 'PASS (music only)' : verdict(goals.A4);
  console.log(`A4 ${a4Verdict} max phase RMS difference ${fixed(rmsDb)} dB (limit ±${LIMITS.rmsDb} dB), peak ${voices} voices (limit ${LIMITS.voices}, ${coverage})`);
  return { ...goals, includesSE: Boolean(stress) };
}

function measureFile(phase) {
  const path = audioPath(`bgm-${phase}.ogg`), samples = decode(path);
  const totals = new Float64Array(spectrumBins), hop = 512, fftSize = (spectrumBins - 1) * 2;
  let previous = new Float64Array(spectrumBins), current = new Float64Array(spectrumBins);
  const flux = [];
  // Match the take evaluation: magnitude spectrum, positive flux, and peaks
  // above the flux mean plus one standard deviation.
  for (let offset = 0; offset + fftSize <= samples.length; offset += hop) {
    spectrum(samples, offset, current);
    let rise = 0;
    for (let bin = 0; bin < spectrumBins; bin++) {
      if (offset % (fftSize * 4) === 0) totals[bin] += current[bin];
      rise += Math.max(0, current[bin] - previous[bin]);
    }
    if (offset > 0) flux.push(rise);
    [current, previous] = [previous, current];
  }
  const { mean, standardDeviation } = stats(flux);
  const onsets = flux.filter((value, i) => i > 0 && i < flux.length - 1 &&
    value > mean + standardDeviation && value >= flux[i - 1] && value >= flux[i + 1]).length;
  const total = totals.reduce((sum, bin) => sum + bin, 0);
  const bands = [0, 0, 0, 0];
  let weightedHz = 0;
  for (let bin = 0; bin < spectrumBins; bin++) {
    const hz = bin * binHz;
    const band = bands.findIndex((_, i) => hz >= bandEdges[i] && hz < bandEdges[i + 1]);
    if (band >= 0) bands[band] += totals[bin];
    weightedHz += totals[bin] * hz;
  }
  return { lufs: loudness(path), bands: bands.map(value => 100 * value / total),
    centroid: weightedHz / total, onsetsPerMinute: onsets * SAMPLE_RATE * 60 / samples.length };
}

function analyzeFiles() {
  const reports = Object.fromEntries(PHASES.map(phase => [phase, measureFile(phase)]));
  console.table(Object.fromEntries(Object.entries(reports).map(([phase, report]) => {
    const [bass, mid, high, air] = report.bands.map(fixed);
    return [phase, { LUFS: fixed(report.lufs), 'bass %': bass, 'mid %': mid, 'high %': high, 'air %': air,
      'centroid Hz': fixed(report.centroid), 'onsets/min': fixed(report.onsetsPerMinute) }];
  })));
  for (const phase of PHASES) {
    const lufs = reports[phase].lufs;
    console.log(`${verdict(Math.abs(lufs + 16) <= 2)} ${phase} ${fixed(lufs)} LUFS (target -16 ±2)`);
  }
  for (const phase of ['tension', 'boss']) {
    const change = reports[phase].bands[2] - reports.normal.bands[2];
    console.log(`${verdict(change >= 5)} ${phase} high vs normal ${fixed(change)} pt (target ≥ +5 pt)`);
  }
  const change = 100 * (reports.tension.onsetsPerMinute / reports.normal.onsetsPerMinute - 1);
  console.log(`${verdict(change >= 10)} tension onsets vs normal ${fixed(change)}% (target ≥ +10%)`);
}

function main() {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--files") return analyzeFiles();
  const options = {};
  for (let i = 0; i < args.length;) {
    if (args[i] === '--stress') {
      options.stress = true;
      i++;
      continue;
    }
    const [key, value] = args.slice(i, i + 2);
    if (!['--se', '--out'].includes(key) || !value || value.startsWith('--')) {
      throw new Error('Usage: node tools/audio-analyze.mjs [--files | [--stress] [--se name] [--out path]]');
    }
    options[key] = value;
    i += 2;
  }
  const result = { approximation: APPROXIMATION, phases: {} };
  const phaseSettings = typeof recorder().sound.setIntensity === 'function'
    ? { calm: [0.15, false], combat: [0.75, false], boss: [0.75, true] } : { legacy: [] };
  console.log(APPROXIMATION);
  for (const [phase, settings] of Object.entries(phaseSettings)) {
    const report = measurePhase(settings);
    result.phases[phase] = report;
    console.log(phase, `centroid=${report.centroidHz?.toFixed(2) ?? 'n/a'} Hz RMS=${report.rms.toFixed(5)} polyphony=${report.maxPolyphony}`);
    console.table(Object.fromEntries(Object.entries(report.bands).map(([band, { ratio, dB }]) =>
      [band, { percent: (ratio * 100).toFixed(3), dB: dB?.toFixed(2) ?? '-Infinity' }])));
    console.log('Voices by bus:', report.voicesByBus);
  }
  if (options.stress) {
    if (!phaseSettings.combat) throw new Error('--stress requires the combat music phase');
    const report = measurePhase(phaseSettings.combat, true);
    const effectVoices = report.voicesByBus.master ?? 0;
    if (!effectVoices) throw new Error('--stress scheduled no SE voices');
    const melody = report.voicesByBus.melody ?? 0;
    const baselineMelody = result.phases.combat.voicesByBus.melody ?? 0;
    const overLimit = report.maxPolyphony > LIMITS.voices;
    const melodyPreserved = melody > 0 && melody === baselineMelody;
    result.stress = { ...report, overLimit, melodyPreserved, baselineMelody, eventsPerSecond: STRESS_HZ };
    console.log(`Stress ${STRESS_HZ} SE/s (${STRESS_EFFECTS.join(', ')}), SE voices=${effectVoices}`);
    console.log(`Stress polyphony ${verdict(!overLimit)} peak=${report.maxPolyphony}, exceeded ${LIMITS.voices}=${overLimit ? 'yes' : 'no'}`);
    console.log(`Stress melody ${verdict(melodyPreserved)} ${melody}/${baselineMelody} voices (stress/normal)`);
  }
  if (phaseSettings.combat) result.goals = phaseGoals(result.phases, result.stress);
  else console.log('A1–A4 unavailable for legacy audio without phase controls');
  if (options['--se']) {
    result.se = measureEffect(options['--se']);
    console.log(`SE ${result.se.name}, ${SE_TRIALS} trials`);
    console.table({ startHz: result.se.startHz, peakGain: result.se.peakGain });
    const { baseline, deviations, pass } = result.se;
    const detail = ({ min, max, standardDeviation }) =>
      `${fixed(min)}% to ${fixed(max)}%, SD ${fixed(standardDeviation)}%`;
    console.log(`A5 ${verdict(pass)} normalized pitch deviation (${baseline.startHz} Hz) ${detail(deviations.startHz)} (limit ±${LIMITS.pitchPercent}%)`);
    console.log(`   normalized gain deviation (gain ${baseline.peakGain}) ${detail(deviations.peakGain)} (limit ±${LIMITS.gainPercent}%)`);
  }
  if (options['--out']) writeFileSync(options['--out'], JSON.stringify(result, null, 2) + '\n');
}

try { main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
