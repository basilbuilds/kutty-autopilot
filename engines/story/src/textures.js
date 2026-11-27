// Canvas-made textures and 2D art for "A Story for Papa" (deterministic: same picture every render, no files).
import * as THREE from 'three';

// ---------------------------------------------------------------- basics
export function rng(seed = 1) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function makeCanvas(w, h = w) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
// texture from a canvas. srgb for colour maps, repeat for tiling
export function canvasTex(c, { srgb = true, aniso = 8, repeat = null } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = aniso;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
export function rrect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export const SANS = (px, wt = 700) => `${wt} ${px}px Cap, Montserrat, Helvetica, sans-serif`;
export const BOOK = (px) => `${px}px Book, 'Arial Rounded MT Bold', 'Helvetica Neue', sans-serif`;

// ---------------------------------------------------------------- surfaces
export function woodTexture(seed = 7, base = '#9a6b3f') {
  const r = rng(seed);
  const [c, g] = makeCanvas(256, 1024);
  g.fillStyle = base; g.fillRect(0, 0, 256, 1024);
  for (let i = 0; i < 90; i++) {
    const x = r() * 256;
    g.strokeStyle = `rgba(${r() < .5 ? 70 : 170},${r() < .5 ? 45 : 120},${r() < .5 ? 20 : 70},${0.15 + r() * 0.3})`;
    g.lineWidth = 1 + r() * 4;
    g.beginPath(); g.moveTo(x, 0);
    for (let y = 0; y <= 1024; y += 64) g.lineTo(x + Math.sin(y * 0.01 + i) * 6, y);
    g.stroke();
  }
  return canvasTex(c, { repeat: [1, 1] });
}
// grey weave used as a bump map for cloth
let _fab = null;
export function fabricBump() {
  if (_fab) return _fab;
  const r = rng(11);
  const [c, g] = makeCanvas(256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 2) for (let x = 0; x < 256; x += 2) {
    const v = 110 + ((x + y) % 4 ? 20 : -20) + r() * 30;
    g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x, y, 2, 2);
  }
  return (_fab = canvasTex(c, { srgb: false, repeat: [6, 6] }));
}
let _skin = null;
export function skinBump() {
  if (_skin) return _skin;
  const r = rng(5);
  const [c, g] = makeCanvas(256);
  g.fillStyle = '#808080'; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { const v = 100 + r() * 60; g.fillStyle = `rgba(${v},${v},${v},0.5)`; g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2); }
  return (_skin = canvasTex(c, { srgb: false, repeat: [3, 3] }));
}
export function glowTexture(inner = 'rgba(255,255,255,1)') {
  const [c, g] = makeCanvas(128);
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, inner); gr.addColorStop(0.25, inner.replace(/[\d.]+\)$/, '0.6)')); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  return canvasTex(c);
}
// lime-washed wall: soft mottled paint with a few brush marks
export function limewash(base = '#a9d3c9', seed = 3, { dado = null, repeat = [3, 2] } = {}) {
  const r = rng(seed);
  const [c, g] = makeCanvas(512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 160; i++) {
    const x = r() * 512, y = r() * 512, rad = 20 + r() * 70;
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    const light = r() < 0.5;
    rg.addColorStop(0, light ? `rgba(255,255,250,${0.05 + r() * 0.06})` : `rgba(60,50,40,${0.03 + r() * 0.04})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.03})`; g.fillRect(r() * 512, r() * 512, 2, 2); }
  if (dado) { g.fillStyle = dado; g.fillRect(0, 470, 512, 42); g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 468, 512, 3); }
  return canvasTex(c, { repeat });
}
// red oxide floor: deep, waxed, a little mottled (Kerala homes)
export function redOxide(seed = 9) {
  const r = rng(seed);
  const [c, g] = makeCanvas(512);
  g.fillStyle = '#86301f'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 220; i++) {
    const x = r() * 512, y = r() * 512, rad = 15 + r() * 60;
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, r() < 0.5 ? `rgba(150,60,40,${0.12 + r() * 0.1})` : `rgba(70,18,10,${0.1 + r() * 0.12})`); rg.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  g.strokeStyle = 'rgba(40,10,5,0.25)'; g.lineWidth = 2; g.strokeRect(1, 1, 510, 510);
  return canvasTex(c, { repeat: [4, 4] });
}
// Mangalore-pattern terracotta roof tiles (rows of overlapping curved tiles), seen from outside or as the ceiling
export function roofTiles(seed = 4, { under = false } = {}) {
  const r = rng(seed);
  const [c, g] = makeCanvas(512);
  g.fillStyle = under ? '#7a3a22' : '#9a4a2c'; g.fillRect(0, 0, 512, 512);
  const rows = 8, cols = 6, th = 512 / rows, tw = 512 / cols;
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    const ox = x * tw, oy = y * th;
    const tone = under ? 105 + r() * 30 : 150 + r() * 40;
    const gr = g.createLinearGradient(ox, oy, ox + tw, oy);
    gr.addColorStop(0, `rgb(${tone * 0.75},${tone * 0.36},${tone * 0.2})`); gr.addColorStop(0.5, `rgb(${tone},${tone * 0.48},${tone * 0.28})`); gr.addColorStop(1, `rgb(${tone * 0.7},${tone * 0.33},${tone * 0.19})`);
    g.fillStyle = gr; rrect(g, ox + 2, oy + 2, tw - 4, th - 3, 6); g.fill();
    g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(ox, oy + th - 6, tw, 6);
    if (!under && r() < 0.5) { g.fillStyle = `rgba(40,40,30,${0.08 + r() * 0.12})`; g.fillRect(ox + r() * tw, oy, 8 + r() * 20, th); }
  }
  return canvasTex(c, { repeat: [3, 3] });
}
// small-print cotton (bedsheets, frocks): base colour with little flowers or dots
export function printFabric(base = '#f4d8de', motif = '#e0708a', { seed = 2, kind = 'flower', scale = 1, repeat = [4, 4], leaf = '#7fb07a' } = {}) {
  const r = rng(seed);
  const [c, g] = makeCanvas(256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const n = Math.round(14 / scale);
  for (let i = 0; i < n * n * 0.6; i++) {
    const x = r() * 256, y = r() * 256, s = (5 + r() * 3) * scale;
    if (kind === 'dot') { g.fillStyle = motif; g.beginPath(); g.arc(x, y, s * 0.45, 0, 7); g.fill(); continue; }
    g.fillStyle = leaf; g.beginPath(); g.ellipse(x + s * 0.9, y + s * 0.5, s * 0.55, s * 0.25, 0.6, 0, 7); g.fill();
    g.fillStyle = motif;
    for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2 + r(); g.beginPath(); g.arc(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.38, 0, 7); g.fill(); }
    g.fillStyle = '#fff3b0'; g.beginPath(); g.arc(x, y, s * 0.25, 0, 7); g.fill();
  }
  return canvasTex(c, { repeat });
}
// checks (lungi, blankets, cushion covers)
export function checks(base = '#2f4f86', line = 'rgba(255,255,255,0.35)', line2 = 'rgba(220,60,60,0.45)', repeat = [3, 3]) {
  const [c, g] = makeCanvas(256);
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  g.fillStyle = line; for (let i = 0; i < 4; i++) { g.fillRect(i * 64 + 10, 0, 10, 256); g.fillRect(0, i * 64 + 10, 256, 10); }
  g.fillStyle = line2; for (let i = 0; i < 4; i++) { g.fillRect(i * 64 + 40, 0, 4, 256); g.fillRect(0, i * 64 + 40, 256, 4); }
  return canvasTex(c, { repeat });
}
// fleece blanket with big soft flowers (the heavy "mink" blankets every Gulf room has)
export function fleece(base = '#7b2f3a', flower = '#e9a7a0', seed = 6, repeat = [1.5, 1.5]) {
  const r = rng(seed);
  const [c, g] = makeCanvas(512);
  g.fillStyle = base; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 7; i++) {
    const x = r() * 512, y = r() * 512, s = 50 + r() * 40;
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; const rg = g.createRadialGradient(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, 0, x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.5); rg.addColorStop(0, flower); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.beginPath(); g.arc(x + Math.cos(a) * s * 0.5, y + Math.sin(a) * s * 0.5, s * 0.5, 0, 7); g.fill(); }
  }
  return canvasTex(c, { repeat });
}

