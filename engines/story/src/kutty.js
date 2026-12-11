// Kutty Phonics on the phone (Part 2), drawn on the phone's UI canvas (540 x 1170) from the app's own layout code and
// art (copied into assets/kp, read only at the source eng_fon/app): world 1 (Backwaters) scenery and map, the lesson
// for s with Naina Teacher (intro, "Your turn!" with the listening parrot, tracing), the grown-ups' weekly progress
// card and its Share button. Plus the generic chat on Papa's phone (no messaging-app brand).
// App colours: lib/ui/theme.dart (K). App font: Baloo Chettan 2; letters: Andika (single-storey a).
import { rrect } from './textures.js';

export const K = {
  leaf: '#22B573', leafDark: '#128A55', teal: '#0FB5AE', mango: '#FFC23C', mangoDark: '#E59A00', hibiscus: '#FF4F70',
  hibiscusDark: '#D62E52', sky: '#48B6FF', skyDark: '#1F86D6', royal: '#7B4BFF', royalDark: '#5426D6', cream: '#FFF7E8',
  ink: '#2B2350', inkSoft: '#5D5683', vowel: '#FF3D5F', consonant: '#2F6BFF', silent: '#B0A8D0', line: '#EADFCA',
};
// world 1 Backwaters (WorldTheme.all[0])
const W1 = { skyTop: '#6FD3FF', skyBottom: '#CFF4FF', far: '#7CCB8A', near: '#3DBE6C', ground: '#2FA35A', water: '#19B4C6', accent: K.teal, accentDark: '#07867F', decor: ['palm_tree', 'canoe', 'lotus', 'sailboat', 'tropical_fish', 'coconut'] };

export const B = (px, w = 700) => `${w} ${px}px Baloo, sans-serif`;
export const LET = (px) => `700 ${px}px Andika, sans-serif`;

// ---------------------------------------------------------------- the app's emoji (Microsoft Fluent, MIT), copied
const EMOJI = ['parrot', 'clapping_hands', 'woman_teacher', 'spiral_calendar', 'writing_hand', 'open_book', 'sparkles', 'books', 'people_hugging', 'coin', 'balloon', 'puzzle_piece', 'light_bulb', 'palm_tree', 'canoe', 'lotus', 'sailboat', 'tropical_fish', 'coconut', 'sun_with_face', 'tiger_face', 'ant', 'star',
  // phone-problem: the other seven worlds' map decorations (WorldTheme.all decor), the Word Train, the cartoon feed
  'mountain', 'herb', 'teacup_without_handle', 'leafy_green', 'cloud', 'seedling', 'beach_with_umbrella', 'spiral_shell', 'crab', 'sunrise',
  'deciduous_tree', 'elephant', 'butterfly', 'peacock', 'umbrella', 'fireworks', 'long_drum', 'diya_lamp', 'party_popper', 'chequered_flag',
  'water_wave', 'trophy', 'hibiscus', 'sunflower', 'blossom', 'banana', 'performing_arts', 'crescent_moon', 'glowing_star', 'crown', 'magic_wand',
  'locomotive', 'cooking', 'unicorn', 't-rex', 'dragon', 'automobile', 'rocket', 'teddy_bear', 'robot', 'octopus', 'rainbow', 'ice_cream',
  'lollipop', 'sauropod', 'monkey_face', 'dolphin',
  // sheep-sea: the ship picture card
  'ship', 'ewe',
  // the flat lesson screen and the story formats' badges
  'man_teacher', 'red_question_mark', 'magnifying_glass_tilted_left', 'check_mark_button', 'zzz', 'trophy', '1st_place_medal', 'chequered_flag', 'paw_prints', 'footprints', 'crescent_moon', 'glowing_star', 'party_popper', 'magic_wand', 'christmas_tree', 'wrapped_gift', 'bell', 'candle', 'birthday_cake'];
const IMG = {};
await Promise.all(EMOJI.map(n => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = () => { console.error('missing emoji ' + n); res(); }; im.src = `/assets/emoji/${n}.webp`; IMG[n] = im; })));
// any other app picture a story needs (cards, the lesson's keyword picture): load them before the first frame
export async function loadEmoji(names) {
  await Promise.all([...new Set(names)].filter(n => n && !IMG[n]).map(n => new Promise((res) => { const im = new Image(); im.onload = res; im.onerror = () => { console.error('missing emoji ' + n); res(); }; im.src = `/assets/emoji/${n}.webp`; IMG[n] = im; })));
}
await Promise.all([B(40, 600), B(40, 700), B(40, 800), LET(40)].map(f => document.fonts.load(f, 'Aa സ് ക്ക')));
export function emoji(g, name, x, y, size) { const im = IMG[name]; if (im && im.width) g.drawImage(im, x - size / 2, y - size / 2, size, size); }

const lerpC = (a, b, k) => { const p = (h) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)); const A = p(a), C = p(b); return `rgb(${A.map((v, i) => Math.round(v + (C[i] - v) * k)).join(',')})`; };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (k) => 1 - (1 - clamp(k)) ** 3;
// flutter's Curves.elasticOut (period 0.4)
const elastic = (k) => { k = clamp(k); if (k === 0 || k === 1) return k; return Math.pow(2, -10 * k) * Math.sin((k - 0.1) * 2 * Math.PI / 0.4) + 1; };

// ---------------------------------------------------------------- pieces shared by the screens
export function statusBar(g, W, time = '5:40', dark = true) {
  g.fillStyle = dark ? K.ink : '#fff'; g.font = B(30, 700); g.textAlign = 'left'; g.fillText(time, 46, 52);
  // signal bars, wifi arcs, battery (plain shapes)
  const x = W - 150, y = 50;
  for (let i = 0; i < 4; i++) { g.fillRect(x + i * 9, y - 6 - i * 4, 6, 6 + i * 4); }
  g.lineWidth = 3.4; g.strokeStyle = g.fillStyle; g.lineCap = 'round';
  for (let i = 0; i < 3; i++) { g.beginPath(); g.arc(x + 62, y + 1, 6 + i * 6, -Math.PI * 0.75, -Math.PI * 0.25); g.stroke(); }
  rrect(g, x + 86, y - 18, 40, 20, 6); g.stroke(); g.fillRect(x + 90, y - 14, 30, 12); g.fillRect(x + 128, y - 11, 3, 7);
}
function shadowed(g, fn, { blur = 12, y = 5, col = 'rgba(43,35,80,0.25)' } = {}) { g.save(); g.shadowColor = col; g.shadowBlur = blur; g.shadowOffsetY = y; fn(); g.restore(); }
function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fillStyle = fill; g.fill(); }
// RoundButton: a coloured circle with a darker rim below (candy), white icon
function roundButton(g, x, y, r, col, dark, icon) {
  circle(g, x, y + r * 0.12, r, dark); circle(g, x, y, r, col);
  g.strokeStyle = '#fff'; g.fillStyle = '#fff'; g.lineWidth = r * 0.16; g.lineCap = 'round'; g.lineJoin = 'round';
  const s = r * 0.36;
  if (icon === 'x') { g.beginPath(); g.moveTo(x - s, y - s); g.lineTo(x + s, y + s); g.moveTo(x + s, y - s); g.lineTo(x - s, y + s); g.stroke(); }
  if (icon === 'back') { g.beginPath(); g.moveTo(x + s, y); g.lineTo(x - s, y); g.moveTo(x - s * 0.1, y - s * 0.9); g.lineTo(x - s, y); g.lineTo(x - s * 0.1, y + s * 0.9); g.stroke(); }
  if (icon === 'speaker') { g.beginPath(); g.moveTo(x - s * 1.0, y - s * 0.45); g.lineTo(x - s * 0.45, y - s * 0.45); g.lineTo(x + s * 0.1, y - s); g.lineTo(x + s * 0.1, y + s); g.lineTo(x - s * 0.45, y + s * 0.45); g.lineTo(x - s * 1.0, y + s * 0.45); g.closePath(); g.fill(); g.lineWidth = r * 0.1; g.beginPath(); g.arc(x + s * 0.2, y, s * 0.6, -0.8, 0.8); g.stroke(); g.beginPath(); g.arc(x + s * 0.2, y, s * 1.05, -0.8, 0.8); g.stroke(); }
  if (icon === 'home') { g.beginPath(); g.moveTo(x - s, y); g.lineTo(x, y - s); g.lineTo(x + s, y); g.lineTo(x + s * 0.7, y); g.lineTo(x + s * 0.7, y + s * 0.9); g.lineTo(x - s * 0.7, y + s * 0.9); g.lineTo(x - s * 0.7, y); g.closePath(); g.fill(); }
}
// CandyButton: a pill with a darker base, label white
function candy(g, x, y, w, h, col, dark, label, { size = 27, arrow = false, icon = null, scale = 1 } = {}) {
  g.save(); g.translate(x + w / 2, y + h / 2); g.scale(scale, scale); g.translate(-w / 2, -h / 2);
  g.fillStyle = dark; rrect(g, 0, 6, w, h, Math.min(26, h / 2)); g.fill();
  g.fillStyle = col; rrect(g, 0, 0, w, h, Math.min(26, h / 2)); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.18)'; rrect(g, 6, 4, w - 12, h * 0.42, h * 0.2); g.fill();
  g.fillStyle = '#fff'; g.font = B(size, 800); g.textAlign = 'center'; g.textBaseline = 'middle';
  let tx = w / 2;
  if (arrow) tx -= size * 0.45;
  if (icon === 'share') {
    tx += size * 0.6;
    const ix = w / 2 - g.measureText(label).width / 2 - size * 0.25, iy = h / 2;
    g.strokeStyle = '#fff'; g.lineWidth = 3.5;
    for (const [px, py] of [[ix - 12, iy], [ix + 6, iy - 10], [ix + 6, iy + 10]]) circle(g, px, py, 5.2, '#fff');
    g.beginPath(); g.moveTo(ix - 12, iy); g.lineTo(ix + 6, iy - 10); g.moveTo(ix - 12, iy); g.lineTo(ix + 6, iy + 10); g.stroke();
  }
  g.fillText(label, tx, h / 2 + 2);
  if (arrow) { const ax = tx + g.measureText(label).width / 2 + size * 0.55, ay = h / 2 + 1; g.strokeStyle = '#fff'; g.lineWidth = size * 0.13; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(ax - size * 0.4, ay); g.lineTo(ax + size * 0.4, ay); g.moveTo(ax + size * 0.05, ay - size * 0.35); g.lineTo(ax + size * 0.4, ay); g.lineTo(ax + size * 0.05, ay + size * 0.35); g.stroke(); }
  g.textBaseline = 'alphabetic';
  g.restore();
}
// ScreenTitle: white Baloo 800 with a dark ink outline
function screenTitle(g, text, x, y, size, align = 'center') {
  g.font = B(size, 800); g.textAlign = align; g.lineJoin = 'round';
  g.strokeStyle = 'rgba(43,35,80,0.85)'; g.lineWidth = size * 0.17; g.strokeText(text, x, y);
  g.save(); g.shadowColor = 'rgba(43,35,80,0.35)'; g.shadowOffsetY = 3; g.shadowBlur = 8; g.fillStyle = '#fff'; g.fillText(text, x, y); g.restore();
}
function wrapLines(g, text, maxW) {
  const words = text.split(' '), out = []; let cur = '';
  for (const w of words) { const n = cur ? cur + ' ' + w : w; if (g.measureText(n).width > maxW && cur) { out.push(cur); cur = w; } else cur = n; }
  if (cur) out.push(cur);
  return out;
}

