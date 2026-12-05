import { spawnSync } from 'node:child_process';
import { closeSync, mkdirSync, mkdtempSync, openSync, readFileSync, renameSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const SAMPLE_RATE = 22050;
export const PHASES = ['normal', 'tension', 'boss'];
export const audioPath = name => fileURLToPath(new URL('../assets/audio/' + name, import.meta.url));
const sourcePath = name => fileURLToPath(new URL('../assets/src/audio/' + name + '-source.mp3', import.meta.url));

function ffmpeg(args) {
  const directory = mkdtempSync(join(tmpdir(), 'hoshikuzu-ffmpeg-'));
  const stdout = join(directory, 'stdout'), stderr = join(directory, 'stderr');
  const out = openSync(stdout, 'w'), err = openSync(stderr, 'w');
  try {
    const result = spawnSync('/usr/bin/ffmpeg', ['-nostdin', '-hide_banner', ...args],
      { stdio: ['ignore', out, err] });
    if (result.error) throw result.error;
    const diagnostics = readFileSync(stderr, 'utf8');
    if (result.status !== 0) throw new Error(diagnostics);
    return { stdout: readFileSync(stdout), stderr: diagnostics };
  } finally {
    closeSync(out);
    closeSync(err);
    rmSync(directory, { recursive: true, force: true });
  }
}

export function decode(path) {
  const { stdout } = ffmpeg(['-v', 'error', '-i', path, '-ac', '1', '-ar', SAMPLE_RATE, '-f', 'f32le', '-']);
  return new Float32Array(stdout.buffer, stdout.byteOffset, stdout.length / 4);
}

export function loudness(path, target = -16) {
  const filter = `loudnorm=I=${target}:print_format=json`;
  const { stderr } = ffmpeg(['-i', path, '-af', filter, '-f', 'null', '-']);
  return Number(JSON.parse(stderr.toString().match(/\{[^{}]+\}/s)[0]).input_i);
}

const FFT_SIZE = 2048;
const window = Float64Array.from({ length: FFT_SIZE },
  (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (FFT_SIZE - 1)));
const reversed = new Uint16Array(FFT_SIZE);
for (let i = 1; i < FFT_SIZE; i++) reversed[i] = (reversed[i >> 1] >> 1) | ((i & 1) * FFT_SIZE / 2);
const cos = Float64Array.from({ length: FFT_SIZE / 2 }, (_, i) => Math.cos(-2 * Math.PI * i / FFT_SIZE));
const sin = Float64Array.from({ length: FFT_SIZE / 2 }, (_, i) => Math.sin(-2 * Math.PI * i / FFT_SIZE));
const real = new Float64Array(FFT_SIZE), imag = new Float64Array(FFT_SIZE);
export const binHz = SAMPLE_RATE / FFT_SIZE;

export function spectrum(samples, offset, magnitude) {
  imag.fill(0);
  for (let i = 0; i < FFT_SIZE; i++) real[reversed[i]] = (samples[offset + i] ?? 0) * window[i];
  for (let size = 2; size <= FFT_SIZE; size *= 2) {
    const half = size / 2;
    for (let start = 0; start < FFT_SIZE; start += size) {
      for (let i = 0; i < half; i++) {
        const a = start + i, b = a + half, k = i * FFT_SIZE / size;
        const r = real[b] * cos[k] - imag[b] * sin[k];
        const j = real[b] * sin[k] + imag[b] * cos[k];
        real[b] = real[a] - r;
        imag[b] = imag[a] - j;
        real[a] += r;
        imag[a] += j;
      }
    }
  }
  for (let i = 0; i < magnitude.length; i++) magnitude[i] = Math.hypot(real[i], imag[i]);
}

export const spectrumBins = FFT_SIZE / 2 + 1;
export const bandEdges = [20, 250, 2000, 8000, SAMPLE_RATE / 2];

function windows(samples) {
  const magnitude = new Float64Array(spectrumBins), frames = [];
  for (let quarter = 0; (quarter + 2) * SAMPLE_RATE / 4 <= samples.length; quarter++) {
    const start = Math.round(quarter * SAMPLE_RATE / 4);
    const end = Math.round((quarter + 2) * SAMPLE_RATE / 4);
    const bands = new Float64Array(bandEdges.length - 1);
    let energy = 0;
    for (let i = start; i < end; i++) energy += samples[i] ** 2;
    for (let offset = start; offset + FFT_SIZE <= end; offset += FFT_SIZE) {
      spectrum(samples, offset, magnitude);
      for (let band = 0; band < bands.length; band++) {
        for (let bin = Math.ceil(bandEdges[band] / binHz); bin < Math.ceil(bandEdges[band + 1] / binHz); bin++) {
          bands[band] += magnitude[bin];
        }
      }
    }
    const total = bands.reduce((sum, band) => sum + band, 0);
    frames.push([...bands.map(band => total ? band / total : 0), Math.sqrt(energy / (end - start))]);
  }
  return frames;
}

function correlation(frames, head, tail) {
  // Center each feature separately so a similar average spectrum alone cannot pass.
  let covariance = 0, varianceA = 0, varianceB = 0;
  for (let feature = 0; feature < frames[head].length; feature++) {
    let a = 0, b = 0, ab = 0, aa = 0, bb = 0;
    const count = 15; // Fifteen overlapping half-second windows span four seconds.
    for (let i = 0; i < count; i++) {
      const x = frames[head + i][feature], y = frames[tail + i][feature];
      a += x; b += y; ab += x * y; aa += x * x; bb += y * y;
    }
    covariance += ab - a * b / count;
    varianceA += aa - a * a / count;
    varianceB += bb - b * b / count;
  }
  const scale = Math.sqrt(varianceA * varianceB);
  return scale > 0 ? covariance / scale : 0;
}

function selectLoop(frames, duration, [minStart, maxStart, minLength, maxLength]) {
  let best = { correlation: -Infinity };
  for (let start = minStart * 4; start <= maxStart * 4; start++) {
    for (let length = minLength * 4; length <= maxLength * 4 && start + length <= duration * 4; length++) {
      const score = correlation(frames, start, start + length - 16);
      if (score > best.correlation) best = { start: start / 4, length: length / 4, correlation: score };
    }
  }
  if (!Number.isFinite(best.correlation)) throw new Error('No loop interval fits the input duration');
  return best;
}

function clickRatio(samples) {
  const differences = new Float32Array(samples.length);
  differences[0] = Math.abs(samples[0] - samples.at(-1));
  let maximum = differences[0];
  const radius = Math.round(0.05 * SAMPLE_RATE);
  for (let i = 1; i < samples.length; i++) {
    const difference = differences[i] = Math.abs(samples[i] - samples[i - 1]);
    if (i <= radius || i >= samples.length - radius) maximum = Math.max(maximum, difference);
  }
  differences.sort();
  return maximum / differences[Math.floor(differences.length / 2)];
}

function encode(input, output, graph, target, truePeak = -2) {
  // loudnorm's linear second pass applies constant gain across the loop boundary.
  const filter = `loudnorm=I=${target}:TP=${truePeak}`;
  const measured = ffmpeg(['-i', input, '-filter_complex', graph + filter + ':print_format=json',
    '-f', 'null', '-']).stderr.toString();
  const stats = JSON.parse(measured.match(/\{[^{}]+\}/s)[0]);
  const values = [
    ['measured_I', 'input_i'], ['measured_LRA', 'input_lra'], ['measured_TP', 'input_tp'],
    ['measured_thresh', 'input_thresh'], ['offset', 'target_offset']
  ].map(([option, key]) => `${option}=${stats[key]}`);
  ffmpeg(['-v', 'error', '-y', '-i', input, '-filter_complex',
    graph + [filter, ...values, 'linear=true'].join(':'), '-ar', '44100', '-c:a', 'libvorbis', '-q:a', '4', output]);
}

function processTrack(phase, waiveClick, directory) {
  const name = 'bgm-' + phase, input = sourcePath(name), output = audioPath(name + '.ogg');
  const samples = decode(input), duration = samples.length / SAMPLE_RATE, frames = windows(samples);
  let accepted;
  for (const [attempt, bounds] of [[1, [5, 60, 40, 80]], [2, [0, duration - 32, 32, duration]]]) {
    const { start, length, correlation: score } = selectLoop(frames, duration, bounds);
    const end = start + length;
    // Begin immediately after the head of the crossfade. Its final sample then
    // leads into the first sample when the player wraps.
    const graph = '[0:a]asplit=3[body][tail][head];' +
      `[body]atrim=start=${start + 3}:end=${end - 3},asetpts=PTS-STARTPTS[b];` +
      `[tail]atrim=start=${end - 3}:end=${end},asetpts=PTS-STARTPTS[t];` +
      `[head]atrim=start=${start}:end=${start + 3},asetpts=PTS-STARTPTS[h];` +
      '[t][h]acrossfade=d=3[seam];[b][seam]concat=n=2:v=0:a=1,';
    const candidate = join(directory, `${name}-${attempt}.ogg`);
    encode(input, candidate, graph, -16);
    const click = clickRatio(decode(candidate)), lufs = loudness(candidate);
    const clickPassed = click < 3;
    const mandatoryPassed = score >= 0.5 && Math.abs(lufs + 16) <= 1;
    const waived = mandatoryPassed && !clickPassed && waiveClick;
    const pass = mandatoryPassed && clickPassed;
    const metrics = `${name} attempt=${attempt} start=${start.toFixed(2)}s length=${length.toFixed(2)}s ` +
      `correlation=${score.toFixed(4)} click=${click.toFixed(3)} LUFS=${lufs.toFixed(2)} ` +
      `bytes=${statSync(candidate).size} ${pass ? 'PASS' : waived ? 'WAIVED click' : 'FAIL'}`;
    console.log(metrics);
    if (pass || (waived && (!accepted || click < accepted.click))) {
      accepted = { candidate, metrics, click };
    }
    if (pass) break;
  }
  if (!accepted) throw new Error(`${name}: no candidate met the publication criteria`);
  return { ...accepted, output };
}

function processBomb() {
  const input = sourcePath('sfx-bomb'), output = audioPath('sfx-bomb.ogg'), samples = decode(input);
  let peak = 0;
  for (let i = 1; i < samples.length; i++) if (Math.abs(samples[i]) > Math.abs(samples[peak])) peak = i;
  const time = peak / SAMPLE_RATE;
  const start = Math.max(0, time - 0.35), end = Math.min(samples.length / SAMPLE_RATE, time + 1.6);
  encode(input, output, `atrim=start=${start}:end=${end},asetpts=PTS-STARTPTS,` +
    `afade=t=in:d=0.01,afade=t=out:st=${end - start - 0.4}:d=0.4,`, -14, -1);
  console.log(`sfx-bomb peak=${time.toFixed(4)}s start=${start.toFixed(4)}s end=${end.toFixed(4)}s ` +
    `LUFS=${loudness(output, -14).toFixed(2)} bytes=${statSync(output).size}`);
}

function main(args) {
  const waiveClick = args.length === 2 && args[0] === '--waive' && args[1] === 'click';
  const sfxOnly = args.length === 1 && args[0] === '--sfx-only';
  if (args.length && !waiveClick && !sfxOnly) {
    throw new Error('Usage: node tools/loop-process.mjs [--waive click | --sfx-only] (LUFS and correlation cannot be waived)');
  }
  mkdirSync(audioPath(''), { recursive: true });
  if (sfxOnly) return processBomb();
  const directory = mkdtempSync(audioPath('.loop-'));
  try {
    const tracks = PHASES.map(phase => processTrack(phase, waiveClick, directory));
    for (const { candidate, output } of tracks) renameSync(candidate, output);
    for (const { metrics } of tracks) console.log(`Published q4 ${metrics}`);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main(process.argv.slice(2)); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
