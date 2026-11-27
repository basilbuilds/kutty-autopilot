// The director: reads the project's spec.json and timeline.json (made by tools/cues.py from the song)
// and draws frame t. window.renderAt(t), window.DURATION and window.ready are what render.mjs uses.
import { K, clamp, lerp, range, easeOut, easeInOut, pop, window01, drawImg, loadImage } from './draw.js';
import { paintWorld, paintDecor, W, H, FEET, GROUND_TOP, WATER_BOTTOM } from './scene.js';
import { Letter } from './actor.js';
import { card, burst, wordParts, badge, storeBadges } from './props.js';
import { GAGS, GAG_WORLD, cueSound } from './gags.js';

const q = new URLSearchParams(location.search);
const P = q.get('p') || '/p/';
const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');
if (q.has('render')) { canvas.style.width = W + 'px'; canvas.style.height = H + 'px'; }
const off = document.createElement('canvas'); off.width = W; off.height = H;
const octx = off.getContext('2d');

const spec = await (await fetch(P + 'spec.json')).json();
const tl = await (await fetch(P + 'timeline.json')).json();
await document.fonts.load('700 100px Andika');
await document.fonts.load('800 100px Baloo');

const img = {};
const PROPS = ['elephant', 'zzz', 'palm_tree', 'canoe', 'sailboat', 'locomotive', 'railway_car', 'bell', 'duck', 'honeybee', 'deciduous_tree', 'cloud_with_rain', 'umbrella', 'crescent_moon', 'coconut'];
if (spec.gagEmoji && !PROPS.includes(spec.gagEmoji)) PROPS.push(spec.gagEmoji);
await Promise.all(PROPS.map(async n => { img[n] = await loadImage('/assets/emoji/' + n + '.webp'); }));
await Promise.all(spec.words.map(async w => { img['w:' + w.w] = await loadImage('/assets/emoji/' + w.emoji + '.webp'); }));
const icon = await loadImage('/assets/icon.png');
const gpBadge = await loadImage('/assets/badges/google-play.png'), asBadge = await loadImage('/assets/badges/app-store.svg');

const C = tl.cues;
const F = spec.letterSize || 500;
const [la, lb] = spec.letters;
const A = new Letter(la.g, la.color, F, 1);
const B = new Letter(lb.g, lb.color, F, 7);
const GRAPH = spec.sound;            // "sh"
const SOUND_COLOR = spec.soundColor || K.consonant;
const gag = GAGS[spec.gag];
if (!gag) throw new Error('unknown gag ' + spec.gag);
const worlds = { intro: (spec.worlds && spec.worlds.intro) || GAG_WORLD[spec.gag], walk: (spec.worlds && spec.worlds.walk) || 'kovalam' };
const lip = (w) => ({ backwaters: '#07867F', kovalam: '#DB6413', munnar: '#128A55', spice: '#2E7D32', pooram: '#D62E52', vallamkali: '#1F86D6', onam: '#E07A00', night: '#5426D6' }[w] || K.royal);

// where the pair stands once together: B's left edge touching A's right edge, the two of them centred
const gap = F * 0.03;
const PAIR_BX = spec.pairX || W / 2 + A.bodyW / 2 + gap / 2;
const pair = { bx: PAIR_BX, ax: PAIR_BX - (A.bodyW / 2 + B.bodyW / 2) - gap };
const words = tl.words || [];
const env = tl.env || [];
const amp = (t) => env[Math.max(0, Math.min(env.length - 1, Math.round(t * 30)))] || 0;
function sing(t) {
  for (const w of words) if (t >= w.start - 0.04 && t <= w.end + 0.03) return clamp(0.3 + amp(t) * 0.9);
  return 0;
}
const soundParts = (text) => wordParts(text, GRAPH, SOUND_COLOR);
const G = {
  A, B, C, img, spec, sing, amp, pair, K, F, soundParts,
  handMeet: (who) => {   // the meeting point of their inner hands, in each body's own space
    const mid = (pair.ax + pair.bx) / 2;
    return who === 'A' ? mid - pair.ax - F * 0.02 : mid - pair.bx + F * 0.02;
  },
};

