import { readFileSync, writeFileSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const ids = [
  'senbei', 'vacuum', 'marimba', 'orb',
  'laser', 'sugar', 'arare', 'okaki',
  'might', 'speed', 'armor', 'magnet',
  'hp', 'xp', 'kiwami', 'resonance'
];
const assets = new URL('../assets/', import.meta.url);

async function main() {
  const source = readFileSync(new URL('src/icon-sheet.png', assets));
  const browser = await puppeteer.launch({
    executablePath: process.env.PUPPETEER_EXECUTABLE_PATH || '/opt/hatch/bin/hatch-chromium-sandbox',
    headless: true, pipe: true, args: ['--no-sandbox', '--disable-gpu']
  });

  try {
    const page = await browser.newPage();
    const { icons, strip } = await page.evaluate(async (dataUrl, count) => {
      const columns = 4;
      const size = 128;
      const image = new Image();
      image.src = dataUrl;
      await image.decode();
      const width = image.naturalWidth;
      if (width !== image.naturalHeight || width < columns) {
        throw new Error('Expected a square PNG for the 4 × 4 grid');
      }
      // Round the grid lines so every source pixel belongs to exactly one cell.
      const boundary = index => Math.round(index * width / columns);

      function makeCanvas(w, h) {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        return canvas;
      }

      const cell = makeCanvas(1, 1);
      const cellContext = cell.getContext('2d', { willReadFrequently: true });
      const icon = makeCanvas(size, size);
      const iconContext = icon.getContext('2d', { willReadFrequently: true });
      iconContext.imageSmoothingQuality = 'high';
      const strip = makeCanvas(count * size, size);
      const stripContext = strip.getContext('2d');

      const icons = Array.from({ length: count }, (_, index) => {
        const column = index % columns;
        const row = Math.floor(index / columns);
        const left = boundary(column);
        const top = boundary(row);
        cell.width = boundary(column + 1) - left;
        cell.height = boundary(row + 1) - top;
        cellContext.drawImage(image, left, top, cell.width, cell.height, 0, 0, cell.width, cell.height);

        const frame = cellContext.getImageData(0, 0, cell.width, cell.height);
        const pixels = frame.data;
        for (let offset = 0; offset < pixels.length; offset += 4) {
          const red = pixels[offset];
          const green = pixels[offset + 1];
          const blue = pixels[offset + 2];
          const distance = Math.hypot(red - 255, green, blue - 255);
          const alpha = Math.max(0, Math.min(1, (distance - 52) / 100));
          pixels[offset + 3] *= alpha;

          // Remove the magenta matte from partially transparent edges.
          if (alpha > 0 && alpha < 1) {
            pixels[offset] = 255 + (red - 255) / alpha;
            pixels[offset + 1] = green / alpha;
            pixels[offset + 2] = 255 + (blue - 255) / alpha;
          }
        }
        cellContext.putImageData(frame, 0, 0);

        iconContext.clearRect(0, 0, size, size);
        iconContext.drawImage(cell, 0, 0, size, size);

        const bitmap = iconContext.getImageData(0, 0, size, size);
        const rgba = bitmap.data;
        let minX = size, minY = size, maxX = -1, maxY = -1;
        for (let y = 0; y < size; y++) {
          for (let x = 0; x < size; x++) {
            // Use the same alpha cutoff as sheet-check.
            if (rgba[4 * (y * size + x) + 3] <= 16) continue;
            minX = Math.min(minX, x);
            minY = Math.min(minY, y);
            maxX = Math.max(maxX, x);
            maxY = Math.max(maxY, y);
          }
        }
        let bboxRatio = 0;
        if (maxX >= 0) {
          const bboxWidth = maxX - minX + 1;
          const bboxHeight = maxY - minY + 1;
          bboxRatio = bboxWidth * bboxHeight / (size * size);

          // Center the badge within its output frame without changing its scale.
          const offsetX = Math.round((size - bboxWidth) / 2) - minX;
          const offsetY = Math.round((size - bboxHeight) / 2) - minY;
          iconContext.clearRect(0, 0, size, size);
          iconContext.putImageData(bitmap, offsetX, offsetY);
        }
        stripContext.drawImage(icon, index * size, 0);
        return { webp: icon.toDataURL('image/webp', 0.9), bboxRatio };
      });
      return { icons, strip: strip.toDataURL('image/png') };
    }, `data:image/png;base64,${source.toString('base64')}`, ids.length);

    function saveImage(path, dataUrl, mime) {
      const prefix = `data:image/${mime};base64,`;
      if (!dataUrl.startsWith(prefix)) throw new Error(`Browser could not encode ${path}`);
      writeFileSync(new URL(path, assets), Buffer.from(dataUrl.slice(prefix.length), 'base64'));
    }

    icons.forEach(({ webp, bboxRatio }, index) => {
      const id = ids[index];
      saveImage(`icon-${id}.webp`, webp, 'webp');
      console.log(`${id}: ${(bboxRatio * 100).toFixed(2)}% bbox`);
    });
    saveImage('src/icon-strip.png', strip, 'png');
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
