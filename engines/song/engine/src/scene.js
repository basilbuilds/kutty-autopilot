// The app's world scenery (app/lib/ui/widgets/scene.dart ScenePainter), ported to canvas, with a scroll
// offset so the ground can move under characters walking on the spot. Palettes from theme.dart WorldTheme.
import { lighten, rgba, rrect, drawImg, rnd, asRole, probeMark, probeBox } from './draw.js';
import { palmTree, leafyTree } from './props2.js';

export const WORLDS = {
  backwaters: { skyTop: '#6FD3FF', skyBottom: '#CFF4FF', far: '#7CCB8A', near: '#3DBE6C', ground: '#2FA35A', water: '#19B4C6', accent: '#0FB5AE', accentDark: '#07867F', decor: 'backwaters' },
  munnar: { skyTop: '#9FE1FF', skyBottom: '#EFFBFF', far: '#8BC79A', near: '#3FA65B', ground: '#2E8B4F', accent: '#22B573', accentDark: '#128A55', decor: 'munnar' },
  kovalam: { skyTop: '#FFA77A', skyBottom: '#FFE6B3', far: '#FFC98B', near: '#F6D58E', ground: '#F0C46E', water: '#1E9BD7', accent: '#FF8A3D', accentDark: '#DB6413', decor: 'kovalam' },
  spice: { skyTop: '#8EDB86', skyBottom: '#DAF7C9', far: '#4CAF6A', near: '#237A45', ground: '#1C6639', accent: '#4CAF50', accentDark: '#2E7D32', decor: 'spice' },
  pooram: { skyTop: '#FF8A65', skyBottom: '#FFD58A', far: '#FFB86B', near: '#E5673E', ground: '#C8502F', accent: '#FF4F70', accentDark: '#D62E52', decor: 'pooram' },
  vallamkali: { skyTop: '#5CC2FF', skyBottom: '#C6EDFF', far: '#6CC48A', near: '#34A35E', ground: '#26884C', water: '#1689C4', accent: '#48B6FF', accentDark: '#1F86D6', decor: 'vallamkali' },
  night: { skyTop: '#241457', skyBottom: '#6A4BC4', far: '#3B2C86', near: '#2C2068', ground: '#1E1650', water: '#2B3E8F', accent: '#7B4BFF', accentDark: '#5426D6', decor: 'night', night: true },
  onam: { skyTop: '#FFD86B', skyBottom: '#FFF6D9', far: '#FFC04D', near: '#FF9F43', ground: '#F28B2E', accent: '#FF9800', accentDark: '#E07A00', decor: 'onam' },
};

export const W = 1080, H = 1920;
export const HORIZON = 930;           // sky meets the far hills
export const GROUND_TOP = 995;        // where water (or ground) starts
export const WATER_BOTTOM = 1190;     // the shore line in worlds with water
export const FEET = 1430;             // where the characters stand

function hills(ctx, y, amp, freq, phase, s, off, toBottom) {
  ctx.beginPath();
  ctx.moveTo(0, toBottom ?? y + amp * 4);
  for (let x = 0; x <= W + 8; x += 8) {
    const u = (x + off) / W;
    const yy = y - amp * (Math.sin(u * Math.PI * freq + phase + s) * 0.6 + Math.sin(u * Math.PI * freq * 2.3 + s) * 0.4);
    ctx.lineTo(x, yy);
  }
  ctx.lineTo(W, toBottom ?? y + amp * 40);
  ctx.lineTo(0, toBottom ?? y + amp * 40);
  ctx.closePath();
}

function cloud(ctx, x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.arc(x + r * 0.9, y + r * 0.2, r * 0.8, 0, Math.PI * 2);
  ctx.arc(x - r * 0.9, y + r * 0.25, r * 0.7, 0, Math.PI * 2);
  ctx.fill();
  rrect(ctx, x - r * 1.5, y, r * 3.1, r * 0.85, r * 0.42);
  ctx.fill();
}

