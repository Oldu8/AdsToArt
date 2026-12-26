#!/usr/bin/env node
// Builds the shipped image sets from sources.
//
//   assets/sets/<set>/*.png|jpg|webp      ready-made images, converted as is
//   assets/sets/<set>/masters/*.jpg|png   large originals: cut into every
//                                         TARGET ratio with saliency crop
//
// Output (committed, loaded by the extension):
//   images/<set>/<name>.webp
//   images/catalog.json   { "<set>": { pixelated, images: [{ file, w, h, art? }] } }
//                         art: name of the master, links a picture to its quiz
//
// Optional assets/sets/<set>/set.json:
//   { "webp": { ...sharp webp options }, "pixelated": true }
//   e.g. pixel art needs { "nearLossless": true } — lossy WebP smears pixels,
//   and "pixelated" makes the extension upscale with image-rendering: pixelated.
//   "anyResolution": true   pick small photos as often as sharp ones
//   "masters": { "<file name without extension>": {
//      "inset": [top, right, bottom, left],   px to drop, e.g. a paper border
//      "skip": ["r970x90"],                   shapes this picture doesn't suit
//      "focus": { "r728x90": [0.5, 0.3] }     crop centre (0..1), when the
//   } }                                       saliency crop cuts off a face
//   Masters of a "pixelated" set are cut at 1:1 (see cutPixels); "centre": [x, y]
//   is their default crop centre, "inset" is not used there.
//
// Usage: npm run images            (all sets)
//        npm run images -- set_cats (one set)
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const ROOT = path.resolve(
  path.dirname(new URL(import.meta.url).pathname),
  '..'
);
const SRC = path.join(ROOT, 'assets/sets');
const OUT = path.join(ROOT, 'images');
const QUALITY = 84;
const POPUP_IMAGES = ['thumbnail', 'preview'];
const IMAGE_EXT = /\.(png|jpe?g|webp)$/i;

// Ad slot shapes generated from masters, in CSS pixels. Output is up to 2x
// for sharp rendering on HiDPI screens (less if the master is smaller).
export const TARGETS = [
  { key: 'r970x90', w: 970, h: 90 },
  { key: 'r728x90', w: 728, h: 90 },
  { key: 'r320x50', w: 320, h: 50 },
  { key: 'r970x250', w: 970, h: 250 },
  { key: 'r320x100', w: 320, h: 100 },
  { key: 'r640x360', w: 640, h: 360 },
  { key: 'r336x280', w: 336, h: 280 },
  { key: 'r300x300', w: 300, h: 300 },
  { key: 'r300x450', w: 300, h: 450 },
  { key: 'r300x600', w: 300, h: 600 },
  { key: 'r160x600', w: 160, h: 600 },
  { key: 'r120x600', w: 120, h: 600 },
];

async function listImages(dir) {
  try {
    return (await fs.readdir(dir)).filter((f) => IMAGE_EXT.test(f)).sort();
  } catch {
    return [];
  }
}

async function readConfig(srcDir) {
  try {
    return JSON.parse(await fs.readFile(path.join(srcDir, 'set.json'), 'utf8'));
  } catch {
    return {};
  }
}

async function convert(input, output, webp) {
  const info = await sharp(input).webp(webp).toFile(output);
  return { w: info.width, h: info.height };
}

const clamp = (value, max) => Math.round(Math.min(Math.max(value, 0), max));

// Largest crop of the target ratio that fits in the master, capped at 2x.
async function cutFromMaster(input, target, output, webp, options) {
  const meta = await sharp(input).metadata();
  const [top, right, bottom, left] = options.inset ?? [0, 0, 0, 0];
  const area = {
    left,
    top,
    width: meta.width - left - right,
    height: meta.height - top - bottom,
  };
  const ratio = target.w / target.h;
  const maxCropW = Math.min(area.width, area.height * ratio);
  const width = Math.round(Math.min(target.w * 2, maxCropW));
  const height = Math.round(width / ratio);

  const focus = options.focus?.[target.key];
  if (focus) {
    const cropW = Math.floor(maxCropW);
    const cropH = Math.floor(maxCropW / ratio);
    area.left += clamp(focus[0] * area.width - cropW / 2, area.width - cropW);
    area.top += clamp(focus[1] * area.height - cropH / 2, area.height - cropH);
    area.width = cropW;
    area.height = cropH;
  }

  const info = await sharp(input)
    .extract(area)
    .resize(width, height, {
      fit: 'cover',
      position: sharp.strategy.attention,
    })
    .webp(webp)
    .toFile(output);
  return { w: info.width, h: info.height };
}