// ---------------------------------------------------------------- world scenery (lib/ui/widgets/scene.dart, ScenePainter)
function hills(g, w, y, amp, freq, phase, s, toBottom) {
  g.beginPath(); g.moveTo(0, toBottom ?? y + amp * 4);
  for (let x = 0; x <= w + 8; x += 8) g.lineTo(x, y - amp * (Math.sin(x / w * Math.PI * freq + phase + s) * 0.6 + Math.sin(x / w * Math.PI * freq * 2.3 + s) * 0.4));
  g.lineTo(w, toBottom ?? y + amp * 40); g.lineTo(0, toBottom ?? y + amp * 40); g.closePath(); g.fill();
}
// one path for the whole cloud, each puff its own sub-path, filled once: the base strip was a rounded rect with a radius
// bigger than half its height (its corners curled into thin tails under the cloud), filled a second time over the
// half-white puffs, so the clouds showed seams and "stray drips" (the reviewer, 2026-12-11)
function cloud(g, x, y, r) {
  const puff = (cx, cy, rr) => { g.moveTo(cx + rr, cy); g.arc(cx, cy, rr, 0, Math.PI * 2); };
  g.beginPath(); puff(x, y, r); puff(x + r * 0.9, y + r * 0.2, r * 0.8); puff(x - r * 0.9, y + r * 0.25, r * 0.7);
  g.roundRect(x - r * 1.5, y, r * 3.1, r * 0.85, r * 0.42);
  g.fill('nonzero');
}
export function scenery(g, w, h, t = 0, { horizon = 0.58, water = 0.55, seed = 1, sunAt = null, cloudY = null } = {}) {
  const T = W1, v = t / 40;
  let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, T.skyTop); gr.addColorStop(1, T.skyBottom); g.fillStyle = gr; g.fillRect(0, 0, w, h);
  const hy = h * horizon, unit = Math.min(w, h);
  const sun = sunAt || [w * 0.8, hy * 0.28], sr = unit * 0.075;
  if (sunAt !== false) {
  g.fillStyle = 'rgba(255,224,102,0.25)'; g.beginPath(); g.arc(sun[0], sun[1], sr * (1.9 + 0.08 * Math.sin(v * Math.PI * 8)), 0, 7); g.fill();
  circle(g, sun[0], sun[1], sr, '#FFD43B');
  }
  g.fillStyle = 'rgba(255,255,255,0.85)';
  // cloudY: the clouds' heights (px) when a screen needs them clear of its content (the app screen: above the game bar)
  const ys = cloudY || [0, 1, 2, 3].map(k => hy * (0.12 + 0.13 * k));
  ys.forEach((cy, k) => { const sp = 0.5 + k * 0.17; const x = (((v * sp + k * 0.29) % 1.3) - 0.15) * w; cloud(g, x, cy, unit * (0.05 + 0.012 * Math.min(k, 3))); });
  g.fillStyle = T.far; hills(g, w, hy, unit * 0.11, 2.2, 0.7, seed * 1.0);
  g.fillStyle = T.near; hills(g, w, hy + unit * 0.05, unit * 0.07, 3.1, 0.2, seed * 2.0);
  const wt = hy + unit * 0.06, wb = wt + (h - wt) * water;
  gr = g.createLinearGradient(0, wt, 0, wb); gr.addColorStop(0, lerpC(T.water, '#ffffff', 0.25)); gr.addColorStop(1, T.water);
  g.fillStyle = gr; g.fillRect(0, wt, w, wb - wt + 2);
  g.strokeStyle = 'rgba(255,255,255,0.35)'; g.lineWidth = Math.max(1.5, unit * 0.006); g.lineCap = 'round';
  for (let row = 0; row < 4; row++) {
    const y = wt + (wb - wt) * (0.2 + row * 0.2); g.beginPath();
    for (let x = -20; x < w + 20; x += 6) { const yy = y + Math.sin((x / w * 6 + v * Math.PI * 2 * (row % 2 ? -2 : 3)) + row) * unit * 0.008; x === -20 ? g.moveTo(x, yy) : g.lineTo(x, yy); }
    g.stroke();
  }
  g.fillStyle = T.ground; hills(g, w, wb, unit * 0.02, 4.0, 1.3, seed * 3.0, h);
}

// ---------------------------------------------------------------- Naina Teacher (TeacherAvatar: woman_teacher in a hibiscus ring)
function teacher(g, x, y, s, t, talking) {
  if (talking) for (let k = 0; k < 2; k++) {
    const p = ((t / 0.9) + k * 0.5) % 1;
    g.strokeStyle = `rgba(255,79,112,${(1 - p) * 0.5})`; g.lineWidth = 3; g.beginPath(); g.arc(x, y, s / 2 * (1 + 0.3 * p), 0, 7); g.stroke();
  }
  g.save(); g.translate(x, y); if (talking) { g.rotate(Math.sin(t / 0.9 * Math.PI * 4) * 0.05); const sc = 1 + Math.abs(Math.sin(t / 0.9 * Math.PI * 6)) * 0.04; g.scale(sc, sc); }
  shadowed(g, () => circle(g, 0, 0, s / 2, '#fff'), { col: 'rgba(255,79,112,0.35)', blur: 12, y: 5 });
  const gr = g.createRadialGradient(0, 0, 0, 0, 0, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(1, lerpC(K.hibiscus, '#ffffff', 0.75));
  circle(g, 0, 0, s / 2, gr);
  g.strokeStyle = K.hibiscus; g.lineWidth = s * 0.05; g.beginPath(); g.arc(0, 0, s / 2 - s * 0.025, 0, 7); g.stroke();
  emoji(g, 'woman_teacher', 0, 0, s * 0.78);
  g.restore();
}
// SpeechBubble with its tail curving down to the teacher (bottom-left)
function bubble(g, x, y, text, { maxW = 330, size = 22, alpha = 1 } = {}) {
  g.save(); g.globalAlpha = alpha;
  g.font = B(size, 600);
  const lines = wrapLines(g, text, maxW - size * 1.8);
  const lh = size * 1.3, w = Math.min(maxW, Math.max(...lines.map(l => g.measureText(l).width)) + size * 1.8), h = lines.length * lh + size * 1.3;
  const k = size / 18;
  g.beginPath(); rrect(g, x, y - h, w, h, 22 * k);
  g.moveTo(x, y - 36 * k); g.quadraticCurveTo(x - 2 * k, y - 8 * k, x - 15 * k, y + 5 * k); g.quadraticCurveTo(x + 8 * k, y + 3 * k, x + 30 * k, y); g.closePath();
  shadowed(g, () => { g.fillStyle = '#fff'; g.fill(); }, { blur: 6, y: 2, col: 'rgba(43,35,80,0.35)' });
  g.fillStyle = K.ink; g.textAlign = 'left';
  lines.forEach((l, i) => g.fillText(l, x + size * 0.9, y - h + size * 0.6 + lh * (i + 0.78)));
  g.restore();
}
// the lesson's top bar (GameFrame): close, progress with a star, replay
function gameBar(g, W, progress = 0.1) {
  const y = 112;
  roundButton(g, 52, y, 30, K.hibiscus, K.hibiscusDark, 'x');
  roundButton(g, W - 52, y, 30, K.sky, K.skyDark, 'speaker');
  g.fillStyle = 'rgba(255,255,255,0.6)'; rrect(g, 98, y - 14, W - 196, 28, 14); g.fill();
  if (progress > 0) { g.fillStyle = '#FFA43A'; rrect(g, 98, y - 14, Math.max(28, (W - 196) * progress), 28, 14); g.fill(); }
  circle(g, 112 + (W - 224) * progress * 0.0, y, 13, '#fff'); emoji(g, 'star', 112, y, 20);
}
// the letter s (Grapheme, Andika, consonant blue) on its white card
function heroCard(g, cx, cy, size, { scale = 1, rot = 0, glow = 0, text = 's', color = K.consonant } = {}) {
  g.save(); g.translate(cx, cy); g.rotate(rot); g.scale(scale, scale);
  if (text.length > 2) size *= 2 / text.length + 0.15;
  // the card fits the letters' own ink: "ai" (its dot) and tall letters (b, d, h, k, l, t) touched the card's top
  // border with a fixed height (the hunt test of 2026-12-11); the ink is centred on the card
  g.font = LET(size); g.textBaseline = 'alphabetic';
  const m = g.measureText(text), tw = m.width;
  const asc = m.actualBoundingBoxAscent || size * 0.7, desc = m.actualBoundingBoxDescent || 0;
  const w = tw + size * 0.38, h = Math.max(size * 1.05, asc + desc + size * 0.32);
  shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, -w / 2, -h / 2, w, h, size * 0.26); g.fill(); }, { blur: 20, y: 10, col: 'rgba(43,35,80,0.22)' });
  g.strokeStyle = color; g.lineWidth = size * 0.04; rrect(g, -w / 2, -h / 2, w, h, size * 0.26); g.stroke();
  if (glow) { g.strokeStyle = `rgba(255,194,60,${glow})`; g.lineWidth = size * 0.06; rrect(g, -w / 2 - 8, -h / 2 - 8, w + 16, h + 16, size * 0.3); g.stroke(); }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(text, 0, (asc - desc) / 2);
  g.restore();
  return { w, h };
}

export const INTRO_ML = 'ഇതാ നമ്മുടെ പുതിയ കൂട്ടുകാരൻ, S എന്ന അക്ഷരം! ഇതിന്റെ ശബ്ദം കേട്ടോളൂ.';
// lesson for s. step: 'intro' | 'repeat' | 'trace'. lt = time in the step (s).
//   intro:  { talk } Naina speaking (rings + bubble)
//   repeat: { turn: 0..1 "Your turn!" lit, level: -60..-20 dBFS voice, clap: 0..1 time since the clap (0 none) }
//   trace:  { k: 0..1 ink along the s, finger: [x, y] canvas point or null, done: bool }
export function lessonUI(g, W, H, { step = 'intro', lt = 0, t = 0, talk = false, turn = 0, level = -60, clap = 0, k = 0, finger = null, next = false, time = '5:40', sound = null, bubble: showBubble = true } = {}) {
  const SG = sound ? sound.g.replace('_', '\u2009_\u2009') : 's', SC = sound ? (sound.vowel ? K.vowel : K.consonant) : K.consonant;
  const SML = sound ? sound.ml : 'സ്', SINTRO = sound ? sound.intro_ml : INTRO_ML;
  scenery(g, W, H, t);
  statusBar(g, W, time);
  gameBar(g, W, step === 'intro' ? 0.0 : step === 'repeat' ? 0.17 : 0.66);
  const u = W / 440;
  if (step === 'intro') {
    const s = elastic(lt / 1.1), rot = -0.1 * (1 - ease(lt / 1.1));
    heroCard(g, W / 2, H * 0.4, 150 * u, { scale: 0.2 + 0.8 * s, rot, text: SG, color: SC });
    const pa = clamp((lt - 0.8) / 0.4);
    if (pa > 0) {
      g.save(); g.globalAlpha = pa; const py = H * 0.4 + 128 * u + (1 - pa) * 20;
      g.font = B(16 * u, 600); const a = g.measureText('In Malayalam  ').width; g.font = B(30 * u, 800); const b = g.measureText(SML).width;
      const pw = a + b + 32 * u, ph = 50 * u;
      g.fillStyle = K.hibiscus; rrect(g, W / 2 - pw / 2, py - ph / 2, pw, ph, 30); g.fill();
      g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
      g.font = B(16 * u, 600); g.fillText('In Malayalam  ', W / 2 - pw / 2 + 16 * u, py + 2);
      g.font = B(30 * u, 800); g.fillText(SML, W / 2 - pw / 2 + 16 * u + a, py + 4);
      g.textBaseline = 'alphabetic'; g.restore();
    }
    // the sound's keyword picture and word under the pill (the lesson shows these next)
    if (sound && sound.kwPic) {
      const qa = clamp((lt - 1.2) / 0.4); if (qa > 0) {
        g.save(); g.globalAlpha = qa; const cy2 = H * 0.4 + 230 * u;
        shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, W / 2 - 120 * u, cy2 - 46 * u, 240 * u, 92 * u, 26 * u); g.fill(); }, { blur: 12, y: 5 });
        emoji(g, sound.kwPic, W / 2 - 72 * u, cy2, 66 * u);
        g.font = LET(40 * u); g.textAlign = 'left'; g.textBaseline = 'middle';
        const i = sound.kwWord.indexOf(sound.g.split('_')[0]); let x = W / 2 - 30 * u;
        const parts = i >= 0 ? [[sound.kwWord.slice(0, i), K.ink], [sound.kwWord.slice(i, i + sound.g.split('_')[0].length), SC], [sound.kwWord.slice(i + sound.g.split('_')[0].length), K.ink]] : [[sound.kwWord, K.ink]];
        for (const [txt, col] of parts) { if (!txt) continue; g.fillStyle = col; g.fillText(txt, x, cy2 + 2); x += g.measureText(txt).width; }
        g.textBaseline = 'alphabetic'; g.restore();
      }
    }
    if (showBubble && (talk || lt > 0.3)) bubble(g, 108 * u, H - 92 * u, SINTRO, { maxW: 292 * u, size: 18 * u, alpha: clamp((lt - 0.3) / 0.3) });
  } else if (step === 'repeat') {
    const cy = H * 0.43;
    heroCard(g, W / 2 - 100 * u, cy, 150 * u * 0.8, { text: SG, color: SC });
    const px = W / 2 + 95 * u, size = 110 * u, pcy = cy - 18 * u;
    // AnimatedOpacity (300 ms): 1 while it is her turn, 0.35 otherwise (the clap shows once her turn is over)
    g.save(); g.globalAlpha = 0.35 + 0.65 * turn;
    if (turn > 0.5) { const p = (lt / 0.9) % 1; circle(g, px, pcy, 75 * u * (0.7 + 0.5 * p), `rgba(34,181,115,${0.3 * (1 - p)})`); }
    const grow = 1 + 0.35 * clamp((level + 55) / 35);
    circle(g, px, pcy, size / 2 * grow, K.leaf);
    if (clap > 0) { const sc = 0.4 + 0.6 * elastic(clap / 0.6); emoji(g, 'clapping_hands', px, pcy, size * 0.64 * sc * grow); }
    else emoji(g, 'parrot', px, pcy, size * 0.67 * grow);
    screenTitle(g, 'Your turn!', px, pcy + 110 * u, 28 * u);
    g.restore();
  } else if (step === 'trace') {
    traceBoard(g, W, H, { k, finger, t, done: false });
  }
  if (step !== 'trace') teacher(g, 52 * u, H - 52 * u, 84 * u, t, talk);
  if (next) candy(g, W - 14 * u - 150 * u, H - 14 * u - 58 * u, 150 * u, 52 * u, K.leaf, K.leafDark, 'Next', { size: 22 * u, arrow: true });
}

