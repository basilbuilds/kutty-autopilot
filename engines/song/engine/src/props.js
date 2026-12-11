// Cards, bursts, puffs, Unni's cradle and the end badge.
import { K, clamp, lerp, rrect, ellipse, drawImg, rgba, darken, lighten, pop, range, easeOut, SAFE, probeBox, probeMark, asRole } from './draw.js';

// Text in pieces of different colours, centred on x. parts: [{text, color}], returns the width.
export function measureParts(ctx, parts, font) {
  ctx.font = font;
  return parts.reduce((w, p) => w + ctx.measureText(p.text).width, 0);
}
export function drawParts(ctx, parts, x, y, font) {
  const w = measureParts(ctx, parts, font);
  let cx = x - w / 2;
  ctx.textBaseline = 'alphabetic';
  for (const p of parts) {
    ctx.fillStyle = p.color;
    if (p.scale && p.scale !== 1) {   // a part that bounces on its own (the "?" of the question)
      const pw = ctx.measureText(p.text).width, fs = parseFloat(ctx.font.match(/(\d+)px/)[1]);
      ctx.save(); ctx.translate(cx + pw / 2, y - fs * 0.35); ctx.rotate(p.rot || 0); ctx.scale(p.scale, p.scale);
      ctx.fillText(p.text, -pw / 2, fs * 0.35); ctx.restore();
    } else ctx.fillText(p.text, cx, y);
    if (p.mark) {   // a soft bar under the letters of the sound
      const mw = ctx.measureText(p.text).width;
      ctx.fillStyle = rgba(p.color, 0.22); rrect(ctx, cx - 4, y + 14, mw + 8, 16, 8); ctx.fill();
    }
    cx += ctx.measureText(p.text).width;
  }
  return w;
}

// The word with its sound's letters marked: "ship" with "sh" in the consonant colour.
export function wordParts(word, graph, color, inkColor = K.ink) {
  const i = word.indexOf(graph);
  if (i < 0) return [{ text: word, color: inkColor }];
  return [
    { text: word.slice(0, i), color: inkColor },
    { text: graph, color, mark: true },
    { text: word.slice(i + graph.length), color: inkColor },
  ].filter(p => p.text);
}

// The app's PlaceCard: a white card on a lip of its colour. (x, y) is the card's centre. A card never leaves the
// safe area: one wider than the room on either side of x (or opts.maxW) is drawn smaller.
export function card(ctx, x, y, scale, lines, lip, opts = {}) {
  if (scale <= 0.01) return;
  const padX = opts.padX ?? 56, padY = opts.padY ?? 30;
  let w = 0, h = 0;
  for (const l of lines) { const lw = l.parts ? measureParts(ctx, l.parts, l.font) : (ctx.font = l.font, ctx.measureText(l.text).width); w = Math.max(w, lw + (l.img ? l.size * 1.1 : 0)); h += l.lh; }
  w = Math.max(w + padX * 2, opts.minW ?? 0); h += padY * 2;
  const r = opts.r ?? 40, lipH = opts.lipH ?? 14;
  const maxW = opts.maxW ?? 2 * Math.min(x - SAFE.x0, SAFE.x1 - x), maxH = 2 * Math.min(y - SAFE.y0, SAFE.y1 - y) - lipH;
  const text = lines.map(l => l.parts ? l.parts.map(p => p.text).join('') : l.text).join(' / ');
  probeMark('card:' + text, Math.min(1, scale * 2 - 0.6) * (opts.alpha ?? 1));
  const fit = Math.min(1, maxW / w, maxH / h);
  scale = Math.min(scale, maxW / w, maxH / h);   // a pop or a pulse never takes it past the safe area either
  ctx.save();
  ctx.translate(x, y); ctx.scale(scale, scale);
  probeBox(ctx, 'card', -w / 2, -h / 2, w / 2, h / 2 + lipH, { role: 'cardbox', alpha: opts.alpha ?? 1, extra: { text, scale: +(scale / fit).toFixed(3) } });   // scale: 1 when settled
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.globalAlpha *= opts.alpha ?? 1;
  ctx.fillStyle = 'rgba(43,35,80,0.18)'; rrect(ctx, -w / 2 + 6, -h / 2 + lipH + 10, w, h, r); ctx.fill();
  ctx.fillStyle = lip; rrect(ctx, -w / 2, -h / 2 + lipH, w, h, r); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, -w / 2, -h / 2, w, h, r); ctx.fill();
  let cy = -h / 2 + padY;
  for (const l of lines) {
    const base = cy + l.lh * 0.78;
    if (l.img) {
      const tw = l.parts ? measureParts(ctx, l.parts, l.font) : 0;
      asRole('card', 'card', () => drawImg(ctx, l.img, -tw / 2 - l.size * 0.05, cy + l.lh / 2, l.size));
      ctx.save(); ctx.translate(l.size * 0.55, 0);
      drawParts(ctx, l.parts, 0, base, l.font); ctx.restore();
    } else if (l.parts) drawParts(ctx, l.parts, 0, base, l.font);
    else { ctx.font = l.font; ctx.fillStyle = l.color || K.inkSoft; ctx.textAlign = 'center'; ctx.fillText(l.text, 0, base); ctx.textAlign = 'left'; }
    cy += l.lh;
  }
  ctx.restore();
  return { w: w * scale, h: h * scale };
}

