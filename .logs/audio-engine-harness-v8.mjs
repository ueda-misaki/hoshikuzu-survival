import { readFileSync } from 'node:fs';
import vm from 'node:vm';

// Verification harness (parent-side): drives js/audio.js with a fake
// AudioContext + stubbed fetch/decodeAudioData and checks the file-BGM
// engine contract from PLAN v8 / SCHEMA 音(v8).
const source = readFileSync(new URL('../js/audio.js', import.meta.url), 'utf8');

function parameter(value) {
  const events = [];
  const record = type => (v, t) => events.push({ type, value: v, time: t });
  return { value, events, setValueAtTime: record('set'), exponentialRampToValueAtTime: record('exp'),
    linearRampToValueAtTime: record('lin'),
    cancelScheduledValues(t) { for (let i = events.length - 1; i >= 0; i--) if (events[i].time >= t) events.splice(i, 1); } };
}

function makeWorld(fetchImpl) {
  let now = 0, timerId = 0;
  const timers = new Map(), sources = [], errors = [];
  const node = kind => ({ kind, connections: new Set(),
    connect(t) { this.connections.add(t); return t; }, disconnect() { this.connections.clear(); } });
  function scheduledSource(kind, props) {
    const s = Object.assign(node(kind), { ...props, starts: [], stops: [],
      start(t = now / 1000) { this.starts.push(t); }, stop(t = now / 1000) { this.stops.push(t); } });
    sources.push(s); return s;
  }
  const destination = node('destination');
  class AudioContext {
    state = 'running'; destination = destination; sampleRate = 48000;
    get currentTime() { return now / 1000; }
    resume() { return Promise.resolve(); }
    createGain() { return Object.assign(node('gain'), { gain: parameter(1) }); }
    createOscillator() { return scheduledSource('oscillator', { type: 'sine', frequency: parameter(440) }); }
    createBuffer(ch, len) { const d = Array.from({ length: ch }, () => new Float32Array(len)); return { getChannelData: c => d[c] }; }
    createBiquadFilter() { return Object.assign(node('filter'), { frequency: parameter(350), Q: parameter(1) }); }
    createBufferSource() { return scheduledSource('buffer', { playbackRate: parameter(1) }); }
    decodeAudioData(buf) { return Promise.resolve({ __stubBuffer: true, byteLength: buf.byteLength }); }
  }
  const context = vm.createContext({
    Hoshikuzu: {}, window: { AudioContext }, fetch: fetchImpl,
    setInterval(cb, ms) { const id = ++timerId; timers.set(id, { cb, interval: ms, next: now + ms }); return id; },
    clearInterval(id) { timers.delete(id); }
  });
  vm.runInContext(source, context, { filename: 'audio.js' });
  const pump = async ms => {
    const end = now + ms;
    while (now < end) {
      now = Math.min(end, now + 10);
      for (const [id, t] of [...timers]) if (now >= t.next) { t.next = now + t.interval; t.cb(); }
      await Promise.resolve(); await Promise.resolve();
    }
  };
  return { H: context.Hoshikuzu, sources, errors, pump, timers,
    recordError: (src, err) => errors.push({ src, message: String(err && err.message || err) }) };
}

const results = [];
const check = (name, ok, detail = '') => { results.push(ok); console.log((ok ? 'PASS' : 'FAIL') + ' ' + name + (detail ? ' — ' + detail : '')); };

// --- Scenario 1: files load; phase switching works ---
{
  const fetched = [];
  const w = makeWorld(url => { fetched.push(url); return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve(new ArrayBuffer(16)) }); });
  const sound = w.H.setupSound(w.recordError);
  sound.start(true);
  await w.pump(300);
  check('fetches 3 BGM + bomb sample with relative paths', fetched.length === 4 && fetched.every(u => /^\.\/assets\/audio\/bgm-(normal|tension|boss)|sfx-bomb\.ogg$/.test(u)), fetched.join(','));
  const buffers = () => w.sources.filter(s => s.kind === 'buffer' && s.buffer && s.buffer.__stubBuffer);
  check('normal track starts looping', buffers().length >= 1 && buffers().some(s => s.loop === true && s.starts.length === 1), buffers().length + ' buffer sources');
  const normal = buffers()[0];
  const ramp = [...normal.connections][0]?.gain.events.find(event => event.type === 'lin');
  check('file phase fade is 2.5 seconds', ramp?.value === 1 && ramp.time - normal.starts[0] === 2.5);
  check('phaseState is normal', sound.phaseState() === 'normal');
  sound.setIntensity(0.1, false, 60);
  await w.pump(200);
  check('stays normal at t=60 low intensity', sound.phaseState() === 'normal');
  sound.setIntensity(0.2, false, 160);
  await w.pump(200);
  check('t>=150 switches to tension', sound.phaseState() === 'tension');
  sound.setIntensity(0.55, false, 60);
  check('intensity 0.55 switches to tension before 150s', sound.phaseState() === 'tension');
  const before = buffers().length;
  sound.setIntensity(0.9, true, 200);
  await w.pump(200);
  check('boss flag switches to boss and starts its track', sound.phaseState() === 'boss' && buffers().length > before);
  sound.setPhase('normal');
  check('setPhase forces normal', sound.phaseState() === 'normal');
  sound.setPhase(null);
  check('setPhase(null) returns to automatic (boss)', sound.phaseState() === 'boss');
  const muted = sound.toggle();
  check('mute returns true and stops file tracks', muted === true && buffers().every(s => s.stops.length >= 1 || s.starts.length === 0));
  sound.toggle();
  await w.pump(200);
  sound.stopMusic();
  check('no errors recorded in the happy path', w.errors.length === 0, JSON.stringify(w.errors));
}