// ---------------------------------------------------------------- tracing (lib/ui/games/trace.dart: Strokes, _TracePainter)
const SW = 100, SH = 135;
function catmull(xy) {
  const p = []; for (let i = 0; i < xy.length; i += 2) p.push([xy[i], xy[i + 1]]);
  const out = [p[0]];
  for (let k = 0; k < p.length - 1; k++) {
    const p0 = p[Math.max(0, k - 1)], p1 = p[k], p2 = p[k + 1], p3 = p[Math.min(p.length - 1, k + 2)];
    for (let j = 1; j <= 8; j++) {
      const t = j / 8, t2 = t * t, t3 = t2 * t;
      out.push([0, 1].map(i => (p1[i] * 2 + (p2[i] - p0[i]) * t + (p0[i] * 2 - p1[i] * 5 + p2[i] * 4 - p3[i]) * t2 + (p1[i] * 3 - p0[i] - p2[i] * 3 + p3[i]) * t3) * 0.5));
    }
  }
  return out;
}
export const S_STROKE = catmull([68, 49, 60, 43.5, 49, 42, 37, 44.5, 31, 51.5, 33, 60, 42, 66, 58, 74, 67, 81, 69.5, 90, 63, 98, 50, 100.5, 37, 99, 30, 93]);
// the board box on the canvas (the panel under the row of letters)
export function traceBox(W, H) {
  const u = W / 440;
  const top = 160 + 56 * u, bottom = H - 64 * u, left = 12 * u, right = W - 12 * u;
  const bw = right - left - 16 * u, bh = bottom - top - 16 * u;
  const sc = Math.min(bw / SW, bh / SH) * 0.92;
  const w = SW * sc, h = SH * sc, cx = (left + right) / 2, cy = (top + bottom) / 2;
  return { panel: [left, top, right - left, bottom - top], x: cx - w / 2, y: cy - h / 2, w, h };
}
// the point of the s stroke at k (0..1 along its length), canvas px
export function tracePoint(W, H, k) {
  const b = traceBox(W, H), pts = S_STROKE;
  const L = [0]; for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const d = clamp(k) * L[L.length - 1]; let i = 1; while (i < L.length - 1 && L[i] < d) i++;
  const f = (d - L[i - 1]) / (L[i] - L[i - 1] || 1);
  const p = [pts[i - 1][0] + (pts[i][0] - pts[i - 1][0]) * f, pts[i - 1][1] + (pts[i][1] - pts[i - 1][1]) * f];
  return [b.x + p[0] / SW * b.w, b.y + p[1] / SH * b.h, i];
}
function traceBoard(g, W, H, { k = 0, finger = null, t = 0 }) {
  const u = W / 440, b = traceBox(W, H);
  // the row of letters above the board
  g.font = LET(40 * u); g.fillStyle = K.consonant; g.textAlign = 'center'; g.fillText('s', W / 2, 160 + 44 * u);
  const [px, py, pw, ph] = b.panel;
  shadowed(g, () => { g.fillStyle = 'rgba(255,255,255,0.92)'; rrect(g, px, py, pw, ph, 26 * u); g.fill(); });
  const P = (q) => [b.x + q[0] / SW * b.w, b.y + q[1] / SH * b.h];
  const unit = b.w / SW;
  g.strokeStyle = 'rgba(43,35,80,0.12)'; g.lineWidth = 2;
  for (const y of [0, 42, 100]) { const yy = b.y + y / SH * b.h; g.beginPath(); g.moveTo(b.x - 20, yy); g.lineTo(b.x + b.w + 20, yy); g.stroke(); }
  g.strokeStyle = 'rgba(255,61,95,0.25)'; g.lineWidth = 2.5; { const yy = b.y + 100 / SH * b.h; g.beginPath(); g.moveTo(b.x - 20, yy); g.lineTo(b.x + b.w + 20, yy); g.stroke(); }
  const gw = 16 * unit;
  const path = (n = S_STROKE.length) => { g.beginPath(); S_STROKE.slice(0, n).forEach((q, i) => { const [x, y] = P(q); i ? g.lineTo(x, y) : g.moveTo(x, y); }); };
  g.lineCap = 'round'; g.lineJoin = 'round';
  path(); g.strokeStyle = 'rgba(43,35,80,0.12)'; g.lineWidth = gw + 5; g.stroke();
  path(); g.strokeStyle = '#fff'; g.lineWidth = gw; g.stroke();
  const [hx, hy, idx] = tracePoint(W, H, k);
  if (k > 0.004) {
    const gr = g.createLinearGradient(b.x, b.y, b.x + b.w, b.y + b.h); gr.addColorStop(0, K.consonant); gr.addColorStop(1, lerpC(K.consonant, K.royal, 0.4));
    path(idx); g.lineTo(hx, hy); g.strokeStyle = gr; g.lineWidth = gw * 0.72; g.stroke();
  }
  if (k < 0.999) {
    const dot = gw * 0.62;
    circle(g, hx, hy, dot, K.leaf); g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.arc(hx, hy, dot, 0, 7); g.stroke();
    g.fillStyle = '#fff'; g.font = B(gw * 0.7, 800); g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('1', hx, hy + 2); g.textBaseline = 'alphabetic';
  }
  // sparkly finger trail (mango dots behind the fingertip)
  if (finger) for (let j = 0; j < 8; j++) { const q = tracePoint(W, H, Math.max(0, k - j * 0.012)); g.fillStyle = `rgba(255,194,60,${(1 - j / 8) * 0.6})`; circle(g, q[0], q[1], 3 + (8 - j) * 0.25, g.fillStyle); }
}

// ---------------------------------------------------------------- the world 1 map (map_screen.dart: section, nodes, banner)
export function mapUI(g, W, H, { t = 0, tap = -1, time = '5:38', done = 3, scroll = 300 } = {}) {
  const u = W / 440, T = W1;
  let gr = g.createLinearGradient(0, H, 0, 0); gr.addColorStop(0, T.ground); gr.addColorStop(0.5, lerpC(T.near, T.ground, 0.3)); gr.addColorStop(1, lerpC(T.near, T.skyBottom, 0.25));
  g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.fillStyle = 'rgba(255,255,255,0.07)';
  const R = (i) => (Math.sin(i * 127.1) * 43758.5453) % 1 + 1 - Math.floor((Math.sin(i * 127.1) * 43758.5453) % 1 + 1);
  for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse(R(k) * W, R(k + 50) * H, (60 + R(k + 9) * 100) * u, (25 + R(k + 3) * 40) * u, 0, 0, 7); g.fill(); }
  // the river beside the path
  g.strokeStyle = 'rgba(25,180,198,0.75)'; g.lineWidth = 46 * u; g.lineCap = 'round'; g.beginPath();
  for (let y = H; y >= -20; y -= 20) { const x = W * (0.1 + 0.05 * Math.sin(y / 140)); y === H ? g.moveTo(x, y) : g.lineTo(x, y); }
  g.stroke();
  // nodes: winding up from the bottom (spacing 150 u)
  const sp = 150 * u, amp = Math.min(W * 0.28, 170 * u);
  const nodes = []; for (let i = 0; i < 7; i++) nodes.push([W / 2 + amp * Math.sin(i * 0.95) * (i === 0 ? 0 : 1), H - 230 * u - i * sp + scroll]);
  const pts = [[W / 2, H + 4], ...nodes, [W / 2, -4]];
  const curve = () => { g.beginPath(); g.moveTo(...pts[0]); for (let k = 0; k < pts.length - 1; k++) { const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)]; g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); } };
  g.lineCap = 'round'; curve(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 40 * u; g.stroke();
  curve(); g.strokeStyle = '#FFF3D6'; g.lineWidth = 32 * u; g.stroke();
  g.setLineDash([2, 22 * u]); curve(); g.strokeStyle = 'rgba(34,181,115,0.55)'; g.lineWidth = 7 * u; g.stroke(); g.setLineDash([]);
  // decorations
  [[0.82, 0.78, 'palm_tree', 64], [0.18, 0.56, 'canoe', 56], [0.84, 0.47, 'lotus', 50], [0.2, 0.3, 'sailboat', 58], [0.86, 0.2, 'tropical_fish', 48], [0.16, 0.12, 'coconut', 46]].forEach(([x, y, n, s], i) => emoji(g, n, x * W, y * H + Math.sin(t * 2 + i) * 4 * u, s * u));
  // levels 1..7 of world 1 (curriculum.dart): lesson s, balloon, lesson a, missing sound, lesson t, balloon, memory
  const L = [['lesson', 's'], ['balloon', 2], ['lesson', 'a'], ['puzzle_piece', 4], ['lesson', 't'], ['balloon', 6], ['light_bulb', 7]];
  const CUR = done;
  for (let i = L.length - 1; i >= 0; i--) {
    const [x, y] = nodes[i], size = 66 * u, cur = i === CUR, open = i <= CUR, lesson = L[i][0] === 'lesson';
    if (cur) { const p = (t / 1.6) % 1; circle(g, x, y, size / 2 * 1.45 * (0.8 + 0.45 * p), `rgba(255,194,60,${0.45 * (1 - p)})`); }
    shadowed(g, () => circle(g, x, y, size / 2 + 4 * u, '#fff'), { col: 'rgba(0,0,0,0.28)', blur: 8, y: 5 * u });
    const gg = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
    const cols = !open ? ['#B8B2CF', '#8E87AA'] : cur ? ['#FFD86B', K.mangoDark] : lesson ? [lerpC(K.hibiscus, '#ffffff', 0.2), K.hibiscusDark] : [lerpC(W1.accent, '#ffffff', 0.2), W1.accentDark];
    gg.addColorStop(0, cols[0]); gg.addColorStop(1, cols[1]);
    circle(g, x, y, size / 2, gg);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    if (!open) { // locked until the one before is played
      g.fillStyle = 'rgba(255,255,255,0.9)'; rrect(g, x - 11 * u, y - 4 * u, 22 * u, 17 * u, 3 * u); g.fill();
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4 * u; g.beginPath(); g.arc(x, y - 5 * u, 7 * u, Math.PI, 0); g.stroke();
    } else if (lesson) { g.fillStyle = cur ? K.ink : '#fff'; g.font = LET(size * 0.6); g.fillText(L[i][1], x, y - 3 * u); }
    else { g.fillStyle = cur ? K.ink : '#fff'; g.font = B(size * 0.36, 800); g.fillText(String(L[i][1]), x, y + 2 * u); emoji(g, L[i][0], x + size * 0.42, y - size * 0.4, 28 * u); }
    g.textBaseline = 'alphabetic';
    if (open && !cur) for (let k = 0; k < 3; k++) emoji(g, 'star', x + (k - 1) * 21 * u, y + size / 2 + 12 * u + (k === 1 ? 3 * u : 0), 22 * u);
    if (cur && tap >= 0 && tap < 0.5) { const q = tap / 0.5; circle(g, x, y, size * (0.4 + 0.6 * q), `rgba(255,255,255,${0.5 * (1 - q)})`); }
  }
  // her animal above her level: the parrot in a white circle
  const [ax, ay] = nodes[done]; const bob = Math.sin(t * 3) * 4 * u;
  shadowed(g, () => circle(g, ax, ay - 72 * u + bob, 28 * u, '#fff'));
  emoji(g, 'parrot', ax, ay - 72 * u + bob, 44 * u);
  // the world banner at the entrance
  const bw = 300 * u, bh = 66 * u, bx = W / 2 - bw / 2, by = H - 18 * u - bh;
  shadowed(g, () => { g.fillStyle = W1.accent; rrect(g, bx, by, bw, bh, 30 * u); g.fill(); });
  g.strokeStyle = '#fff'; g.lineWidth = 4 * u; rrect(g, bx, by, bw, bh, 30 * u); g.stroke();
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = B(24 * u, 800); g.fillText('World 1  Backwaters', W / 2, by + 31 * u);
  g.font = B(15 * u, 700); g.fillText(`${done * 3} / 48`, W / 2 + 12 * u, by + 54 * u); emoji(g, 'star', W / 2 - 30 * u, by + 49 * u, 18 * u);
  // top: home button and the stars + coins pill
  statusBar(g, W, time, false);
  roundButton(g, 30 * u + 14, 112, 26 * u, K.sky, K.skyDark, 'home');
  shadowed(g, () => { g.fillStyle = 'rgba(255,255,255,0.95)'; rrect(g, 76 * u + 14, 112 - 22 * u, 196 * u, 44 * u, 22 * u); g.fill(); });
  emoji(g, 'star', 100 * u + 14, 112, 26 * u); g.fillStyle = K.ink; g.textAlign = 'left'; g.font = B(19 * u, 800); g.fillText(String(done * 3), 116 * u + 14, 112 + 7 * u);
  emoji(g, 'coin', 160 * u + 14, 112, 24 * u); g.fillStyle = K.mangoDark; g.fillText(String(done * 22), 176 * u + 14, 112 + 7 * u);
}

