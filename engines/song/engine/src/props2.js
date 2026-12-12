// Props for the gag library. Small things are the app's Fluent emoji, never drawn bigger than their own 256 px
// (draw.js caps it). Anything bigger (palms, a leafy tree, an umbrella over two letters) is drawn here with canvas 2D
// in the same soft 3D style, so it stays sharp at any size.
import { K, clamp, lerp, rrect, ellipse, drawImg, rgba, darken, lighten, mix, rnd, probeBox, probeMark } from './draw.js';

// A toy train going left: the locomotive in front, one railway car behind it. x is the locomotive's centre, y the rails.
// Returns the car's centre and size (a letter can ride in it), the chimney, and the train's box.
export function toyTrain(ctx, img, x, y, t = 0, opts = {}) {
  const L = 240, Cs = 220, gap = 200;
  const bob = Math.sin(t * 18) * 3 * (opts.moving ? 1 : 0);
  const a = opts.alpha ?? 1;
  const cx = x + gap;
  if (opts.behind) opts.behind(cx, y - 0.38 * Cs + bob);
  drawImg(ctx, img.railway_car, cx, y - 0.38 * Cs + bob, Cs, 0, a);
  drawImg(ctx, img.locomotive, x, y - 0.39 * L + bob, L, 0, a);
  return { car: { x: cx, cy: y - 0.38 * Cs + bob, size: Cs }, chimney: { x: x - 0.25 * L, y: y - 0.86 * L + bob }, x0: x - L / 2, x1: cx + Cs / 2 };
}

// rails across the frame at y, sleepers moving with `scroll`
export function rails(ctx, y, scroll = 0) {
  ctx.save();
  ctx.fillStyle = '#9A7650';
  for (let k = -2; k < 24; k++) { const xx = ((k * 60 - scroll) % 1320 + 1320) % 1320 - 120; ctx.fillRect(xx, y + 2, 34, 12); }
  ctx.strokeStyle = '#7A5A3A'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-40, y + 6); ctx.lineTo(1120, y + 6); ctx.stroke();
  ctx.restore();
}

// A temple bell under a small wooden arch (a thoranam) centred on x, the beam at y; the bell swings by `swing` radians.
// The rope hangs from the bell to opts.rope (a letter's hands). Returns where the bell is.
export function templeBell(ctx, img, x, y, swing = 0, opts = {}) {
  const half = opts.half ?? 150, postH = opts.postH ?? 300;
  ctx.save();
  // posts and beam, with the soft shading of the letters
  const wood = ctx.createLinearGradient(x - half, 0, x + half, 0);
  wood.addColorStop(0, '#8A5A2B'); wood.addColorStop(0.5, '#A8743E'); wood.addColorStop(1, '#7A4A22');
  ctx.fillStyle = wood;
  rrect(ctx, x - half - 14, y - 6, 28, postH, 10); ctx.fill();
  rrect(ctx, x + half - 14, y - 6, 28, postH, 10); ctx.fill();
  ctx.fillStyle = '#C0392B'; rrect(ctx, x - half - 40, y - 34, 2 * half + 80, 38, 14); ctx.fill();
  ctx.fillStyle = '#E8A33D'; rrect(ctx, x - half - 40, y - 34, 2 * half + 80, 10, 5); ctx.fill();
  // the beam and the two posts (the space under the beam is open: a burst may sit beside a post)
  probeBox(ctx, 'bell-arch', x - half - 40, y - 34, x + half + 40, y + 4, { group: opts.group });
  probeBox(ctx, 'bell-arch', x - half - 14, y - 6, x - half + 14, y + postH - 6, { group: opts.group });
  probeBox(ctx, 'bell-arch', x + half - 14, y - 6, x + half + 14, y + postH - 6, { group: opts.group });
  ctx.translate(x, y + 4); ctx.rotate(swing);
  ctx.strokeStyle = '#5A3A1A'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 40); ctx.stroke();
  drawImg(ctx, img.bell, 0, 40 + 95, 190);
  ctx.restore();
  const bx = x + Math.sin(swing) * 210, by = y + 4 + Math.cos(swing) * 210;
  if (opts.rope) {
    ctx.strokeStyle = '#B8860B'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + opts.rope.x) / 2 - 20, (by + opts.rope.y) / 2 + 30, opts.rope.x, opts.rope.y); ctx.stroke();
  }
  return { x, y: y + 4 + 135, bottom: { x: bx, y: by } };
}

