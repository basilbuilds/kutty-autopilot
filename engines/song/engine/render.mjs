// Renders a song project in headless Chromium (Playwright). Served: the engine at /engine/, the repo's assets at
// /assets/, the project (spec.json, timeline.json, song.mp3) at /p/.
//   node render.mjs <project> stills 0.5,3,7.2 <out-dir>                 PNG stills (t_<s>.png)
//   node render.mjs <project> video <out.mp4> [fps] [from] [to]          frames piped to ffmpeg (no audio)
//   node render.mjs <project> probe <out.json> [step] [t1,t2,...]        what every frame drew (for make.py's checks),
//                                                                         plus the stills' moments (marked still)
import { chromium } from 'playwright';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ENGINE = path.dirname(new URL(import.meta.url).pathname);
const ASSETS = path.resolve(ENGINE, '..', '..', '..', 'assets');
const [project, mode, a, b, c, d] = process.argv.slice(2);
if (!project || !mode) { console.error('usage: node render.mjs <project> stills|video ...'); process.exit(2); }
const PROJ = path.resolve(project);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.json': 'application/json', '.webp': 'image/webp', '.png': 'image/png', '.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.mp3': 'audio/mpeg' };
const server = http.createServer((req, res) => {
  const u = decodeURIComponent(req.url.split('?')[0]);
  let p = null;
  if (u.startsWith('/p/')) p = path.join(PROJ, u.slice(3));
  else if (u.startsWith('/assets/')) p = path.join(ASSETS, u.slice(8));
  else if (u.startsWith('/engine/')) p = path.join(ENGINE, u.slice(8));
  if (!p) { res.writeHead(404); res.end(); return; }
  fs.readFile(p, (e, data) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' }); res.end(data); });
}).listen(0);
const port = server.address().port;
const browser = await chromium.launch({ args: ['--ignore-gpu-blocklist', '--force-color-profile=srgb'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.setDefaultTimeout(120000);
let pageError = null;
page.on('console', m => { if (m.type() === 'error') console.log('[page]', m.text()); });
page.on('pageerror', e => { pageError = e.message; console.log('[pageerror]', e.message); });
await page.goto(`http://localhost:${port}/engine/index.html?render=1`);
try { await page.waitForFunction(() => window.renderAt && window.ready, null, { timeout: 120000 }); }
catch (e) { console.error('page did not get ready:', pageError || e.message); await browser.close(); server.close(); process.exit(4); }
const shot = () => page.screenshot({ clip: { x: 0, y: 0, width: 1080, height: 1920 }, type: 'png' });

if (mode === 'probe') {
  // no pictures: draws every step seconds and records what each frame drew (boxes, roles, cards, poses)
  const step = Number(b || 0.1), dur = await page.evaluate(() => window.DURATION);
  const extra = (c || '').split(',').filter(Boolean).map(Number);
  const frames = await page.evaluate(({ step, dur, extra }) => {
    const out = [];
    for (let i = 0; i * step <= dur + 1e-6; i++) { const t = +(i * step).toFixed(3); out.push({ t, items: window.probeAt(t) }); }
    for (const t of extra) out.push({ t, still: true, items: window.probeAt(t) });
    return out;
  }, { step, dur, extra });
  const times = await page.evaluate(() => window.TIMES);
  fs.writeFileSync(a, JSON.stringify({ step, duration: dur, times, frames }));
  console.log(`probe: ${frames.length} frames -> ${a}`);
} else if (mode === 'stills') {
  fs.mkdirSync(b, { recursive: true });
  for (const t of a.split(',').map(Number)) {
    await page.evaluate(t => window.renderAt(t), t);
    fs.writeFileSync(path.join(b, `t_${t.toFixed(2)}.png`), await shot());
  }
  console.log('stills in', b);
} else {
  const fps = Number(b || 30), dur = await page.evaluate(() => window.DURATION);
  const from = Number(c || 0), to = Math.min(Number(d || dur), dur);
  const n0 = Math.round(from * fps), n1 = Math.round(to * fps);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-', '-c:v', 'libx264', '-preset', 'medium', '-crf', '16', '-pix_fmt', 'yuv420p', a], { stdio: ['pipe', 'inherit', 'inherit'] });
  const T0 = Date.now();
  for (let n = n0; n < n1; n++) {
    await page.evaluate(t => window.renderAt(t), n / fps);
    const buf = await shot();
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((n - n0) % 90 === 0) console.log(`frame ${n}/${n1} ${((Date.now() - T0) / (n - n0 + 1)).toFixed(0)} ms/frame`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log(`wrote ${a} in ${((Date.now() - T0) / 1000).toFixed(0)} s`);
}
await browser.close();
server.close();
