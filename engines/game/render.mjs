// Frames for the game: headless Chromium (Playwright) draws page.html at each frame time, ffmpeg encodes.
//   node render.mjs --html page.html --total 15.2 --fps 30 --out video.mp4 --cover 1.35 --cover-out cover.jpg
//                   --stills 3.1:ask0,6.0:count0 --stills-dir stills --report render.json [--from a --to b] [--draft]
//                   [--no-extras] [--no-frames] [--check-only] [--check-every 2]
// Writes render.json: {seconds, frames, checked, safe_issues: [...], layout_issues: [...], layout_count: n}.
// The layout check (page.js layoutIssues) runs at every still (strict) and every --check-every frames while rendering;
// --check-only runs it at 15 moments a second without drawing frames (fast, for tests).
import { chromium } from 'playwright';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const args = Object.fromEntries(process.argv.slice(2).reduce((acc, a, i, all) => {
  if (a.startsWith('--')) acc.push([a.slice(2), all[i + 1] && !all[i + 1].startsWith('--') ? all[i + 1] : true]);
  return acc;
}, []));
const fps = Number(args.fps || 30), total = Number(args.total);
const from = args.from !== undefined ? Number(args.from) : 0, to = args.to !== undefined ? Math.min(Number(args.to), total) : total;
const draft = !!args.draft;
const every = Math.max(1, Number(args['check-every'] || 2));
const T0 = Date.now();

const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--disable-web-security', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', e => { console.log('[pageerror]', e.message); process.exitCode = 4; });
await page.goto('file://' + path.resolve(args.html));
await page.evaluate(() => document.fonts.ready);
await page.evaluate(async () => { await Promise.all([...document.images].map(i => i.decode().catch(() => 0))); });
await page.waitForTimeout(300);
const shot = (type = 'jpeg', quality = draft ? 80 : 94) => page.screenshot({ type, ...(type === 'jpeg' ? { quality } : {}), clip: { x: 0, y: 0, width: 1080, height: 1920 } });

const report = { frames: 0, checked: 0, safe_issues: [], layout_issues: [], layout_count: 0 };
const seen = new Set();
const keep = list => {
  report.checked++;
  for (const s of list) {
    report.layout_count++;
    const key = s.replace(/^\S+s /, '').replace(/\d+/g, '#');   // one line per kind of problem and element
    if (seen.has(key) || report.layout_issues.length >= 60) continue;
    seen.add(key); report.layout_issues.push(s);
  }
};
const check = async (t, strict = false) => keep(await page.evaluate(([t, s]) => { render(t); return layoutIssues(t, s); }, [t, strict]));
// a still (and the cover) is taken at a settled moment near its time: nothing half faded in, nothing mid-move. If no
// moment within half a second is clean, the still is taken at its time and its problems are reported.
const settle = async t0 => {
  for (const dt of [0, .1, -.1, .2, -.2, .3, -.3, .45, -.45]) {
    const t = Math.max(0, Math.min(total - .04, t0 + dt));
    const iss = await page.evaluate(t => { render(t); return layoutIssues(t, true); }, t);
    if (!iss.length) { report.checked++; return t; }
  }
  await check(t0, true);
  return t0;
};

if (!args['no-extras']) {
  // stills, each checked strictly, and the cover
  if (args.stills && args.stills !== true) {
    fs.mkdirSync(args['stills-dir'], { recursive: true });
    for (const s of String(args.stills).split(',').filter(s => s.includes(':'))) {
      const [t0, name] = s.split(':');
      const t = await settle(Number(t0));
      await page.evaluate(t => render(t), t);
      fs.writeFileSync(path.join(args['stills-dir'], `${name}.png`), await shot('png'));
      report.safe_issues.push(...await page.evaluate(t => safeIssues(t), t));
      (report.stills = report.stills || {})[name] = Math.round(t * 1000) / 1000;
    }
  }
  if (args.cover && args['cover-out']) {
    const t = await settle(Number(args.cover));
    await page.evaluate(t => render(t), t);
    fs.writeFileSync(args['cover-out'], await shot('jpeg', 92));
    report.cover = Math.round(t * 1000) / 1000;
  }
}
if (args['check-only']) {
  for (let k = Math.round(from * 15); k < Math.round(to * 15); k++) await check(k / 15);
} else if (args.out && !args['no-frames'] && to - from > 0.01) {
  const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    // Chrome's JPEGs are full-range BT.601: video is limited-range BT.709
    '-vf', 'scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '23' : '16', '-tune', 'animation', '-profile:v', 'high',
    '-level', '4.2', '-g', String(fps / 2), '-bf', '2', '-flags', '+cgop', '-r', String(fps), args.out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n0 = Math.round(from * fps), n1 = Math.round(to * fps);
  for (let k = n0; k < n1; k++) {
    if (k % every === 0) await check(k / fps);
    else await page.evaluate(t => render(t), k / fps);
    const buf = await shot();
    if (!enc.stdin.write(buf)) await new Promise(r => enc.stdin.once('drain', r));
    report.frames++;
  }
  enc.stdin.end();
  const code = await new Promise(r => enc.on('close', r));
  if (code) { console.error('encoder failed'); process.exit(4); }
}
await browser.close();
report.seconds = Math.round((Date.now() - T0) / 100) / 10;
if (args.report) fs.writeFileSync(args.report, JSON.stringify(report, null, 1));
console.log(`rendered ${report.frames} frames in ${report.seconds}s, ${report.checked} moments checked, layout issues: ${report.layout_count}`);