// Ring waves around a point (a bell's hum)
export function waves(ctx, x, y, t, a = 1, color = '#FFC23C') {
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) {
    const u = ((t * 1.4 + k / 3) % 1);
    ctx.strokeStyle = rgba(color, a * (1 - u)); ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x, y, 60 + u * 150, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 60 + u * 150, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  }
}

// A wooden sign on a post with a word on it: (x, y) is the board's bottom centre; the post goes down postH
export function signBoard(ctx, x, y, w, h, drawText, postH = 420) {
  ctx.save();
  ctx.fillStyle = '#8A5A2B'; ctx.fillRect(x - 12, y, 24, postH);
  ctx.fillStyle = 'rgba(43,35,80,0.18)'; rrect(ctx, x - w / 2 + 8, y - h + 10, w, h, 22); ctx.fill();
  ctx.fillStyle = '#C8925A'; rrect(ctx, x - w / 2, y - h, w, h, 22); ctx.fill();
  ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 8; ctx.stroke();
  ctx.fillStyle = '#FFF7E8'; rrect(ctx, x - w / 2 + 18, y - h + 18, w - 36, h - 36, 14); ctx.fill();
  probeBox(ctx, 'sign', x - w / 2, y - h, x + w / 2, y + postH);
  drawText(x, y - h / 2);
  ctx.restore();
}