// ---------------------------------------------------------------- the night outside a Kerala window (emissive)
export function keralaNight(w = 512, h = 640, seed = 5) {
  const r = rng(seed);
  const [c, g] = makeCanvas(w, h);
  const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#0b1726'); gr.addColorStop(0.55, '#14283a'); gr.addColorStop(1, '#0d1a1a');
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  // a neighbour's warm window and a street lamp glow far away
  const glow = (x, y, rad, col) => { const rg = g.createRadialGradient(x, y, 0, x, y, rad); rg.addColorStop(0, col); rg.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = rg; g.fillRect(x - rad, y - rad, rad * 2, rad * 2); };
  glow(w * 0.78, h * 0.62, 110, 'rgba(255,190,110,0.35)');
  g.fillStyle = 'rgba(255,200,120,0.85)'; g.fillRect(w * 0.74, h * 0.6, 26, 30);
  glow(w * 0.2, h * 0.7, 80, 'rgba(160,200,255,0.18)');
  // banana leaves and coconut palms (dark silhouettes)
  g.fillStyle = '#050b0e';
  const palm = (x, y, s) => {
    g.save(); g.translate(x, y);
    g.beginPath(); g.moveTo(-4 * s, h); g.quadraticCurveTo(10 * s, h * 0.4, 0, 0); g.lineTo(6 * s, 0); g.quadraticCurveTo(16 * s, h * 0.4, 6 * s, h); g.fill();
    for (let k = 0; k < 9; k++) {
      const a = -Math.PI / 2 + (k - 4) * 0.42 + (r() - 0.5) * 0.2, L = (90 + r() * 50) * s;
      g.beginPath(); g.moveTo(0, 0);
      g.quadraticCurveTo(Math.cos(a) * L * 0.6, Math.sin(a) * L * 0.6 - 20 * s, Math.cos(a) * L, Math.sin(a) * L + 30 * s);
      g.quadraticCurveTo(Math.cos(a) * L * 0.6, Math.sin(a) * L * 0.6 - 4 * s, 0, 6 * s); g.fill();
    }
    g.restore();
  };
  palm(w * 0.25, h * 0.22, 1.0); palm(w * 0.62, h * 0.32, 0.8);
  g.beginPath(); g.moveTo(0, h * 0.82);
  for (let x = 0; x <= w; x += 16) g.lineTo(x, h * 0.8 - Math.sin(x * 0.05) * 14 - r() * 12);
  g.lineTo(w, h); g.lineTo(0, h); g.fill();
  return c;
}
// rain on a window pane (transparent canvas, redrawn per frame from t): drops that sit, rivulets that run
export function rainOnGlass(g, w, h, t, seed = 12) {
  g.clearRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 140; i++) {
    const x = r() * w, y = r() * h, s = 1.5 + r() * 3.5;
    g.fillStyle = `rgba(200,225,255,${0.18 + r() * 0.2})`; g.beginPath(); g.ellipse(x, y, s, s * 1.15, 0, 0, 7); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.5)'; g.beginPath(); g.arc(x - s * 0.3, y - s * 0.35, s * 0.3, 0, 7); g.fill();
  }
  for (let i = 0; i < 16; i++) {
    const x = r() * w, sp = 60 + r() * 120, ph = r() * 10, len = 40 + r() * 90;
    const y = ((t * sp + ph * 100) % (h + len * 2)) - len;
    const gr = g.createLinearGradient(0, y - len, 0, y);
    gr.addColorStop(0, 'rgba(200,225,255,0)'); gr.addColorStop(1, 'rgba(210,232,255,0.5)');
    g.strokeStyle = gr; g.lineWidth = 2 + r() * 2;
    g.beginPath(); g.moveTo(x + Math.sin(y * 0.02) * 3, y - len); g.quadraticCurveTo(x - 3, y - len / 2, x, y); g.stroke();
    g.fillStyle = 'rgba(225,240,255,0.7)'; g.beginPath(); g.arc(x, y, 3.2, 0, 7); g.fill();
  }
}

