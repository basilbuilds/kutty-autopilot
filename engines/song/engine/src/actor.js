// A letter that comes alive: the app's letter font (Andika Bold) made chunky, soft 3D shading like the
// app's Fluent emoji, a face placed where the letter is thickest, arms, legs and shoes.
// Works for any single letter: the face, shoulders and hips are found from the glyph's own shape.
import { K, clamp, lerp, lighten, darken, rgba, ellipse, rrect, rnd, probe } from './draw.js';

const FONT = 'Andika';

export class Letter {
  constructor(g, color, F = 520, seed = 1, id = '') {
    this.g = g; this.color = color; this.F = F; this.seed = seed; this.id = id || g;
    this.fat = F * 0.05;         // extra stroke that makes the glyph a little chunkier
    this.rim = F * 0.014;        // darker outline around it
    this.legLen = F * 0.15;
    this.build();
  }

  build() {
    const F = this.F, fat = this.fat, rim = this.rim;
    const c = document.createElement('canvas');
    const x = c.getContext('2d');
    x.font = `700 ${F}px ${FONT}`;
    const m = x.measureText(this.g);
    const pad = Math.ceil(fat + rim + 12);
    const w = Math.ceil(m.actualBoundingBoxLeft + m.actualBoundingBoxRight + pad * 2);
    const h = Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + pad * 2);
    c.width = w; c.height = h;
    const ox = pad + m.actualBoundingBoxLeft, oy = pad + m.actualBoundingBoxAscent;

    const body = document.createElement('canvas');
    body.width = w; body.height = h;
    const b = body.getContext('2d');
    for (const ctx of [x, b]) { ctx.font = `700 ${F}px ${FONT}`; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; }
    b.strokeStyle = this.color; b.fillStyle = this.color; b.lineWidth = fat;
    b.strokeText(this.g, ox, oy); b.fillText(this.g, ox, oy);
    this.analyze(b, w, h);

    b.globalCompositeOperation = 'source-atop';
    const gr = b.createLinearGradient(0, this.top, 0, this.bottom);
    gr.addColorStop(0, lighten(this.color, 0.32)); gr.addColorStop(0.5, this.color); gr.addColorStop(1, darken(this.color, 0.16));
    b.fillStyle = gr; b.fillRect(0, 0, w, h);
    const rg = b.createRadialGradient(w * 0.3, this.top + (this.bottom - this.top) * 0.18, 0, w * 0.3, this.top + (this.bottom - this.top) * 0.18, Math.max(w, h) * 0.6);
    rg.addColorStop(0, 'rgba(255,255,255,0.5)'); rg.addColorStop(1, 'rgba(255,255,255,0)');
    b.fillStyle = rg; b.fillRect(0, 0, w, h);