// ---------------------------------------------------------------- the weekly progress card (ProgressCard, always 360 wide)
// week: 'Ammu's week' card data; drawn at scale 2 for sharpness. Returns a canvas (720 x ~1020).
function letterCard(g, x, y, s, size) {
  shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, x, y, size * 0.9, size, size * 0.22); g.fill(); }, { blur: 5, y: 2, col: 'rgba(43,35,80,0.2)' });
  g.fillStyle = 'aeiou'.includes(s) ? K.vowel : K.consonant; g.font = LET(size * 0.66); g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(s, x + size * 0.45, y + size * 0.46); g.textBaseline = 'alphabetic';
}
const cardCache = new Map();
export function progressCard(d) {
  const key = JSON.stringify(d);
  if (cardCache.has(key)) return cardCache.get(key);
  const S = 2, CW = 360;
  const c = document.createElement('canvas'); c.width = CW * S; c.height = 610 * S;
  const g = c.getContext('2d'); g.scale(S, S);
  g.fillStyle = K.cream; rrect(g, 0, 0, CW, 610, 22); g.fill();
  const P = 14;
  // header: who, which week
  let gr = g.createLinearGradient(P, 0, CW - P, 0); gr.addColorStop(0, K.sky); gr.addColorStop(1, K.royal);
  g.fillStyle = gr; rrect(g, P, P, CW - 2 * P, 76, 16); g.fill();
  circle(g, P + 12 + 26, P + 38, 26, '#fff'); emoji(g, 'parrot', P + 12 + 26, P + 38, 44);
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = B(20, 800); g.fillText(`${d.name}'s week`, P + 76, P + 36);
  g.font = B(14, 600); g.fillStyle = 'rgba(255,255,255,0.9)'; g.fillText(d.range, P + 76, P + 58);
  // three stats
  let y = P + 76 + 10;
  const sw = (CW - 2 * P - 12) / 3;
  [['spiral_calendar', [`${d.days} of 7 days`, 'played']], ['writing_hand', ['Words read', `alone: ${d.words}`]], ['open_book', [`Stories read: ${d.stories}`]]].forEach(([ic, lines], i) => {
    const x = P + i * (sw + 6);
    g.fillStyle = '#fff'; rrect(g, x, y, sw, 70, 14); g.fill();
    if (d.hi === i) { g.strokeStyle = K.mango; g.lineWidth = 3; rrect(g, x + 1.5, y + 1.5, sw - 3, 67, 13); g.stroke(); }
    emoji(g, ic, x + sw / 2, y + 20, 26);
    g.fillStyle = K.ink; g.textAlign = 'center'; g.font = B(12, 600);
    lines.forEach((l, j) => g.fillText(l, x + sw / 2, y + 48 + j * 14 - (lines.length - 1) * 4));
  });
  y += 70;
  const box = (title, icon, h, fn) => {
    y += 10;
    g.fillStyle = '#fff'; rrect(g, P, y, CW - 2 * P, h, 16); g.fill(); g.strokeStyle = K.line; g.lineWidth = 1; rrect(g, P, y, CW - 2 * P, h, 16); g.stroke();
    emoji(g, icon, P + 12 + 11, y + 12 + 11, 22);
    g.fillStyle = K.royal; g.textAlign = 'left'; g.font = B(15, 700); g.fillText(title, P + 12 + 28, y + 12 + 16);
    fn(P + 12, y + 12 + 28); y += h;
  };
  box(d.newSounds.length ? 'New sounds this week' : 'No new sounds this week', 'sparkles', 100, (x, yy) => {
    d.newSounds.forEach((s, i) => letterCard(g, x + i * 37, yy, s, 34));
    g.fillStyle = K.inkSoft; g.font = B(13, 600); g.textAlign = 'left'; g.fillText(`${d.learned} of 48 sounds learned`, x, yy + 52);
    g.fillStyle = K.line; rrect(g, x, yy + 58, CW - 2 * P - 24, 8, 4); g.fill();
    g.fillStyle = K.leaf; rrect(g, x, yy + 58, (CW - 2 * P - 24) * d.learned / 48, 8, 4); g.fill();
  });
  box('Reading', 'books', 84, (x, yy) => {
    const labels = ['Sounds', 'Words', 'Sentences', 'A story'];
    const w = CW - 2 * P - 24, cx = (i) => x + 13 + i * (w - 26) / 3;
    for (let i = 1; i < 4; i++) { g.fillStyle = d.ladder >= i + 1 ? K.leaf : K.line; g.fillRect(cx(i - 1) + 13, yy + 12, cx(i) - cx(i - 1) - 26, 3); }
    labels.forEach((l, i) => {
      const on = d.ladder >= i + 1, here = d.ladder === i + 1;
      circle(g, cx(i), yy + 13, 13, on ? K.leaf : '#fff');
      g.strokeStyle = here ? K.mango : (on ? K.leaf : '#D6CBB4'); g.lineWidth = here ? 3 : 2; g.beginPath(); g.arc(cx(i), yy + 13, 12, 0, 7); g.stroke();
      if (on) { g.strokeStyle = '#fff'; g.lineWidth = 2.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(cx(i) - 5, yy + 13); g.lineTo(cx(i) - 1.5, yy + 17); g.lineTo(cx(i) + 5.5, yy + 9); g.stroke(); }
      g.fillStyle = K.ink; g.font = B(11, 600); g.textAlign = 'center'; g.fillText(l, cx(i), yy + 40);
    });
  });
  box('Practise together', 'woman_teacher', 74, (x, yy) => {
    d.practise.forEach(([s, img, word], i) => { const xx = x + i * 160; letterCard(g, xx, yy - 2, s, 40); emoji(g, img, xx + 60, yy + 18, 30); g.fillStyle = K.ink; g.font = B(14, 700); g.textAlign = 'left'; g.fillText(word, xx + 80, yy + 23); });
  });
  box('5 minutes together', 'people_hugging', 120, (x, yy) => {
    g.textAlign = 'left'; g.fillStyle = K.ink; g.font = B(14, 600);
    wrapLines(g, d.act[0], CW - 2 * P - 24).slice(0, 2).forEach((l, i) => g.fillText(l, x, yy + 6 + i * 19));
    g.fillStyle = K.inkSoft; g.font = B(13, 500);
    wrapLines(g, d.act[1], CW - 2 * P - 24).slice(0, 2).forEach((l, i) => g.fillText(l, x, yy + 50 + i * 17));
  });
  g.fillStyle = K.inkSoft; g.font = B(11, 600); g.textAlign = 'center'; g.fillText('Made on this phone by Kutty Phonics · kuttyphonics.com', CW / 2, y + 24);
  c.cardH = (y + 38) * S;
  cardCache.set(key, c);
  return c;
}
// the three Fridays (sounds learned in all, words read alone, ladder 1 sounds .. 4 a story); activities from parent_card.dart
export const CARDS = [
  { name: 'Ammu', range: '16 Nov – 22 Nov', days: 5, words: 0, stories: 0, newSounds: ['s', 'a', 't', 'p', 'i', 'n'], learned: 6, ladder: 1, hi: -1,
    practise: [['a', 'ant', 'ant'], ['t', 'tiger_face', 'tiger']],
    act: ['അരിത്തട്ട്: ഒരു പാത്രത്തിൽ അരി നിരത്തൂ. കുട്ടി ഒരു വിരൽ കൊണ്ട് "a" എഴുതി അതിന്റെ ശബ്ദം പറയട്ടെ, പേരല്ല. മാറി മാറി ചെയ്യൂ.', 'Rice tray: spread rice on a plate. Your child writes "a" with one finger and says its sound, not its name. Take turns.'] },
  { name: 'Ammu', range: '23 Nov – 29 Nov', days: 6, words: 8, stories: 0, newSounds: ['m', 'd', 'g'], learned: 9, ladder: 2, hi: 1,
    practise: [['t', 'tiger_face', 'tiger'], ['s', 'sun_with_face', 'sun']],
    act: ['റോബോട്ട് സംസാരം: ഒരു വാക്ക് റോബോട്ടിനെപ്പോലെ ശബ്ദം ശബ്ദമായി പറയൂ (s-a-t). കുട്ടി മുഴുവൻ വാക്കും പറയട്ടെ (sat). പിന്നെ മാറി ചെയ്യൂ.', 'Robot talk: say a word sound by sound like a robot (s-a-t). Your child says the whole word (sat). Then swap.'] },
  { name: 'Ammu', range: '30 Nov – 6 Dec', days: 6, words: 19, stories: 1, newSounds: ['o', 'c', 'k'], learned: 12, ladder: 4, hi: 2,
    practise: [['a', 'ant', 'ant'], ['t', 'tiger_face', 'tiger']],
    act: ['കഥാസമയം: ആപ്പിലെ "Ants in a Pan" എന്ന കഥ കുട്ടി നിങ്ങൾക്ക് വായിച്ചുതരട്ടെ (Stories, Read to Amma). ഓരോ വാക്കും വിരൽ കൊണ്ട് ചൂണ്ടിക്കാണിക്കൂ.', 'Story time: ask your child to read "Ants in a Pan" to you in the app (Stories, Read to Amma). Point to each word as they read.'] },
];