window.DURATION = tl.duration;

// ---------- the walk: ground scroll and the word objects
const SPEED = spec.walkSpeed || 210;
function scrollAt(t) {
  const t0 = C.walk + 0.2, t1 = C.recap + 0.3;
  if (t < t0) return 0;
  // ease in over 0.6 s, steady, ease out over 0.6 s at the recap
  const run = (x) => (x < 0.6 ? (x * x) / 1.2 : x - 0.3);
  const tt = Math.min(t, t1) - t0;
  let s = run(tt) * SPEED;
  if (t > t1) { const e = Math.min(0.6, t - t1); s += (e - (e * e) / 1.2) * SPEED; }
  return s;
}
const walkingAt = (t) => t >= C.walk && t < C.recap + 0.5;

// During the walk the pair stands in the middle of the frame; in the intro and the outro it stands beside the
// gag's things (Unni's cradle), so it glides over when the walk starts and back before the outro.
const dxWalk = W / 2 - ((pair.ax - A.bodyW / 2) + (pair.bx + B.bodyW / 2)) / 2;
const backStart = () => C.outroScene - 0.35, backEnd = () => C.outroScene + 0.25;
function pairShift(t) {
  const inK = easeInOut(range(t, C.walk + 0.1, C.walk + 1.1));
  const outK = C.outroScene != null ? easeInOut(range(t, backStart(), backEnd())) : 0;
  return dxWalk * inK * (1 - outK);
}

// back: in the world behind the letters (sea, sky), on the open sea left of the pair, drifting slower (further away);
// front: on the ground nearer the camera, right of the pair, drawn over the letters and moving with the ground
const SPOT = {
  sea: { x: 175, y: 1080, size: 210, par: 0.35, back: true }, jump: { x: 170, y: 1100, size: 180, par: 0.35, back: true },
  sky: { x: 170, y: 800, size: 190, par: 0.2, back: true },
  sand: { x: 800, y: 1515, size: 165, par: 1 }, ground: { x: 800, y: 1515, size: 165, par: 1 },
};
function drawWordObjects(c, t, back) {
  const sNow = scrollAt(t);
  spec.words.forEach((w) => {
    const tw = C['word:' + w.w]; if (tw == null || t < tw - 0.02) return;
    const spot = SPOT[w.place] || SPOT.sand;
    if (!!spot.back !== back) return;
    const x = spot.x - (sNow - scrollAt(tw)) * spot.par;
    if (x < -250) return;
    const s = pop(t, tw, 0.35);
    let y = spot.y, rot = 0;
    if (w.place === 'jump') { const u = range(t, tw, tw + 0.9); y = spot.y - Math.sin(u * Math.PI) * 220; rot = lerp(-0.6, 0.6, u); }
    if (w.place === 'sea') y += Math.sin(t * 2.4 + x * 0.01) * 6;
    c.save();
    if (w.place === 'sea' || w.place === 'jump') { c.beginPath(); c.rect(0, 0, W, WATER_BOTTOM + (w.place === 'jump' ? -10 : 10)); c.clip(); }
    drawImg(c, img['w:' + w.w], x, y, spot.size * s, rot);
    c.restore();
  });
}

// ---------- one world layer
function worldLayer(c, name, t, scroll, intro) {
  paintWorld(c, name, t, scroll);
  paintDecor(c, name, t, scroll, img, { noPalms: intro });
  if (intro) gag.world(c, t, G);
  else drawWordObjects(c, t, true);
}