// t: seconds (drifting clouds, waves), scroll: px the ground has moved left
export function paintWorld(ctx, world, t, scroll, seed = 3, opts = {}) {
  const w = WORLDS[world];
  probeMark('world:' + world, ctx.globalAlpha);
  const unit = W;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, w.skyTop); g.addColorStop(0.55, w.skyBottom); g.addColorStop(1, w.skyBottom);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

  // stars at night (twinkling), no sun
  if (w.night) {
    for (let k = 0; k < 70; k++) {
      const x = rnd(k + 7) * W, y = rnd(k + 91) * HORIZON * 0.85, tw = 0.5 + 0.5 * Math.sin(t * 3 + k);
      ctx.fillStyle = `rgba(255,255,255,${0.35 + 0.65 * tw})`; ctx.beginPath(); ctx.arc(x, y, 1.5 + rnd(k + 3) * 2.5, 0, Math.PI * 2); ctx.fill();
    }
  }
  // the sun and the clouds stay above the cards (y 300 to 660): nothing busy behind the text.
  // The sun's glow is a warm white fading out: a flat yellow halo over the blue sky read as a muddy grey-teal disc
  // (review 2026-12-09). The sun sits high (its glow ends at y 216) and the clouds, solid white, drift in one row
  // under it (y 205 to 289): they pass below the sun and never over it (see-through clouds drifting over the sun
  // looked ghosted, review 2026-12-10; clouds fading in beside it looked the same in a still).
  // No sun where the style hangs something across the sky (the parade's bunting, Christmas lights) or makes it
  // night (opts.noSun), and no clouds at night: faint night clouds read as leftover bars (review 2026-12-08).
  const sx = W * 0.84, sy = 112, sr = unit * 0.06, glowR = sr * 1.6;
  const sun = !w.night && !opts.noSun;
  if (sun) {
    const gl = ctx.createRadialGradient(sx, sy, sr * 0.9, sx, sy, glowR * (1 + 0.03 * Math.sin(t * 2 * Math.PI * 0.4)));
    gl.addColorStop(0, 'rgba(255,248,214,0.75)'); gl.addColorStop(0.45, 'rgba(255,248,214,0.32)'); gl.addColorStop(1, 'rgba(255,248,214,0)');
    ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(sx, sy, glowR * 1.03, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#FFD43B';
    ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();
    probeBox(ctx, 'sun', sx - glowR, sy - glowR, sx + glowR, sy + glowR, { role: 'sky' });
  }
  if (!w.night && !opts.noClouds) {
    // clouds drifting left (and a little parallax with the walk); a cloud reaches r above its middle and 0.85 r below
    ctx.fillStyle = '#FFFFFF';
    for (let k = 0; k < 4; k++) {
      const r = unit * (0.033 + 0.003 * k), y = 250;
      const span = W * 1.4, speed = 14 + k * 5;
      const x = W * 1.15 - ((k * 0.29 * span + t * speed + scroll * 0.06 * (k + 1)) % span);
      cloud(ctx, x, y, r);
      probeBox(ctx, 'cloud', x - r * 1.6, y - r, x + r * 1.7, y + r * 0.85, { role: 'sky' });
    }
  }

  // something behind the hills (a gag's moon rising)
  if (opts.sky) opts.sky(ctx);
  // far and near hills
  ctx.fillStyle = w.far; hills(ctx, HORIZON, unit * 0.11, 2.2, 0.7, seed, scroll * 0.15); ctx.fill();
  // short (its lamp stays under the cards) and far left (clear of the bursts left of the pair)
  // (only in a gag's world: after the gag the pictures come left of the pair, where it stands)
  if (w.decor === 'kovalam' && opts.landmark) asRole('decor', null, () => lighthouse(ctx, 104 - scroll * 0.05, HORIZON + 10, 200));
  ctx.fillStyle = w.near; hills(ctx, HORIZON + unit * 0.05, unit * 0.07, 3.1, 0.2, seed * 2, scroll * 0.3); ctx.fill();

  if (opts.river) {
    // a wide river to the bottom of the frame (the boat song: the letters ride a snake boat on it)
    const wg = ctx.createLinearGradient(0, GROUND_TOP, 0, H);
    wg.addColorStop(0, lighten(w.water || '#1689C4', 0.3)); wg.addColorStop(1, w.water || '#1689C4');
    ctx.fillStyle = wg; ctx.fillRect(0, GROUND_TOP, W, H - GROUND_TOP);
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'; ctx.lineWidth = 5; ctx.lineCap = 'round';
    for (let row = 0; row < 9; row++) {
      const y = GROUND_TOP + 30 + row * 100;
      ctx.beginPath();
      for (let x = -20; x < W + 20; x += 8) {
        const yy = y + Math.sin(((x + scroll * (0.5 + row * 0.12)) / W) * 7 + t * 2 * Math.PI * 0.3 + row) * 7;
        x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    return;
  }
  if (w.water) {
    const wt = GROUND_TOP, wb = WATER_BOTTOM;
    const wg = ctx.createLinearGradient(0, wt, 0, wb);
    wg.addColorStop(0, lighten(w.water, 0.25)); wg.addColorStop(1, w.water);
    ctx.fillStyle = wg; ctx.fillRect(0, wt, W, wb - wt + 4);
    ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = Math.max(1.5, unit * 0.006); ctx.lineCap = 'round';
    for (let row = 0; row < 4; row++) {
      const y = wt + (wb - wt) * (0.2 + row * 0.2);
      ctx.beginPath();
      for (let x = -20; x < W + 20; x += 6) {
        const yy = y + Math.sin(((x + scroll * 0.6) / W) * 6 + t * 2 * Math.PI * (row % 2 ? -0.25 : 0.33) + row) * unit * 0.008;
        x === -20 ? ctx.moveTo(x, yy) : ctx.lineTo(x, yy);
      }
      ctx.stroke();
    }
    ctx.fillStyle = w.ground; hills(ctx, wb, unit * 0.02, 4.0, 1.3, seed * 3, scroll, H); ctx.fill();
  } else {
    ctx.fillStyle = w.ground; hills(ctx, GROUND_TOP, unit * 0.025, 2.5, 1.1, seed * 3, scroll, H); ctx.fill();
  }
  // ground texture: small flowers on grass, pebbles and shells-dots on sand, moving with the ground
  const sand = w.decor === 'kovalam';
  for (let k = 0; k < 40; k++) {
    const span = W + 200;
    const x = ((rnd(k) * span - scroll) % span + span) % span - 100;
    const y = (w.water ? WATER_BOTTOM + 40 : GROUND_TOP + 60) + rnd(k + 50) * (H - 300 - (w.water ? WATER_BOTTOM : GROUND_TOP));
    // none where the store badges come (from the recap on): a flower peeking out at a badge's edge read as a speck on
    // it (review 2026-12-12)
    if (x > 170 && x < 910 && y > 1455 && y < 1615) continue;
    if (sand) { ctx.fillStyle = 'rgba(160,110,40,0.18)'; ctx.beginPath(); ctx.ellipse(x, y, 7, 4, 0, 0, Math.PI * 2); ctx.fill(); }
    else {
      ctx.fillStyle = ['#FFF3A8', '#FFFFFF', '#FFB3C7'][k % 3];
      for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 5, y + Math.sin(a) * 5, 4, 0, Math.PI * 2); ctx.fill(); }
      ctx.fillStyle = '#FFC23C'; ctx.beginPath(); ctx.arc(x, y, 3.5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

// Kovalam's red and white lighthouse on the far hill
export function lighthouse(ctx, x, base, h) {
  const wb = 70, wt = 44;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x - wb / 2, base); ctx.lineTo(x - wt / 2, base - h); ctx.lineTo(x + wt / 2, base - h); ctx.lineTo(x + wb / 2, base); ctx.closePath();
  ctx.clip();
  for (let k = 0; k < 6; k++) { ctx.fillStyle = k % 2 ? '#FFFFFF' : '#E8473D'; ctx.fillRect(x - wb, base - h + k * h / 6, wb * 2, h / 6 + 1); }
  ctx.restore();
  ctx.fillStyle = '#2B2350'; ctx.fillRect(x - wt / 2 - 8, base - h - 8, wt + 16, 12);
  ctx.fillStyle = '#FFE680'; ctx.fillRect(x - wt / 2 + 4, base - h - 46, wt - 8, 38);
  ctx.fillStyle = '#E8473D';
  ctx.beginPath(); ctx.moveTo(x - wt / 2 - 4, base - h - 46); ctx.lineTo(x, base - h - 76); ctx.lineTo(x + wt / 2 + 4, base - h - 46); ctx.closePath(); ctx.fill();
  probeBox(ctx, 'lighthouse', x - wb / 2, base - h - 76, x + wb / 2, base);
}

// Scenery that sits in the walk's world and scrolls with the ground: boats (small emoji) and palms or trees drawn as
// shapes (sharp at any size). The intro and outro worlds have none: the gag's own things are the scenery there.
// Where each piece stands is planned by main.js (planDecor) so that no piece is ever behind or over a word's picture
// or a card: DECOR lists the pieces a world may have and their boxes; paintDecor draws the planned ones.
export const DECOR_SPAN = W * 2.2;
export const decorX = (x0, scroll, par = 1) => (((x0 - scroll * par) % DECOR_SPAN) + DECOR_SPAN) % DECOR_SPAN - 300;
export const DECOR = {
  backwaters: [{ kind: 'palm', y: WATER_BOTTOM + 10, h: 330, lean: 60, par: 1, prefer: [40, 1250, 1900] }],
  kovalam: [{ kind: 'palm', y: WATER_BOTTOM + 20, h: 320, lean: -50, par: 1, prefer: [180, 1100, 1800] }],
  munnar: [{ kind: 'tree', y: GROUND_TOP + 20, h: 230, w: 230, par: 0.55, prefer: [100, 1300] }],
  spice: [{ kind: 'tree', y: GROUND_TOP + 20, h: 230, w: 230, par: 0.55, prefer: [100, 1300] }],
  night: [{ kind: 'palm', y: GROUND_TOP + 30, h: 260, lean: 50, par: 0.55, dark: true, prefer: [100, 1300] }],
  pooram: [{ kind: 'palm', y: GROUND_TOP + 30, h: 260, lean: 50, par: 0.55, prefer: [100, 1300] }],
  onam: [{ kind: 'palm', y: GROUND_TOP + 30, h: 260, lean: 50, par: 0.55, prefer: [100, 1300] }],
  vallamkali: [{ kind: 'palm', y: GROUND_TOP + 30, h: 260, lean: 50, par: 0.55, prefer: [100, 1300] }],
};
// the box a piece covers when its foot is at screen x
export function decorBox(d, x) {
  if (d.kind === 'palm') {
    const len = d.h * 0.46, cx = x + d.lean, cy = d.y - d.h, w0 = d.h * 0.085;
    return [Math.min(x - w0, cx - len * 0.95), cy - len * 0.5, Math.max(x + w0, cx + len * 0.95), d.y];
  }
  const ch = d.w * 0.7, ccy = d.y - d.h + ch / 2;
  return [x - d.w / 2, ccy - ch * 0.56, x + d.w / 2, d.y];
}
export function paintDecor(ctx, world, t, scroll, img, opts = {}) {
  if (opts.none || !opts.items) return;
  asRole('decor', null, () => {
    for (const d of opts.items) {
      const x = decorX(d.x0, scroll, d.par);
      if (x < -400 || x > W + 400) continue;
      if (d.kind === 'palm') palmTree(ctx, x, d.y, d.h, t, d.dark ? { lean: d.lean, seed: d.x0, color: '#2E7D6A', colorBack: '#1F5A4C', coconuts: false } : { lean: d.lean, seed: d.x0 });
      else leafyTree(ctx, x, d.y, d.h, d.w, t, { flowers: false });
    }
  });
}

export const shadowAt = (ctx, x, y, rx, a = 0.16) => { ctx.fillStyle = rgba('#2B2350', a); ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.18, 0, 0, Math.PI * 2); ctx.fill(); };
