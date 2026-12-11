// The song styles' looks (engines/song/styles.py writes their music and lyrics). A spec's "style" picks one:
//
//   stage     walk: the ground scrolls and the letters walk (or march) past the words
//             still: the letters stay on their spots and dance; the words come to them
//   present   how each word's picture appears while it is sung:
//             disc     a white circle right of the pair (sky, sand, ground) or on the water left of it (sea, jump)
//             rosette  a parade rosette, planted on the street (it marches past with the ground)
//             glow     a glowing bubble rising in the middle of the night sky, one at a time
//             spot     slammed into a spotlight in the middle, rays turning on the beat, one at a time
//             tiles    a numbered tile (1, 2, 3...) in a centred grid above the letters; the tiles stay
//             gift     a gift box in the middle opens and the picture rises out of it, one at a time
//             sides    a white circle, left and right in turn, above the snake boat
//   motion    how the letters move after the gag: walk, march, sway, row, bounce, hop
//   night     the gag's world at night too (a moonlit tint, stars)
//   ambient   scenery that belongs to the style: claps, confetti, bunting, lights, lantern, moon, stars, boat, rays
//
// The frame keeps one layout in every style: the cards at the top (y 300 to 660), the pictures in the middle (y 665
// to 965, never over a card or a letter), the letters standing centred (feet at y 1430), the store badges under them
// from the recap on. Scenery never covers a card or a picture: main.js places it where no picture will ever be.
import { K, clamp, lerp, range, easeOut, easeInOut, backOut, pop, rrect, drawImg, rgba, lighten, darken, rnd, probeBox, probeMark, asRole, SAFE } from './draw.js';

export const LOOKS = {
  clap: { stage: 'walk', present: 'disc', motion: 'walk', ambient: ['claps', 'confetti'] },
  lullaby: { stage: 'still', present: 'glow', motion: 'sway', night: true, ambient: ['moon', 'stars'], gentle: true },
  boat: { stage: 'still', present: 'sides', motion: 'row', ambient: ['boat'], river: true },
  chant: { stage: 'still', present: 'spot', motion: 'bounce', ambient: ['rays'], call: true },
  parade: { stage: 'walk', present: 'rosette', motion: 'march', ambient: ['bunting'] },
  beach: { stage: 'still', present: 'disc', motion: 'sway', ambient: ['sunglasses'] },
  count: { stage: 'still', present: 'tiles', motion: 'hop', ambient: [], letterSize: 400 },
  carol: { stage: 'still', present: 'gift', motion: 'sway', night: true, ambient: ['lights', 'lantern', 'stars'] },
};
export const lookOf = (spec) => LOOKS[spec.style] || LOOKS.clap;

// the middle of the picture zone (under the cards, over the letters' heads)
export const MID = { x: 540, y: 812 };

