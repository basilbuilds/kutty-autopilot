// The app's world scenery (app/lib/ui/widgets/scene.dart ScenePainter), ported to canvas, with a scroll
// offset so the ground can move under characters walking on the spot. Palettes from theme.dart WorldTheme.
import { lighten, rgba, rrect, drawImg, rnd, asRole, probeMark } from './draw.js';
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
  // sun with a soft glow
  if (!w.night) {
  const sx = W * 0.8, sy = HORIZON * 0.3, sr = unit * 0.075;
  ctx.fillStyle = 'rgba(255,224,102,0.25)';
  ctx.beginPath(); ctx.arc(sx, sy, sr * (1.9 + 0.08 * Math.sin(t * 2 * Math.PI * 0.4)), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFD43B';
  ctx.beginPath(); ctx.arc(sx, sy, sr, 0, Math.PI * 2); ctx.fill();

  }
  // clouds drifting (and a little parallax with the walk)
  ctx.fillStyle = w.night ? 'rgba(255,255,255,0.12)' : 'rgba(255,255,255,0.9)';
  for (let k = 0; k < 4; k++) {
    const speed = 14 + k * 5;
    const span = W * 1.4;
    const x = ((k * 0.29 * span + t * speed + scroll * 0.06 * (k + 1)) % span);
    cloud(ctx, W * 1.15 - x, HORIZON * (0.14 + 0.13 * k), unit * (0.05 + 0.012 * k));
  }

  // something behind the hills (a gag's moon rising)
  if (opts.sky) opts.sky(ctx);
  // far and near hills
  ctx.fillStyle = w.far; hills(ctx, HORIZON, unit * 0.11, 2.2, 0.7, seed, scroll * 0.15); ctx.fill();
  if (w.decor === 'kovalam') lighthouse(ctx, 300 - scroll * 0.05, HORIZON + 10, 330);
  ctx.fillStyle = w.near; hills(ctx, HORIZON + unit * 0.05, unit * 0.07, 3.1, 0.2, seed * 2, scroll * 0.3); ctx.fill();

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
}

// Scenery that sits in the walk's world and scrolls with the ground: boats (small emoji) and palms or trees drawn as
// shapes (sharp at any size). The intro and outro worlds have none: the gag's own things are the scenery there.
export function paintDecor(ctx, world, t, scroll, img, opts = {}) {
  if (opts.none) return;
  const span = W * 2.2;
  const at = (x0, par = 1) => (((x0 - scroll * par) % span) + span) % span - 300;
  asRole('decor', null, () => {
    if (world === 'backwaters') {
      drawImg(ctx, img.canoe, at(260), GROUND_TOP + 70 + Math.sin(t * 2) * 4, 150);
      drawImg(ctx, img.sailboat, at(1500), GROUND_TOP + 40 + Math.sin(t * 1.7) * 4, 120);
      for (const x0 of [40, 1250, 1900]) palmTree(ctx, at(x0), WATER_BOTTOM + 10, 330, t, { lean: 60, seed: x0 });
    } else if (world === 'kovalam') {
      drawImg(ctx, img.sailboat, 760 - scroll * 0.08, GROUND_TOP + 45 + Math.sin(t * 1.7) * 4, 110);
      for (const x0 of [180, 1100, 1800]) palmTree(ctx, at(x0), WATER_BOTTOM + 20, 320, t, { lean: -50, seed: x0 });
    } else if (world === 'munnar' || world === 'spice') {
      for (const x0 of [100, 1300]) leafyTree(ctx, at(x0, 0.55), GROUND_TOP + 20, 230, 230, t, { flowers: false });
    } else if (world === 'night') {
      for (const x0 of [100, 1300]) palmTree(ctx, at(x0, 0.55), GROUND_TOP + 30, 260, t, { lean: 50, seed: x0, color: '#2E7D6A', colorBack: '#1F5A4C', coconuts: false });
    } else {
      for (const x0 of [100, 1300]) palmTree(ctx, at(x0, 0.55), GROUND_TOP + 30, 260, t, { lean: 50, seed: x0 });
    }
  });
}

export const shadowAt = (ctx, x, y, rx, a = 0.16) => { ctx.fillStyle = rgba('#2B2350', a); ctx.beginPath(); ctx.ellipse(x, y, rx, rx * 0.18, 0, 0, Math.PI * 2); ctx.fill(); };