// the grown-ups' page with the card (progress_card_screen.dart), scrolled so the card and Share show. press: 0..1 button down
export function cardScreenUI(g, W, H, { card = CARDS[0], scroll = 0, press = 0, t = 0, time = '7:30' } = {}) {
  const u = W / 440;
  // GrownUpPage: world 4 scenery behind (spice forest greens), a top bar with back and the title
  let gr = g.createLinearGradient(0, 0, 0, H); gr.addColorStop(0, '#8EDB86'); gr.addColorStop(1, '#4CAF6A'); g.fillStyle = gr; g.fillRect(0, 0, W, H);
  g.save(); g.translate(0, -scroll);
  // the section panel (intro text, This week chip, name switch)
  const px = 16 * u, pw = W - 32 * u; let y = 160;
  g.fillStyle = '#fff'; rrect(g, px, y, pw, 300 * u, 26 * u); g.fill();
  emoji(g, 'spiral_calendar', px + 30 * u, y + 34 * u, 30 * u);
  g.fillStyle = K.ink; g.textAlign = 'left'; g.font = B(21 * u, 800); g.fillText('Progress card', px + 54 * u, y + 42 * u);
  g.font = B(15 * u, 500);
  wrapLines(g, "A picture of the week's learning, made on this phone. Share it with the family on WhatsApp, or just keep it. Nothing is sent unless you share it.", pw - 36 * u).forEach((l, i) => g.fillText(l, px + 18 * u, y + 80 * u + i * 24 * u));
  g.fillStyle = '#E3F5EA'; rrect(g, px + 18 * u, y + 190 * u, 120 * u, 38 * u, 8 * u); g.fill(); g.fillStyle = K.ink; g.font = B(16 * u, 700); g.fillText('✓  This week', px + 30 * u, y + 215 * u);
  g.font = B(16 * u, 600); g.fillText("Show the child's name", px + 18 * u, y + 270 * u);
  g.fillStyle = K.leaf; rrect(g, px + pw - 74 * u, y + 252 * u, 56 * u, 30 * u, 15 * u); g.fill(); circle(g, px + pw - 33 * u, y + 267 * u, 12 * u, '#fff');
  // the card (360 wide on screen x u)
  y += 316 * u;
  const cc = progressCard(card), cw = 360 * u, ch = cw * cc.cardH / cc.width;
  shadowed(g, () => g.drawImage(cc, 0, 0, cc.width, cc.cardH, W / 2 - cw / 2, y, cw, ch), { blur: 14, y: 6, col: 'rgba(43,35,80,0.18)' });
  y += ch + 14 * u;
  // Share the card
  const bw = 250 * u, bh = 60 * u;
  candy(g, W / 2 - bw / 2, y + press * 5, bw, bh, K.leaf, K.leafDark, 'Share the card', { size: 22 * u, icon: 'share', scale: 1 - press * 0.04 });
  g.restore();
  // the fixed top bar
  g.fillStyle = 'rgba(142,219,134,0.96)'; g.fillRect(0, 0, W, 150);
  statusBar(g, W, time);
  roundButton(g, 52, 108, 28, K.sky, K.skyDark, 'back');
  screenTitle(g, 'Progress card', 96, 120, 30 * u, 'left');
  return { shareY: y + bh / 2 - scroll, shareX: W / 2 };
}

// ---------------------------------------------------------------- a generic chat on Papa's phone (no app brand)
// msgs: [{ date, card, at }] shown up to time t (seconds, global), newest at the bottom; each slides in when it arrives
export function chatUI(g, W, H, { msgs = [], t = 0, time = '6:12' } = {}) {
  g.fillStyle = '#E9ECF4'; g.fillRect(0, 0, W, H);
  // a faint dotted pattern
  g.fillStyle = 'rgba(80,90,140,0.06)';
  for (let y = 180; y < H; y += 34) for (let x = (y / 34 % 2) * 17; x < W; x += 34) circle(g, x, y, 2.2, g.fillStyle);
  // the bottom-up stack
  const shown = msgs.filter(m => t >= m.at);
  let y = H - 120;
  const items = [];
  for (let i = shown.length - 1; i >= 0; i--) {
    const m = shown[i];
    const cc = progressCard(m.card), cw = W * 0.7, ch = cw * cc.cardH / cc.width;
    const bh = ch + 74;
    const a = clamp((t - m.at) / 0.35);
    items.push({ m, cc, cw, ch, bh, y: y - bh, a });
    y -= bh + 64;
  }
  // slide the whole stack up as the newest arrives
  const newest = shown.length ? clamp((t - shown[shown.length - 1].at) / 0.45) : 1;
  const lift = (1 - ease(newest)) * (items[0] ? items[0].bh + 64 : 0);
  for (const it of items) {
    const by = it.y + lift, bx = 26;
    if (by + it.bh < 150) continue;
    // date chip
    g.font = '600 22px Cap, sans-serif'; const dw = g.measureText(it.m.date).width + 36;
    g.fillStyle = 'rgba(255,255,255,0.92)'; rrect(g, W / 2 - dw / 2, by - 50, dw, 36, 12); g.fill();
    g.fillStyle = '#5a6078'; g.textAlign = 'center'; g.fillText(it.m.date, W / 2, by - 24);
    g.save(); g.globalAlpha = 0.3 + 0.7 * it.a;
    shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, bx, by, it.cw + 16, it.bh, 18); g.fill(); }, { blur: 6, y: 2, col: 'rgba(30,40,80,0.15)' });
    g.drawImage(it.cc, 0, 0, it.cc.width, it.cc.cardH, bx + 8, by + 8, it.cw, it.ch);
    g.fillStyle = '#1f2533'; g.textAlign = 'left'; g.font = '600 21px Cap, sans-serif'; g.fillText('This week in Kutty Phonics', bx + 14, by + it.ch + 40);
    g.fillStyle = '#8a90a6'; g.font = '600 17px Cap, sans-serif'; g.textAlign = 'right'; g.fillText('7:42 pm', bx + it.cw + 8, by + it.ch + 64);
    g.restore();
  }
  // header (dark indigo: not any messaging app's colours) and the input bar
  g.fillStyle = '#26304d'; g.fillRect(0, 0, W, 170);
  g.fillStyle = '#fff'; g.font = '700 26px Cap, sans-serif'; g.textAlign = 'left'; g.fillText(time, 46, 52);
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.lineCap = 'round'; g.beginPath(); g.moveTo(44, 118); g.lineTo(30, 104); g.lineTo(44, 90); g.stroke();
  circle(g, 92, 104, 30, '#d9a6b8'); g.fillStyle = '#7a3e56'; g.font = '800 28px Cap, sans-serif'; g.textAlign = 'center'; g.fillText('A', 92, 114);
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.font = '700 28px Cap, sans-serif'; g.fillText("Ammu's Amma", 136, 100);
  g.fillStyle = 'rgba(255,255,255,0.7)'; g.font = '600 19px Cap, sans-serif'; g.fillText('online', 136, 128);
  g.fillStyle = '#fff'; g.fillRect(0, H - 96, W, 96);
  g.fillStyle = '#eef0f6'; rrect(g, 24, H - 76, W - 120, 54, 27); g.fill(); g.fillStyle = '#9aa0b4'; g.font = '600 21px Cap, sans-serif'; g.fillText('Message', 50, H - 42);
  circle(g, W - 56, H - 49, 28, '#3d5afe');
}