// A comic starburst with a word in it ("sh!"), kept inside the safe area. It is as big as its words need: a long word
// gets a smaller font (down to 66 px) and a wider burst, so it never spills out ("drip drop!" ran past both ends of a
// fixed-size burst, its "d" at x 55: review 2026-12-12). parts may also be a list of lines (each a list of parts):
// two short lines read bigger than one long one.
export function burst(ctx, x, y, s, parts, opts = {}) {
  if (s <= 0.01) return;
  const R = 120, spikes = 12;
  // no sound bar under the letters in a burst: tilted with the burst it ran through the bottom of the word and read as
  // a stray pink bar (review 2026-12-11)
  const lines = (Array.isArray(parts[0]) ? parts : [parts]).map(l => l.map(p => ({ ...p, mark: false })));
  const tw0 = Math.max(...lines.map(l => measureParts(ctx, l, '700 92px Andika')));
  const fs = Math.round(clamp(92 * 300 / Math.max(1, tw0), 66, 92)), tw = tw0 * fs / 92, lh = fs * 1.02, n = lines.length;
  // the words must fit inside the spikes' inner points (0.72 of the radii): one line at the height of its letters (0.93
  // of the inner width there); a block of lines inside an inner ellipse 1.35 times its half height
  let kx, ky = 1;
  if (n === 1) kx = Math.max(1.25, (tw / 2 + 12) / 0.93 / (R * 0.72));
  else {
    const ryIn = (n * lh / 2) * 1.35 + 8, f = Math.sqrt(1 - Math.pow((n * lh / 2) / ryIn, 2));
    ky = Math.max(1, ryIn / (R * 0.72)); kx = Math.max(1.25, (tw / 2 + 12) / f / (R * 0.72));
  }
  const hw = (R * kx + 8) * s, hh = (R * ky + 8) * s;
  x = clamp(x, SAFE.x0 + hw, SAFE.x1 - hw); y = clamp(y, SAFE.y0 + hh, SAFE.y1 - hh);
  probeMark('burst:' + lines.map(l => l.map(p => p.text).join('')).join(' '), Math.min(1, s * 2 - 0.6), { box: [x - hw, y - hh, x + hw, y + hh].map(Math.round) });
  ctx.save(); ctx.translate(x, y); ctx.scale(s, s); ctx.rotate(opts.rot ?? (kx > 1.4 ? -0.06 : -0.12));
  ctx.beginPath();
  for (let i = 0; i <= spikes * 2; i++) {
    const a = i / (spikes * 2) * Math.PI * 2, rr = i % 2 ? R * 0.72 : R;
    i ? ctx.lineTo(Math.cos(a) * rr * kx, Math.sin(a) * rr * ky) : ctx.moveTo(Math.cos(a) * rr * kx, Math.sin(a) * rr * ky);
  }
  ctx.closePath();
  ctx.fillStyle = '#FFFFFF'; ctx.fill();
  ctx.lineWidth = 9; ctx.strokeStyle = opts.edge || K.hibiscus; ctx.lineJoin = 'round'; ctx.stroke();
  // each line's baseline: the block centred on the burst (one line sits as it always did, baseline 30 at 92 px)
  lines.forEach((l, i) => drawParts(ctx, l, 0, Math.round((i - (n - 1) / 2) * lh + 30 * fs / 92), `700 ${fs}px Andika`));
  ctx.restore();
}

