import { readFileSync, writeFileSync } from 'node:fs';
import vm from 'node:vm';

const PHASE_SECONDS = 12;
const CLOCK_STEP_MS = 10;
const SE_GAP_MS = 1000;
const SE_TRIALS = 50;
const APPROXIMATION = 'Fundamental only: time-averaged frequency; energy = peak gain² × duration. ' +
  'Peak gain uses the product of individual gain-node peaks; harmonics, envelope integration and interference are omitted.';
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
  const timers = new Map(), oscillators = [], pending = new Set();
  const node = kind => ({
    kind, connections: new Set(), connectionHistory: new Set(),
    connect(target) {
      this.connections.add(target);
      this.connectionHistory.add(target);
      return target;
    },
    disconnect() { this.connections.clear(); }
  });
  const destination = node('destination');
  class AudioContext {
    state = 'running';
    destination = destination;
    get currentTime() { return now / 1000; }
    resume() { return Promise.resolve(); }
    createGain() { return Object.assign(node('gain'), { gain: parameter(1) }); }
    createOscillator() {
      const oscillator = Object.assign(node('oscillator'), {
        type: 'sine', frequency: parameter(440), starts: [], stops: [],
        start(time = now / 1000) { this.starts.push(time); pending.add(this); },
        stop(time = now / 1000) { this.stops.push(time); }
      });
      oscillators.push(oscillator);
      return oscillator;
    }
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
  vm.runInContext(source, context, { filename: 'js/audio.js' });
  const sound = context.Hoshikuzu.setupSound((where, error) => { throw new Error(where + ': ' + error); });
  function advance(milliseconds) {
    const target = now + milliseconds;
    while (now < target) {
      now = Math.min(target, now + CLOCK_STEP_MS);
      for (const oscillator of pending) {
        if ((oscillator.stops.at(-1) ?? Infinity) > now / 1000) continue;
        pending.delete(oscillator);
        oscillator.onended?.();
      }
      for (const [id, timer] of timers) {
        while (timers.has(id) && timer.next <= now) {
          timer.next += timer.interval;
          timer.callback();
        }
      }
    }
  }
  return { sound, oscillators, advance };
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

function note(oscillator, from, until) {
  const scheduledStart = oscillator.starts[0];
  const start = Math.max(from, scheduledStart ?? Infinity);
  const end = Math.min(until, oscillator.stops.at(-1) ?? Infinity);
  if (end <= start) return null;
  const paths = gainPaths(oscillator);
  if (!paths.length) return null;
  const labels = new Set();
  let peakGain = 0;
  for (const path of paths) {
    const named = path.slice(1).map(node => node.label).filter(Boolean);
    if (named.length) named.forEach(label => labels.add(label));
    else labels.add(path.length > 2 ? 'music' : 'master');
    peakGain += path.reduce((gain, node) => gain * curve(node.gain).peak(start, end), 1);
  }
  const frequency = curve(oscillator.frequency);
  return {
    start, end, wave: oscillator.type, startHz: frequency.valueAt(scheduledStart),
    meanHz: frequency.mean(start, end), peakGain, buses: [...labels]
  };
}

function summarize(notes, seconds) {
  const energy = { bass: 0, mid: 0, high: 0, sparkle: 0 };
  const voicesByBus = {};
  const edges = [];
  let total = 0, weightedHz = 0;
  for (const { start, end, meanHz, peakGain, buses } of notes) {
    const value = peakGain ** 2 * (end - start);
    const band = meanHz < 250 ? 'bass' : meanHz < 2000 ? 'mid' : meanHz <= 8000 ? 'high' : 'sparkle';
    energy[band] += value;
    total += value;
    weightedHz += value * meanHz;
    for (const bus of buses) voicesByBus[bus] = (voicesByBus[bus] ?? 0) + 1;
    edges.push([start, 1], [end, -1]);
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
  const { sound, advance, oscillators } = recorder();
  sound.start(false);
  const trials = [];
  for (let i = 0; i < SE_TRIALS; i++) {
    const first = oscillators.length;
    sound.play(new Set([name]));
    advance(SE_GAP_MS);
    const voices = oscillators.slice(first).map(oscillator => note(oscillator, 0, Infinity)).filter(Boolean);
    if (!voices.length) throw new Error(`No routed oscillator for SE "${name}" in trial ${i + 1}`);
    trials.push(voices.map(({ startHz, peakGain }) => ({ startHz, peakGain })));
  }
  const voices = trials.flat();
  return { name, trials, startHz: stats(voices.map(voice => voice.startHz)), peakGain: stats(voices.map(voice => voice.peakGain)) };
}

function main() {
  const args = process.argv.slice(2);
  const options = {};
  for (let i = 0; i < args.length; i += 2) {
    const [key, value] = args.slice(i, i + 2);
    if (!['--se', '--out'].includes(key) || !value || value.startsWith('--')) {
      throw new Error('Usage: node tools/audio-analyze.mjs [--se name] [--out path]');
    }
    options[key] = value;
  }
  const result = { approximation: APPROXIMATION, phases: {} };
  const phaseSettings = typeof recorder().sound.setIntensity === 'function'
    ? { calm: [0.15, false], combat: [0.75, false], boss: [0.75, true] } : { legacy: [] };
  console.log(APPROXIMATION);
  for (const [phase, settings] of Object.entries(phaseSettings)) {
    // Each phase gets a fresh clock and scheduler so it starts without prior voices.
    const { sound, advance, oscillators } = recorder();
    sound.start(true);
    if (settings.length) sound.setIntensity(...settings);
    advance(PHASE_SECONDS * 1000);
    const report = summarize(oscillators.map(oscillator => note(oscillator, 0, PHASE_SECONDS)).filter(Boolean), PHASE_SECONDS);
    sound.stopMusic?.();
    result.phases[phase] = report;
    console.log(phase, `centroid=${report.centroidHz?.toFixed(2) ?? 'n/a'} Hz RMS=${report.rms.toFixed(5)} polyphony=${report.maxPolyphony}`);
    console.table(Object.fromEntries(Object.entries(report.bands).map(([band, { ratio, dB }]) =>
      [band, { percent: (ratio * 100).toFixed(3), dB: dB?.toFixed(2) ?? '-Infinity' }])));
    console.log('Voices by bus:', report.voicesByBus);
  }
  if (options['--se']) {
    result.se = measureEffect(options['--se']);
    console.log(`SE ${result.se.name}, ${SE_TRIALS} trials`);
    console.table({ startHz: result.se.startHz, peakGain: result.se.peakGain });
  }
  if (options['--out']) writeFileSync(options['--out'], JSON.stringify(result, null, 2) + '\n');
}

try { main(); }
catch (error) { console.error(error.message); process.exitCode = 1; }