// ---------------------------------------------------------------- the wall calendar (two months on one sheet)
// opts: today [m, d] (ringed in blue), circle [m, d] (red crayon ring + star), crossed: list of [m, d] crossed off
export const CAL_PX = [600, 900];
export function calendarCanvas({ year = 2026, months = [11, 12], today = [11, 15], circle = [12, 25], crossed = [], star = true } = {}) {
  const [W, H] = CAL_PX;
  const [c, g] = makeCanvas(W, H);
  const r = rng(31);
  g.fillStyle = '#fbf8f0'; g.fillRect(0, 0, W, H);
  // picture at the top: a houseboat on the backwaters at dusk
  const ph = 250;
  const sky = g.createLinearGradient(0, 0, 0, ph); sky.addColorStop(0, '#f2a65a'); sky.addColorStop(0.6, '#f7d08a'); sky.addColorStop(1, '#8fb9a8');
  g.fillStyle = sky; g.fillRect(0, 0, W, ph);
  g.fillStyle = '#5f8f7a'; g.fillRect(0, ph * 0.66, W, ph * 0.34);
  g.fillStyle = 'rgba(255,230,170,0.5)'; for (let i = 0; i < 8; i++) g.fillRect(r() * W, ph * 0.7 + r() * ph * 0.25, 40 + r() * 60, 2);
  g.fillStyle = '#2d3b2a';
  for (const [x, s] of [[70, 1], [520, 0.8], [450, 0.6]]) { g.fillRect(x, ph * 0.25, 5 * s, ph * 0.42); for (let k = 0; k < 7; k++) { const a = -Math.PI / 2 + (k - 3) * 0.5; g.beginPath(); g.moveTo(x, ph * 0.25); g.quadraticCurveTo(x + Math.cos(a) * 40 * s, ph * 0.25 + Math.sin(a) * 40 * s - 10, x + Math.cos(a) * 60 * s, ph * 0.25 + Math.sin(a) * 50 * s + 20); g.lineTo(x, ph * 0.27); g.fill(); } }
  g.fillStyle = '#6b4226'; g.beginPath(); g.ellipse(300, ph * 0.72, 120, 18, 0, 0, Math.PI); g.fill();
  g.fillStyle = '#c99a52'; g.beginPath(); g.ellipse(300, ph * 0.66, 95, 34, 0, Math.PI, 0); g.fill();
  g.strokeStyle = '#7a5530'; g.lineWidth = 3; for (let k = 0; k < 8; k++) { g.beginPath(); g.moveTo(215 + k * 24, ph * 0.66); g.lineTo(215 + k * 24, ph * 0.66 - 30 + Math.abs(k - 3.5) * 5); g.stroke(); }
  g.fillStyle = '#c0392b'; g.fillRect(0, ph - 6, W, 6);
  // the two months
  const MN = ['', 'JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER'];
  const D = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const cells = {};
  months.forEach((m, mi) => {
    const top = ph + 16 + mi * 322;
    g.fillStyle = '#c0392b'; g.font = SANS(34, 800); g.textAlign = 'left'; g.fillText(`${MN[m]} ${year}`, 26, top + 36);
    g.fillStyle = '#6b6b6b'; g.font = SANS(20, 700); g.textAlign = 'center';
    const cw = (W - 40) / 7;
    D.forEach((d, i) => { g.fillStyle = i === 0 ? '#c0392b' : '#6b6b6b'; g.fillText(d, 20 + cw * (i + 0.5), top + 70); });
    const first = new Date(year, m - 1, 1).getDay(), days = new Date(year, m, 0).getDate();
    for (let d = 1; d <= days; d++) {
      const k = first + d - 1, col = k % 7, row = Math.floor(k / 7);
      const x = 20 + cw * (col + 0.5), y = top + 112 + row * 40;
      g.fillStyle = col === 0 ? '#c0392b' : '#2a2a2a'; g.font = SANS(26, 700);
      g.fillText(String(d), x, y);
      cells[`${m}-${d}`] = [x, y - 9];
    }
  });
  g.textAlign = 'left';
  // marks: crossed days (crayon X), today (blue ring), the circled day (red crayon, with a little star)
  const crayon = (col, wdt) => { g.strokeStyle = col; g.lineWidth = wdt; g.lineCap = 'round'; g.lineJoin = 'round'; };
  for (const [m, d] of crossed) { const p = cells[`${m}-${d}`]; if (!p) continue; crayon('rgba(30,70,170,0.75)', 4); g.beginPath(); g.moveTo(p[0] - 16, p[1] - 14); g.lineTo(p[0] + 16, p[1] + 14); g.moveTo(p[0] + 16, p[1] - 14); g.lineTo(p[0] - 16, p[1] + 14); g.stroke(); }
  if (today) { const p = cells[`${today[0]}-${today[1]}`]; if (p) { crayon('rgba(30,90,200,0.85)', 4); g.beginPath(); g.ellipse(p[0], p[1], 24, 19, -0.1, 0, 7); g.stroke(); } }
  if (circle) {
    const p = cells[`${circle[0]}-${circle[1]}`];
    if (p) {
      crayon('rgba(215,35,35,0.95)', 6);
      g.beginPath(); for (let k = 0; k <= 46; k++) { const a = k / 40 * Math.PI * 2 - 0.4, rr = 30 + Math.sin(k * 1.7) * 2; g.lineTo(p[0] + Math.cos(a) * rr * 1.15, p[1] + Math.sin(a) * rr * 0.9); } g.stroke();
      if (star) { g.fillStyle = 'rgba(245,190,30,0.95)'; g.beginPath(); for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? 8 : 18; g.lineTo(p[0] + 34 + Math.cos(a) * rr, p[1] - 30 + Math.sin(a) * rr); } g.fill(); }
    }
  }
  g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 4; g.strokeRect(2, 2, W - 4, H - 4);
  c.cells = cells;
  return c;
}

