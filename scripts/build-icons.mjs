// Renders icons/src/*.svg into the PNG sizes the manifest uses.
// 16 and 32 come from icon-small.svg (thicker strokes, no tiny details).
import sharp from 'sharp';

const SIZES = [
  [16, 'icon-small.svg'],
  [32, 'icon-small.svg'],
  [48, 'icon.svg'],
  [128, 'icon.svg'],
];

for (const [size, src] of SIZES) {
  await sharp(`icons/src/${src}`, { density: 72 * 8 })
    .resize(size, size, { kernel: 'lanczos3' })
    .png({ compressionLevel: 9 })
    .toFile(`icons/icon${size}.png`);
  console.log(`✔ icons/icon${size}.png`);
}
