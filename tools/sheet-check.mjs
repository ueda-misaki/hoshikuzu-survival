import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const ALPHA_THRESHOLD = 16;
// PLAN.md v7「事前登録する数値目標」シート.
const LIMITS = { bboxWidth: 0.12, bboxHeight: 0.12, foot: 0.04, centerX: 0.06, coverage: 0.25 };

export function parseArgs(args) {
  const [file, count, flag, out] = args;
  const frameCount = Number(count);
  if (!file || file.startsWith('--') || !/^[1-9]\d*$/.test(count ?? '') || !Number.isSafeInteger(frameCount) ||
      (args.length !== 2 && (args.length !== 4 || flag !== '--out' || !out || out.startsWith('--')))) {
    throw new Error('Usage: node tools/sheet-check.mjs image.png|image.webp frame-count [--out path]');
  }
  return { file, frameCount, out };
}

function median(values) {
  const sorted = values.slice().sort((a, b) => a - b);
  return (sorted[Math.floor((sorted.length - 1) / 2)] + sorted[Math.floor(sorted.length / 2)]) / 2;
}

export function assess({ frames, frameWidth, frameHeight }) {
  const populated = frames.filter(frame => frame.bbox);
  const rule = (key, read, scale) => {
    const values = populated.map(read);
    const reference = scale ?? median(values);
    const min = Math.min(...values), max = Math.max(...values);
    const variation = populated.length ? (max - min) / reference : null;
    const failedFrames = frames.filter(frame => !frame.bbox ||
      Math.max(read(frame) - min, max - read(frame)) > reference * LIMITS[key]).map(frame => frame.frame);
    return { key, variation, limit: LIMITS[key], failedFrames, pass: failedFrames.length === 0 };
  };
  const checks = [
    rule('bboxWidth', frame => frame.bbox.width),
    rule('bboxHeight', frame => frame.bbox.height),
    rule('foot', frame => frame.foot, frameHeight),
    rule('centerX', frame => frame.centroid.x, frameWidth),
    rule('coverage', frame => frame.coverage)
  ];
  // BootScene registers each sheet as a horizontal strip of square frames.
  const grid = { pass: frameWidth === frameHeight, frameWidth, frameHeight };
  return { checks, grid, pass: grid.pass && checks.every(check => check.pass) };
}

async function measure(page, dataUrl, frameCount) {
  return page.evaluate(async (src, count, threshold) => {
    const image = new Image();
    image.src = src;
    await image.decode();
    const { naturalWidth: width, naturalHeight: frameHeight } = image;
    if (width % count !== 0) throw new Error('Image width must be divisible by frame count');
    const frameWidth = width / count;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = frameHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(image, 0, 0);
    const frames = Array.from({ length: count }, (_, index) => {
      const pixels = context.getImageData(index * frameWidth, 0, frameWidth, frameHeight).data;
      let minX = frameWidth, minY = frameHeight, maxX = -1, maxY = -1;
      let covered = 0, weight = 0, sumX = 0, sumY = 0;
      for (let y = 0; y < frameHeight; y++) {
        for (let x = 0; x < frameWidth; x++) {
          const alpha = pixels[4 * (y * frameWidth + x) + 3];
          if (alpha <= threshold) continue;
          covered++;
          weight += alpha;
          sumX += x * alpha;
          sumY += y * alpha;
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x);
          minY = Math.min(minY, y);
          maxY = Math.max(maxY, y);
        }
      }
      return {
        frame: index + 1,
        bbox: covered ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
        centroid: covered ? { x: sumX / weight, y: sumY / weight } : null,
        coverage: covered / (frameWidth * frameHeight), foot: covered ? maxY : null
      };
    });
    return { width, frameWidth, frameHeight, frames };
  }, dataUrl, frameCount, ALPHA_THRESHOLD);
}

async function main() {
  const { file, frameCount, out } = parseArgs(process.argv.slice(2));
  const bytes = readFileSync(file);
  const png = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const webp = bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (!png && !webp) throw new Error('Expected a PNG or WebP image');
  const dataUrl = `data:image/${png ? 'png' : 'webp'};base64,${bytes.toString('base64')}`;
  const { default: puppeteer } = await import('puppeteer-core');
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
    headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
  });
  try {
    const metrics = await measure(await browser.newPage(), dataUrl, frameCount);
    const verdict = assess(metrics);
    const result = { file, alphaThreshold: ALPHA_THRESHOLD, ...metrics, ...verdict };
    if (out) writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
    console.table(metrics.frames.map(({ frame, bbox, centroid, coverage, foot }) => ({
      frame, ...bbox, centerX: centroid?.x.toFixed(2), centerY: centroid?.y.toFixed(2),
      coverage: (coverage * 100).toFixed(2) + '%', foot
    })));
    for (const check of verdict.checks) {
      console.log(`${check.key}: ${check.pass ? 'PASS' : 'FAIL'} (${check.variation === null ? 'n/a' : (check.variation * 100).toFixed(2) + '%'}; limit ${check.limit * 100}%)` +
        (check.pass ? '' : ` frames ${check.failedFrames.join(', ')}`));
    }
    const { grid } = verdict;
    console.log(`runtime grid: ${grid.pass ? 'PASS' : 'FAIL'} (${grid.frameWidth} × ${grid.frameHeight} px per frame; BootScene requires square frames)`);
    console.log(verdict.pass ? 'PASS' : 'FAIL');
    return verdict.pass ? 0 : 1;
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try { process.exitCode = await main(); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
