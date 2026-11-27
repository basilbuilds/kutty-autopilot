// Frames for the game: headless Chromium (Playwright) draws page.html at each frame time, ffmpeg encodes.
//   node render.mjs --html page.html --total 15.2 --fps 30 --out video.mp4 --cover 1.35 --cover-out cover.jpg
//                   --stills 3.1:ask0,6.0:count0 --stills-dir stills --report render.json [--from a --to b] [--draft] [--no-extras]
// Writes render.json: {seconds, frames, safe_issues: [...]} (the safe area is checked at every still time).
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
const T0 = Date.now();

const browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--disable-web-security', '--font-render-hinting=none'] });
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto('file://' + path.resolve(args.html));
await page.evaluate(() => document.fonts.ready);
await page.evaluate(async () => { await Promise.all([...document.images].map(i => i.decode().catch(() => 0))); });
await page.waitForTimeout(300);
const shot = (type = 'jpeg', quality = draft ? 80 : 94) => page.screenshot({ type, ...(type === 'jpeg' ? { quality } : {}), clip: { x: 0, y: 0, width: 1080, height: 1920 } });

const report = { frames: 0, safe_issues: [] };
if (!args['no-extras']) {
  // stills and the safe-area check at each of them, and the cover
  if (args.stills && args.stills !== true) {
    fs.mkdirSync(args['stills-dir'], { recursive: true });
    for (const s of String(args.stills).split(',').filter(s => s.includes(':'))) {
      const [t, name] = s.split(':');
      await page.evaluate(t => render(t), Number(t));
      fs.writeFileSync(path.join(args['stills-dir'], `${name}.png`), await shot('png'));
      report.safe_issues.push(...await page.evaluate(t => safeIssues(t), Number(t)));
    }
  }
  if (args.cover && args['cover-out']) {
    await page.evaluate(t => render(t), Number(args.cover));
    fs.writeFileSync(args['cover-out'], await shot('jpeg', 92));
  }
}
if (args.out && !args['no-frames'] && to - from > 0.01) {
  const enc = spawn('ffmpeg', ['-v', 'error', '-y', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', String(fps), '-i', '-',
    // Chrome's JPEGs are full-range BT.601: video is limited-range BT.709
    '-vf', 'scale=in_range=full:out_range=limited:in_color_matrix=bt601:out_color_matrix=bt709,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
    '-c:v', 'libx264', '-preset', draft ? 'veryfast' : 'slow', '-crf', draft ? '23' : '16', '-tune', 'animation', '-profile:v', 'high',
    '-level', '4.2', '-g', String(fps / 2), '-bf', '2', '-flags', '+cgop', '-r', String(fps), args.out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n0 = Math.round(from * fps), n1 = Math.round(to * fps);
  for (let k = n0; k < n1; k++) {
    await page.evaluate(t => render(t), k / fps);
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
console.log(`rendered ${report.frames} frames in ${report.seconds}s, safe-area issues: ${report.safe_issues.length}`);
