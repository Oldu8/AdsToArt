#!/usr/bin/env node
// Renders the Chrome Web Store images from store/frames.html with headless Chrome.
//   npm run screenshots   → store/screenshots/*.png (1280×800 ×5, promo tile 440×280)
// The frames use the real build (content bundle + popup), so it builds first.
// Chrome path: $CHROME_PATH, else the default macOS install.
import { execFile, execSync } from 'node:child_process';
import { promisify } from 'node:util';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'store/screenshots');
const chrome = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
if (!existsSync(chrome)) {
  console.error(`Chrome not found at ${chrome} — set CHROME_PATH`);
  process.exit(1);
}

const SHOTS = [
  { shot: '1', name: '1-ads-become-art', w: 1280, h: 800 },
  { shot: '2', name: '2-every-ad-a-picture', w: 1280, h: 800 },
  { shot: '3', name: '3-pick-your-theme', w: 1280, h: 800 },
  { shot: '4', name: '4-guess-the-painting', w: 1280, h: 800 },
  { shot: '5', name: '5-pause-any-site', w: 1280, h: 800 },
  { shot: 'tile', name: 'promo-tile-440x280', w: 440, h: 280 },
];

execSync('npm run build --silent', { cwd: root, stdio: 'inherit' });

// static server for the folders the frames need (not the repo root: no dotfiles)
const SERVED = ['build/', 'store/', 'images/', 'icons/'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
  '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const missing = new Set();
const server = createServer((req, res) => {
  const rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '');
  const file = path.join(root, rel);
  if (!SERVED.some((dir) => rel.startsWith(dir)) || !file.startsWith(root) || !existsSync(file)) {
    if (rel !== 'favicon.ico') missing.add(rel);
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

try {
  for (const { shot, name, w, h } of SHOTS) {
    const raw = path.join(outDir, `${name}.raw.png`);
    // async: a sync call would block this process's own HTTP server
    await promisify(execFile)(chrome, [
      '--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--mute-audio',
      // rendered at 2x and downscaled: crisp text and edges at the Store's exact size
      '--force-device-scale-factor=2', `--window-size=${w},${h}`,
      // lets the content script, image loads and fade-ins finish before the capture
      '--virtual-time-budget=8000',
      `--screenshot=${raw}`, `${base}/store/frames.html?shot=${shot}`,
    ], { timeout: 60000 });
    // Web Store wants 24-bit images without alpha, at the exact size
    await sharp(raw).resize(w, h, { kernel: 'lanczos3' }).removeAlpha().png().toFile(path.join(outDir, `${name}.png`));
    rmSync(raw);
    console.log(`✔ store/screenshots/${name}.png`);
  }
} finally {
  server.close();
}
if (missing.size) {
  console.error(`✖ files missing in the shots: ${[...missing].join(', ')}`);
  process.exit(1);
}