// Rain falling over an area; a = strength 0..1
export function rain(ctx, t, a = 1, area = { x0: 0, x1: 1080, y0: 560, y1: 1500 }) {
  if (a <= 0) return;
  ctx.save(); ctx.strokeStyle = `rgba(90,150,230,${0.55 * a})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let k = 0; k < 70; k++) {
    const x = area.x0 + rnd(k + 11) * (area.x1 - area.x0) - (t * 60) % 40;
    const span = area.y1 - area.y0, y = area.y0 + ((rnd(k + 41) * span + t * 900) % span);
    if (area.skip && area.skip(x, y)) continue;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 34); ctx.stroke();
  }
  ctx.restore();
}

// ---------- vector scenery (sharp at any size)

// A coconut palm standing at (x, y) (the foot of its trunk), h tall; lean moves the crown sideways (px);
// t sways the fronds. Returns the crown's centre (where coconuts hang and fall from) and its box.
export function palmTree(ctx, x, y, h, t = 0, opts = {}) {
  const lean = opts.lean ?? h * 0.18, sway = Math.sin(t * 1.1 + (opts.seed || 0)) * 0.03;
  const cx = x + lean, cy = y - h;
  const w0 = h * 0.085, w1 = h * 0.05;
  ctx.save();
  // the trunk: a tapered curve
  const mx = x + lean * 0.15, my = y - h * 0.55;
  const side = (u) => { const px = (1 - u) * (1 - u) * x + 2 * (1 - u) * u * mx + u * u * cx, py = (1 - u) * (1 - u) * y + 2 * (1 - u) * u * my + u * u * cy; return [px, py]; };
  const n = 16, L = [], R = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, [px, py] = side(u), [qx, qy] = side(Math.min(1, u + 0.01));
    const dx = qx - px, dy = qy - py, d = Math.hypot(dx, dy) || 1, wv = lerp(w0, w1, u) / 2;
    L.push([px - dy / d * wv, py + dx / d * wv]); R.push([px + dy / d * wv, py - dx / d * wv]);
  }
  const tg = ctx.createLinearGradient(x - w0, 0, x + w0, 0);
  tg.addColorStop(0, '#C08A55'); tg.addColorStop(0.45, '#A8743E'); tg.addColorStop(1, '#7A4F27');
  ctx.fillStyle = tg; ctx.beginPath(); ctx.moveTo(...L[0]);
  for (const p of L) ctx.lineTo(...p);
  for (const p of R.slice().reverse()) ctx.lineTo(...p);
  ctx.closePath(); ctx.fill();
  // rings on the trunk
  ctx.strokeStyle = 'rgba(90,55,25,0.45)'; ctx.lineWidth = Math.max(2, h * 0.006); ctx.lineCap = 'round';
  for (let i = 1; i < n; i += 1) { ctx.beginPath(); ctx.moveTo(...L[i]); ctx.quadraticCurveTo((L[i][0] + R[i][0]) / 2, (L[i][1] + R[i][1]) / 2 + h * 0.012, ...R[i]); ctx.stroke(); }
  // fronds: back ones darker, then the front ones
  const fronds = opts.fronds || [-2.75, -2.25, -1.75, -1.3, -0.85, -0.4, 0.05, 2.4, 0.5];
  const len = h * (opts.frondLen ?? 0.46);
  const drawFrond = (ang, col, k) => {
    const a = ang + sway * (k % 2 ? 1 : -1);
    const tx = cx + Math.cos(a) * len, ty = cy + Math.sin(a) * len * 0.75 + len * 0.28;
    const px = cx + Math.cos(a) * len * 0.5, py = cy + Math.sin(a) * len * 0.5 - len * 0.22;
    const pt = (u) => [(1 - u) * (1 - u) * cx + 2 * (1 - u) * u * px + u * u * tx, (1 - u) * (1 - u) * cy + 2 * (1 - u) * u * py + u * u * ty];
    ctx.strokeStyle = col; ctx.lineCap = 'round';
    for (let i = 2; i <= 22; i++) {
      const u = i / 22, [sx, sy] = pt(u), [qx, qy] = pt(Math.min(1, u + 0.02));
      const dx = qx - sx, dy = qy - sy, d = Math.hypot(dx, dy) || 1;
      const ll = len * 0.28 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.1)), 0.8);
      ctx.lineWidth = Math.max(3, h * 0.022 * (1 - u * 0.5));
      for (const sgn of [-1, 1]) {
        const nx = -dy / d * sgn, ny = dx / d * sgn;
        ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx + (nx * 0.8 + dx / d * 0.55) * ll, sy + (ny * 0.8 + dy / d * 0.55) * ll + ll * 0.25); ctx.stroke();
      }
    }
    ctx.strokeStyle = darken(col, 0.25); ctx.lineWidth = Math.max(3, h * 0.012);
    ctx.beginPath(); ctx.moveTo(cx, cy); ctx.quadraticCurveTo(px, py, tx, ty); ctx.stroke();
  };
  const back = opts.colorBack || '#2E9E57', front = opts.color || '#43C46E';
  fronds.forEach((a, k) => { if (k % 2) drawFrond(a, back, k); });
  // coconuts in the crown
  if (opts.coconuts !== false) {
    for (const [dx, dy] of [[-0.05, 0.035], [0.035, 0.045], [-0.005, 0.07]]) {
      const r = h * 0.032;
      const g = ctx.createRadialGradient(cx + dx * h - r * 0.3, cy + dy * h - r * 0.3, r * 0.1, cx + dx * h, cy + dy * h, r);
      g.addColorStop(0, '#9C6B3A'); g.addColorStop(1, '#5E3B1C');
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx + dx * h, cy + dy * h, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  fronds.forEach((a, k) => { if (!(k % 2)) drawFrond(a, front, k); });
  ctx.restore();
  const box = [Math.min(x - w0, cx - len * 0.95), cy - len * 0.5, Math.max(x + w0, cx + len * 0.95), y];
  // for the checks: the crown, and the trunk in four pieces along its curve (one box round a leaning palm is mostly
  // empty sky, and text beside the trunk is not over the palm)
  probeBox(ctx, opts.name || 'palm', cx - len * 0.95, cy - len * 0.5, cx + len * 0.95, cy + len * 0.62, { group: opts.group });
  for (let k = 0; k < 4; k++) {
    const a = side(k / 4), b = side((k + 1) / 4);
    probeBox(ctx, opts.name || 'palm', Math.min(a[0], b[0]) - w0 / 2, Math.min(a[1], b[1]), Math.max(a[0], b[0]) + w0 / 2, Math.max(a[1], b[1]), { group: opts.group });
  }
  return { crown: { x: cx, y: cy }, box };
}

// A big leafy tree (the bee's tree): trunk foot at (x, y), h tall to the top of its canopy; the canopy is w across and
// opts.ch tall (default w * 0.7)
export function leafyTree(ctx, x, y, h, w, t = 0, opts = {}) {
  const ch = opts.ch ?? w * 0.7;
  const sway = Math.sin(t * 0.9) * w * 0.006;
  const ccx = x + sway, ccy = y - h + ch / 2;
  ctx.save();
  // trunk with two branches into the canopy
  const tw = Math.max(18, w * 0.07);
  const tg = ctx.createLinearGradient(x - tw, 0, x + tw, 0);
  tg.addColorStop(0, '#A9763F'); tg.addColorStop(0.5, '#8A5A2B'); tg.addColorStop(1, '#6B4220');
  ctx.fillStyle = tg;
  ctx.beginPath();
  ctx.moveTo(x - tw, y); ctx.quadraticCurveTo(x - tw * 0.55, (y + ccy) / 2, x - tw * 0.45, ccy);
  ctx.lineTo(x + tw * 0.45, ccy); ctx.quadraticCurveTo(x + tw * 0.55, (y + ccy) / 2, x + tw, y); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8A5A2B'; ctx.lineCap = 'round'; ctx.lineWidth = tw * 0.5;
  ctx.beginPath(); ctx.moveTo(x, ccy + ch * 0.3); ctx.quadraticCurveTo(x - w * 0.1, ccy + ch * 0.2, x - w * 0.22, ccy + ch * 0.05); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, ccy + ch * 0.22); ctx.quadraticCurveTo(x + w * 0.12, ccy + ch * 0.15, x + w * 0.24, ccy); ctx.stroke();
  // canopy: soft balls of leaves in two layers, in canopy units (u across w, v down ch, radius in ch)
  const back = [[-0.3, 0.1, 0.36], [0.3, 0.1, 0.36], [0, -0.12, 0.42], [-0.14, 0.2, 0.34], [0.15, 0.2, 0.34]];
  const front = [[-0.3, 0.04, 0.3], [0.3, 0.04, 0.3], [-0.08, -0.15, 0.34], [0.12, -0.08, 0.33], [-0.12, 0.14, 0.32], [0.14, 0.15, 0.31], [0.38, 0.18, 0.22], [-0.38, 0.18, 0.22]];
  const ball = (u, v, r, light) => {
    const bx = ccx + u * w, by = ccy + v * ch, R = r * ch;
    const g = ctx.createRadialGradient(bx - R * 0.35, by - R * 0.45, R * 0.08, bx, by, R);
    if (light) { g.addColorStop(0, '#8BE592'); g.addColorStop(0.5, '#44BD62'); g.addColorStop(1, '#2C9149'); }
    else { g.addColorStop(0, '#3FA85A'); g.addColorStop(1, '#1D6E37'); }
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(bx, by, R, 0, Math.PI * 2); ctx.fill();
  };
  for (const [u, v, r] of back) ball(u, v, r, false);
  for (const [u, v, r] of front) ball(u, v, r, true);
  // a few flowers on it (the bee's reason to be there)
  if (opts.flowers !== false) for (let k = 0; k < 7; k++) {
    const fx = ccx + (rnd(k + 3) - 0.5) * w * 0.75, fy = ccy + (rnd(k + 17) - 0.5) * ch * 0.6, fr = ch * 0.03;
    ctx.fillStyle = '#FFFFFF';
    for (let p = 0; p < 5; p++) { const a = p / 5 * Math.PI * 2; ctx.beginPath(); ctx.arc(fx + Math.cos(a) * fr * 1.1, fy + Math.sin(a) * fr * 1.1, fr, 0, Math.PI * 2); ctx.fill(); }
    ctx.fillStyle = '#FFC23C'; ctx.beginPath(); ctx.arc(fx, fy, fr * 0.8, 0, Math.PI * 2); ctx.fill();
  }
  ctx.restore();
  const box = [ccx - w * 0.5, ccy - ch * 0.56, ccx + w * 0.5, y];
  probeBox(ctx, opts.name || 'tree', ccx - w * 0.5, ccy - ch * 0.56, ccx + w * 0.5, ccy + ch * 0.55, { group: opts.group });   // the canopy
  probeBox(ctx, opts.name || 'tree', x - Math.max(18, w * 0.07), ccy + ch * 0.4, x + Math.max(18, w * 0.07), y, { group: opts.group });   // the trunk
  return { canopy: { x: ccx, y: ccy, w, h: ch }, box };
}

// A soft rain cloud (one fluffy shape, grey-blue, lighter on top) centred on (x, y), w across
// white: 0 a grey rain cloud, 1 a white cloud (the rain gag's clouds turn white when the rain stops: a grey cloud made
// see-through to look lighter read as half faded next to the white ones, review 2026-12-12). Always solid.
export function rainCloud(ctx, x, y, w, a = 1, white = 0) {
  if (a <= 0) return;
  const h = w * 0.42;
  ctx.save(); ctx.globalAlpha *= a;
  const balls = [[-0.32, 0.12, 0.2], [-0.12, -0.08, 0.27], [0.12, -0.14, 0.3], [0.33, 0.06, 0.22], [0, 0.14, 0.24]];
  const path = () => { ctx.beginPath(); for (const [u, v, r] of balls) { ctx.moveTo(x + u * w + r * w, y + v * h * 2); ctx.arc(x + u * w, y + v * h * 2, r * w, 0, Math.PI * 2); } };
  ctx.fillStyle = 'rgba(43,35,80,0.12)'; ctx.save(); ctx.translate(6, 10); path(); ctx.fill(); ctx.restore();
  const g = ctx.createLinearGradient(0, y - h, 0, y + h * 0.7);
  const wv = clamp(white);
  g.addColorStop(0, mix('#C9D3E8', '#FFFFFF', wv)); g.addColorStop(0.55, mix('#97A6C6', '#F4F7FB', wv)); g.addColorStop(1, mix('#7484A8', '#DDE4EF', wv));
  ctx.fillStyle = g; path(); ctx.fill();
  ctx.restore();
  probeBox(ctx, 'rain-cloud', x - w * 0.53, y - h * 0.9, x + w * 0.56, y + h * 0.72);
}

// An open umbrella over (x, y) = the middle of its rim, w across; stripes in two colours
// opts.grip: how far below the rim the shaft ends (where the hands hold it; default w * 0.42); opts.hook false: no
// hooked handle (a hook hanging between two letters circled one's eye like a monocle, review 2026-12-12)
export function umbrella(ctx, x, y, w, s = 1, opts = {}) {
  if (s <= 0.01) return;
  const c1 = opts.c1 || K.hibiscus, c2 = opts.c2 || '#FFFFFF', ribs = 6;
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  const R = w / 2, H = w * 0.36, grip = opts.grip ?? w * 0.42;
  // shaft and handle
  ctx.strokeStyle = '#5D5683'; ctx.lineWidth = w * 0.018; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, -H); ctx.lineTo(0, grip);
  if (opts.hook !== false) ctx.arc(-w * 0.05, grip, w * 0.05, 0, Math.PI);
  ctx.stroke();
  // canopy: a dome with a scalloped rim, panels in two colours
  for (let i = 0; i < ribs; i++) {
    const a0 = -R + (2 * R) * i / ribs, a1 = -R + (2 * R) * (i + 1) / ribs;
    ctx.beginPath(); ctx.moveTo(0, -H);
    ctx.quadraticCurveTo(a0 * 0.92, -H * 0.85, a0, 0);
    ctx.quadraticCurveTo((a0 + a1) / 2, -w * 0.05, a1, 0);
    ctx.quadraticCurveTo(a1 * 0.92, -H * 0.85, 0, -H);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, -H, 0, 0);
    const col = i % 2 ? c2 : c1;
    g.addColorStop(0, lighten(col === '#FFFFFF' ? '#F2F2F2' : col, 0.25)); g.addColorStop(1, col === '#FFFFFF' ? '#E6E6EE' : darken(col, 0.1));
    ctx.fillStyle = g; ctx.fill();
  }
  ctx.strokeStyle = rgba(K.ink, 0.25); ctx.lineWidth = w * 0.006;
  for (let i = 1; i < ribs; i++) { const a = -R + (2 * R) * i / ribs; ctx.beginPath(); ctx.moveTo(0, -H); ctx.quadraticCurveTo(a * 0.92, -H * 0.85, a, 0); ctx.stroke(); }
  ctx.fillStyle = '#5D5683'; ctx.beginPath(); ctx.arc(0, -H - w * 0.012, w * 0.018, 0, Math.PI * 2); ctx.fill();
  probeBox(ctx, 'umbrella', -R, -H - w * 0.03, R, opts.hook === false ? 0 : w * 0.47, { group: opts.group });   // the canopy (the shaft is in the hands)
  ctx.restore();
}

// A bee flying a looping path around (cx, cy); returns its position
export function bee(ctx, img, t, cx, cy, rx = 160, ry = 70, a = 1, size = 150) {
  const x = cx + Math.cos(t * 2.4) * rx, y = cy + Math.sin(t * 4.8) * ry;
  drawImg(ctx, img.honeybee, x, y, size, Math.cos(t * 2.4) > 0 ? 0.2 : -0.2, a);
  return { x, y };
}

// A dotted trail of letters ("eee", "ooo") streaming from (x, y) to the right, or to the left when it would leave the
// safe area (x 60 to 918)
export function stretched(ctx, x, y, text, color, k, a = 1) {
  if (a <= 0 || k <= 0) return;
  const n = Math.max(1, Math.round(k * 6)), step = 52;
  const dir = x + 5 * step + 40 > 918 ? -1 : 1;
  const xe = x + dir * (n - 1) * step;
  probeMark('fx:' + text, a, { kind: 'puff', box: [Math.min(x, xe) - 32, y - (n - 1) * 10 - 56, Math.max(x, xe) + 32, y + 16].map(Math.round) });
  ctx.save(); ctx.globalAlpha *= a; ctx.font = '700 70px Andika'; ctx.textAlign = 'center';
  for (let i = 0; i < n; i++) {
    const xx = x + dir * i * step, yy = y - i * 10;
    ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(text, xx, yy);
    ctx.fillStyle = color; ctx.fillText(text, xx, yy);
  }
  ctx.restore();
}

// A whole brown coconut (the coconut gag): a round husk with fibres, three dark eyes and a highlight. Drawn as a shape:
// the app's coconut emoji is a halved coconut, grey-lilac inside with a pink rim, and in the gag it read as a ghosted
// blob (review 2026-12-11). (x, y) its centre, r its radius, rot its turn as it rolls.
export function coconutNut(ctx, x, y, r, rot = 0, a = 1) {
  if (a <= 0 || r <= 0) return;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.rotate(rot);
  const g = ctx.createRadialGradient(-r * 0.35, -r * 0.4, r * 0.1, 0, 0, r);
  g.addColorStop(0, '#A8713F'); g.addColorStop(0.6, '#7A4A22'); g.addColorStop(1, '#4E2C12');
  ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(0, 0, r, r * 0.94, 0, 0, Math.PI * 2); ctx.fill();
  ctx.lineWidth = Math.max(2, r * 0.06); ctx.strokeStyle = '#3B200C'; ctx.stroke();
  // fibres: short light strokes following the round
  ctx.strokeStyle = 'rgba(214,170,120,0.55)'; ctx.lineWidth = Math.max(1.5, r * 0.035); ctx.lineCap = 'round';
  for (let k = 0; k < 9; k++) {
    const a0 = k * 0.7 + 0.3, rr = r * (0.45 + 0.4 * ((k * 37) % 10) / 10);
    ctx.beginPath(); ctx.arc(0, 0, rr, a0, a0 + 0.5); ctx.stroke();
  }
  // the three eyes at the top
  ctx.fillStyle = '#2A1606';
  for (const [ex, ey] of [[-0.2, -0.55], [0.2, -0.55], [0, -0.36]]) { ctx.beginPath(); ctx.ellipse(ex * r, ey * r, r * 0.1, r * 0.08, 0, 0, Math.PI * 2); ctx.fill(); }
  // a soft highlight
  ctx.fillStyle = 'rgba(255,255,255,0.22)'; ctx.beginPath(); ctx.ellipse(-r * 0.38, -r * 0.42, r * 0.28, r * 0.16, -0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  probeBox(ctx, 'coconut', x - r, y - r, x + r, y + r, { alpha: a });
}