// ---------- night: the gag's world by moonlight (a cool tint), with stars
export function nightTint(ctx, W, H, horizon) {
  // the world's colours turned to moonlit blue (its light and shade kept), then darkened, the sky most
  ctx.save();
  ctx.globalCompositeOperation = 'color';
  ctx.globalAlpha = 0.85; ctx.fillStyle = '#3B3A9C'; ctx.fillRect(0, 0, W, H);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'multiply';
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#4A44A8'); g.addColorStop(0.48, '#8E88D8'); g.addColorStop(1, '#7C78C4');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.restore();
}
export function stars(ctx, t, W, horizon, n = 26) {
  // big soft four-point stars twinkling in the sky, away from the middle (the pictures) and the cards' centre
  ctx.save();
  for (let k = 0; k < n * 2; k++) {
    const x = 30 + rnd(k + 301) * (W - 60), y = 60 + rnd(k + 517) * (horizon - 140);
    // only above the cards and at the sides: a star half hidden behind a card or the gag's sign read as a glitch
    // (review 2026-12-08); twice the tries, so about as many stars show
    if (y > 280 && x > 170 && x < 910) continue;
    const tw = 0.55 + 0.45 * Math.sin(t * (1.6 + rnd(k) * 1.4) + k * 1.7);
    const r = 5 + rnd(k + 77) * 9;
    ctx.fillStyle = `rgba(255,246,200,${0.35 + 0.6 * tw})`;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2, rr = i % 2 ? r * 0.32 : r * (0.8 + 0.4 * tw); i ? ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr) : ctx.moveTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
    ctx.closePath(); ctx.fill();
  }
  ctx.restore();
}
// a big glowing moon high on the right, above the cards (scenery)
export function moon(ctx, img, t) {
  const x = 880, y = 178;
  const g = ctx.createRadialGradient(x, y, 20, x, y, 150);
  g.addColorStop(0, 'rgba(255,240,190,0.55)'); g.addColorStop(1, 'rgba(255,240,190,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 150, 0, Math.PI * 2); ctx.fill();
  asRole('decor', null, () => drawImg(ctx, img.crescent_moon, x, y + Math.sin(t * 0.8) * 4, 150, -0.25));
}

// ---------- parade bunting: two strings of triangle flags across the top (above the safe area)
const FLAG_COLORS = ['#FF4F70', '#FFC23C', '#0FB5AE', '#7B4BFF', '#22B573', '#2F6BFF'];
export function bunting(ctx, t, W) {
  ctx.save();
  for (const [y0, sag, n, off] of [[150, 70, 11, 0], [86, 50, 9, 3]]) {
    const pt = (u) => [u * (W + 40) - 20, y0 + Math.sin(u * Math.PI) * sag];
    ctx.strokeStyle = 'rgba(43,35,80,0.55)'; ctx.lineWidth = 4;
    ctx.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = pt(i / 40); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, [x, y] = pt(u), sw = Math.sin(t * 3 + i + off) * 0.08;
      ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
      ctx.fillStyle = FLAG_COLORS[(i + off) % FLAG_COLORS.length];
      ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.lineTo(0, 58); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(0, 0); ctx.lineTo(0, 58); ctx.closePath(); ctx.fill();
      ctx.restore();
    }
    probeBox(ctx, 'bunting', -20, y0 - 4, W + 20, y0 + sag + 62, { role: 'decor' });
  }
  ctx.restore();
}

