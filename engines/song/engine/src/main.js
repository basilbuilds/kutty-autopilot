// The director: reads the project's spec.json and timeline.json (made by cues.py from the song) and draws frame t.
// window.renderAt(t), window.DURATION and window.ready are what render.mjs uses; window.probeAt(t) returns what a
// frame drew (pictures, letters, cards, bursts with their boxes) for the engine's checks in make.py.
//
// The frame, top to bottom: the title or word card (y 300 to 650), the gag's things or the word pictures (y 600 to
// 990), the two letters standing centred (feet at y 1430), the store badges from the recap on (y 1480 to 1580).
import { K, clamp, lerp, range, easeOut, easeInOut, pop, drawImg, loadImage, probe, probeReset, probeMark, probeBox, asRole, SAFE } from './draw.js';
import { paintWorld, paintDecor, W, H, FEET, WATER_BOTTOM, WORLDS } from './scene.js';
import { Letter } from './actor.js';
import { card, burst, wordParts, badge, storeBadges, sparkles } from './props.js';
import { GAGS, GAG_WORLD, cueSound, burstSpot } from './gags.js';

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
const PROPS = ['elephant', 'zzz', 'canoe', 'sailboat', 'locomotive', 'railway_car', 'bell', 'duck', 'honeybee', 'crescent_moon', 'coconut'];
if (spec.gagEmoji && !PROPS.includes(spec.gagEmoji)) PROPS.push(spec.gagEmoji);
await Promise.all(PROPS.map(async n => { img[n] = await loadImage('/assets/emoji/' + n + '.webp'); }));
await Promise.all(spec.words.map(async w => { img['w:' + w.w] = await loadImage('/assets/emoji/' + w.emoji + '.webp'); }));
const icon = await loadImage('/assets/icon.png');
const gpBadge = await loadImage('/assets/badges/google-play.png'), asBadge = await loadImage('/assets/badges/app-store.svg');

const C = tl.cues;
const GRAPH = spec.sound;            // "sh"
const SOUND_COLOR = spec.soundColor || K.consonant;
const gag = GAGS[spec.gag];
if (!gag) throw new Error('unknown gag ' + spec.gag);
const worlds = { intro: (spec.worlds && spec.worlds.intro) || GAG_WORLD[spec.gag], walk: (spec.worlds && spec.worlds.walk) || 'kovalam' };
const lip = (w) => ({ backwaters: '#07867F', kovalam: '#DB6413', munnar: '#128A55', spice: '#2E7D32', pooram: '#D62E52', vallamkali: '#1F86D6', onam: '#E07A00', night: '#5426D6' }[w] || K.royal);

// ---------- the letters, centred on the frame
// The safe area is narrower on the right (Instagram's buttons), so the room is the smaller side: 378 px each way.
// A pair too wide for it with an arm out (w + o) is drawn a little smaller.
const CX = W / 2;
const HALF = Math.min(CX - SAFE.x0, SAFE.x1 - CX);
const [la, lb] = spec.letters;
const reach = (f) => f * 0.15;       // a hand out beyond the body (cheer, hips, wave)
let F = spec.letterSize || 500;
let A = new Letter(la.g, la.color, F, 1, 'A');
let B = new Letter(lb.g, lb.color, F, 7, 'B');
{
  const need = (A.bodyW + B.bodyW + F * 0.03) / 2 + reach(F);
  if (need > HALF) {
    F = Math.floor(F * HALF / need);
    A = new Letter(la.g, la.color, F, 1, 'A'); B = new Letter(lb.g, lb.color, F, 7, 'B');
  }
}
// together: B's left edge touching A's right edge, the two of them centred
const gap = F * 0.03;
const span = A.bodyW + gap + B.bodyW;
const pair = { ax: CX - span / 2 + A.bodyW / 2, bx: CX + span / 2 - B.bodyW / 2 };
// apart (before "together"): a step apart, still centred, hands inside the safe area
const sep = clamp(2 * (HALF - reach(F)) - A.bodyW - B.bodyW, gap, F * 0.24);
const spanA = A.bodyW + sep + B.bodyW;
const apart = { ax: CX - spanA / 2 + A.bodyW / 2, bx: CX + spanA / 2 - B.bodyW / 2 };