// --- Scenario 2: fetch fails -> synth fallback, error recorded once-ish, no throw ---
{
  const w = makeWorld(() => Promise.reject(new TypeError('Failed to fetch')));
  const sound = w.H.setupSound(w.recordError);
  sound.start(true);
  await w.pump(600);
  const oscs = w.sources.filter(s => s.kind === 'oscillator');
  check('fallback schedules synth oscillators', oscs.length > 0, oscs.length + ' oscillators');
  check('fallback records audio.music (no banner path)', w.errors.some(e => e.src === 'audio.music'), JSON.stringify(w.errors.map(e => e.src)));
  sound.setIntensity(0.9, true, 200);
  await w.pump(300);
  check('fallback survives intensity changes', w.sources.length > oscs.length);
  const activeStartCount = w.sources.length;
  sound.setPhase('normal');
  await w.pump(1000);
  const forced = w.sources.slice(activeStartCount);
  check('forced normal synth mix has no percussion or sparkle', forced.length > 0 &&
    forced.every(s => !['percussion', 'sparkle'].includes([...s.connections][0]?.connections.values().next().value?.label)));
  sound.setPhase('tension');
  const forcedTensionStart = w.sources.length;
  await w.pump(1100);
  check('forced tension synth mix adds percussion', w.sources.slice(forcedTensionStart).some(s =>
    [...s.connections][0]?.connections.values().next().value?.label === 'percussion'));
  check('fallback uses one scheduler', w.timers.size === 1);
  sound.stopMusic();
  check('fallback stops its scheduler', w.timers.size === 0);
}

// --- Simultaneous effects: the bomb and both warning tones fill the five slots. ---
{
  const w = makeWorld(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) }));
  const sound = w.H.setupSound(w.recordError);
  sound.start(false);
  await w.pump(100);
  const events = new Set(['level', 'hurt', 'kill', 'pickup', 'hit', 'warn', 'bomb', 'split']);
  sound.play(events);
  check('bomb starts before both warning tones within the five effect slots',
    w.sources.length === 5 && w.sources[0].kind === 'buffer' &&
    w.sources[1].type === 'sine' && w.sources[2].buffer?.__stubBuffer &&
    w.sources.slice(3).every(s => s.type === 'square') && events.size === 0);
}

// --- Deferred response: synth plays during the wait and stops before the first file source. ---
{
  let complete;
  const pending = new Promise(resolve => { complete = resolve; });
  const w = makeWorld(() => pending);
  const sound = w.H.setupSound(w.recordError);
  sound.start(true);
  await w.pump(350);
  const synth = w.sources.slice();
  check('pending file load starts triangle melody', synth.some(s => s.type === 'triangle') &&
    synth.every(s => !s.loop) && w.timers.size === 1);
  complete({ ok: true, arrayBuffer: async () => new ArrayBuffer(16) });
  await w.pump(1000);
  const file = w.sources.find(s => s.loop);
  check('handoff stops every queued synth source before file start',
    file && synth.every(s => s.stops.length === 2 && s.stops.at(-1) <= file.starts[0]));
  check('handoff starts one looping track and keeps only the playback scheduler',
    w.sources.length === synth.length + 1 && w.timers.size === 1);
  sound.stopMusic();
  check('stop after handoff stops the file source and clears the scheduler',
    file?.stops.length === 1 && w.timers.size === 0);
}

console.log(results.every(Boolean) ? 'ALL PASS' : 'SOME FAILED');
process.exit(results.every(Boolean) ? 0 : 1);
