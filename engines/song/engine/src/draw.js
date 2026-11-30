// Small drawing helpers shared by every part of the engine. Colours are the app's (app/lib/ui/theme.dart).
export const K = {
  ink: '#2B2350', inkSoft: '#5D5683', vowel: '#FF3D5F', consonant: '#2F6BFF',
  hibiscus: '#FF4F70', hibiscusDark: '#D62E52', mango: '#FFC23C', mangoDark: '#E59A00',
  teal: '#0FB5AE', leaf: '#22B573', sky: '#48B6FF', royal: '#7B4BFF', cream: '#FFF7E8', white: '#FFFFFF',
};

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const lerp = (a, b, t) => a + (b - a) * t;
export const range = (t, a, b) => clamp((t - a) / (b - a));
export const easeOut = (t) => 1 - Math.pow(1 - clamp(t), 3);
export const easeIn = (t) => Math.pow(clamp(t), 3);
export const easeInOut = (t) => { t = clamp(t); return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; };
export const backOut = (t, s = 1.9) => { t = clamp(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
// 0 before t0, a quick overshooting pop to 1 after it
export const pop = (t, t0, dur = 0.32) => (t < t0 ? 0 : backOut(range(t, t0, t0 + dur)));
// 1 inside [a, b] with soft edges of length e
export const window01 = (t, a, b, e = 0.2) => Math.min(range(t, a - e, a), 1 - range(t, b, b + e));

// a deterministic pseudo-random number in [0, 1) for an integer seed
export const rnd = (n) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

function hexToRgb(h) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function mix(a, b, t) {
  const A = hexToRgb(a), B = hexToRgb(b);
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`;
}
export const lighten = (c, t) => mix(c, '#FFFFFF', t);
export const darken = (c, t) => mix(c, '#000000', t);
export function rgba(hex, a) { const [r, g, b] = hexToRgb(hex); return `rgba(${r},${g},${b},${a})`; }

export function rrect(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function ellipse(ctx, x, y, rx, ry, rot = 0) {
  ctx.beginPath();
  ctx.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), rot, 0, Math.PI * 2);
}

// The safe area (brand/brand.json): text, faces and the things the video is about stay inside it.
export const SAFE = { x0: 60, x1: 918, y0: 290, y1: 1600 };
// The emoji are 256 px Fluent pictures: drawn bigger they go soft, so nothing asks for more than this.
// (A pop's overshoot goes about 12 % over for a tenth of a second; the check allows that.)
export const EMOJI_MAX = 256;

// ---------- the probe: what a frame drew, for the engine's checks (make.py reads it through render.mjs)
// Every picture drawn with drawImg and every box given to probeBox is recorded in canvas pixels with its role:
//   prop    a thing the video is about (the gag's things, the word pictures): inside the safe area, never overlapping
//   decor   scenery (boats, palms): must not overlap a prop
//   card    pictures inside cards (they move with the card)
//   letter  the two letter characters
//   mark    something new on screen that is not a picture (a card's text, a burst, a world, a pose)
// `group` joins things drawn as one (Unni in her cradle, the bee in its tree): they may overlap each other.
export const probe = { on: false, items: [], role: 'prop', group: null, alphaMul: 1, layer: null };
export function probeReset() { probe.items = []; probe.role = 'prop'; probe.group = null; probe.alphaMul = 1; probe.layer = null; }
// run fn with a role and group for everything it draws
export function asRole(role, group, fn) {
  const r = probe.role, g = probe.group;
  probe.role = role; probe.group = group;
  try { return fn(); } finally { probe.role = r; probe.group = g; }
}
// a box in the current transform's space (x0, y0)-(x1, y1), recorded in canvas pixels
export function probeBox(ctx, name, x0, y0, x1, y1, o = {}) {
  if (!probe.on) return;
  const m = ctx.getTransform();
  const pts = [[x0, y0], [x1, y0], [x0, y1], [x1, y1]].map(([x, y]) => [m.a * x + m.c * y + m.e, m.b * x + m.d * y + m.f]);
  const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
  probe.items.push({ name, role: o.role ?? probe.role, group: o.group ?? probe.group ?? null, layer: probe.layer,
    alpha: +(ctx.globalAlpha * probe.alphaMul * (o.alpha ?? 1)).toFixed(3),
    box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].map(v => Math.round(v)), ...(o.extra || {}) });
}
// something new on screen that is not a picture (a card's text, a burst, a pose); alpha is how visible it is
export function probeMark(name, alpha = 1, o = {}) {
  if (!probe.on || alpha <= 0) return;
  probe.items.push({ name, role: 'mark', alpha: +(alpha * probe.alphaMul).toFixed(3), ...o });
}

// where a picture's visible pixels are (its alpha box), in 0..1 of its size; worked out once per picture
function visibleBox(img) {
  if (img._vis) return img._vis;
  try {
    const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0);
    const d = x.getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = 0, y1 = 0;
    for (let y = 0; y < h; y++) for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 40) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    img._vis = x1 > x0 ? [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h] : [0, 0, 1, 1];
  } catch (e) { img._vis = [0, 0, 1, 1]; }
  return img._vis;
}
const imgName = (img) => decodeURIComponent((img.src || '').split('/').pop().replace(/\.\w+$/, ''));

// an image centred on (x, y), `size` px across its longer side, never more than the picture's own size (a bigger
// picture is blurry: draw a bigger thing with the vector props in props2.js instead)
export function drawImg(ctx, img, x, y, size, rot = 0, alpha = 1) {
  if (!img || size <= 0 || alpha <= 0) return;
  size = Math.min(size, Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const s = size / Math.max(img.width, img.height);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  const w = img.width * s, h = img.height * s;
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  if (probe.on) {
    const m = ctx.getTransform(), v = visibleBox(img);
    // how many screen pixels each of the picture's own pixels covers (over 1: drawn bigger than it is)
    const nat = Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height);
    const up = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d)) * size / nat;
    const k = Math.max(Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    probeBox(ctx, imgName(img), -w / 2 + v[0] * w, -h / 2 + v[1] * h, -w / 2 + v[2] * w, -h / 2 + v[3] * h, { extra: { up: +up.toFixed(3), img: 1, drawn: Math.round(size * k) } });
  }
  ctx.restore();
}

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => { visibleBox(i); res(i); }; i.onerror = () => rej(new Error('image ' + src)); i.src = src; });
}