// Little "sss" puffs floating out of a mouth. Big enough to read (76 px) and solid for most of their rise: `a` (0..1,
// the puff's life) fades them only at its two ends and shrinks them a little, so a still never catches a pale,
// see-through word (review 2026-12-12: small half-faded "sss", "ch" and "nnng" floating by)
export function puff(ctx, x, y, text, color, a, s = 1) {
  if (a <= 0) return;
  const al = clamp(a * 3), sc = s * (0.78 + 0.22 * clamp(a));
  ctx.save(); ctx.font = '700 76px Andika';
  const pw = ctx.measureText(text).width * sc / 2 + 7 * sc;
  probeMark('fx:' + text, al, { box: [x - pw, y - 62 * sc, x + pw, y + 20 * sc].map(Math.round), kind: 'puff' });
  ctx.restore();
  ctx.save(); ctx.globalAlpha *= al; ctx.translate(x, y); ctx.scale(sc, sc);
  ctx.font = '700 76px Andika'; ctx.textAlign = 'center';
  ctx.lineWidth = 14; ctx.lineJoin = 'round'; ctx.strokeStyle = '#FFFFFF'; ctx.strokeText(text, 0, 0);
  ctx.fillStyle = color; ctx.fillText(text, 0, 0);
  ctx.restore();
}

// Unni, the app's baby elephant, asleep in a Kerala cradle (a cloth with a gold kasavu border)
// hanging from a palm. (x, y) is where the ropes are tied.
export function cradle(ctx, t, x, y, img, opts = {}) {
  const swing = Math.sin(t * 1.6) * 0.05 + (opts.jolt || 0);
  const len = opts.len ?? 170, cw = 300, ch = 140;
  ctx.save(); ctx.translate(x, y); ctx.rotate(swing);
  ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-cw / 2 + 10, len); ctx.moveTo(0, 0); ctx.lineTo(cw / 2 - 10, len); ctx.stroke();
  const by = len;
  // Unni, breathing, with a closed eye
  const breathe = 1 + Math.sin(t * 2.2) * 0.025;
  ctx.save(); ctx.translate(-10, by + 12); ctx.scale(breathe, 2 - breathe);
  drawImg(ctx, img.elephant, 0, -62, 235);
  ctx.strokeStyle = K.ink; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(-47, -96, 13, Math.PI * 0.15, Math.PI * 0.85); ctx.stroke();   // closed eye
  if (opts.smile) { ctx.beginPath(); ctx.arc(-70, -52, 12, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke(); }
  ctx.restore();
  // the cloth, sagging like a hammock
  ctx.beginPath();
  ctx.moveTo(-cw / 2, by - 10);
  ctx.quadraticCurveTo(0, by + ch * 1.5, cw / 2, by - 10);
  ctx.quadraticCurveTo(0, by + ch * 0.45, -cw / 2, by - 10);
  ctx.closePath();
  ctx.fillStyle = '#FFF6E0'; ctx.fill();
  ctx.strokeStyle = '#D9A21B'; ctx.lineWidth = 12; ctx.stroke();
  ctx.strokeStyle = '#B8860B'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-cw / 2 + 20, by + 6); ctx.quadraticCurveTo(0, by + ch * 1.28, cw / 2 - 20, by + 6); ctx.stroke();
  probeBox(ctx, 'cradle', -cw / 2 - 6, 0, cw / 2 + 6, by + ch * 0.8);
  ctx.restore();
  return { x: x + Math.sin(swing) * by, y: y + by };
}

// "z z z" rising from a sleeper, looping
export function zzz(ctx, t, x, y, img, a = 1) {
  if (a <= 0) return;
  for (let k = 0; k < 2; k++) {
    const ph = ((t * 0.45 + k * 0.5) % 1);
    drawImg(ctx, img.zzz, x + ph * 60 + k * 10, y - ph * 150, 70 + ph * 50, -0.1, a * Math.min(1, ph * 4) * (1 - ph));
  }
}

