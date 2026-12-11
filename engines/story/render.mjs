// Renders a story with Playwright (headless Chromium). make.py calls it; by hand:
//   node engines/story/render.mjs <out> dump                          window.STORY (shots, sound cues, cover time) -> <out>/edit.json
//   node engines/story/render.mjs <out> stills 0.5,3,7.2 <dir> [nocap] [hook]   PNG stills (720x1280)
//   node engines/story/render.mjs <out> video <file.mp4> [fps] [from] [to]      frames piped to ffmpeg (no audio)
//     with STILLS_AT=t,t,... STILLS_DIR=dir: the video's frames at those times are saved as stills too (stills.<frame>.json);
//     with COVER_AT=t COVER_DIR=dir: the cover (the hook, no caption) from the same page when t is in this part
// The repository is served at /, the story's out directory (timeline.json, mix.wav) at /o/.
// GL: GitHub's runners have no GPU, so on Linux WebGL runs on SwiftShader (CPU) and the page goes "lite" (no depth of
// field or bloom, smaller shadow maps, no point-light shadows). GL=gpu or GL=swiftshader overrides; LITE=1 forces lite.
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
// on a Mac, newer headless Chromium (159) gives WebGL only through ANGLE on Metal: without it the page waits for a
// context forever (2026-12-11)
const args = swift ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--enable-gpu', '--ignore-gpu-blocklist', ...(os.platform() === 'darwin' ? ['--use-angle=metal'] : [])];
const browser = await chromium.launch({ args });
const page = await browser.newPage({ viewport: { width: 720, height: 1280 } });
page.setDefaultTimeout(180000);
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text()); });
page.on('pageerror', e => { console.log('[pageerror]', e.message); });
const q = ['render=1', 'o=/o/', lite ? 'lite=1' : '', (mode === 'stills' && (c === 'nocap' || d === 'nocap')) ? 'nocap=1' : '', (mode === 'stills' && (c === 'hook' || d === 'hook')) ? 'hook=1' : ''].filter(Boolean).join('&');
await page.goto(`http://localhost:${port}/engines/story/index.html?${q}`);
await page.waitForFunction(() => window.renderAt && window.ready, null, { timeout: 300000 });
await page.evaluate(() => window.ready);
// the page as a PNG: Chrome's own capture (a fresh frame: the canvas and the captions), with its fast PNG encoder
// (optimizeForSpeed: the same pixels, a bigger file, a third of the time: 65 ms instead of 190 on an M2 Pro)
const cdp = await page.context().newCDPSession(page);
const shot = async () => {
  for (let k = 0; ; k++) {
    let timer;   // cleared after every capture: a pending one kept node alive for two minutes after the last frame
    try {
      const r = await Promise.race([cdp.send('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width: 720, height: 1280, scale: 1 }, optimizeForSpeed: true }),
        new Promise((_, no) => { timer = setTimeout(() => no(new Error('screenshot timed out')), 120000); })]);
      return Buffer.from(r.data, 'base64');
    } catch (e) { if (k >= 2) throw e; console.log('screenshot retry', k + 1, e.message.split('\n')[0]); }
    finally { clearTimeout(timer); }
  }
};

if (mode === 'dump') {
  const story = await page.evaluate(() => window.STORY);
  // the faces on screen at three times in every shot (no rendering: the shot is posed and its camera set), for
  // make.py's faces_in_frame and faces_in_safe_area checks before the long render
  // (and the props the shots are about, at those times and on the cover frame, for the hook_clear check)
  story.PROBES = [];
  const times = story.SHOTS.flatMap(s => [0.15, 0.5, 0.85].map(k => Math.round((s.start + (Math.min(s.end, story.DURATION) - s.start) * k) * 1000) / 1000));
  for (const t of [...times, story.COVER_T]) {
    const r = await page.evaluate(t => window.probe(t), t);
    story.PROBES.push({ t, shot: r.shot, template: story.SHOTS[r.shot].template, faces: r.faces, subjects: r.subjects, ...(t === story.COVER_T ? { cover: true } : {}) });
  }
  // the layout at many moments (every 0.2 s, and just inside every shot's start and end): every text box and app
  // element with its opacity, the faces and the props on screen, for make.py's layout check (text never on a face, a
  // card or a prop; nothing the story is about cut by the frame; nothing left half faded)
  const lt = new Set();
  for (let t = 0.05; t < story.DURATION; t += 0.2) lt.add(Math.round(t * 1000) / 1000);
  for (const s of story.SHOTS) { lt.add(Math.round((s.start + 0.03) * 1000) / 1000); lt.add(Math.round((Math.min(s.end, story.DURATION) - 0.03) * 1000) / 1000); }
  story.LAYOUT = [];
  for (const t of [...lt].filter(t => t >= 0 && t < story.DURATION).sort((a, b) => a - b)) story.LAYOUT.push(await page.evaluate(t => window.layout(t), t));
  fs.writeFileSync(path.join(OUT, 'edit.json'), JSON.stringify(story));
  console.log('edit.json:', story.SHOTS.length, 'shots,', story.SFX.length, 'sound cues,', story.PROBES.reduce((a, p) => a + p.faces.length, 0), 'face probes,', story.LAYOUT.length, 'layout probes');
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
  // the stills and the cover come from this page (make.py asks for them): the stills are the video's own frames, and no
  // second page builds every shot and compiles its shaders again (minutes on SwiftShader)
  const stillAt = new Set((process.env.STILLS_AT || '').split(',').filter(Boolean).map(x => Math.round(Number(x) * fps)));
  const stillDir = process.env.STILLS_DIR, list = [];
  if (stillDir) fs.mkdirSync(stillDir, { recursive: true });
  const T0 = Date.now();
  for (let n = n0; n < n1; n++) {
    const idx = await page.evaluate(t => window.renderAt(t), n / fps);
    const buf = await shot();
    if (stillDir && stillAt.has(n)) { const file = `t_${(n / fps).toFixed(2)}.png`; fs.writeFileSync(path.join(stillDir, file), buf); list.push({ file, t: n / fps, shot: idx }); }
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if ((n - n0) % 30 === 0) console.log(`frame ${n}/${n1} ${((Date.now() - T0) / (n - n0 + 1)).toFixed(0)} ms/frame${lite ? ' (lite)' : ''}`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
  console.log(`rendered ${n1 - n0} frames in ${((Date.now() - T0) / 1000).toFixed(1)} s (${((n1 - n0) / ((Date.now() - T0) / 1000)).toFixed(2)} fps)`);
  if (stillDir) fs.writeFileSync(path.join(stillDir, `stills.${n0}.json`), JSON.stringify(list));
  const coverAt = process.env.COVER_AT != null ? Number(process.env.COVER_AT) : null;
  if (process.env.COVER_DIR && coverAt != null && coverAt >= from && (coverAt < to || to >= dur)) {
    await page.evaluate(async t => { window.coverMode(true); window.renderAt(t); await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }, coverAt);
    fs.mkdirSync(process.env.COVER_DIR, { recursive: true });
    fs.writeFileSync(path.join(process.env.COVER_DIR, 'cover.png'), await shot());
    await page.evaluate(() => window.coverMode(false));
    console.log('cover at', coverAt.toFixed(2));
  }
}
await browser.close();
server.close();
