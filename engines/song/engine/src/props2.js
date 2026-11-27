// Props for the gag library, drawn simply with canvas 2D and the app's Fluent emoji.
import { K, clamp, lerp, rrect, ellipse, drawImg, rgba, darken, lighten, rnd } from './draw.js';

// A toy train: the locomotive emoji in front, railway cars behind it. x is the locomotive's centre, y the rails.
// cars: how many cars; returns the centre of each car's top (where a letter can stand).
export function toyTrain(ctx, img, x, y, s = 1, t = 0, cars = 2, opts = {}) {
  const bob = Math.sin(t * 18) * 3 * (opts.moving ? 1 : 0);
  ctx.save();
  // rails
  ctx.strokeStyle = '#7A5A3A'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-40, y + 6); ctx.lineTo(1120, y + 6); ctx.stroke();
  ctx.fillStyle = '#9A7650';
  for (let k = -2; k < 30; k++) { const xx = ((k * 60 - (opts.scroll || 0)) % 1200 + 1200) % 1200 - 60; ctx.fillRect(xx, y + 2, 34, 12); }
  ctx.restore();
  const tops = [];
  for (let k = cars; k >= 1; k--) {
    const cx = x + k * 230 * s;
    if (opts.behind) opts.behind(k - 1, cx, y - 150 * s);
    drawImg(ctx, img.railway_car, cx, y - 95 * s + bob, 250 * s);
    tops.unshift({ x: cx, y: y - 150 * s + bob, cy: y - 95 * s + bob, size: 250 * s });
  }
  drawImg(ctx, img.locomotive, x, y - 110 * s + bob, 280 * s, 0);
  return { tops, chimney: { x: x - 70 * s, y: y - 240 * s + bob } };
}

// A temple bell hanging from a wooden arch, swinging by `swing` radians; rope hanging down to (x + rx, ropeY).
export function templeBell(ctx, img, x, y, swing = 0, opts = {}) {
  ctx.save();
  ctx.strokeStyle = '#7A4A22'; ctx.lineWidth = 22; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x - 150, y + 420); ctx.lineTo(x - 150, y - 30); ctx.lineTo(x + 150, y - 30); ctx.lineTo(x + 150, y + 420); ctx.stroke();
  ctx.fillStyle = '#C0392B'; rrect(ctx, x - 180, y - 60, 360, 34, 12); ctx.fill();
  ctx.translate(x, y - 20); ctx.rotate(swing);
  ctx.strokeStyle = '#5A3A1A'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 60); ctx.stroke();
  drawImg(ctx, img.bell, 0, 140, 210);
  ctx.restore();
  // the rope from the bell's clapper down to where a letter can pull it
  if (opts.rope) {
    const bx = x + Math.sin(swing) * 230, by = y + 230;
    ctx.strokeStyle = '#B8860B'; ctx.lineWidth = 7;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.quadraticCurveTo((bx + opts.rope.x) / 2 - 20, (by + opts.rope.y) / 2 + 30, opts.rope.x, opts.rope.y); ctx.stroke();
  }
}

// Ring waves around a point (a bell's hum)
export function waves(ctx, x, y, t, a = 1, color = '#FFC23C') {
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) {
    const u = ((t * 1.4 + k / 3) % 1);
    ctx.strokeStyle = rgba(color, a * (1 - u)); ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x, y, 60 + u * 170, -0.9, 0.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(x, y, 60 + u * 170, Math.PI - 0.9, Math.PI + 0.9); ctx.stroke();
  }
}

// A wooden sign on a post with a word on it; parts: [{text, color}] drawn with drawParts-like centring
export function signBoard(ctx, x, y, w, h, drawText) {
  ctx.save();
  ctx.fillStyle = '#8A5A2B'; ctx.fillRect(x - 12, y, 24, 420);
  ctx.fillStyle = 'rgba(43,35,80,0.18)'; rrect(ctx, x - w / 2 + 8, y - h + 10, w, h, 22); ctx.fill();
  ctx.fillStyle = '#C8925A'; rrect(ctx, x - w / 2, y - h, w, h, 22); ctx.fill();
  ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 8; ctx.stroke();
  ctx.fillStyle = '#FFF7E8'; rrect(ctx, x - w / 2 + 18, y - h + 18, w - 36, h - 36, 14); ctx.fill();
  drawText(x, y - h / 2);
  ctx.restore();
}

// Rain falling over the top part of the scene; a = strength 0..1
export function rain(ctx, t, a = 1, area = { x0: 0, x1: 1080, y0: 560, y1: 1500 }) {
  if (a <= 0) return;
  ctx.save(); ctx.strokeStyle = `rgba(90,150,230,${0.55 * a})`; ctx.lineWidth = 4; ctx.lineCap = 'round';
  for (let k = 0; k < 70; k++) {
    const x = area.x0 + rnd(k + 11) * (area.x1 - area.x0) - (t * 60) % 40;
    const span = area.y1 - area.y0, y = area.y0 + ((rnd(k + 41) * span + t * 900) % span);
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - 8, y + 34); ctx.stroke();
  }
  ctx.restore();
}

// A small Kerala house with a tiled roof that raindrops tap on
export function keralaHouse(ctx, x, y, s = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
  ctx.fillStyle = '#FFF0D6'; ctx.fillRect(-150, -170, 300, 170);
  ctx.fillStyle = '#7A4A22'; ctx.fillRect(-40, -110, 80, 110);
  ctx.fillStyle = '#5DADE2'; ctx.fillRect(-120, -130, 50, 50); ctx.fillRect(70, -130, 50, 50);
  ctx.fillStyle = '#B5482B';
  ctx.beginPath(); ctx.moveTo(-200, -160); ctx.lineTo(0, -300); ctx.lineTo(200, -160); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#8E3520'; ctx.lineWidth = 4;
  for (let k = 1; k < 5; k++) { ctx.beginPath(); ctx.moveTo(-200 + k * 40 * 0.5, -160 - k * 28); ctx.lineTo(200 - k * 40 * 0.5, -160 - k * 28); ctx.stroke(); }
  ctx.restore();
  return { roofY: y - 300 * s };
}

// A big leafy tree drawn as the app's deciduous-tree emoji with a gentle sway
export function bigTree(ctx, img, x, y, size, t) {
  drawImg(ctx, img.deciduous_tree, x, y - size / 2, size, Math.sin(t * 0.9) * 0.015);
}

// A bee flying a looping path around (cx, cy); returns its position
export function bee(ctx, img, t, cx, cy, rx = 160, ry = 70, a = 1) {
  const x = cx + Math.cos(t * 2.4) * rx, y = cy + Math.sin(t * 4.8) * ry;
  drawImg(ctx, img.honeybee, x, y, 110, Math.cos(t * 2.4) > 0 ? 0.2 : -0.2, a);
  return { x, y };
}

// A dotted trail of letters ("eee", "ooo") streaming from a mouth
export function stretched(ctx, x, y, text, color, k, a = 1) {
  if (a <= 0 || k <= 0) return;
  const n = Math.max(1, Math.round(k * 6));
  ctx.save(); ctx.globalAlpha *= a; ctx.font = '700 70px Andika'; ctx.textAlign = 'center';
  for (let i = 0; i < n; i++) {
    const xx = x + i * 52, yy = y - i * 10;
    ctx.lineWidth = 12; ctx.lineJoin = 'round'; ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(text, xx, yy);
    ctx.fillStyle = color; ctx.fillText(text, xx, yy);
  }
  ctx.restore();
}