// ---------- cards at the top
const CARD_Y = spec.cardY || 470;
function cards(t) {
  const L = lip(worlds.walk);
  const plus = { text: ' + ', color: K.ink }, eq = { text: ' = ', color: K.ink };
  const lA = { text: la.g, color: la.color }, lB = { text: lb.g, color: lb.color };
  const font = '700 150px Andika';
  // s + h = ?   then   s + h = sh
  const titleOut = range(t, C.walk + 0.8, C.walk + 1.1);
  if (t < C.walk + 1.1) {
    const merged = t >= cueSound(C);
    const parts = [lA, plus, lB, eq, merged ? { text: GRAPH, color: SOUND_COLOR, mark: true } : { text: '?', color: K.hibiscus }];
    const s = pop(t, C.title - 0.45, 0.35) * (merged ? (0.92 + 0.08 * pop(t, cueSound(C), 0.3)) : 1) * (1 - titleOut);
    card(ctx, W / 2, CARD_Y, s, [{ parts, font, lh: 170 }], lip(worlds.intro));
  }
  // the sound alone while they walk to the first word
  const firstWord = C['word:' + spec.words[0].w];
  if (t >= C.walk + 1.0 && t < firstWord + 0.05) {
    const s = pop(t, C.walk + 1.0, 0.35) * (1 - range(t, firstWord - 0.1, firstWord + 0.05));
    card(ctx, W / 2, CARD_Y, s, [{ parts: [{ text: GRAPH, color: SOUND_COLOR, mark: true }], font: '700 190px Andika', lh: 200 }], L, { minW: 360 });
  }
  // each word: the word with its sound marked, the picture, and the Malayalam meaning
  spec.words.forEach((w, i) => {
    const tw = C['word:' + w.w]; const next = i + 1 < spec.words.length ? C['word:' + spec.words[i + 1].w] : C.end ?? C.recap;
    if (t < tw || t >= next + 0.05) return;
    const s = pop(t, tw, 0.3) * (1 - range(t, next - 0.04, next + 0.05));
    ctx.font = '700 150px Andika'; const ww = ctx.measureText(w.w).width;
    const fs = Math.min(150, Math.floor(150 * 560 / Math.max(560, ww)));   // long words shrink to fit the safe width
    card(ctx, W / 2, CARD_Y, s, [
      { parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 165, img: img['w:' + w.w], size: Math.min(150, fs + 10) },
      { text: w.ml, font: '800 64px Baloo', lh: 84, color: K.inkSoft },
    ], L, { minW: 520 });
  });
  // "sh at the end": the end words side by side, the sound pulsing
  const endWords = spec.words.filter(w => w.w.endsWith(GRAPH));
  if (C.end != null && endWords.length && t >= C.end && t < C.recap + 0.05) {
    const s = pop(t, C.end, 0.3) * (1 - range(t, C.recap - 0.05, C.recap + 0.05));
    const pulse = 1 + 0.06 * Math.sin((t - C.end) * 14);
    const parts = [];
    endWords.forEach((w, i) => { if (i) parts.push({ text: '  ', color: K.ink }); parts.push(...wordParts(w.w, GRAPH, SOUND_COLOR)); });
    card(ctx, W / 2, CARD_Y, s * pulse, [{ parts, font: '700 130px Andika', lh: 150 }], L);
  }
  // recap: every word, two columns
  if (t >= C.recap && t < C.logo + 0.1) {
    const out = range(t, C.logo - 0.25, C.logo);
    const n = spec.words.length, rows = Math.ceil(n / 2);
    spec.words.forEach((w, i) => {
      const col = i < rows ? 0 : 1, row = i < rows ? i : i - rows;
      const s = pop(t, C.recap + i * 0.1, 0.3) * (1 - out);
      // long words get a smaller font so the two columns never overlap (each card at most 360 wide)
      ctx.font = '700 92px Andika'; const tw = ctx.measureText(w.w).width; const fs = Math.min(92, Math.floor(92 * 300 / Math.max(300, tw)));
      card(ctx, W / 2 + (col ? 190 : -190), 370 + row * 135, s, [{ parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 100 }], L, { minW: 330, padY: 12, padX: 30, r: 30, lipH: 10 });
    });
  }
  // the end badge
  if (t >= C.logo) badge(ctx, W / 2, 470, 1.2 * pop(t, C.logo, 0.4), icon);
  // where to download it: under the letters from the recap to the end
  if (t >= C.recap + 0.3) storeBadges(ctx, W / 2, spec.badgesY || 1530, 104, gpBadge, asBadge, pop(t, C.recap + 0.3, 0.4));
}