// ---------------------------------------------------------------- wall clock face (hands are meshes)
export function clockDial(w = 512) {
  const [c, g] = makeCanvas(w);
  const R = w / 2;
  g.fillStyle = '#fbf6ea'; g.beginPath(); g.arc(R, R, R, 0, 7); g.fill();
  g.fillStyle = '#2a2a2a'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = SANS(w * 0.11, 800);
  for (let k = 1; k <= 12; k++) { const a = k / 12 * Math.PI * 2 - Math.PI / 2; g.fillText(String(k), R + Math.cos(a) * R * 0.76, R + Math.sin(a) * R * 0.76); }
  for (let k = 0; k < 60; k++) { const a = k / 60 * Math.PI * 2; g.fillRect(R + Math.cos(a) * R * 0.92 - 2, R + Math.sin(a) * R * 0.92 - 2, k % 5 ? 3 : 6, k % 5 ? 3 : 6); }
  return c;
}

// ---------------------------------------------------------------- the storybook "The Little Boat" (Ammu's and Papa's copies)
export const BOOK_PX = [512, 640];
function boatScene(g, x, y, w, h, { night = true } = {}) {
  const sky = g.createLinearGradient(0, y, 0, y + h);
  if (night) { sky.addColorStop(0, '#24356b'); sky.addColorStop(0.6, '#4a6aa8'); sky.addColorStop(1, '#5b86b8'); }
  else { sky.addColorStop(0, '#8fd0f0'); sky.addColorStop(1, '#d9f1fb'); }
  g.fillStyle = sky; g.fillRect(x, y, w, h);
  // moon and stars
  g.fillStyle = '#fff4c2'; g.beginPath(); g.arc(x + w * 0.76, y + h * 0.2, w * 0.07, 0, 7); g.fill();
  g.fillStyle = sky; g.beginPath(); g.arc(x + w * 0.79, y + h * 0.18, w * 0.065, 0, 7); g.fill();
  g.fillStyle = '#fff4c2'; for (const [sx, sy] of [[0.15, 0.12], [0.32, 0.25], [0.5, 0.1], [0.62, 0.3], [0.9, 0.38], [0.22, 0.38]]) { g.beginPath(); g.arc(x + w * sx, y + h * sy, 3, 0, 7); g.fill(); }
  // sea with waves
  g.fillStyle = '#2f5d9a'; g.fillRect(x, y + h * 0.62, w, h * 0.38);
  g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 4; g.lineCap = 'round';
  for (let k = 0; k < 4; k++) { g.beginPath(); for (let i = 0; i <= 12; i++) { const px = x + i * w / 12, py = y + h * (0.68 + k * 0.08) + Math.sin(i * 1.4 + k) * 5; i ? g.lineTo(px, py) : g.moveTo(px, py); } g.stroke(); }
  // the little boat: red hull, white sail
  const bx = x + w * 0.42, by = y + h * 0.64;
  g.fillStyle = '#e04a3c'; g.beginPath(); g.moveTo(bx - w * 0.17, by - h * 0.04); g.lineTo(bx + w * 0.17, by - h * 0.04); g.lineTo(bx + w * 0.12, by + h * 0.04); g.lineTo(bx - w * 0.12, by + h * 0.04); g.fill();
  g.fillStyle = '#7a4a2a'; g.fillRect(bx - 3, by - h * 0.32, 6, h * 0.28);
  g.fillStyle = '#fbf7ec'; g.beginPath(); g.moveTo(bx + 4, by - h * 0.31); g.lineTo(bx + w * 0.15, by - h * 0.07); g.lineTo(bx + 4, by - h * 0.07); g.fill();
  g.fillStyle = '#f6d04d'; g.beginPath(); g.moveTo(bx - 4, by - h * 0.26); g.lineTo(bx - w * 0.11, by - h * 0.07); g.lineTo(bx - 4, by - h * 0.07); g.fill();
  // little window light on the hull
  g.fillStyle = '#ffe9a0'; g.beginPath(); g.arc(bx - w * 0.06, by - h * 0.005, 5, 0, 7); g.fill(); g.beginPath(); g.arc(bx + w * 0.04, by - h * 0.005, 5, 0, 7); g.fill();
}
export function bookCover() {
  const [W, H] = BOOK_PX;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = '#f3c84b'; g.fillRect(0, 0, W, H);
  g.save(); rrect(g, 34, 150, W - 68, H - 190, 26); g.clip(); boatScene(g, 34, 150, W - 68, H - 190); g.restore();
  g.fillStyle = '#c0392b'; g.textAlign = 'center'; g.font = BOOK(66); g.fillText('The Little', W / 2, 80);
  g.fillStyle = '#1f4f8f'; g.font = BOOK(76); g.fillText('Boat', W / 2, 138);
  g.fillStyle = 'rgba(0,0,0,0.12)'; g.fillRect(0, 0, 18, H);
  g.textAlign = 'left';
  return c;
}
export function bookIllustration() {
  const [W, H] = BOOK_PX;
  const [c, g] = makeCanvas(W, H);
  g.fillStyle = '#fbf5e6'; g.fillRect(0, 0, W, H);
  g.save(); rrect(g, 30, 40, W - 60, H - 80, 22); g.clip(); boatScene(g, 30, 40, W - 60, H - 80); g.restore();
  return c;
}
// the text page. ants 0..1: letters wobble (0 to 0.35), sprout legs and walk off the lines in a little trail (0.35 to 1).
export const PAGE_LINES = ['The little boat', 'sailed on and on,', 'all the way home', 'across the big,', 'big sea.'];
export function drawTextPage(g, ants = 0, t = 0) {
  const [W, H] = BOOK_PX;
  g.fillStyle = '#fbf5e6'; g.fillRect(0, 0, W, H);
  const paper = rng(41); for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(150,120,80,${paper() * 0.05})`; g.fillRect(paper() * W, paper() * H, 2, 2); }
  g.font = BOOK(46); g.textBaseline = 'alphabetic';
  const wob = Math.min(1, ants / 0.35), walk = Math.max(0, (ants - 0.35) / 0.65);
  const r = rng(7);
  let idx = 0;
  PAGE_LINES.forEach((line, li) => {
    let x = 44; const y = 120 + li * 92;
    for (const ch of line) {
      const w = g.measureText(ch).width;
      if (ch !== ' ') {
        const ph = r() * 6.28, delay = (idx / 80) * 0.7 + r() * 0.15, sp = 0.8 + r() * 0.5;
        const k = Math.max(0, Math.min(1, (walk - delay * 0.6) / 0.6));      // this letter's walk progress
        // wobble in place, then march along a gentle wave to the right edge and down the page
        const jig = Math.sin(t * 11 * sp + ph) * 0.09 * wob * (1 - k * 0.5);
        const lift = Math.abs(Math.sin(t * 9 * sp + ph)) * 4 * wob;
        // march to the right margin, then turn and file down it like a line of ants
        const k1 = Math.min(1, k / 0.55), k2 = Math.max(0, (k - 0.55) / 0.45), ex = W - 36 - (idx % 2) * 14;
        const tx = x + (ex - x) * k1 + Math.sin(k * 9 + ph) * 4 * k, ty = y - lift + Math.sin(k1 * 6 + ph) * 8 * k1 * (1 - k2) + k2 * (H + 80 - y);
        g.save(); g.translate(tx + w / 2, ty - 16); g.rotate(jig);
        g.fillStyle = '#2b2b33'; g.fillText(ch, -w / 2, 16);
        if (wob > 0.5) {
          // six tiny legs ticking, like an ant
          const legA = Math.min(1, (wob - 0.5) * 2); g.strokeStyle = `rgba(43,43,51,${legA})`; g.lineWidth = 1.6; g.lineCap = 'round';
          const step = Math.sin(t * 22 * sp + ph);
          for (let l = 0; l < 3; l++) {
            const lx = -w * 0.35 + l * w * 0.35;
            g.beginPath(); g.moveTo(lx, 14); g.lineTo(lx - 4 + step * 3 * (l % 2 ? 1 : -1), 14 + 8 * legA); g.stroke();
          }
          if (k > 0.05) { g.beginPath(); g.moveTo(-2, -16); g.lineTo(-7, -26); g.moveTo(2, -16); g.lineTo(7, -26); g.stroke(); }
        }
        g.restore();
      }
      x += w; idx++;
    }
  });
  g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(0, 0, 14, H);
}