    x.strokeStyle = darken(this.color, 0.3); x.lineWidth = fat + rim * 2;
    x.strokeText(this.g, ox, oy);
    x.drawImage(body, 0, 0);
    this.canvas = c; this.w = w; this.h = h;
  }

  // Finds the ink box, the thickest spot in the upper part (the face), the shoulders and the hips.
  analyze(b, w, h) {
    const q = 4, sw = Math.ceil(w / q), sh = Math.ceil(h / q);
    const s = document.createElement('canvas'); s.width = sw; s.height = sh;
    const sx = s.getContext('2d'); sx.drawImage(b.canvas, 0, 0, sw, sh);
    const a = sx.getImageData(0, 0, sw, sh).data;
    const ink = new Uint8Array(sw * sh);
    let top = sh, bottom = 0, left = sw, right = 0;
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      if (a[(y * sw + x) * 4 + 3] > 128) { ink[y * sw + x] = 1; top = Math.min(top, y); bottom = Math.max(bottom, y); left = Math.min(left, x); right = Math.max(right, x); }
    }
    // chamfer distance to the nearest empty pixel
    const INF = 1e9, d = new Float32Array(sw * sh);
    for (let i = 0; i < d.length; i++) d[i] = ink[i] ? INF : 0;
    const at = (x, y) => (x < 0 || y < 0 || x >= sw || y >= sh ? 0 : d[y * sw + x]);
    for (let y = 0; y < sh; y++) for (let x = 0; x < sw; x++) {
      const i = y * sw + x; if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414);
    }
    for (let y = sh - 1; y >= 0; y--) for (let x = sw - 1; x >= 0; x--) {
      const i = y * sw + x; if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
    }
    const H = bottom - top;
    let best = -1, fx = 0, fy = 0, fr = 0;
    for (let y = top; y <= top + H * 0.8; y++) for (let x = left; x <= right; x++) {
      const v = d[y * sw + x]; if (!v) continue;
      const score = v * (1 - 0.45 * (y - top) / H) * (1 - 0.25 * Math.abs((x - (left + right) / 2) / (right - left + 1)));
      if (score > best) { best = score; fx = x; fy = y; fr = v; }
    }
    this.top = top * q; this.bottom = (bottom + 1) * q; this.left = left * q; this.right = (right + 1) * q;
    this.cx = (this.left + this.right) / 2; this.cy = this.bottom;
    this.face = { x: fx * q + q / 2 - this.cx, y: fy * q + q / 2 - this.cy, r: clamp(fr * q * 1.15, this.F * 0.095, this.F * 0.12) };
    // hips: ink runs on a row just above the bottom
    const runs = [], ry = bottom - 2;
    for (let x = left, inRun = false, st = 0; x <= right + 1; x++) {
      const on = x <= right && ink[ry * sw + x];
      if (on && !inRun) { inRun = true; st = x; } else if (!on && inRun) { inRun = false; runs.push([st, x - 1]); }
    }
    const big = runs.filter(r => r[1] - r[0] >= 3);
    if (big.length >= 2) this.hips = [(big[0][0] + big[0][1]) / 2, (big.at(-1)[0] + big.at(-1)[1]) / 2].map(v => v * q + q / 2 - this.cx);
    else { const r = big[0] || runs[0] || [left, right]; const c = (r[0] + r[1]) / 2, half = Math.max(3, (r[1] - r[0]) / 2); this.hips = [c - half * 0.55, c + half * 0.55].map(v => v * q + q / 2 - this.cx); }
    // shoulders: the outer ink edge halfway up the x-height
    const xh = (0.508 * this.F + this.fat) / q;
    const sy = Math.round(bottom - xh * 0.55);
    let sl = right, sr = left;
    for (let x = left; x <= right; x++) if (ink[sy * sw + x]) { sl = Math.min(sl, x); sr = Math.max(sr, x); }
    const inset = this.fat * 0.25;
    this.shoulders = [{ x: sl * q - this.cx + inset, y: sy * q - this.cy }, { x: (sr + 1) * q - this.cx - inset, y: sy * q - this.cy }];
  }

  get height() { return this.bottom - this.top + this.legLen; }
  get bodyW() { return this.right - this.left; }

  blinkAt(t) {
    const period = 3.1 + rnd(this.seed) * 1.4, ph = (t + rnd(this.seed + 9) * period) % period;
    return ph < 0.13 ? Math.sin(ph / 0.13 * Math.PI) : 0;
  }

  // the hand target for an arm pose, in body space
  hand(pose, side, s) {
    const F = this.F, sh = this.shoulders[side < 0 ? 0 : 1];
    const f = this.face;
    const sw = s.walk != null ? Math.sin(s.walk + (side < 0 ? 0 : Math.PI)) : 0;
    switch (pose?.pose || pose) {
      case 'up': return { x: sh.x + side * F * 0.15, y: sh.y - F * 0.2 };
      case 'cheer': return { x: sh.x + side * F * 0.12 + Math.sin(s.t * 14) * F * 0.012, y: sh.y - F * 0.24 };
      case 'wave': return { x: sh.x + side * F * 0.13 + Math.sin(s.t * 12) * F * 0.05, y: sh.y - F * 0.2 };
      case 'mouth': return { x: f.x + side * F * 0.012, y: f.y + f.r * 0.95 + F * 0.03 };
      case 'hips': return { x: sh.x + side * F * 0.11, y: sh.y + F * 0.05 };
      case 'to': return { x: pose.x, y: pose.y };
      case 'tiptoe': return { x: sh.x + side * F * 0.13, y: sh.y - F * 0.02 };
      case 'eyes': return { x: f.x + side * f.r * 0.5, y: f.y - f.r * 0.05 + F * 0.03 };      // hands over the eyes
      case 'cheeks': return { x: f.x + side * f.r * 1.08, y: f.y + f.r * 0.3 };              // hands on its cheeks (shy, the face shows)
      case 'point': return { x: sh.x + side * F * 0.24, y: sh.y - F * 0.1 };               // pointing out and up
      case 'pull': return { x: sh.x + side * F * 0.05, y: sh.y - F * 0.24 + Math.max(0, Math.sin(s.t * 6)) * F * 0.08 };   // pulling a rope above
      case 'push': return { x: sh.x + side * F * 0.24, y: sh.y + F * 0.02 };               // pushing something at its side
      case 'head': return { x: f.x + side * f.r * 0.3, y: f.y - f.r * 1.5 };               // holding its head (bonk)
      default: return { x: sh.x + side * F * 0.06 + sw * F * 0.045, y: sh.y + F * 0.2 };
    }
  }

  // s: {t, x, y (ground), scale, rot, squash, hop, walk (phase or null), look, eyes, mouth, mouthAmt,
  //     armL, armR (pose or {pose, to, k}), alpha, shadow}
  // a point (with a radius) of this frame's drawing, kept in canvas pixels: the letter's box for the checks
  _pt(ctx, x, y, r = 0) {
    const m = ctx.getTransform(), k = Math.hypot(m.a, m.b);
    this._pts.push([m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f, r * k]);
  }

  draw(ctx, s) {
    this._pts = [];
    const F = this.F, sc = s.scale ?? 1;
    const walking = s.walk != null;
    const bob = walking ? Math.abs(Math.sin(s.walk)) * F * 0.025 : 0;
    const hop = s.hop || 0;
    const hipY = -this.legLen - bob - hop;
    const ink = K.ink;
    ctx.save();
    ctx.globalAlpha *= s.alpha ?? 1;
    ctx.translate(s.x, s.y);
    ctx.scale(sc, sc);
    if (s.shadow !== false) { ctx.fillStyle = rgba(ink, 0.16 * (1 - clamp(hop / F))); ctx.beginPath(); ctx.ellipse(0, 4, this.bodyW * 0.5, this.bodyW * 0.08, 0, 0, Math.PI * 2); ctx.fill(); }

    // legs and shoes (behind the body)
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    this.hips.forEach((hx, i) => {
      const ph = walking ? s.walk + i * Math.PI : 0;
      const fx = hx * 0.9 + (walking ? Math.sin(ph) * F * 0.06 : 0) + (s.tiptoe ? 0 : 0);
      const lift = walking ? Math.max(0, Math.cos(ph)) * F * 0.04 : 0;
      const fy = -hop - lift - (s.tiptoe ? F * 0.015 : 0);
      ctx.strokeStyle = ink; ctx.lineWidth = F * 0.03;
      ctx.beginPath(); ctx.moveTo(hx, hipY + this.fat * 0.4);
      ctx.quadraticCurveTo((hx + fx) / 2 + (i ? 1 : -1) * F * 0.012, (hipY + fy) / 2, fx, fy - F * 0.018);
      ctx.stroke();
      const side = i ? 1 : -1;
      this._pt(ctx, fx + side * F * 0.02, fy - F * 0.012, F * 0.05);
      ctx.fillStyle = ink; ellipse(ctx, fx + side * F * 0.02, fy - F * 0.012, F * 0.048, F * 0.026, s.tiptoe ? side * 0.4 : 0); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,0.35)'; ellipse(ctx, fx + side * F * 0.03, fy - F * 0.022, F * 0.018, F * 0.008); ctx.fill();
    });

    // body, leaning and squashing around its feet
    ctx.save();
    ctx.translate(0, hipY + this.fat * 0.45);
    if (s.rot) ctx.rotate(s.rot);
    const sq = s.squash || 0;
    ctx.scale(1 + sq * 0.6, 1 - sq);
    ctx.drawImage(this.canvas, -this.cx, -this.cy);
    for (const [x, y] of [[this.left, this.top], [this.right, this.top], [this.left, this.bottom], [this.right, this.bottom]]) this._pt(ctx, x - this.cx, y - this.cy);
    this.drawFace(ctx, s);
    { // the face in canvas pixels (sunglasses, and the checks: no text over a face)
      const m = ctx.getTransform(), k = Math.hypot(m.a, m.b), f = this.face;
      this._face = { x: m.a * f.x + m.c * f.y + m.e, y: m.b * f.x + m.d * f.y + m.f, r: f.r * k, rot: Math.atan2(m.b, m.a) };
    }
    this._hands = {};
    for (const side of [-1, 1]) this.drawArm(ctx, s, side);
    ctx.restore();

    // where things are this frame, in canvas space (for bursts and puffs)
    const yb = s.y + sc * (hipY + this.fat * 0.45);
    this.last = {
      top: yb + sc * (this.top - this.cy), mouth: { x: s.x + sc * this.face.x, y: yb + sc * (this.face.y + this.face.r * 0.5) },
      x: s.x, left: s.x + sc * (this.left - this.cx), right: s.x + sc * (this.right - this.cx),
      face: this._face, hands: this._hands,
    };
    // the whole letter (body, hands, shoes) in canvas pixels
    const P = this._pts;
    this.last.box = [Math.min(...P.map(p => p[0] - p[2])), Math.min(...P.map(p => p[1] - p[2])), Math.max(...P.map(p => p[0] + p[2])), Math.max(...P.map(p => p[1] + p[2]))].map(v => Math.round(v));
    // its parts for the checks: the body (the glyph's corners) and each hand (a picture may sit near a raised hand
    // without touching the body; one box round both is mostly empty)
    const body = P.filter(p => !p[2]), hands = Object.values(this._hands || {});
    const parts = [[Math.min(...body.map(p => p[0])), Math.min(...body.map(p => p[1])), Math.max(...body.map(p => p[0])), Math.max(...body.map(p => p[1]))]]
      .concat(hands.map(h => [h.x - this.F * 0.04 * sc, h.y - this.F * 0.04 * sc, h.x + this.F * 0.04 * sc, h.y + this.F * 0.04 * sc])).map(b => b.map(v => Math.round(v)));
    if (probe.on) probe.items.push({ name: 'letter:' + this.id, role: 'letter', box: this.last.box, parts, alpha: +(ctx.globalAlpha * probe.alphaMul).toFixed(3),
      free: !!s.free, entering: !!s.entering, x: Math.round(s.x), scale: sc, body: [Math.round(this.last.left), Math.round(this.last.right)],
      face: [this._face.x - this._face.r, this._face.y - this._face.r, this._face.x + this._face.r, this._face.y + this._face.r].map(v => Math.round(v)) });
    ctx.restore();
  }

  drawArm(ctx, s, side) {
    const F = this.F, spec = side < 0 ? s.armL : s.armR;
    const sh = this.shoulders[side < 0 ? 0 : 1];
    let T = this.hand(spec?.pose ? spec : spec, side, s);
    if (spec && spec.to) { const T2 = this.hand(spec.to, side, s); T = { x: lerp(T.x, T2.x, spec.k ?? 0), y: lerp(T.y, T2.y, spec.k ?? 0) }; }
    const a1 = F * 0.13, a2 = F * 0.13;
    let dx = T.x - sh.x, dy = T.y - sh.y; let d = Math.hypot(dx, dy);
    if (d > a1 + a2 - 1) { const k = (a1 + a2 - 1) / d; dx *= k; dy *= k; d = a1 + a2 - 1; }
    const base = Math.atan2(dy, dx), off = Math.acos(clamp((a1 * a1 + d * d - a2 * a2) / (2 * a1 * d), -1, 1));
    const e1 = { x: sh.x + a1 * Math.cos(base + off), y: sh.y + a1 * Math.sin(base + off) };
    const e2 = { x: sh.x + a1 * Math.cos(base - off), y: sh.y + a1 * Math.sin(base - off) };
    const pose = spec?.to?.pose || spec?.to || spec?.pose || spec;
    const E = (pose === 'mouth' || pose === 'eyes' || pose === 'head' || pose === 'cheeks') ? (e1.y > e2.y ? e1 : e2) : (e1.x * side > e2.x * side ? e1 : e2);
    const hx = sh.x + dx, hy = sh.y + dy;
    ctx.strokeStyle = K.ink; ctx.lineWidth = F * 0.03; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(sh.x, sh.y); ctx.quadraticCurveTo(E.x, E.y, hx, hy); ctx.stroke();
    const shush = pose === 'mouth' && (spec?.to ? (spec.k ?? 0) > 0.6 : true);
    ctx.fillStyle = '#FFFFFF'; ctx.strokeStyle = K.ink; ctx.lineWidth = F * 0.008;
    if (shush) {   // a finger up over the lips
      const fw = F * 0.022, fh = F * 0.075;
      rrect(ctx, hx - fw / 2, hy - fh, fw, fh, fw / 2); ctx.fill(); ctx.stroke();
    }
    ctx.beginPath(); ctx.arc(hx, hy, F * 0.036, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    this._pt(ctx, hx, hy, F * 0.04);
    { const m = ctx.getTransform(); this._hands[side < 0 ? 'L' : 'R'] = { x: m.a * hx + m.c * hy + m.e, y: m.b * hx + m.d * hy + m.f }; }
    if (shush) this._pt(ctx, hx, hy - F * 0.075);
  }

  drawFace(ctx, s) {
    const f = this.face, r = f.r, ink = K.ink;
    const look = (s.look || 0) * r * 0.1, lookY = (s.lookY || 0) * r * 0.1;
    const ex = r * 0.46, ey = f.y - r * 0.12;
    const blink = this.blinkAt(s.t || 0);
    const eyes = s.eyes || 'open';
    ctx.lineCap = 'round';
    for (const side of [-1, 1]) {
      const x = f.x + side * ex;
      if (eyes === 'happy' || eyes === 'closed' || blink > 0.85) {
        ctx.strokeStyle = ink; ctx.lineWidth = r * 0.1;
        ctx.beginPath();
        if (eyes === 'happy') ctx.arc(x, ey + r * 0.08, r * 0.2, Math.PI * 1.15, Math.PI * 1.85);
        else ctx.arc(x, ey - r * 0.05, r * 0.2, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
        continue;
      }
      const wide = eyes === 'wide';
      const rx = r * (wide ? 0.3 : 0.26), ry = r * (wide ? 0.4 : 0.33) * (1 - blink);
      ctx.fillStyle = '#FFFFFF'; ellipse(ctx, x, ey, rx, ry); ctx.fill();
      ctx.strokeStyle = rgba(ink, 0.5); ctx.lineWidth = r * 0.035; ctx.stroke();
      ctx.save(); ellipse(ctx, x, ey, rx, ry); ctx.clip();
      ctx.fillStyle = ink; ellipse(ctx, x + look, ey + lookY + r * 0.03, r * (wide ? 0.12 : 0.16), r * (wide ? 0.12 : 0.17)); ctx.fill();
      ctx.fillStyle = '#FFFFFF'; ellipse(ctx, x + look + r * 0.05, ey + lookY - r * 0.05, r * 0.055, r * 0.055); ctx.fill();
      ctx.restore();
    }
    // cheeks
    ctx.fillStyle = 'rgba(255,110,140,0.42)';
    for (const side of [-1, 1]) { ellipse(ctx, f.x + side * r * 0.72, f.y + r * 0.32, r * 0.17, r * 0.1); ctx.fill(); }
    // mouth
    const mx = f.x, my = f.y + r * 0.5;
    const m = s.mouth || 'smile', amt = clamp(s.mouthAmt ?? 0);
    ctx.strokeStyle = ink; ctx.lineWidth = r * 0.09;
    if (m === 'open' && amt > 0.05) {
      const rx = r * (0.2 + 0.06 * amt), ry = r * (0.06 + 0.26 * amt);
      ctx.fillStyle = '#6B1D3A'; ellipse(ctx, mx, my + ry * 0.3, rx, ry); ctx.fill();
      ctx.save(); ellipse(ctx, mx, my + ry * 0.3, rx, ry); ctx.clip();
      ctx.fillStyle = '#FF7A93'; ellipse(ctx, mx, my + ry * 1.1, rx * 0.8, ry * 0.6); ctx.fill(); ctx.restore();
    } else if (m === 'sss') {
      const w = r * 0.66, h = r * 0.22;
      ctx.fillStyle = '#FFFFFF'; rrect(ctx, mx - w / 2, my - h / 2, w, h, h * 0.45); ctx.fill();
      ctx.lineWidth = r * 0.05; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(mx - w / 2 + h * 0.3, my); ctx.lineTo(mx + w / 2 - h * 0.3, my); ctx.stroke();
    } else if (m === 'shh' || m === 'o') {
      ctx.fillStyle = '#6B1D3A'; ellipse(ctx, mx, my + r * 0.02, r * (m === 'o' ? 0.14 : 0.1), r * (m === 'o' ? 0.18 : 0.12)); ctx.fill();
    } else if (m === 'tongue') {   // tongue out (th)
      ctx.fillStyle = '#6B1D3A'; ellipse(ctx, mx, my, r * 0.22, r * 0.1); ctx.fill();
      ctx.fillStyle = '#FF7A93'; ellipse(ctx, mx, my + r * 0.2, r * 0.15, r * 0.2); ctx.fill();
      ctx.strokeStyle = '#D9506B'; ctx.lineWidth = r * 0.03; ctx.beginPath(); ctx.moveTo(mx, my + r * 0.08); ctx.lineTo(mx, my + r * 0.28); ctx.stroke();
    } else if (m === 'grin') {    // a big long smile with teeth (ee)
      const w = r * 0.8, h = r * 0.24;
      ctx.fillStyle = '#6B1D3A'; ctx.beginPath(); ctx.moveTo(mx - w / 2, my - h * 0.3); ctx.quadraticCurveTo(mx, my + h * 1.6, mx + w / 2, my - h * 0.3); ctx.closePath(); ctx.fill();
      ctx.save(); ctx.clip(); ctx.fillStyle = '#FFFFFF'; ctx.fillRect(mx - w / 2, my - h * 0.4, w, h * 0.45); ctx.restore();
      ctx.lineWidth = r * 0.06; ctx.stroke();
    } else if (m === 'flat') {
      ctx.beginPath(); ctx.moveTo(mx - r * 0.16, my); ctx.lineTo(mx + r * 0.16, my); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.arc(mx, my - r * 0.12, r * 0.24, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
    }
  }
}
