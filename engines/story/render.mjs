// Renders a story with Playwright (headless Chromium). make.py calls it; by hand:
//   node engines/story/render.mjs <out> dump                          window.STORY (shots, sound cues, cover time) -> <out>/edit.json
//   node engines/story/render.mjs <out> stills 0.5,3,7.2 <dir> [nocap] [hook]   PNG stills (720x1280)
//   node engines/story/render.mjs <out> video <file.mp4> [fps] [from] [to]      frames piped to ffmpeg (no audio)
// The repository is served at /, the story's out directory (timeline.json, mix.wav) at /o/.
// GL: GitHub's runners have no GPU, so on Linux WebGL runs on SwiftShader (CPU) and the page goes "lite" (no depth of
// field or bloom, smaller shadow maps). GL=gpu or GL=swiftshader overrides; LITE=1 forces lite on a GPU.
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';

const HERE = path.dirname(new URL(import.meta.url).pathname);
const ROOT = path.resolve(HERE, '..', '..');
const [outArg, mode, a, b, c, d] = process.argv.slice(2);
const OUT = path.resolve(outArg);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ttf': 'font/ttf', '.json': 'application/json', '.wav': 'audio/wav', '.jpg': 'image/jpeg' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  const p = u.startsWith('/o/') ? path.join(OUT, u.slice(3)) : path.join(ROOT, u);
  if (!p.startsWith(ROOT) && !p.startsWith(OUT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, data) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(data); });
}).listen(0);
const port = server.address().port;

const swift = process.env.GL ? process.env.GL === 'swiftshader' : os.platform() === 'linux';
const lite = swift || process.env.LITE === '1';
const args = swift ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--enable-gpu', '--ignore-gpu-blocklist'];
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
page.setDefaultTimeout(180000);
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => { console.log('[pageerror]', e.message); });
const q = ['render=1', 'o=/o/', lite ? 'lite=1' : '', (mode === 'stills' && (c === 'nocap' || d === 'nocap')) ? 'nocap=1' : '', (mode === 'stills' && (c === 'hook' || d === 'hook')) ? 'hook=1' : ''].filter(Boolean).join('&');
await page.goto(`http://localhost:${port}/engines/story/index.html?${q}`);
await page.waitForFunction(() => window.renderAt && window.ready, null, { timeout: 300000 });
await page.evaluate(() => window.ready);
const shot = async () => {
  for (let k = 0; ; k++) {
    try { return await page.screenshot({ clip: { x: 0, y: 0, width: 720, height: 1280 }, type: 'png', timeout: 120000 }); }
    catch (e) { if (k >= 2) throw e; console.log('screenshot retry', k + 1, e.message.split('\n')[0]); }
  }
};

if (mode === 'dump') {
  const story = await page.evaluate(() => window.STORY);
  fs.writeFileSync(path.join(OUT, 'edit.json'), JSON.stringify(story));
  console.log('edit.json:', story.SHOTS.length, 'shots,', story.SFX.length, 'sound cues');
} else if (mode === 'stills') {
  // each still: render the frame, let the page composite it (two animation frames), then capture; stills.json lists
  // every still in order with the shot the page drew, so make.py can check it got the shot it asked for
  fs.mkdirSync(b, { recursive: true });
  const list = [];
  for (const t of a.split(',').map(Number)) {
    const t0 = Date.now();
    const shotIdx = await page.evaluate(async t => {
      const i = window.renderAt(t);
      await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
      return i;
    }, t);
    const file = `t_${t.toFixed(2)}.png`;
    fs.writeFileSync(path.join(b, file), await shot());
    list.push({ file, t, shot: shotIdx });
    console.log('still', t.toFixed(2), 'shot', shotIdx + 1, Date.now() - t0, 'ms', lite ? '(lite)' : '');
  }
  fs.writeFileSync(path.join(b, 'stills.json'), JSON.stringify(list));
} else if (mode === 'video') {
  const fps = Number(b || 30), dur = await page.evaluate(() => window.DURATION);
  const from = Number(c || 0), to = Math.min(Number(d || dur), dur);
  const n0 = Math.round(from * fps), n1 = Math.round(to * fps);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', a], { stdio: ['pipe', 'inherit', 'inherit'] });
  const T0 = Date.now();
  for (let n = n0; n < n1; n++) {
    await page.evaluate(t => window.renderAt(t), n / fps);
    const buf = await shot();
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((n - n0) % 30 === 0) console.log(`frame ${n}/${n1} ${((Date.now() - T0) / (n - n0 + 1)).toFixed(0)} ms/frame${lite ? ' (lite)' : ''}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log(`rendered ${n1 - n0} frames in ${((Date.now() - T0) / 1000).toFixed(1)} s (${((n1 - n0) / ((Date.now() - T0) / 1000)).toFixed(2)} fps)`);
}
await browser.close();
server.close();
