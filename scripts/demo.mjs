#!/usr/bin/env node
// Records the launch video from store/demo.html, frame by frame.
//   npm run demo   → dist/launch/: adstoart-demo.mp4 (no sound) and .gif, plus the Product Hunt
//                    gallery (1270×760, from store/screenshots) and thumbnail (240×240)
//   npm run demo -- 7   other pictures (random seed, 21 by default)
// The scene plays SLOW times slower than in the video, so there is time to capture every frame.
// (Virtual time would be exact, but screenshots hang on it in macOS Chrome.) Needs ffmpeg. Chrome path: $CHROME_PATH, else the default macOS install.
import { execFileSync, execSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const FPS = 30;
const SLOW = 6;
const SIZE = { width: 1270, height: 760 };
const MAX_SECONDS = 30;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'dist/launch');
const chromePath = process.env.CHROME_PATH || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const seed = process.argv[2] || '21';

execSync('npm run build --silent', { cwd: root, stdio: 'inherit' });
mkdirSync(out, { recursive: true });

// only the folders the scene needs (not the repo root: no dotfiles)
const SERVED = ['build/', 'store/', 'images/', 'icons/'];
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
  '.webp': 'image/webp', '.woff2': 'font/woff2' };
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

const profile = mkdtempSync(path.join(tmpdir(), 'adstoart-demo-'));
const chrome = spawn(chromePath, ['--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`,
  '--no-first-run', '--hide-scrollbars', '--mute-audio', 'about:blank'], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'] });

let id = 0;
let buffer = '';
const calls = new Map();
chrome.stdio[4].on('data', (data) => {
  buffer += data;
  for (let i; (i = buffer.indexOf('\0')) >= 0; buffer = buffer.slice(i + 1)) {
    const message = JSON.parse(buffer.slice(0, i));
    if (message.id) {
      const [resolve, reject] = calls.get(message.id) ?? [];
      calls.delete(message.id);
      if (message.error) reject?.(new Error(message.error.message));
      else resolve?.(message.result);
    }
  }
});
let sessionId;
const send = (method, params = {}) =>
  new Promise((resolve, reject) => {
    calls.set(++id, [resolve, reject]);
    setTimeout(() => reject(new Error(`timeout: ${method}`)), 20000).unref();
    chrome.stdio[3].write(`${JSON.stringify({ id, method, params, sessionId })}\0`);
  });
const evaluate = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const mp4 = path.join(out, 'adstoart-demo.mp4');
const gif = path.join(out, 'adstoart-demo.gif');
try {
  const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
  ({ sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }));
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { ...SIZE, deviceScaleFactor: 2, mobile: false });
  await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/store/demo.html?seed=${seed}&slow=${SLOW}` });
  for (let i = 0; !(await evaluate('Boolean(window.demoPlay)')); i++) {
    if (i > 100) throw new Error('the scene did not load');
    await wait(100);
  }
  await send('Animation.enable');
  await send('Animation.setPlaybackRate', { playbackRate: 1 / SLOW });

  const ffmpeg = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(FPS), '-i', '-',
    '-vf', 'scale=1804:1080:flags=lanczos,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'slow', '-movflags', '+faststart', mp4],
    { stdio: ['pipe', 'inherit', 'inherit'] });
  const encoded = new Promise((resolve, reject) => ffmpeg.on('exit', (code) => (code ? reject(new Error(`ffmpeg ${code}`)) : resolve())));
  let frames = 0;
  let late = 0;
  await evaluate('void demoPlay()');
  const start = performance.now();
  const step = (SLOW * 1000) / FPS;
  while (!(await evaluate('Boolean(window.demoDone)')) && frames < MAX_SECONDS * FPS) {
    await wait(Math.max(0, start + frames * step - performance.now()));
    const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 95 });
    // a slow capture is repeated, so the video keeps the right speed
    const due = Math.max(frames + 1, Math.floor((performance.now() - start) / step));
    late += due - frames - 1;
    for (; frames < due; frames++) {
      if (!ffmpeg.stdin.write(Buffer.from(data, 'base64'))) await new Promise((resolve) => ffmpeg.stdin.once('drain', resolve));
    }
  }
  ffmpeg.stdin.end();
  await encoded;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', mp4, '-vf',
    'fps=12,scale=800:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=200:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', gif]);
  const shots = path.join(root, 'store/screenshots');
  for (const name of readdirSync(shots).filter((f) => /^\d.*\.png$/.test(f))) {
    await sharp(path.join(shots, name)).resize(SIZE.width, SIZE.height, { fit: 'cover' }).png().toFile(path.join(out, `gallery-${name}`));
  }
  await sharp(path.join(root, 'icons/src/icon.svg'), { density: 300 }).resize(240, 240).png().toFile(path.join(out, 'thumbnail-240.png'));
  for (const file of [mp4, gif]) console.log(`✔ ${path.relative(root, file)} ${(statSync(file).size / 1e6).toFixed(1)} MB`);
  console.log(`${(frames / FPS).toFixed(1)} s, ${frames} frames, ${late} repeated`);
} finally {
  server.close();
  const gone = new Promise((resolve) => chrome.on('exit', resolve));
  chrome.kill();
  await gone;
  rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
}
if (missing.size) {
  console.error(`✖ files missing in the video: ${[...missing].join(', ')}`);
  process.exit(1);
}