// Pixel art: cut at the original size, never resampled, so pixels stay square.
// One art pixel becomes a whole number of CSS pixels in the slot. The browser
// scales it up (image-rendering: pixelated), which keeps the files tiny.
async function cutPixels(input, target, output, webp, options) {
  const meta = await sharp(input).metadata();
  const scale = Math.ceil(
    Math.max(target.w / meta.width, target.h / meta.height)
  );
  const width = Math.min(Math.round(target.w / scale), meta.width);
  const height = Math.min(Math.round(target.h / scale), meta.height);
  const focus = options.focus?.[target.key] ?? options.centre ?? [0.5, 0.5];
  const area = {
    left: clamp(focus[0] * meta.width - width / 2, meta.width - width),
    top: clamp(focus[1] * meta.height - height / 2, meta.height - height),
    width,
    height,
  };
  const info = await sharp(input).extract(area).webp(webp).toFile(output);
  return { w: info.width, h: info.height };
}

async function buildSet(setName) {
  const srcDir = path.join(SRC, setName);
  const outDir = path.join(OUT, setName);
  await fs.rm(outDir, { recursive: true, force: true });
  await fs.mkdir(outDir, { recursive: true });

  const config = await readConfig(srcDir);
  const webp = { quality: QUALITY, effort: 6, ...config.webp };
  const entries = [];

  for (const file of await listImages(srcDir)) {
    const name = path.parse(file).name;
    const size = await convert(
      path.join(srcDir, file),
      path.join(outDir, `${name}.webp`),
      webp
    );
    // Popup only, not an ad replacement.
    if (!POPUP_IMAGES.includes(name)) entries.push({ file: `${name}.webp`, ...size });
  }

  const masters = await listImages(path.join(srcDir, 'masters'));
  for (const [index, file] of masters.entries()) {
    const options = config.masters?.[path.parse(file).name] ?? {};
    const targets = TARGETS.filter(({ key }) => !options.skip?.includes(key));
    const cuts = await Promise.all(
      targets.map(async (target) => {
        const outName = `m${index + 1}_${target.key}.webp`;
        const cut = config.pixelated ? cutPixels : cutFromMaster;
        const size = await cut(
          path.join(srcDir, 'masters', file),
          target,
          path.join(outDir, outName),
          webp,
          options
        );
        return { file: outName, ...size, art: path.parse(file).name };
      })
    );
    entries.push(...cuts);
  }

  return {
    pixelated: Boolean(config.pixelated),
    ...(config.anyResolution && { anyResolution: true }),
    images: entries,
  };
}

async function main() {
  const only = process.argv.slice(2);
  const sets = (await fs.readdir(SRC, { withFileTypes: true }))
    .filter((d) => d.isDirectory() && (!only.length || only.includes(d.name)))
    .map((d) => d.name)
    .sort();

  const manifestPath = path.join(OUT, 'catalog.json');
  let manifest = {};
  try {
    manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
  } catch {
    // first run
  }

  for (const setName of sets) {
    const set = await buildSet(setName);
    // set_mix has popup images only: its pictures come from the other sets.
    if (set.images.length) manifest[setName] = set;
    else delete manifest[setName];
    console.log(`${setName}: ${set.images.length} images`);
  }

  // Drop sets whose sources were deleted.
  const existing = new Set(
    (await fs.readdir(SRC, { withFileTypes: true }))
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  );
  for (const key of Object.keys(manifest)) {
    if (!existing.has(key)) delete manifest[key];
  }

  // One line per set keeps diffs readable.
  const body = Object.entries(manifest)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([name, set]) => `  ${JSON.stringify(name)}: ${JSON.stringify(set)}`)
    .join(',\n');
  await fs.writeFile(manifestPath, `{\n${body}\n}\n`);
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