const words = tl.words || [];
const env = tl.env || [];
const amp = (t) => env[Math.max(0, Math.min(env.length - 1, Math.round(t * 30)))] || 0;
function sing(t) {
  for (const w of words) if (t >= w.start - 0.04 && t <= w.end + 0.03) return clamp(0.3 + amp(t) * 0.9);
  return 0;
}
const soundParts = (text) => wordParts(text, GRAPH, SOUND_COLOR);
// The hook: the title card shows the answer when the first line sings it, and never later than 3 s
const ANSWER = clamp(C.answer ?? cueSound(C) ?? 3, 0.9, 3.0);
const ECHOES = tl.echoes || [];
const G = {
  echoes: ECHOES,
  A, B, C, img, spec, sing, amp, pair, apart, CX, K, F, soundParts, answerAt: ANSWER,
  handMeet: (who) => {   // the meeting point of their inner hands, in each body's own space
    const mid = (pair.ax + pair.bx) / 2;
    return who === 'A' ? mid - pair.ax - F * 0.02 : mid - pair.bx + F * 0.02;
  },
};

window.DURATION = tl.duration;
window.TIMES = { answer: ANSWER, walk: C.walk, recap: C.recap, outroScene: C.outroScene ?? null, logo: C.logo, F, pair, apart, CX };

// ---------- the walk: ground scroll and the word pictures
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
const backStart = () => C.outroScene - 0.35, backEnd = () => C.outroScene + 0.25;

// Each word's picture appears in the world as it is sung, big (230 px, under the emoji's own 256), drifts back as the
// pair walks, and fades just before the next picture in its row: one picture per row at a time, never overlapping.
//   band   on the far ground or in the sky, right of centre between the card and the letters' heads
//   water  floating (or jumping) on the water left of the pair, in worlds with water
const hasWater = (w) => !!WORLDS[w].water;
const SPOT = {
  sea: { x: 178, y: 1092, size: 220, par: 0, row: 'water' }, jump: { x: 178, y: 1110, size: 200, par: 0, row: 'water' },
  sky: { x: 768, y: 808, size: 220, par: 0.45, row: 'band' },
  sand: { x: 768, y: 808, size: 220, par: 0.6, row: 'band' }, ground: { x: 768, y: 808, size: 220, par: 0.6, row: 'band' },
};
const spotOf = (w) => { const s = SPOT[w.place] || SPOT.ground; return s.row === 'water' && !hasWater(worlds.walk) ? SPOT.ground : s; };
function leaveAt(i) {
  const row = spotOf(spec.words[i]).row;
  for (let j = i + 1; j < spec.words.length; j++) if (spotOf(spec.words[j]).row === row) return C['word:' + spec.words[j].w];
  return C.recap + 0.2;
}
function drawWordObjects(c, t) {
  const sNow = scrollAt(t);
  spec.words.forEach((w, i) => {
    const tw = C['word:' + w.w]; if (tw == null || t < tw - 0.02) return;
    const tOut = leaveAt(i); if (t >= tOut) return;
    const spot = spotOf(w);
    const x = spot.x - (sNow - scrollAt(tw)) * spot.par;
    const s = pop(t, tw, 0.35);
    // fades before the next one comes, and before it would touch the safe area's left edge
    const a = range(t, tOut, tOut - 0.22) * (spot.par ? range(x - spot.size * 0.5, SAFE.x0, SAFE.x0 + 50) : 1);
    if (a <= 0) return;
    let y = spot.y, rot = 0;
    if (w.place === 'jump') { const u = range(t, tw, tw + 0.9); y = spot.y - Math.sin(u * Math.PI) * 220; rot = lerp(-0.6, 0.6, u); }
    if (w.place === 'sea') y += Math.sin(t * 2.4 + x * 0.01) * 6;
    c.save();
    if (spot.row === 'band') {   // a soft white disc behind it, like a sticker: it reads on any world and over passing scenery
      const R = spot.size * 0.56 * s;
      c.globalAlpha = a;
      c.fillStyle = 'rgba(43,35,80,0.16)'; c.beginPath(); c.arc(x + 5, y + 9, R, 0, Math.PI * 2); c.fill();
      c.fillStyle = lip(worlds.walk); c.beginPath(); c.arc(x, y + 7, R, 0, Math.PI * 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.94)'; c.beginPath(); c.arc(x, y, R, 0, Math.PI * 2); c.fill();
      probeBox(c, 'disc', x - R, y - R, x + R, y + R + 7, { role: 'prop', group: 'word:' + w.w });
      c.globalAlpha = 1;
    }
    if (spot.row === 'water') { c.beginPath(); c.rect(0, 0, W, WATER_BOTTOM + (w.place === 'jump' ? -10 : 10)); c.clip(); }
    asRole('prop', 'word:' + w.w, () => drawImg(c, img['w:' + w.w], x, y, spot.size * s, rot, a));
    c.restore();
  });
}