// ---------- a frame
function renderAt(t) {
  const scroll = scrollAt(t);
  // which world, and the crossfades: intro -> walk at the walk, walk -> intro at outroScene (if the gag returns)
  const toWalk = easeInOut(range(t, C.walk + 0.45, C.walk + 1.05));
  const back = C.outroScene != null ? easeInOut(range(t, C.outroScene, C.outroScene + 0.5)) : 0;
  ctx.globalAlpha = 1;
  if (toWalk < 1) worldLayer(ctx, worlds.intro, t, 0, true);
  if (toWalk > 0 && back < 1) {
    if (toWalk < 1) { worldLayer(octx, worlds.walk, t, scroll, false); ctx.globalAlpha = toWalk; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }
    else worldLayer(ctx, worlds.walk, t, scroll, false);
  }
  if (back > 0) { worldLayer(octx, worlds.intro, t, 0, true); ctx.globalAlpha = back; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }

  // the letters
  let sA, sB;
  if (t < C.walk) ({ A: sA, B: sB } = gag.intro(ctx, t, G));
  else if (C.outroScene != null && t >= C.outroScene + 0.25) ({ A: sA, B: sB } = gag.outro(ctx, t, G));
  else {
    const gliding = C.outroScene != null && t >= backStart() && t < backEnd();
    const walking = walkingAt(t) || gliding;
    const ph = (t - C.walk) * Math.PI * 2 * 1.8;
    const dx = pairShift(t);
    const hold = (who) => ({ pose: 'to', x: G.handMeet(who), y: -F * 0.02 });
    sA = { t, x: pair.ax + dx, y: FEET, walk: walking ? ph : null, look: 0.6, mouth: 'smile', armL: 'down', armR: hold('A') };
    sB = { t, x: pair.bx + dx, y: FEET, walk: walking ? ph + Math.PI : null, look: -0.4, mouth: 'smile', armL: hold('B'), armR: 'down' };
    const s = sing(t);
    if (s > 0) for (const st of [sA, sB]) { st.mouth = 'open'; st.mouthAmt = s; }
    // cheer at the recap
    if (t >= C.recap) {
      const k = range(t, C.recap, C.recap + 0.25), j = Math.max(0, Math.sin(range(t, C.recap, C.recap + 0.5) * Math.PI)) * 50;
      sA.armL = { pose: 'down', to: 'cheer', k }; sB.armR = { pose: 'down', to: 'cheer', k };
      sA.hop = j; sB.hop = j; sA.eyes = sB.eyes = 'happy';
    }
  }
  A.draw(ctx, sA); B.draw(ctx, sB);
  if (t >= C.walk && !(C.outroScene != null && t >= C.outroScene + 0.5)) {
    ctx.globalAlpha = 1 - range(t, C.recap, C.recap + 0.3);
    drawWordObjects(ctx, t, false); ctx.globalAlpha = 1;
  }

  // effects over the letters
  if (t < C.walk + 0.5) gag.fx(ctx, t, G);
  spec.words.forEach((w, i) => {
    const tw = C['word:' + w.w]; if (t < tw || t > tw + 0.6) return;
    const s = pop(t, tw, 0.25) * (1 - range(t, tw + 0.4, tw + 0.6));
    burst(ctx, (A.last.x + B.last.x) / 2 + (i % 2 ? 150 : -150), Math.min(A.last.top, B.last.top) - 60, s * 0.7, soundParts(GRAPH + '!'), { rot: i % 2 ? 0.12 : -0.12 });
  });
  cards(t);
}

window.renderAt = renderAt;
window.ready = true;

// preview in a browser: plays the song and the animation together (click to start)
if (!q.has('render')) {
  const t0 = parseFloat(q.get('t'));
  if (!isNaN(t0)) renderAt(t0);
  else {
    renderAt(0);
    const audio = new Audio(P + 'audio/song.mp3');
    canvas.addEventListener('click', () => { audio.currentTime = 0; audio.play(); const loop = () => { renderAt(audio.currentTime); if (!audio.ended) requestAnimationFrame(loop); }; loop(); });
  }
}