// Little four-point stars bursting out of (x, y) from t0 (the answer appears)
export function sparkles(ctx, x, y, t, t0, color = "#FFC23C", n = 9, R = 300, clear = null) {
  // four-point sparkles flying out sideways from (x, y). `clear` is the half size {hw, hh} of what they come out of (a
  // card, a bubble): each starts just outside it, so none is ever half hidden behind it, and they fan to the left and
  // right (never up into the sky's things or down onto the gag's). They stay solid and shrink away at the end: in the
  // hook's still they were half faded and half hidden behind the title card, "stray ghosted bits" (review 2026-12-12).
  const u = range(t, t0, t0 + 0.7);
  if (u <= 0 || u >= 1) return;
  probeMark('fx:sparkles', 1);
  const hw = clear ? clear.hw : 0, hh = clear ? clear.hh : 0, m = Math.ceil(n / 2);
  ctx.save();
  for (let k = 0; k < n; k++) {
    const side = k % 2 ? 1 : -1, j = Math.floor(k / 2);
    const a = (m > 1 ? j / (m - 1) - 0.5 : 0) * 1.1, dx = Math.cos(a) * side, dy = Math.sin(a);
    const r = 24 * (u < 0.75 ? 1 : 1 - (u - 0.75) / 0.25);
    if (r <= 0.5) continue;
    const start = clear ? Math.min(hw / Math.max(1e-6, Math.abs(dx)), hh / Math.max(1e-6, Math.abs(dy))) + r + 8 : 0;
    const d = start + easeOut(u) * R * 0.3 * (0.8 + 0.2 * ((k * 7) % 3) / 2);
    const px = clamp(x + dx * d, r + 12, 1080 - r - 12), py = y + dy * d;   // never cut by the frame's edge
    ctx.fillStyle = k % 2 ? color : '#FFFFFF'; ctx.strokeStyle = rgba(K.ink, 0.25); ctx.lineWidth = 3;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const aa = i / 8 * Math.PI * 2, rr = i % 2 ? r * 0.35 : r; i ? ctx.lineTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr) : ctx.moveTo(px + Math.cos(aa) * rr, py + Math.sin(aa) * rr); }
    ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

// The end badge: app icon, name in English and Malayalam
export function badge(ctx, x, y, s, icon, a = 1, base = 1) {
  if (s <= 0.01 || a <= 0) return;
  probeMark('card:Kutty Phonics', a);
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s * base, s * base);
  const w = 640, h = 170;
  probeBox(ctx, 'card', -w / 2, -h / 2, w / 2, h / 2 + 12, { role: 'cardbox', extra: { text: 'Kutty Phonics', scale: +s.toFixed(3) } });
  ctx.fillStyle = 'rgba(43,35,80,0.18)'; rrect(ctx, -w / 2 + 6, -h / 2 + 12, w, h, h / 2); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, -w / 2, -h / 2, w, h, h / 2); ctx.fill();
  ctx.save(); rrect(ctx, -w / 2 + 22, -h / 2 + 18, h - 36, h - 36, 30); ctx.clip();
  ctx.drawImage(icon, -w / 2 + 22, -h / 2 + 18, h - 36, h - 36); ctx.restore();
  ctx.fillStyle = K.ink; ctx.font = '700 64px Andika'; ctx.fillText('Kutty Phonics', -w / 2 + h + 2, -2);
  ctx.fillStyle = K.inkSoft; ctx.font = '800 44px Baloo'; ctx.fillText('കുട്ടി ഫോണിക്സ്', -w / 2 + h + 2, 52);
  ctx.restore();
}

// The official store badges side by side (Google Play, then App Store), centred on (x, y), h px tall.
// Never recolour or redraw them (Apple's and Google's badge rules); only scale.
export function storeBadges(ctx, x, y, h, gp, as, s = 1, a = 1) {
  if (s <= 0.01 || a <= 0) return;
  probeMark('card:store badges', a);
  const wg = h * gp.width / gp.height, wa = h * 119.66407 / 40, gap = h * 0.25;
  const total = wg + gap + wa;
  ctx.save(); ctx.globalAlpha *= a; ctx.translate(x, y); ctx.scale(s, s);
  probeBox(ctx, 'card', -total / 2, -h / 2, total / 2 + 4, h / 2 + 8, { role: 'cardbox', extra: { text: 'store badges', scale: s } });
  ctx.fillStyle = 'rgba(43,35,80,0.22)';
  rrect(ctx, -total / 2 + 4, -h / 2 + 8, wg, h, h * 0.16); ctx.fill();
  rrect(ctx, -total / 2 + wg + gap + 4, -h / 2 + 8, wa, h, h * 0.16); ctx.fill();
  ctx.drawImage(gp, -total / 2, -h / 2, wg, h);
  ctx.drawImage(as, -total / 2 + wg + gap, -h / 2, wa, h);
  ctx.restore();
}