// ---------- one world layer
function worldLayer(c, name, t, scroll, intro) {
  paintWorld(c, name, t, scroll, 3, { sky: intro && gag.sky ? (cc) => gag.sky(cc, t, G) : null });
  paintDecor(c, name, t, scroll, img, { none: intro });
  if (intro) gag.world(c, t, G);
  else drawWordObjects(c, t);
}

// ---------- cards at the top
const CARD_Y = spec.cardY || 470;
// "sh at the end": the words that end with the sound and are sung in the line before "end" (two at most)
const endWords = (() => {
  const all = spec.words.filter(w => w.w.endsWith(GRAPH));
  if (C.end == null) return all.slice(-2);
  const sung = new Set((tl.lyrics || []).filter(x => x.start >= C.end - 2.5 && x.start <= C.end + 0.3).map(x => x.text.toLowerCase().replace(/[^a-z]/g, '')));
  const picked = all.filter(w => sung.has(w.w));
  return (picked.length ? picked : all).slice(-2);
})();
const bump = (t, t0, d = 0.35) => (t < t0 ? 0 : Math.sin(range(t, t0, t0 + d) * Math.PI));
function cards(t) {
  const L = lip(worlds.walk);
  const plus = { text: ' + ', color: K.ink }, eq = { text: ' = ', color: K.ink };
  const lA = { text: la.g, color: la.color }, lB = { text: lb.g, color: lb.color };
  const font = '700 140px Andika';
  // s + h = ?   then (by 3 s)   s + h = sh, pulsing again when they say it together
  const titleOut = range(t, C.walk + 0.8, C.walk + 1.1);
  if (t < C.walk + 1.1) {
    const answered = t >= ANSWER;
    // until the answer the "?" bounces every 0.7 s: a question a muted viewer sees in the first second
    const qb = t < 0.45 ? 0 : Math.max(0, Math.sin(((t - 0.45) % 0.7) / 0.7 * Math.PI));
    if (!answered && qb > 0.6) probeMark('fx:question ' + Math.floor((t - 0.45) / 0.7), 1);
    const q = { text: '?', color: K.hibiscus, scale: 1 + 0.38 * qb, rot: 0.25 * qb * (Math.floor((t - 0.45) / 0.7) % 2 ? 1 : -1) };
    const parts = [lA, plus, lB, eq, answered ? { text: GRAPH, color: SOUND_COLOR, mark: true } : q];
    const s = pop(t, -0.25, 0.35) * (1 + 0.12 * bump(t, ANSWER) + 0.1 * bump(t, cueSound(C))) * (1 - titleOut);
    // sparkles behind the card: they burst out around it and never cover its letters
    sparkles(ctx, CX, CARD_Y, t, ANSWER, SOUND_COLOR);
    card(ctx, CX, CARD_Y, s, [{ parts, font, lh: 160 }], lip(worlds.intro));
  }
  // the sound alone while they walk to the first word
  const firstWord = C['word:' + spec.words[0].w];
  if (t >= C.walk + 1.0 && t < firstWord + 0.05) {
    const s = pop(t, C.walk + 1.0, 0.35) * (1 - range(t, firstWord - 0.1, firstWord + 0.05));
    card(ctx, CX, CARD_Y, s, [{ parts: [{ text: GRAPH, color: SOUND_COLOR, mark: true }], font: '700 200px Andika', lh: 210 }], L, { minW: 380 });
  }
  // each word: its picture, the word with its sound marked, and the Malayalam meaning
  spec.words.forEach((w, i) => {
    const tw = C['word:' + w.w]; const next = i + 1 < spec.words.length ? C['word:' + spec.words[i + 1].w] : C.end ?? C.recap;
    if (t < tw || t >= next + 0.05) return;
    const s = pop(t, tw, 0.3) * (1 - range(t, next - 0.04, next + 0.05));
    ctx.font = '700 150px Andika'; const ww = ctx.measureText(w.w).width;
    const fs = Math.min(150, Math.floor(150 * 420 / Math.max(420, ww)));   // long words shrink to fit the safe width
    card(ctx, CX, CARD_Y, s, [
      { parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 200, img: img['w:' + w.w], size: 190 },
      { text: w.ml, font: '800 72px Baloo', lh: 92, color: K.inkSoft },
    ], L, { minW: 560 });
  });
  // "sh at the end": the end words side by side, the sound pulsing
  if (C.end != null && endWords.length && t >= C.end && t < C.recap + 0.05) {
    const s = pop(t, C.end, 0.3) * (1 - range(t, C.recap - 0.05, C.recap + 0.05));
    const pulse = 1 + 0.06 * Math.sin((t - C.end) * 14);
    const parts = [];
    endWords.forEach((w, i) => { if (i) parts.push({ text: '  ', color: K.ink }); parts.push(...wordParts(w.w, GRAPH, SOUND_COLOR)); });
    card(ctx, CX, CARD_Y, s * pulse, [{ parts, font: '700 140px Andika', lh: 160 }], L);
  }
  // recap: every word, two columns, big enough to read on a phone
  if (t >= C.recap && t < C.logo + 0.1) {
    const t0 = Math.min(C.logo - 0.25, C.outroScene ?? 1e9), out = range(t, t0, t0 + 0.25);   // gone as the gag's world comes back
    const n = spec.words.length, rows = Math.ceil(n / 2);
    spec.words.forEach((w, i) => {
      const col = i < rows ? 0 : 1, row = i < rows ? i : i - rows;
      const s = pop(t, C.recap + i * (tl.recapStep ?? 0.1), 0.3) * (1 - out);   // one after another
      ctx.font = '700 112px Andika'; const tw = ctx.measureText(w.w).width; const fs = Math.min(112, Math.floor(112 * 290 / Math.max(290, tw)));
      card(ctx, CX + (col ? 190 : -190), 392 + row * 152, s, [{ parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 120 }], L, { minW: 350, padY: 12, padX: 26, r: 30, lipH: 10 });
    });
  }
  // the end badge
  if (t >= C.logo) badge(ctx, CX, 470, 1.15 * pop(t, C.logo, 0.4), icon);
  // where to download it: under the letters from the recap to the end
  if (t >= C.recap + 0.3) storeBadges(ctx, CX, spec.badgesY || 1530, 104, gpBadge, asBadge, pop(t, C.recap + 0.3, 0.4));
}