// ---------- Christmas: fairy lights across the top, a paper star lantern (Kerala's nakshatram) top left
export function fairyLights(ctx, t, W) {
  const cols = ['#FF4F70', '#FFC23C', '#22B573', '#48B6FF', '#FFFFFF'];
  ctx.save();
  for (const [y0, sag, n, ph] of [[96, 60, 14, 0], [170, 80, 12, 2]]) {
    const pt = (u) => [u * (W + 40) - 20, y0 + Math.sin(u * Math.PI) * sag];
    ctx.strokeStyle = 'rgba(30,60,40,0.9)'; ctx.lineWidth = 3;
    ctx.beginPath(); for (let i = 0; i <= 40; i++) { const [x, y] = pt(i / 40); i ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
    for (let i = 0; i < n; i++) {
      const [x, y] = pt((i + 0.5) / n), on = 0.55 + 0.45 * Math.sin(t * 4 + i * 1.3 + ph);
      const c = cols[(i + ph) % cols.length];
      const g = ctx.createRadialGradient(x, y + 12, 2, x, y + 12, 30);
      g.addColorStop(0, rgba(c === '#FFFFFF' ? '#FFF6C8' : c, 0.7 * on)); g.addColorStop(1, rgba(c === '#FFFFFF' ? '#FFF6C8' : c, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y + 12, 30, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(x, y + 12, 8, 12, 0, 0, Math.PI * 2); ctx.fill();
    }
    probeBox(ctx, 'lights', -20, y0 - 4, W + 20, y0 + sag + 42, { role: 'decor' });
  }
  ctx.restore();
}
export function starLantern(ctx, t, x, y, R) {
  const sw = Math.sin(t * 1.3) * 0.06;
  ctx.save(); ctx.translate(x, y); ctx.rotate(sw);
  ctx.strokeStyle = 'rgba(255,255,255,0.6)'; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(0, -R - 120); ctx.lineTo(0, -R); ctx.stroke();
  const glow = ctx.createRadialGradient(0, 0, R * 0.2, 0, 0, R * 1.9);
  glow.addColorStop(0, 'rgba(255,220,120,0.55)'); glow.addColorStop(1, 'rgba(255,220,120,0)');
  ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(0, 0, R * 1.9, 0, Math.PI * 2); ctx.fill();
  // tails of paper strips
  for (let i = -2; i <= 2; i++) {
    ctx.strokeStyle = i % 2 ? '#FFC23C' : '#FF4F70'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(i * 10, R * 0.6); ctx.quadraticCurveTo(i * 14 + Math.sin(t * 3 + i) * 8, R * 1.2, i * 12, R * 1.7); ctx.stroke();
  }
  const star = (r, col) => {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * 0.45 : r; i ? ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr) : ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    ctx.closePath(); ctx.fillStyle = col; ctx.fill();
  };
  star(R, '#E8473D'); star(R * 0.78, '#FF6B5B'); star(R * 0.42, '#FFE08A');
  ctx.restore();
  probeBox(ctx, 'lantern', x - R * 1.1, y - R * 1.1, x + R * 1.1, y + R * 1.8, { role: 'decor' });
}

// ---------- the snake boat (chundan vallam): a long black hull with a high curved stern, gold trim, the letters
// standing in it. (x0, x1) the hull's ends, y its rail. Oars dip on `phase`.
export function snakeBoat(ctx, t, x0, x1, y, bob) {
  ctx.save(); ctx.translate(0, bob);
  const H = 80;   // (92 touched the store badges under it from the recap on: review 2026-12-11)
  // hull
  ctx.beginPath();
  ctx.moveTo(x0 + 40, y);
  ctx.lineTo(x1 - 10, y);
  ctx.quadraticCurveTo(x1 + 50, y - 6, x1 + 70, y - 34);           // the low bow, pointing right
  ctx.quadraticCurveTo(x1 + 30, y + H * 0.7, x1 - 60, y + H);
  ctx.lineTo(x0 + 80, y + H);
  ctx.quadraticCurveTo(x0 - 10, y + H * 0.8, x0 - 40, y + 10);
  // the stern rises high and curls back over the water (left)
  ctx.quadraticCurveTo(x0 - 70, y - 120, x0 - 20, y - 230);
  ctx.quadraticCurveTo(x0 + 6, y - 262, x0 + 18, y - 236);
  ctx.quadraticCurveTo(x0 - 10, y - 150, x0 + 40, y);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, y - 230, 0, y + H);
  g.addColorStop(0, '#3A2A1C'); g.addColorStop(0.6, '#24180F'); g.addColorStop(1, '#130C07');
  ctx.fillStyle = g; ctx.fill();
  // gold trim along the rail and the stern
  ctx.strokeStyle = '#E8B33D'; ctx.lineWidth = 9; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(x0 + 34, y + 10); ctx.lineTo(x1 - 6, y + 10); ctx.quadraticCurveTo(x1 + 40, y + 4, x1 + 62, y - 26); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x0 + 30, y + 8); ctx.quadraticCurveTo(x0 - 50, y - 120, x0 - 12, y - 222); ctx.stroke();
  // a pennant on the stern
  ctx.fillStyle = '#FF4F70'; ctx.beginPath(); ctx.moveTo(x0 + 8, y - 244); ctx.lineTo(x0 + 70, y - 228 + Math.sin(t * 5) * 6); ctx.lineTo(x0 + 10, y - 208); ctx.closePath(); ctx.fill();
  // white water at the bow
  ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 6;
  for (let k = 0; k < 3; k++) { const u = ((t * 1.6 + k / 3) % 1); ctx.globalAlpha = 1 - u; ctx.beginPath(); ctx.arc(x1 + 40 - u * 30, y + H * 0.55, 20 + u * 40, Math.PI * 0.6, Math.PI * 1.2); ctx.stroke(); }
  ctx.globalAlpha = 1;
  ctx.restore();
  probeBox(ctx, 'snake-boat', x0 - 70, y - 262 + bob, x1 + 70, y + H + bob, { role: 'decor' });
}
// an oar from a hand into the water beside the boat; phase 0..2pi is one stroke. The blade stays inside x 70 to 1010
// (on a wide pair it reached x 10 and 1030, cut by the frame: review 2026-12-11), and the hand is drawn again over the
// shaft (hr: its radius, the letter's hand size) so the letter holds the oar instead of the oar floating over its hand.
export function oar(ctx, hand, side, phase, waterY, hr = 0) {
  if (!hand) return;
  const reach = Math.cos(phase), dip = Math.max(0, Math.sin(phase));
  const bx = clamp(hand.x + side * (90 + 40 * reach), 70 + 48, 1010 - 48), by = waterY + 20 + dip * 40;
  ctx.save();
  ctx.strokeStyle = '#8A5A2B'; ctx.lineWidth = 12; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(hand.x, hand.y); ctx.lineTo(bx, by); ctx.stroke();
  const a = Math.atan2(by - hand.y, bx - hand.x);
  ctx.translate(bx, by); ctx.rotate(a);
  ctx.fillStyle = '#A8743E'; ctx.beginPath(); ctx.ellipse(10, 0, 34, 15, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  if (hr > 0) {
    ctx.save(); ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = K.ink; ctx.lineWidth = hr * 0.22;
    ctx.beginPath(); ctx.arc(hand.x, hand.y, hr, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); ctx.restore();
  }
  probeBox(ctx, 'oar', Math.min(hand.x, bx - 48), Math.min(hand.y, by - 20), Math.max(hand.x, bx + 48), by + 20, { role: 'sky' });
}

// ---------- chant: rays turning behind the spotlight, pulsing on the beat
export function rays(ctx, x, y, R, t, pulse, color) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(t * 0.35);
  const n = 16, r = R * (0.92 + 0.08 * pulse);
  for (let i = 0; i < n; i++) {
    const a0 = i / n * Math.PI * 2, a1 = a0 + Math.PI / n;
    ctx.fillStyle = i % 4 ? rgba('#FFF3B0', 0.34 + 0.22 * pulse) : rgba('#FFC23C', 0.5 + 0.2 * pulse);
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, r, a0, a1); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  probeMark('fx:rays', 1);
}