// =====================================================================================================================
// phone-problem additions
// =====================================================================================================================
// ---------------------------------------------------------------- the whole map: the eight worlds stacked (map_screen.dart)
// WorldTheme.all (lib/ui/theme.dart) and the world names; the map is one long list, world 1 at the bottom
export const WORLDS = [
  { name: 'Backwaters', skyTop: '#6FD3FF', skyBottom: '#CFF4FF', near: '#3DBE6C', ground: '#2FA35A', water: '#19B4C6', accent: K.teal, accentDark: '#07867F', decor: ['palm_tree', 'canoe', 'lotus', 'sailboat', 'tropical_fish', 'coconut'], sounds: ['s', 'a', 't', 'p', 'i', 'n'] },
  { name: 'Munnar Hills', skyTop: '#9FE1FF', skyBottom: '#EFFBFF', near: '#3FA65B', ground: '#2E8B4F', accent: K.leaf, accentDark: K.leafDark, decor: ['mountain', 'herb', 'teacup_without_handle', 'leafy_green', 'cloud', 'seedling'], sounds: ['m', 'd', 'g', 'o', 'c', 'k'] },
  { name: 'Kovalam Beach', skyTop: '#FFA77A', skyBottom: '#FFE6B3', near: '#F6D58E', ground: '#F0C46E', water: '#1E9BD7', accent: '#FF8A3D', accentDark: '#DB6413', decor: ['beach_with_umbrella', 'spiral_shell', 'crab', 'sunrise', 'palm_tree', 'sailboat'], sounds: ['ck', 'e', 'u', 'r', 'h', 'b'] },
  { name: 'Spice Forest', skyTop: '#8EDB86', skyBottom: '#DAF7C9', near: '#237A45', ground: '#1C6639', accent: '#4CAF50', accentDark: '#2E7D32', decor: ['deciduous_tree', 'elephant', 'butterfly', 'herb', 'leafy_green', 'peacock'], sounds: ['f', 'l', 'j', 'v', 'w', 'y'] },
  { name: 'Thrissur Pooram', skyTop: '#FF8A65', skyBottom: '#FFD58A', near: '#E5673E', ground: '#C8502F', accent: K.hibiscus, accentDark: K.hibiscusDark, decor: ['umbrella', 'elephant', 'fireworks', 'long_drum', 'diya_lamp', 'party_popper'], sounds: ['x', 'z', 'qu', 'ch', 'sh', 'ng'] },
  { name: 'Vallam Kali', skyTop: '#5CC2FF', skyBottom: '#C6EDFF', near: '#34A35E', ground: '#26884C', water: '#1689C4', accent: K.sky, accentDark: K.skyDark, decor: ['canoe', 'chequered_flag', 'water_wave', 'trophy', 'palm_tree', 'sun_with_face'], sounds: ['th', 'th', 'ai', 'ee', 'igh', 'oa'] },
  { name: 'Onam', skyTop: '#FFD86B', skyBottom: '#FFF6D9', near: '#FF9F43', ground: '#F28B2E', accent: '#FF9800', accentDark: '#E07A00', decor: ['hibiscus', 'sunflower', 'blossom', 'diya_lamp', 'banana', 'lotus'], sounds: ['oo', 'oo', 'ar', 'or', 'ur', 'ow'] },
  { name: 'Kathakali', skyTop: '#241457', skyBottom: '#6A4BC4', near: '#3A2380', ground: '#2B1A63', accent: K.royal, accentDark: K.royalDark, night: true, decor: ['performing_arts', 'crescent_moon', 'glowing_star', 'diya_lamp', 'crown', 'magic_wand'], sounds: ['oi', 'er', 'a_e', 'i_e', 'o_e', 'u_e'] },
];
// the 16 levels of a world (curriculum.dart _build): [type, sound index or null]
const PLAN = [['lesson', 0], ['balloon'], ['lesson', 1], ['puzzle_piece'], ['lesson', 2], ['balloon'], ['light_bulb'], ['lesson', 3], ['puzzle_piece'], ['lesson', 4], ['coconut'], ['lesson', 5], ['locomotive'], ['tropical_fish'], ['light_bulb'], ['trophy']];
const seeded = (seed) => { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; };
const mapU = (W) => W / 440;
export const mapSection = (W) => 16 * 104 * mapU(W) + 170 * mapU(W);      // _sectionHeight: 16 x spacing + 170 u
function lockIcon(g, x, y, s, col = 'rgba(255,255,255,0.9)') {
  g.fillStyle = col; rrect(g, x - s * 0.5, y - s * 0.1, s, s * 0.78, s * 0.14); g.fill();
  g.strokeStyle = col; g.lineWidth = s * 0.17; g.beginPath(); g.arc(x, y - s * 0.12, s * 0.3, Math.PI, 0); g.stroke();
}
// scroll: px the list has moved up from world 1's entrance (0 = world 1's banner at the bottom of the screen)
// cur: the child's level in world 1 (0-based; everything after it is locked by progress: a Premium child, no gates)
export function worldsMapUI(g, W, H, { t = 0, scroll = 0, cur = 0, time = '6:52' } = {}) {
  const u = mapU(W), sp = 104 * u, secH = mapSection(W), amp = Math.min(W * 0.28, 170 * u);
  g.fillStyle = WORLDS[0].ground; g.fillRect(0, 0, W, H);
  for (let wi = 0; wi < WORLDS.length; wi++) {
    const top = H - (wi + 1) * secH + scroll;
    if (top > H || top + secH < 0) continue;
    const T = WORLDS[wi], even = (wi + 1) % 2 === 0;
    g.save(); g.translate(0, top);
    g.beginPath(); g.rect(0, 0, W, secH); g.clip();
    // _SectionPainter: the land, soft blobs, a river, night stars, the path with its dotted centre line
    let gr = g.createLinearGradient(0, secH, 0, 0); gr.addColorStop(0, T.ground); gr.addColorStop(0.5, lerpC(T.near, T.ground, 0.3)); gr.addColorStop(1, lerpC(T.near, T.skyBottom, 0.25));
    g.fillStyle = gr; g.fillRect(0, 0, W, secH);
    const R = seeded(wi * 977 + 13);
    g.fillStyle = `rgba(255,255,255,${T.night ? 0.04 : 0.07})`;
    for (let k = 0; k < 14; k++) { g.beginPath(); g.ellipse(R() * W, R() * secH, (60 + R() * 100) * u, (25 + R() * 40) * u, 0, 0, 7); g.fill(); }
    if (T.water) {
      g.strokeStyle = T.water + 'BF'; g.lineWidth = 46 * u; g.lineCap = 'round'; g.beginPath();
      for (let y = secH; y >= 0; y -= 20) { const x = W * (0.1 + 0.05 * Math.sin(y / 140)); y === secH ? g.moveTo(x, y) : g.lineTo(x, y); }
      g.stroke();
    }
    if (T.night) { g.fillStyle = 'rgba(255,255,255,0.6)'; for (let k = 0; k < 40; k++) circle(g, R() * W, R() * secH, 1 + R() * 1.6, g.fillStyle); }
    const nodes = []; for (let i = 0; i < 16; i++) nodes.push([W / 2 + amp * Math.sin(i * 0.95 + (even ? Math.PI : 0)) * (i === 0 ? 0 : 1), secH - 140 * u - i * sp]);
    const pts = [[W / 2, secH + 4], ...nodes, [W / 2, -4]];
    const curve = () => { g.beginPath(); g.moveTo(...pts[0]); for (let k = 0; k < pts.length - 1; k++) { const p0 = pts[Math.max(0, k - 1)], p1 = pts[k], p2 = pts[k + 1], p3 = pts[Math.min(pts.length - 1, k + 2)]; g.bezierCurveTo(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]); } };
    g.lineCap = 'round'; curve(); g.strokeStyle = 'rgba(0,0,0,0.12)'; g.lineWidth = 40 * u; g.stroke();
    curve(); g.strokeStyle = '#FFF3D6'; g.lineWidth = 30 * u; g.stroke();
    g.setLineDash([0.1, 26 * u]); curve(); g.strokeStyle = T.accent + '8C'; g.lineWidth = 7 * u; g.stroke(); g.setLineDash([]);
    // decorations on both sides of the path (10 per world)
    const RD = seeded(wi * 97);
    for (let k = 0; k < 10; k++) {
      const i = k * 1.55 + 0.5, y = secH - 160 * u - i * sp;
      const px = W / 2 + amp * Math.sin(i * 0.95 + (even ? Math.PI : 0)), left = px > W / 2;
      const s = (46 + RD() * 26) * u;
      let x = left ? RD() * Math.max(8, px - 120 * u - s) : px + 90 * u + RD() * Math.max(0, W - px - 100 * u - s);
      x = Math.min(Math.max(x, 4), W - s - 4);
      emoji(g, T.decor[k % T.decor.length], x + s / 2, y + s / 2 + Math.sin(t * 2.2 + k * 1.07) * 4 * u, s);
    }
    // the world's banner at its entrance
    { const title = `World ${wi + 1}  ${T.name}`; g.font = B(22 * u, 800); const tw = g.measureText(title).width;
      const bw = tw + 44 * u + 8 * u, bh = 62 * u, bx = W / 2 - bw / 2, by = secH - 18 * u - bh;
      shadowed(g, () => { const bg = g.createLinearGradient(bx, 0, bx + bw, 0); bg.addColorStop(0, T.accent); bg.addColorStop(1, T.accentDark); g.fillStyle = bg; rrect(g, bx, by, bw, bh, 30 * u); g.fill(); }, { col: 'rgba(43,35,80,0.3)', blur: 12, y: 6 });
      g.strokeStyle = '#fff'; g.lineWidth = 4 * u; rrect(g, bx, by, bw, bh, 30 * u); g.stroke();
      g.fillStyle = '#fff'; g.textAlign = 'center'; g.fillText(title, W / 2, by + 30 * u);
      g.font = B(15 * u, 700); const stars = wi === 0 ? `${cur * 3} / 48` : '0 / 48'; const sw2 = g.measureText(stars).width;
      emoji(g, 'star', W / 2 - sw2 / 2 - 9 * u, by + 46 * u, 19 * u); g.fillText(stars, W / 2 + 9 * u, by + 51 * u); }
    // the 16 levels: the child's level last
    const order = [...Array(16).keys()].sort((a, b) => (wi === 0 && a === cur) - (wi === 0 && b === cur));
    for (const i of order) {
      const [x, y] = nodes[i], boss = i === 15, size = (boss ? 80 : 66) * u, current = wi === 0 && i === cur, open = wi === 0 && i <= cur;
      const [type, si] = PLAN[i], lesson = type === 'lesson';
      if (current) { const p = (t / 1.6) % 1; circle(g, x, y, size / 2 * 1.45 * (0.8 + 0.45 * p), `rgba(255,194,60,${0.45 * (1 - p)})`); }
      shadowed(g, () => circle(g, x, y, size / 2 + 4 * u, '#fff'), { col: 'rgba(0,0,0,0.28)', blur: 8, y: 5 * u });
      const gg = g.createLinearGradient(0, y - size / 2, 0, y + size / 2);
      const cols = !open ? ['#B8B2CF', '#8E87AA'] : current ? ['#FFD86B', K.mangoDark] : lesson ? [lerpC(K.hibiscus, '#ffffff', 0.2), K.hibiscusDark] : [lerpC(T.accent, '#ffffff', 0.2), T.accentDark];
      gg.addColorStop(0, cols[0]); gg.addColorStop(1, cols[1]); circle(g, x, y, size / 2, gg);
      g.textAlign = 'center'; g.textBaseline = 'middle';
      if (!open) lockIcon(g, x, y + 2 * u, size * 0.36);
      else if (lesson) { g.fillStyle = current ? K.ink : '#fff'; g.font = LET(size * 0.5); g.fillText(T.sounds[si], x, y - 3 * u); }
      else if (boss) emoji(g, 'trophy', x, y, size * 0.6);
      else { g.fillStyle = current ? K.ink : '#fff'; g.font = B(size * 0.36, 800); g.fillText(String(wi * 16 + i + 1), x, y + 2 * u); emoji(g, type, x + size * 0.42, y - size * 0.4, 28 * u); }
      g.textBaseline = 'alphabetic';
      if (current) { const bob = Math.abs(Math.sin(t * 2.4)) * -5 * u; shadowed(g, () => circle(g, x, y - 72 * u + bob, 28 * u, '#fff')); emoji(g, 'parrot', x, y - 72 * u + bob, 44 * u); }
    }
    g.restore();
  }
  // the fixed top: home button and the stars + coins pill (a Premium child: no Premium button)
  statusBar(g, W, time, false);
  roundButton(g, 12 * u + 26 * u, 112, 26 * u, K.sky, K.skyDark, 'home');
  shadowed(g, () => { g.fillStyle = 'rgba(255,255,255,0.95)'; rrect(g, 76 * u, 112 - 22 * u, 196 * u, 44 * u, 22 * u); g.fill(); });
  emoji(g, 'star', 98 * u, 112, 26 * u); g.fillStyle = K.ink; g.textAlign = 'left'; g.font = B(19 * u, 800); g.fillText(`${cur * 3} / 48`, 114 * u, 112 + 7 * u);
  emoji(g, 'coin', 196 * u, 112, 24 * u); g.fillStyle = K.mangoDark; g.fillText(String(cur * 22), 212 * u, 112 + 7 * u);
}
// the canvas point of level i of world wi (0-based) at a scroll, for a finger
export function worldsMapNode(W, H, wi, i, scroll) {
  const u = mapU(W), sp = 104 * u, secH = mapSection(W), amp = Math.min(W * 0.28, 170 * u), even = (wi + 1) % 2 === 0;
  return [W / 2 + amp * Math.sin(i * 0.95 + (even ? Math.PI : 0)) * (i === 0 ? 0 : 1), H - (wi + 1) * secH + scroll + secH - 140 * u - i * sp];
}