// ---------- what a letter is doing, for the checks (a new pose is something new on screen)
const GAG_MOUTH = new Set(['sss', 'shh', 'o', 'tongue', 'grin', 'flat']);
const armName = (a) => !a ? 'down' : typeof a === 'string' ? a : a.to ? ((a.k ?? 0) > 0.5 ? (a.to.pose || a.to) : (a.pose || 'down')) : (a.pose || 'down');
const poseOf = (s) => [s.eyes || 'open', GAG_MOUTH.has(s.mouth) ? s.mouth : '', armName(s.armL), armName(s.armR), (s.scale ?? 1) < 0.95 ? 'small' : '', (s.hop || 0) > 20 ? 'hop' : '', Math.abs(s.rot || 0) > 0.1 ? 'tilt' : ''].join(',');

// ---------- a frame
function renderAt(t) {
  const scroll = scrollAt(t);
  // which world, and the crossfades: intro -> walk at the walk, walk -> intro at outroScene (if the gag returns)
  const toWalk = easeInOut(range(t, C.walk + 0.45, C.walk + 1.05));
  const back = C.outroScene != null ? easeInOut(range(t, C.outroScene, C.outroScene + 0.5)) : 0;
  ctx.globalAlpha = 1;
  if (toWalk < 1) { probe.alphaMul = 1 - toWalk; worldLayer(ctx, worlds.intro, t, 0, true); }
  if (toWalk > 0 && back < 1) {
    probe.alphaMul = toWalk * (1 - back);
    if (toWalk < 1) { worldLayer(octx, worlds.walk, t, scroll, false); ctx.globalAlpha = toWalk; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }
    else worldLayer(ctx, worlds.walk, t, scroll, false);
  }
  if (back > 0) { probe.alphaMul = back; worldLayer(octx, worlds.intro, t, 0, true); ctx.globalAlpha = back; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }
  probe.alphaMul = 1;

  // the letters
  let sA, sB;
  if (t < C.walk) ({ A: sA, B: sB } = gag.intro(ctx, t, G));
  else if (C.outroScene != null && t >= C.outroScene + 0.25) ({ A: sA, B: sB } = gag.outro(ctx, t, G));
  else {
    const gliding = C.outroScene != null && t >= backStart() && t < backEnd();
    const walking = walkingAt(t) || gliding;
    const ph = (t - C.walk) * Math.PI * 2 * 1.8;
    const hold = (who) => ({ pose: 'to', x: G.handMeet(who), y: -F * 0.02 });
    sA = { t, x: pair.ax, y: FEET, walk: walking ? ph : null, look: 0.6, mouth: 'smile', armL: 'down', armR: hold('A') };
    sB = { t, x: pair.bx, y: FEET, walk: walking ? ph + Math.PI : null, look: -0.4, mouth: 'smile', armL: hold('B'), armR: 'down' };
    const s = sing(t);
    if (s > 0) for (const st of [sA, sB]) { st.mouth = 'open'; st.mouthAmt = s; }
    // cheer at the recap
    if (t >= C.recap) {
      const k = range(t, C.recap, C.recap + 0.25), j = Math.max(0, Math.sin(range(t, C.recap, C.recap + 0.5) * Math.PI)) * 50;
      sA.armL = { pose: 'down', to: 'cheer', k }; sB.armR = { pose: 'down', to: 'cheer', k };
      sA.hop = j; sB.hop = j; sA.eyes = sB.eyes = 'happy';
    }
  }
  // echo beats (made by cues.py in long music breaks): a hop with the sound
  for (const e of ECHOES) if (t >= e && t < e + 0.5) { const j = Math.sin(range(t, e, e + 0.45) * Math.PI) * 34; sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j; sA.eyes = sB.eyes = 'happy'; }
  A.draw(ctx, sA); B.draw(ctx, sB);
  probeMark('pose:A:' + poseOf(sA)); probeMark('pose:B:' + poseOf(sB));

  // effects over the letters
  if (t < C.walk + 0.5) gag.fx(ctx, t, G);
  for (const e of ECHOES) if (t >= e && t < e + 0.9) {
    // in the gag's world at the gag's free spot; on the walk over the left letter (the word pictures are on the right)
    const s = pop(t, e, 0.3) * (1 - range(t, e + 0.6, e + 0.9));
    const at = t < C.walk + 0.5 || (C.outroScene != null && t >= C.outroScene) ? burstSpot(G) : { x: CX - 175, y: Math.min(A.last.top, B.last.top) - 90, s: 0.85 };
    burst(ctx, at.x, at.y, s * (at.s ?? 0.85), soundParts(GRAPH + '!'), { rot: -0.1 });
  }
  cards(t);
}

window.renderAt = renderAt;
// what frame t drew: pictures and boxes with their roles, the letters, the cards and bursts (see draw.js)
window.probeAt = (t) => { probeReset(); probe.on = true; try { renderAt(t); } finally { probe.on = false; } return probe.items; };
window.ready = true;

// preview in a browser: plays the song and the animation together (click to start)
if (!q.has('render')) {
  const t0 = parseFloat(q.get('t'));
  if (!isNaN(t0)) renderAt(t0);
  else {
    renderAt(0);
    const audio = new Audio(P + 'song.mp3');
    canvas.addEventListener('click', () => { audio.currentTime = 0; audio.play(); const loop = () => { renderAt(audio.currentTime); if (!audio.ended) requestAnimationFrame(loop); }; loop(); });
  }
}