// ---------- the chant's stage: the edges dimmed, a spotlight on the middle and on the letters, two coloured beams from
// the top corners swinging on the beat (all behind the cards and the letters)
export function stage(ctx, t, W, H, pulse) {
  ctx.save();
  const g = ctx.createRadialGradient(540, 900, 260, 540, 900, 980);
  g.addColorStop(0, 'rgba(30,12,60,0)'); g.addColorStop(1, 'rgba(30,12,60,0.62)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  ctx.globalCompositeOperation = 'lighter';
  for (const [x0, col, ph] of [[-40, '255,79,112', 0], [W + 40, '72,182,255', Math.PI]]) {
    const a = Math.sin(t * 1.3 + ph) * 0.16, tx = 540 + Math.sin(a) * 600;
    const beam = ctx.createLinearGradient(x0, 300, tx, 1300);
    beam.addColorStop(0, `rgba(${col},${0.32 + 0.12 * pulse})`); beam.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = beam;
    ctx.beginPath(); ctx.moveTo(x0, 300); ctx.lineTo(tx - 150, 1400); ctx.lineTo(tx + 150, 1400); ctx.closePath(); ctx.fill();
  }
  ctx.restore();
  probeMark('fx:stage', 1);
}

// ---------- confetti falling behind the cards and the letters (the recap of the clap-along)
export function confetti(ctx, t, t0, W, H) {
  const u = t - t0; if (u < 0 || u > 3.5) return;
  const a = 1 - range(u, 2.6, 3.5);
  ctx.save();
  for (let k = 0; k < 70; k++) {
    const x = rnd(k + 900) * W + Math.sin(u * 3 + k) * 20, y = -40 + (rnd(k + 33) * 300 + u * (260 + rnd(k + 5) * 260));
    if (y > H) continue;
    ctx.save(); ctx.translate(x, y); ctx.rotate(u * 5 + k); ctx.globalAlpha = a;
    ctx.fillStyle = FLAG_COLORS[k % FLAG_COLORS.length]; ctx.fillRect(-9, -5, 18, 10); ctx.restore();
  }
  ctx.restore();
  probeMark('fx:confetti', a);
}

// ---------- word presenters' frames (the picture is drawn by main.js on top, in the word's group)
// a white sticker disc with the world's lip under it
export function disc(ctx, x, y, R, lip, a = 1) {
  ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(43,35,80,0.16)'; ctx.beginPath(); ctx.arc(x + 5, y + 9, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = lip; ctx.beginPath(); ctx.arc(x, y + 7, R, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.95)'; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// a parade rosette: a scalloped ring in two colours and a white middle. (Its ribbons hung mostly behind the ring, so
// only their tips showed under it, a "stray yellow tail" in every word still: review 2026-12-09. They are gone.)
export function rosette(ctx, x, y, R, c1, c2, t, a = 1) {
  ctx.save(); ctx.globalAlpha *= a;
  const n = 18;
  ctx.fillStyle = c1; ctx.beginPath();
  for (let i = 0; i <= n * 2; i++) { const ang = i / (n * 2) * Math.PI * 2, rr = i % 2 ? R * 0.94 : R * 1.06; i ? ctx.lineTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr) : ctx.moveTo(x + Math.cos(ang) * rr, y + Math.sin(ang) * rr); }
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = c2; ctx.beginPath(); ctx.arc(x, y, R * 0.88, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; ctx.beginPath(); ctx.arc(x, y, R * 0.78, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
// a glowing bubble (the lullaby's words float up in it)
export function glowBubble(ctx, x, y, R, a = 1) {
  ctx.save(); ctx.globalAlpha *= a;
  const g = ctx.createRadialGradient(x, y, R * 0.5, x, y, R * 1.25);
  g.addColorStop(0, 'rgba(255,236,170,0.55)'); g.addColorStop(1, 'rgba(255,236,170,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, R * 1.25, 0, Math.PI * 2); ctx.fill();
  const b = ctx.createRadialGradient(x - R * 0.3, y - R * 0.35, R * 0.1, x, y, R);
  b.addColorStop(0, 'rgba(255,255,255,0.98)'); b.addColorStop(1, 'rgba(236,230,255,0.92)');
  ctx.fillStyle = b; ctx.beginPath(); ctx.arc(x, y, R, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,236,170,0.95)'; ctx.lineWidth = 6; ctx.stroke();
  ctx.restore();
}
// a number tile: a white rounded square on a lip, its number in a badge at the top left
export function tile(ctx, x, y, S, num, color, lip, a = 1) {
  ctx.save(); ctx.globalAlpha *= a;
  ctx.fillStyle = 'rgba(43,35,80,0.16)'; rrect(ctx, x - S / 2 + 5, y - S / 2 + 12, S, S, 30); ctx.fill();
  ctx.fillStyle = lip; rrect(ctx, x - S / 2, y - S / 2 + 9, S, S, 30); ctx.fill();
  ctx.fillStyle = '#FFFFFF'; rrect(ctx, x - S / 2, y - S / 2, S, S, 30); ctx.fill();
  const bx = x - S / 2 + 14, by = y - S / 2 + 14, br = 30;
  ctx.fillStyle = color; ctx.beginPath(); ctx.arc(bx, by, br, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 5; ctx.stroke();
  ctx.fillStyle = '#FFFFFF'; ctx.font = '700 44px Andika'; ctx.textAlign = 'center'; ctx.fillText(String(num), bx, by + 15); ctx.textAlign = 'left';
  ctx.restore();
}