// ---------------------------------------------------------------- Word Train (lib/ui/games/word_train.dart) in GameFrame
// "pan" (World 1's train picks the world's picture words: pan, pin, tin, tap, nap); one spare tile (t)
const WAGON_COLS = [K.hibiscus, K.sky, K.mango, K.leaf, K.royal, '#FF8A3D'];
export const TRAIN = { word: 'pan', img: 'cooking', tiles: ['p', 'a', 'n'], pool: ['n', 't', 'a', 'p'] };
export function trainLayout(W, H) {
  const u = W / 440;
  const top = 160, bottom = H - 80 * u, h = bottom - top;
  const wagonW = Math.min(96 * u, h * 0.2, (W - 40 * u) / (TRAIN.tiles.length + 1.5));
  const fixed = 8 * u + wagonW * 1.45 + 8 * u + 16 * u + 6 * u, flex = (h - fixed) / 7;
  const cloudCy = top + 8 * u + flex * 1.5;
  const trainTop = top + 8 * u + flex * 3 + flex;
  const trainBottom = trainTop + wagonW * 1.45;
  const poolCy = trainBottom + 8 * u + 16 * u + flex * 1.5;
  const tile = Math.max(52, 74 * u), gap = 12 * u, n = TRAIN.pool.length, rowW = n * tile + (n - 1) * gap;
  const tiles = TRAIN.pool.map((s, i) => [W / 2 - rowW / 2 + i * (tile + gap) + tile / 2, poolCy]);
  const total = TRAIN.tiles.length * wagonW * 1.06 + wagonW * 1.4, x0 = W / 2 - total / 2;
  const wagons = TRAIN.tiles.map((s, k) => [x0 + k * wagonW * 1.06 + wagonW * 0.53, trainBottom - wagonW * 0.24 - wagonW * 1.05 * 0.4]);
  return { u, wagonW, cloudCy, trainTop, trainBottom, tile, tiles, wagons, x0, total };
}
function tileFace(g, x, y, s, size, { alpha = 1, glow = false } = {}) {
  const col = 'aeiou'.includes(s) ? K.vowel : K.consonant;
  g.save(); g.globalAlpha = alpha;
  g.font = LET(size * 0.6); const w = Math.max(size, g.measureText(s).width + size * 0.3);
  shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, x - w / 2, y - size / 2, w, size, size * 0.24); g.fill(); }, { col: 'rgba(43,35,80,0.25)', blur: 8, y: size * 0.07 });
  g.save(); g.beginPath(); rrect(g, x - w / 2, y - size / 2, w, size, size * 0.24); g.clip(); g.fillStyle = col + '99'; g.fillRect(x - w / 2, y + size / 2 - size * 0.07, w, size * 0.07); g.restore();
  if (glow) { g.strokeStyle = K.mango; g.lineWidth = size * 0.06; rrect(g, x - w / 2, y - size / 2, w, size, size * 0.24); g.stroke(); }
  g.fillStyle = col; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, x, y - size * 0.04); g.textBaseline = 'alphabetic';
  g.restore();
}
// placed: [k0, k1, k2] seconds since each wagon got its tile (-1 = empty); bounce: wagon index lifted (or -1), bk 0..1
// burst: 0..1 sparkle after the word (or -1); used: pool indexes gone
export function trainUI(g, W, H, { t = 0, placed = [-1, -1, -1], bounce = -1, bk = 0, burst = -1, pressed = -1, time = '6:58' } = {}) {
  scenery(g, W, H, t);
  statusBar(g, W, time);
  const filledN = placed.filter(p => p >= 0).length;
  gameBar(g, W, (filledN / 3) / 5);
  const L = trainLayout(W, H), u = L.u, w = L.wagonW;
  // the picture cloud (Panel radius 60)
  { const s = 110 * u, pw = s + 52 * u, ph = s + 24 * u;
    shadowed(g, () => { g.fillStyle = 'rgba(255,255,255,0.94)'; rrect(g, W / 2 - pw / 2, L.cloudCy - ph / 2, pw, ph, 60); g.fill(); }, { col: 'rgba(43,35,80,0.2)', blur: 14, y: 6 });
    emoji(g, TRAIN.img, W / 2, L.cloudCy, s); }
  // the train: wagons left to right, the engine (mirrored) pulling at the front (right)
  const next = placed.findIndex(p => p < 0);
  TRAIN.tiles.forEach((s, k) => {
    const cx = L.x0 + k * w * 1.06 + w * 0.53, bodyH = w * 1.05 * 0.8;
    const lift = bounce === k ? -0.18 * (bodyH + w * 0.24) * Math.sin(Math.PI * clamp(bk)) : 0;
    const by = L.trainBottom - w * 0.24 - bodyH + lift;
    const col = WAGON_COLS[k % WAGON_COLS.length], isNext = k === next && burst < 0 && bounce < 0;
    shadowed(g, () => { const gr = g.createLinearGradient(0, by, 0, by + bodyH); gr.addColorStop(0, lerpC(col, '#ffffff', 0.25)); gr.addColorStop(1, col); g.fillStyle = gr; rrect(g, cx - w / 2, by, w, bodyH, w * 0.16); g.fill(); },
      { col: isNext ? 'rgba(255,194,60,0.6)' : 'rgba(0,0,0,0.2)', blur: isNext ? 14 : 4, y: 0 });
    g.strokeStyle = isNext ? K.mango : '#fff'; g.lineWidth = isNext ? 4 : 2.5; rrect(g, cx - w / 2, by, w, bodyH, w * 0.16); g.stroke();
    for (const dx of [-0.25, 0.25]) { circle(g, cx + dx * w * 1.06, by + bodyH + w * 0.12 - lift, w * 0.12, '#bdbdbd'); circle(g, cx + dx * w * 1.06, by + bodyH + w * 0.12 - lift, w * 0.095, K.ink); }
    if (placed[k] >= 0) {
      const sc = 0.2 + 0.8 * elastic(placed[k] / 0.3);
      g.save(); g.translate(cx, by + bodyH / 2); g.scale(sc, sc);
      const col2 = 'aeiou'.includes(s) ? K.vowel : K.consonant;
      g.font = LET(w * 0.5); const tw = g.measureText(s).width;
      g.fillStyle = '#fff'; rrect(g, -tw / 2 - w * 0.12, -w * 0.3, tw + w * 0.24, w * 0.6, w * 0.14); g.fill();
      g.fillStyle = col2; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, 0, -w * 0.02); g.textBaseline = 'alphabetic';
      g.restore();
    }
  });
  { const ex = L.x0 + 3 * w * 1.06 + w * 0.7, es = w * 1.4, ey = L.trainBottom - es / 2 + Math.sin(t * 17) * 1.5 * u;
    g.save(); g.translate(ex, ey); g.scale(-1, 1); emoji(g, 'locomotive', 0, 0, es); g.restore(); }
  g.fillStyle = '#6D4C41'; rrect(g, 10 * u, L.trainBottom + 2, W - 20 * u, 8 * u, 4); g.fill();
  // the tiles to choose from (a used one fades out; a pressed one dips)
  TRAIN.pool.forEach((s, i) => {
    const k = TRAIN.tiles.indexOf(s), gone = k >= 0 && placed[k] >= 0 ? clamp(1 - placed[k] / 0.2) : 1;
    if (gone <= 0) return;
    const [x, y] = L.tiles[i];
    tileFace(g, x, y + (pressed === i ? 3 : 0), s, L.tile * (pressed === i ? 0.96 : 1), { alpha: gone, glow: false });
  });
  // the whole word heard: a burst of sparkles over the train
  if (burst >= 0) {
    const R = seeded(5);
    for (let j = 0; j < 30; j++) { const a = R() * Math.PI * 2, v = (0.4 + R() * 0.8) * 260 * u * easeOut(burst), cx = W / 2 + Math.cos(a) * v, cy = L.trainTop + 40 * u + Math.sin(a) * v * 0.8 + 120 * u * burst * burst;
      circle(g, cx, cy, (3 + R() * 5) * u * (1 - burst * 0.6), [K.mango, K.hibiscus, K.sky, K.leaf, '#fff'][j % 5]); }
  }
  teacher(g, 52 * u, H - 52 * u, 84 * u, t, false);
}
const easeOut = (k) => 1 - (1 - clamp(k)) ** 3;

// ---------------------------------------------------------------- a generic video app (no brand): our own drawn player
// and a grid of cartoon thumbnails. Dark UI, amber progress, no logo, no red. vid: the playing video (index),
// prog 0..1, scroll px of the grid, next: 0..1 the "Next" countdown over the player (0 = none), flash 0..1 after a jump
export const CARTOONS = [
  { bg: ['#ff9ad5', '#ffd36e'], hero: 'unicorn', side: ['rainbow', 'sparkles'], dur: '4:12' },
  { bg: ['#7be0a0', '#2fb5a0'], hero: 't-rex', side: ['sauropod', 'palm_tree'], dur: '3:48' },
  { bg: ['#6ec8ff', '#5a6bff'], hero: 'automobile', side: ['star', 'balloon'], dur: '5:06' },
  { bg: ['#2b2f7a', '#7a4bd8'], hero: 'rocket', side: ['glowing_star', 'crescent_moon'], dur: '2:57' },
  { bg: ['#ffb36b', '#ff6f91'], hero: 'teddy_bear', side: ['balloon', 'party_popper'], dur: '6:20' },
  { bg: ['#9be7ff', '#3fa7ff'], hero: 'dolphin', side: ['tropical_fish', 'octopus'], dur: '3:15' },
  { bg: ['#c7f26b', '#2fbf71'], hero: 'monkey_face', side: ['banana', 'deciduous_tree'], dur: '4:41' },
  { bg: ['#ff8a65', '#ffd54f'], hero: 'dragon', side: ['fireworks', 'sparkles'], dur: '5:33' },
  { bg: ['#b39dff', '#ff9ad5'], hero: 'robot', side: ['ice_cream', 'lollipop'], dur: '3:02' },
];
export const cartoonGlow = (vid) => CARTOONS[((vid % CARTOONS.length) + CARTOONS.length) % CARTOONS.length].bg;
function cartoon(g, x, y, w, h, vid, t, still = false) {
  const C = CARTOONS[((vid % CARTOONS.length) + CARTOONS.length) % CARTOONS.length];
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip();
  const gr = g.createLinearGradient(x, y, x + w, y + h); gr.addColorStop(0, C.bg[0]); gr.addColorStop(1, C.bg[1]); g.fillStyle = gr; g.fillRect(x, y, w, h);
  // spinning rays behind the hero
  g.save(); g.translate(x + w * 0.5, y + h * 0.55); g.rotate(still ? 0.2 : t * 0.6); g.fillStyle = 'rgba(255,255,255,0.16)';
  for (let k = 0; k < 12; k++) { g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, w, k * Math.PI / 6, k * Math.PI / 6 + Math.PI / 14); g.closePath(); g.fill(); }
  g.restore();
  g.fillStyle = 'rgba(255,255,255,0.35)'; g.beginPath(); g.ellipse(x + w * 0.5, y + h * 1.02, w * 0.7, h * 0.28, 0, 0, 7); g.fill();
  const b = still ? 0.6 : Math.abs(Math.sin(t * 4.2)), s = h * 0.62;
  emoji(g, C.hero, x + w * 0.5 + (still ? 0 : Math.sin(t * 1.7) * w * 0.08), y + h * 0.58 - b * h * 0.12, s * (1 + 0.04 * b));
  emoji(g, C.side[0], x + w * 0.16, y + h * 0.3 + (still ? 0 : Math.sin(t * 3 + 1) * h * 0.05), h * 0.3);
  emoji(g, C.side[1], x + w * 0.84, y + h * 0.26 + (still ? 0 : Math.cos(t * 2.6) * h * 0.05), h * 0.28);
  g.restore();
}
export function feedUI(g, W, H, { t = 0, vid = 0, prog = 0.3, scroll = 0, next = 0, flash = 0, time = '6:10' } = {}) {
  g.fillStyle = '#0E1018'; g.fillRect(0, 0, W, H);
  // the grid of thumbnails (two columns), scrolled under the player
  const gx = 18, cw = (W - 3 * gx) / 2, th = cw * 9 / 16, ch = th + 70, top = 612;
  g.save(); g.beginPath(); g.rect(0, 598, W, H - 598); g.clip();
  for (let row = 0; row < 40; row++) for (let col = 0; col < 2; col++) {
    const y = top + row * (ch + 16) - scroll;
    if (y > H || y + ch < 598) continue;
    const x = gx + col * (cw + gx), v = vid + 1 + row * 2 + col;
    g.save(); g.beginPath(); rrect(g, x, y, cw, th, 18); g.clip(); cartoon(g, x, y, cw, th, v, t, true); g.restore();
    g.fillStyle = 'rgba(0,0,0,0.75)'; rrect(g, x + cw - 70, y + th - 34, 60, 26, 8); g.fill();
    g.fillStyle = '#fff'; g.font = '700 17px Cap, sans-serif'; g.textAlign = 'center'; g.fillText(CARTOONS[v % CARTOONS.length].dur, x + cw - 40, y + th - 15);
    g.fillStyle = 'rgba(255,255,255,0.78)'; rrect(g, x + 4, y + th + 16, cw * 0.86, 13, 6.5); g.fill();
    g.fillStyle = 'rgba(255,255,255,0.35)'; rrect(g, x + 4, y + th + 38, cw * 0.52, 11, 5.5); g.fill();
  }
  g.restore();
  // the header: our own round glyph (no logo text), search and a profile circle; the chips row
  g.fillStyle = '#0E1018'; g.fillRect(0, 0, W, 214);
  statusBar(g, W, time, false);
  { const gl = g.createLinearGradient(30, 80, 86, 136); gl.addColorStop(0, '#5B6CFF'); gl.addColorStop(1, '#38C6D9'); g.fillStyle = gl; rrect(g, 30, 84, 54, 54, 16); g.fill();
    g.fillStyle = '#fff'; g.beginPath(); g.arc(57, 111, 13, 0, 7); g.fill(); g.fillStyle = '#5B6CFF'; g.beginPath(); g.arc(57, 111, 6, 0, 7); g.fill(); }
  g.fillStyle = 'rgba(255,255,255,0.85)'; rrect(g, 98, 101, 120, 18, 9); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 4; g.beginPath(); g.arc(W - 118, 108, 14, 0, 7); g.stroke(); g.beginPath(); g.moveTo(W - 108, 118); g.lineTo(W - 98, 128); g.stroke();
  circle(g, W - 52, 110, 22, '#f2b6c6'); emoji(g, 'tiger_face', W - 52, 110, 30);
  [[30, 96, true], [140, 120], [274, 104], [392, 130]].forEach(([x, w, on]) => { g.fillStyle = on ? '#fff' : 'rgba(255,255,255,0.14)'; rrect(g, x, 160, w, 40, 20); g.fill(); g.fillStyle = on ? '#0E1018' : 'rgba(255,255,255,0.6)'; rrect(g, x + 18, 175, w - 36, 10, 5); g.fill(); });
  // the player (16:9), playing: progress in amber, no logo
  const py = 214, ph = W * 9 / 16;
  cartoon(g, 0, py, W, ph, vid, t);
  g.fillStyle = 'rgba(255,255,255,0.28)'; g.fillRect(0, py + ph - 6, W, 6);
  g.fillStyle = '#FFB020'; g.fillRect(0, py + ph - 6, W * clamp(prog), 6); circle(g, W * clamp(prog), py + ph - 3, 8, '#FFB020');
  if (next > 0) {
    const a = clamp(next * 4);
    g.fillStyle = `rgba(8,10,18,${0.62 * a})`; g.fillRect(0, py, W, ph);
    g.save(); g.globalAlpha = a;
    const tx = 52, tw2 = 230, th2 = tw2 * 9 / 16, ty = py + ph / 2 - th2 / 2;
    g.save(); g.beginPath(); rrect(g, tx, ty, tw2, th2, 14); g.clip(); cartoon(g, tx, ty, tw2, th2, vid + 1, t, true); g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 3; rrect(g, tx, ty, tw2, th2, 14); g.stroke();
    const rx = W - 130, ry = py + ph / 2 - 6;
    g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 9; g.beginPath(); g.arc(rx, ry, 46, 0, 7); g.stroke();
    g.strokeStyle = '#FFB020'; g.lineCap = 'round'; g.beginPath(); g.arc(rx, ry, 46, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(next)); g.stroke();
    g.fillStyle = '#fff'; g.font = '800 40px Cap, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(Math.max(1, Math.ceil(3 * (1 - clamp(next)) + 0.001))), rx, ry + 2);
    g.font = '700 22px Cap, sans-serif'; g.fillText('Next', rx, ry + 76); g.textBaseline = 'alphabetic';
    g.restore();
  }
  if (flash > 0) { g.fillStyle = `rgba(255,255,255,${0.7 * (1 - clamp(flash))})`; g.fillRect(0, py, W, ph); }
  // under the player: title bars and the channel circle (no readable titles)
  circle(g, 44, py + ph + 40, 22, '#3a3f58'); emoji(g, CARTOONS[((vid % CARTOONS.length) + CARTOONS.length) % CARTOONS.length].hero, 44, py + ph + 40, 28);
  g.fillStyle = 'rgba(255,255,255,0.85)'; rrect(g, 80, py + ph + 26, 330, 15, 7.5); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.35)'; rrect(g, 80, py + ph + 50, 190, 11, 5.5); g.fill();
}

