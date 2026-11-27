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

// an image centred on (x, y), `size` px across its longer side
export function drawImg(ctx, img, x, y, size, rot = 0, alpha = 1) {
  if (!img || size <= 0 || alpha <= 0) return;
  const s = size / Math.max(img.width, img.height);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(x, y);
  if (rot) ctx.rotate(rot);
  ctx.drawImage(img, -img.width * s / 2, -img.height * s / 2, img.width * s, img.height * s);
  ctx.restore();
}

export function loadImage(src) {
  return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('image ' + src)); i.src = src; });
}