// ---------------------------------------------------------------- the lesson as a flat screen for the video (app_lesson)
// 2026-11-30 (Bazi: "a stretched app screen with a lot of empty space", the pill still faded, the captions on the word
// card, the teacher cut off): the lesson's own pieces (world 1 scenery, the game bar, the letter card, the "In
// Malayalam" pill, a word card, the teachers) in ONE fixed layout made for 1080x1920, all inside the safe area and above
// the caption band (y 1360). Everything is fully in by 0.5 s into the shot. Returns the boxes of its pieces (1080x1920
// px) with their opacity and whether they are still popping in, for make.py's layout check.
// o: { sound (story.js soundOf), word: {w, emoji, ml}, parts: [[text, marked], ...], lt (s into the shot), t }
export const APP_LAYOUT = { bar: 340, tile: 572, pill: 800, card: [884, 1094], teach: 1180, name: 1294 };
export function appLesson(g, W, H, { sound, word, parts, lt = 1, t = 0, en = false } = {}) {
  const k = W / 1080, L = APP_LAYOUT, CX = 540;   // the frame's middle (was 489, the safe area's middle, until 2026-12-01)
  g.save(); g.setTransform(k, 0, 0, k, 0, 0);
  // the clouds stay above the game bar: drifting behind the bar and the letter card they cluttered the screen (2026-12-11)
  scenery(g, 1080, 1920, t, { horizon: 0.6, water: 0.5, sunAt: false, cloudY: [120, 215, 150] });
  const boxes = [];
  const pop = (a, d = 0.32) => { const x = clamp((lt - a) / d); return { s: x >= 1 ? 1 : 0.6 + 0.4 * elastic(x), o: clamp(x * 2.2), moving: x < 1 }; };
  // the game bar: close, progress with a star, the speaker (the app's GameFrame)
  roundButton(g, 200, L.bar, 38, K.hibiscus, K.hibiscusDark, 'x');
  roundButton(g, 880, L.bar, 38, K.sky, K.skyDark, 'speaker');
  g.fillStyle = 'rgba(255,255,255,0.7)'; rrect(g, 260, L.bar - 17, 560, 34, 17); g.fill();
  g.fillStyle = '#FFA43A'; rrect(g, 260, L.bar - 17, 120, 34, 17); g.fill();
  circle(g, 278, L.bar, 22, '#fff'); emoji(g, 'star', 278, L.bar, 34);
  boxes.push({ what: 'game bar', box: [162, L.bar - 40, 918, L.bar + 44], opacity: 1 });
  // the letter card
  const SG = sound.g.replace('_', ' _ '), SC = sound.vowel ? K.vowel : K.consonant;
  const p1 = pop(0);
  const size = 250;
  g.font = LET(size * (SG.length > 2 ? 2 / SG.length + 0.15 : 1));
  const tw = g.measureText(SG).width, tsize = size * (SG.length > 2 ? 2 / SG.length + 0.15 : 1);
  g.save(); g.globalAlpha = p1.o;
  const hc = heroCard(g, CX, L.tile, size, { scale: p1.s, text: SG, color: SC });
  g.restore();
  const cw = tw + tsize * 0.38 + 40, ch = Math.max(262, hc.h + 12);
  boxes.push({ what: 'letter card', box: [CX - cw / 2, L.tile - ch / 2, CX + cw / 2, L.tile + ch / 2], opacity: p1.o, moving: p1.moving });
  // "In Malayalam" and the sound bridge
  const p2 = pop(0.08);
  g.save(); g.globalAlpha = p2.o;
  g.font = B(36, 700); const a = g.measureText('In Malayalam  ').width; g.font = B(68, 800); const b = g.measureText(sound.ml).width;
  const pw = a + b + 64, ph = 100;
  g.translate(CX, L.pill); g.scale(p2.s, p2.s);
  shadowed(g, () => { g.fillStyle = K.hibiscus; rrect(g, -pw / 2, -ph / 2, pw, ph, 50); g.fill(); }, { col: 'rgba(214,46,82,0.45)', blur: 14, y: 7 });
  g.fillStyle = '#fff'; g.textAlign = 'left'; g.textBaseline = 'middle';
  g.font = B(36, 700); g.fillText('In Malayalam  ', -pw / 2 + 32, 4);
  g.font = B(68, 800); g.fillText(sound.ml, -pw / 2 + 32 + a, 8);
  g.restore();
  boxes.push({ what: 'Malayalam pill', box: [CX - pw / 2, L.pill - ph / 2, CX + pw / 2, L.pill + ph / 2], opacity: p2.o, moving: p2.moving });
  // the word card: the app's picture, the word with the sound's letters coloured, its Malayalam meaning
  if (word) {
    const p3 = pop(0.14);
    const [y0, y1] = L.card, chh = y1 - y0, pic = 172;
    g.font = LET(118);
    let wsz = 118;
    const textW = () => parts.reduce((s, [x]) => s + g.measureText(x).width, 0);
    const maxText = 560 - pic - 40;
    while (textW() > maxText && wsz > 64) { wsz -= 4; g.font = LET(wsz); }
    g.font = B(42, 700); const mlw = word.ml ? g.measureText(word.ml).width : 0;
    g.font = LET(wsz);
    const inner = Math.max(textW(), mlw);
    const cardW = Math.min(756, pic + 44 + inner + 96);   // the column 162 to 918
    g.save(); g.globalAlpha = p3.o; g.translate(CX, (y0 + y1) / 2); g.scale(p3.s, p3.s);
    shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, -cardW / 2, -chh / 2, cardW, chh, 44); g.fill(); }, { blur: 22, y: 10, col: 'rgba(43,35,80,0.25)' });
    g.strokeStyle = K.mango; g.lineWidth = 7; rrect(g, -cardW / 2, -chh / 2, cardW, chh, 44); g.stroke();
    const x0 = -cardW / 2 + 48;
    emoji(g, word.emoji, x0 + pic / 2, 0, pic);
    let x = x0 + pic + 44;
    g.textAlign = 'left'; g.textBaseline = 'alphabetic';
    const base = word.ml ? 18 : 40;
    for (const [txt, m] of parts) { g.font = LET(wsz); g.fillStyle = m ? SC : K.ink; g.fillText(txt, x, base); x += g.measureText(txt).width; }
    if (word.ml) { g.font = B(42, 700); g.fillStyle = K.inkSoft; g.fillText(word.ml, x0 + pic + 44, 84); }
    g.restore();
    boxes.push({ what: 'word card', box: [CX - cardW / 2, y0, CX + cardW / 2, y1], opacity: p3.o, moving: p3.moving });
  }
  // both teachers, as the app lets a family choose (never one alone: brand/rules.md)
  const p4 = pop(0.2);
  g.save(); g.globalAlpha = p4.o;
  const tx = [CX - 175, CX + 175], names = en ? ['Naina Teacher', 'Arun Sir'] : ['Naina Teacher', 'Arun Sir'];
  [['woman_teacher', K.hibiscus], ['man_teacher', K.sky]].forEach(([em, col], i) => {
    const x = tx[i], y = L.teach, s = 140;
    g.save(); g.translate(x, y); g.scale(p4.s, p4.s);
    const bob = Math.sin((t + i * 0.7) * 3.2) * 2.5; g.translate(0, bob);
    shadowed(g, () => circle(g, 0, 0, s / 2, '#fff'), { col: 'rgba(43,35,80,0.3)', blur: 12, y: 5 });
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, s / 2); gr.addColorStop(0, '#fff'); gr.addColorStop(1, lerpC(col, '#ffffff', 0.72));
    circle(g, 0, 0, s / 2, gr);
    g.strokeStyle = col; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, s / 2 - 3, 0, 7); g.stroke();
    emoji(g, em, 0, 0, s * 0.78);
    g.restore();
    g.font = B(32, 800); const nw = g.measureText(names[i]).width + 36;
    shadowed(g, () => { g.fillStyle = '#fff'; rrect(g, x - nw / 2, L.name - 24, nw, 48, 24); g.fill(); }, { blur: 8, y: 4 });
    g.fillStyle = K.ink; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(names[i], x, L.name + 3);
  });
  g.restore();
  const nmax = 140;
  boxes.push({ what: 'teachers', box: [tx[0] - nmax, L.teach - 72, tx[1] + nmax, L.name + 26], opacity: p4.o, moving: p4.moving });
  g.restore();
  g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  return boxes;
}
