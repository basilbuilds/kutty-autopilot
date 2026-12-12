// The director: reads the project's spec.json and timeline.json (made by cues.py from the song) and draws frame t.
// window.renderAt(t), window.DURATION and window.ready are what render.mjs uses; window.probeAt(t) returns what a
// frame drew (pictures, letters, cards, bursts with their boxes) for the engine's checks in make.py.
//
// The frame, top to bottom: the cards (y 300 to 660: the title, the sound, each word, the recap, the end badge; only
// one at a time, a card fades out before the next fades in), the gag's things or the words' pictures (y 665 to 965),
// the two letters standing centred (feet at y 1430), the store badges from the recap on (y 1480 to 1580).
// The day's style (spec.style, look.js) decides how the words' pictures appear, how the letters move and the scenery.
import { K, clamp, lerp, range, easeOut, easeInOut, backOut, pop, drawImg, loadImage, probe, probeReset, probeMark, probeBox, asRole, SAFE, rnd } from './draw.js';
import { paintWorld, paintDecor, W, H, FEET, WATER_BOTTOM, GROUND_TOP, HORIZON, WORLDS, DECOR, DECOR_SPAN, decorX, decorBox } from './scene.js';
import { Letter } from './actor.js';
import { card, burst, wordParts, badge, storeBadges, sparkles, measureParts } from './props.js';
import { GAGS, GAG_WORLD, cueSound, burstSpot } from './gags.js';
import { lookOf, stage, nightTint, stars, moon, bunting, fairyLights, starLantern, snakeBoat, oar, rays, confetti, disc, rosette, glowBubble, tile } from './look.js';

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
const PROPS = ['elephant', 'zzz', 'canoe', 'sailboat', 'locomotive', 'railway_car', 'bell', 'duck', 'honeybee', 'crescent_moon', 'coconut',
  'clapping_hands', 'wrapped_gift', 'sunglasses'];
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
const LOOK = lookOf(spec);
const STILL = LOOK.stage === 'still';
const worlds = { intro: (spec.worlds && spec.worlds.intro) || GAG_WORLD[spec.gag], walk: (spec.worlds && spec.worlds.walk) || 'kovalam' };
const lip = (w) => ({ backwaters: '#07867F', kovalam: '#DB6413', munnar: '#128A55', spice: '#2E7D32', pooram: '#D62E52', vallamkali: '#1F86D6', onam: '#E07A00', night: '#5426D6' }[w] || K.royal);
const GENTLE = !!LOOK.gentle;

// ---------- the letters, centred on the frame
// The safe area is narrower on the right (Instagram's buttons), so the room is the smaller side: 378 px each way.
// A pair too wide for it with an arm out (w + o) is drawn a little smaller.
const CX = W / 2;
const HALF = Math.min(CX - SAFE.x0, SAFE.x1 - CX);
const [la, lb] = spec.letters;
const reach = (f) => f * 0.15;       // a hand out beyond the body (cheer, hips, wave)
// the gap between the two bodies when together: each outline takes 0.014 F, so 0.03 F left them touching, and t's bar
// or o's side ran into the other letter (review 2026-12-09, 2026-12-10); 0.07 F leaves a clear sliver
const PAIR_GAP = 0.07;
let F = spec.letterSize || LOOK.letterSize || 500;
let A = new Letter(la.g, la.color, F, 1, 'A');
let B = new Letter(lb.g, lb.color, F, 7, 'B');
{
  const need = (A.bodyW + B.bodyW + F * PAIR_GAP) / 2 + reach(F);
  if (need > HALF) {
    F = Math.floor(F * HALF / need);
    A = new Letter(la.g, la.color, F, 1, 'A'); B = new Letter(lb.g, lb.color, F, 7, 'B');
  }
  // a tall letter (h, k, t, l, b, d) keeps its head under y 990, so the pictures above it stay big
  const tall = Math.max(A.height, B.height);
  if (FEET - tall < 990) {
    F = Math.floor(F * (FEET - 990) / tall);
    A = new Letter(la.g, la.color, F, 1, 'A'); B = new Letter(lb.g, lb.color, F, 7, 'B');
  }
}
// together: a small gap between A's right edge and B's left edge (their hands meet in it), the two of them centred
const gap = F * PAIR_GAP;
const span = A.bodyW + gap + B.bodyW;
const pair = { ax: CX - span / 2 + A.bodyW / 2, bx: CX + span / 2 - B.bodyW / 2 };
// apart (before "together"): a step apart, still centred, hands inside the safe area
const sep = clamp(2 * (HALF - reach(F)) - A.bodyW - B.bodyW, gap, F * 0.24);
const spanA = A.bodyW + sep + B.bodyW;
const apart = { ax: CX - spanA / 2 + A.bodyW / 2, bx: CX + spanA / 2 - B.bodyW / 2 };
// the middle zone, between the cards and the taller letter's head (with room for a hop): the words' pictures go here
// and are made to fit it (tall letters like h, k, t leave less room)
const ZONE = { top: 664, bottom: Math.min(1040, FEET - Math.max(A.height, B.height) - 40) };
const MIDP = { x: CX, y: (ZONE.top + ZONE.bottom) / 2 };
const MAXR = (ZONE.bottom - ZONE.top) / 2;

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
  firstWord: Math.min(...spec.words.map(w => C['word:' + w.w] ?? 1e9)),
  handMeet: (who) => {   // the meeting point of their inner hands, in each body's own space
    const mid = (pair.ax + pair.bx) / 2;
    return who === 'A' ? mid - pair.ax - F * 0.02 : mid - pair.bx + F * 0.02;
  },
};

// ---------- the beat (cues.py finds it in the song; a grid at the style's tempo when it could not)
const BEATS = (() => {
  if (tl.beats && tl.beats.length >= 8) return tl.beats;
  const bpm = Number(((spec.song.chunks[0].positive_styles || []).join(' ').match(/(\d{2,3})\s*bpm/) || [])[1] || 108);
  const p = 60 / bpm, t0 = (words[0] && words[0].start) || 0.3, out = [];
  for (let t = t0 - p * Math.floor(t0 / p); t < tl.duration + 1; t += p) out.push(+t.toFixed(3));
  return out;
})();
// where t is in the beat: k the beat's number, u 0..1 through it
function beatAt(t) {
  if (t < BEATS[0]) return { k: -1, u: 0, len: BEATS[1] - BEATS[0] };
  let lo = 0, hi = BEATS.length - 1;
  while (lo < hi) { const m = (lo + hi + 1) >> 1; if (BEATS[m] <= t) lo = m; else hi = m - 1; }
  const len = lo + 1 < BEATS.length ? BEATS[lo + 1] - BEATS[lo] : BEATS[lo] - BEATS[lo - 1];
  return { k: lo, u: clamp((t - BEATS[lo]) / len), len };
}
const beatPulse = (t) => { const b = beatAt(t); return b.k < 0 ? 0 : Math.max(0, 1 - b.u * 2.2); };

// ---------- the timeline of the top zone: one card at a time
const wordAt = (i) => C['word:' + spec.words[i].w];
// (the chant's "Who says sh?" is sung before every word, but only the first one gets the card: a word's card and
// picture stay until the next word, so they are up long enough to read)
const firstTop = Math.min(...spec.words.map((w, i) => wordAt(i)));
const recapOut = Math.min(C.logo, C.outroScene ?? 1e9) - 0.04;
// the change to the style's world: 0.45 s after the walk starts, and always done before the first word's card comes
// (when a take has a short break the gag's things would still be up under the card)
const FADE_IN = { a: Math.min(C.walk + 0.45, firstTop - 0.66), b: Math.min(C.walk + 1.05, firstTop - 0.06) };
const TOP = [];
TOP.push({ kind: 'title', a: -1, b: Math.min(C.walk + 0.85, firstTop - 0.04) });
if (firstTop - (C.walk + 0.95) > 0.55) TOP.push({ kind: LOOK.call ? 'call' : 'sound', a: C.walk + 0.95, b: firstTop - 0.04 });
spec.words.forEach((w, i) => {
  const next = i + 1 < spec.words.length ? wordAt(i + 1) : (C.end ?? C.recap);
  TOP.push({ kind: 'word', i, a: wordAt(i), b: next - 0.04 });
});
if (C.end != null) TOP.push({ kind: 'end', a: C.end, b: C.recap - 0.04 });
TOP.push({ kind: 'recap', a: C.recap, b: recapOut });
TOP.push({ kind: 'logo', a: C.logo, b: 1e9 });
// how visible a card is: fades in over 0.12 s growing from 0.86 (a small overshoot), fades out over the last 0.12 s
const FADE = GENTLE ? 0.22 : 0.12;
function showing(seg, t) {
  if (t < seg.a || t >= seg.b) return null;
  const f = Math.min(FADE, (seg.b - seg.a) / 3);
  const a = seg.a < 0 ? 1 - range(t, seg.b - f, seg.b) : Math.min(range(t, seg.a, seg.a + f), 1 - range(t, seg.b - f, seg.b));
  const s = seg.a < 0 ? 1 : GENTLE ? lerp(0.94, 1, easeOut(range(t, seg.a, seg.a + 0.4))) : lerp(0.86, 1, backOut(range(t, seg.a, seg.a + 0.3)));
  return { a, s };
}

window.DURATION = tl.duration;
window.TIMES = { answer: ANSWER, walk: C.walk, recap: C.recap, outroScene: C.outroScene ?? null, logo: C.logo, F, pair, apart, CX, style: spec.style || 'clap', stage: LOOK.stage };

// ---------- the walk: ground scroll (walk styles, and the river under the snake boat)
const SPEED = spec.walkSpeed || (LOOK.motion === 'march' ? 230 : 210);
function scrollAt(t) {
  if (STILL && !LOOK.river) return 0;
  const t0 = C.walk + 0.2, t1 = C.recap + 0.3;
  if (t < t0) return 0;
  // ease in over 0.6 s, steady, ease out over 0.6 s at the recap
  const run = (x) => (x < 0.6 ? (x * x) / 1.2 : x - 0.3);
  const tt = Math.min(t, t1) - t0;
  let s = run(tt) * SPEED;
  if (t > t1) { const e = Math.min(0.6, t - t1); s += (e - (e * e) / 1.2) * SPEED; }
  return s;
}
const walkingAt = (t) => !STILL && t >= C.walk && t < C.recap + 0.5;
const backStart = () => C.outroScene - 0.35, backEnd = () => C.outroScene + 0.25;
const hasWater = (w) => !!WORLDS[w].water && !LOOK.river;

// ---------- the words' pictures (look.js lists the presenters). present(t) says where each visible one is, so the
// same numbers draw it and plan the scenery around it.
const SPOT = {
  sea: { x: 178, y: 1092, size: 220, par: 0, row: 'water' }, jump: { x: 178, y: 1110, size: 200, par: 0, row: 'water' },
  sky: { x: 768, y: 808, size: 220, par: 0.45, row: 'band' },
  sand: { x: 768, y: 808, size: 220, par: 0.6, row: 'band' }, ground: { x: 768, y: 808, size: 220, par: 0.6, row: 'band' },
};
const BAND = { x: 768, y: 808, size: 220, par: 0.6, row: 'band' };
// the water's pictures left of the pair: never behind the left letter, never past the safe area's edge, and big; when
// the pair leaves less than 212 px there, those words come in the circle right of the pair instead
const WATER_ROOM = pair.ax - A.bodyW / 2 - 10 - (SAFE.x0 + 4);
for (const sp of [SPOT.sea, SPOT.jump]) { sp.size = Math.min(sp.size, WATER_ROOM / (sp === SPOT.jump ? 1.06 : 1)); sp.x = SAFE.x0 + 4 + WATER_ROOM / 2; sp.y = Math.min(sp.y, 1070); }
for (const sp of [SPOT.sky, SPOT.sand, SPOT.ground, BAND]) {
  // the circle (and its pop) fits between the cards and the head: a smaller circle, never a higher one
  const room = ZONE.bottom - (ZONE.top + 18);
  sp.size = Math.min(sp.size, room / 1.2); sp.y = Math.min(sp.y, ZONE.top + 18 + room / 2);
}
function spotOf(w, i) {
  if (LOOK.present === 'rosette') return { ...BAND, par: 1 };
  if (LOOK.present === 'sides') return { x: i % 2 ? CX + 228 : CX - 228, y: BAND.y, size: BAND.size, par: 0, row: i % 2 ? 'right' : 'left' };
  const s = SPOT[w.place] || SPOT.ground;
  return s.row === 'water' && (!hasWater(worlds.walk) || WATER_ROOM < 212) ? SPOT.ground : s;
}
const SINGLE = ['glow', 'spot', 'gift'].includes(LOOK.present);
// when word i leaves: the next word in its row (one picture per row at a time), or before the recap
function leaveAt(i) {
  if (LOOK.present === 'tiles') return C.recap - 0.05;
  if (SINGLE) return i + 1 < spec.words.length ? (LOOK.present === 'gift' ? giftIn(i + 1) : wordAt(i + 1)) - 0.05 : C.recap - 0.05;
  const row = spotOf(spec.words[i], i).row;
  for (let j = i + 1; j < spec.words.length; j++) if (spotOf(spec.words[j], j).row === row) return wordAt(j);
  return C.recap + 0.05;   // gone as they cheer (a raised hand reached the last water picture)
}
// the gift box comes 0.55 s before its word (after the word before it has gone)
function giftIn(i) { return wordAt(i) - 0.04; }
// the count's grid: rows of up to three tiles, centred over the letters. A row is centred on the tiles it shows so
// far: in the 0.3 s before a word the tiles already there slide over to make room, then its tile pops into the gap
// (the third word of four sat alone at the left of its row, "an orphan chip", in its still: review 2026-12-10)
const TGAP = 22, TILE = Math.min(176, Math.floor((ZONE.bottom - ZONE.top - 16 - TGAP) / 2));
const tileRows = (() => {
  const n = spec.words.length, rows = Math.ceil(n / 3), per = Math.ceil(n / rows), out = [];
  const top = MIDP.y + 8 - (rows * TILE + (rows - 1) * TGAP) / 2;
  for (let i = 0; i < n; i++) { const r = Math.floor(i / per); out.push({ i, r, c: i - r * per, y: top + r * (TILE + TGAP) + TILE / 2 }); }
  return out;
})();
const TILE_ROOM = 0.3;
const tileX = (c, m) => CX + (c - (m - 1) / 2) * (TILE + TGAP);
function tileAt(i, t) {
  const p = tileRows[i], row = tileRows.filter(q => q.r === p.r);
  const coming = row.filter(q => (wordAt(q.i) ?? 1e9) - TILE_ROOM <= t);
  const m = Math.max(p.c + 1, coming.length);
  const latest = Math.max(...coming.map(q => wordAt(q.i) ?? 1e9));
  const before = Math.max(p.c + 1, m - 1);
  const k = easeOut(range(t, latest - TILE_ROOM, latest));
  return { x: lerp(tileX(p.c, before), tileX(p.c, m), m > before ? k : 1), y: p.y };
}
function present(t) {
  const out = [], sNow = scrollAt(t);
  spec.words.forEach((w, i) => {
    const tw = wordAt(i); if (tw == null) return;
    const tOut = leaveAt(i);
    const p = LOOK.present;
    if (p === 'gift') {
      const g0 = giftIn(i);
      if (t < g0 || t >= tOut) return;
      const ga = range(t, g0, g0 + 0.1) * (1 - range(t, tw + 0.16, tw + 0.36));   // the box: in, a shake, gone
      const open = range(t, tw + 0.08, tw + 0.5), lv = range(t, tOut - 0.3, tOut), k = 1 - 0.3 * lv;
      const a = range(t, tw + 0.08, tw + 0.3) * (1 - lv);
      const R = Math.min(126, MAXR - 10);
      out.push({ i, w, kind: 'gift', x: MIDP.x, y: MIDP.y - lv * 28 + (1 - easeOut(open)) * 50 + Math.sin(t * 1.8) * 4,
        size: R * 1.62 * k, R: R * k, a, box: { a: ga, s: 1 + 0.12 * range(t, tw, tw + 0.3), x: MIDP.x, y: MIDP.y + 20 } });
      return;
    }
    if (t < tw - 0.02 || t >= tOut) return;
    if (p === 'glow') {
      const e = easeOut(range(t, tw, tw + 0.6)), lv = range(t, tOut - 0.3, tOut), k = 1 - 0.3 * lv;
      const R = Math.min(126, MAXR - 10);
      out.push({ i, w, kind: 'glow', x: MIDP.x, y: MIDP.y + (1 - e) * 60 - lv * 28 + Math.sin(t * 1.6) * 5, size: R * 1.62 * k, R: R * k, a: range(t, tw, tw + 0.35) * (1 - lv) });
    } else if (p === 'spot') {
      const s = lerp(1.32, 1, backOut(range(t, tw, tw + 0.25), 1.2)) * (1 + 0.04 * beatPulse(t)) * (1 - 0.1 * range(t, tOut - 0.15, tOut));
      const R = Math.min(142, MAXR);
      out.push({ i, w, kind: 'spot', x: MIDP.x, y: MIDP.y, size: R * 1.6 * Math.min(1, s), R, a: range(t, tw, tw + 0.08) * (1 - range(t, tOut - 0.15, tOut)), squash: s });
    } else if (p === 'tiles') {
      const pos = tileAt(i, t), s = lerp(0.8, 1, backOut(range(t, tw, tw + 0.35), 1.4));
      out.push({ i, w, kind: 'tile', x: pos.x, y: pos.y, size: TILE * 0.79 * s, R: TILE / 2 * s, a: range(t, tw, tw + 0.12) * (1 - range(t, tOut - 0.2, tOut)), num: i + 1 });
    } else {
      const spot = spotOf(w, i);
      const x = spot.x - (sNow - scrollAt(tw)) * spot.par;
      const s = lerp(0.7, 1, backOut(range(t, tw, tw + 0.32)));
      // fades before the next one comes, and before it would touch the safe area's left edge
      const a = range(t, tw, tw + 0.12) * (1 - range(t, tOut - 0.22, tOut)) * (spot.par ? range(x - spot.size * 0.5, SAFE.x0, SAFE.x0 + 50) : 1);
      let y = spot.y, rot = 0;
      if (w.place === 'jump' && spot.row === 'water') { const u = range(t, tw, tw + 0.9); y = spot.y - Math.sin(u * Math.PI) * 220; rot = lerp(-0.25, 0.25, u) * (1 - easeOut(range(t, tw + 0.9, tw + 1.3))); }
      if (w.place === 'sea' && spot.row === 'water') y += Math.sin(t * 2.4 + x * 0.01) * 6;
      out.push({ i, w, kind: spot.row === 'water' ? 'water' : (p === 'rosette' ? 'rosette' : 'disc'), x, y, size: spot.size * s, R: spot.size * 0.56 * s, a, rot, jump: w.place === 'jump' });
    }
  });
  return out;
}
// clapping hands on every word (the clap-along): left of the pair, at the first spot no picture comes near while
// they show (none when every spot is taken)
const CLAP_SPOTS = [{ x: 430, y: 815 }, { x: 290, y: 830 }, { x: 560, y: 760 }];
const clapSpot = {};
function claps(t) {
  if (!LOOK.ambient.includes('claps')) return [];
  const out = [];
  spec.words.forEach((w, i) => {
    const tw = wordAt(i); if (tw == null || t < tw || t >= tw + 0.75) return;
    if (!(i in clapSpot)) {
      clapSpot[i] = CLAP_SPOTS.find(sp => {
        const bb = [sp.x - 90, sp.y - 90, sp.x + 90, sp.y + 90];
        for (let u = tw; u < tw + 0.75; u += 0.05) for (const it of present(u)) { const b = itemBox(it); if (bb[0] < b[2] && bb[2] > b[0] && bb[1] < b[3] && bb[3] > b[1]) return false; }
        return true;
      }) || null;
    }
    const sp = clapSpot[i]; if (!sp) return;
    out.push({ kind: 'claps', x: sp.x, y: sp.y, size: 150 * lerp(0.8, 1, backOut(range(t, tw, tw + 0.3))), a: range(t, tw, tw + 0.1) * (1 - range(t, tw + 0.55, tw + 0.75)) });
  });
  return out;
}
// the box a presented picture covers (its frame, ribbons and lip), for the scenery plan
function itemBox(it) {
  if (it.kind === 'claps') return [it.x - it.size / 2, it.y - it.size / 2, it.x + it.size / 2, it.y + it.size / 2];
  if (it.kind === 'water') return [it.x - it.size / 2, it.y - it.size / 2 - (it.jump ? 10 : 0), it.x + it.size / 2, it.y + it.size / 2];
  if (it.kind === 'rosette') return [it.x - it.R * 1.06, it.y - it.R * 1.06, it.x + it.R * 1.06, it.y + it.R * 1.06];
  if (it.kind === 'gift') return [it.x - it.R * 1.25, it.y - it.R * 1.25, it.x + it.R * 1.25, Math.max(it.y + it.R * 1.25, it.box.y + 110)];
  if (it.kind === 'spot') return [it.x - it.R, it.y - it.R, it.x + it.R, it.y + it.R + 7];
  if (it.kind === 'glow') return [it.x - it.R * 1.25, it.y - it.R * 1.25, it.x + it.R * 1.25, it.y + it.R * 1.25];
  return [it.x - it.R, it.y - it.R, it.x + it.R + 5, it.y + it.R + 9];
}
function drawPresent(c, t) {
  const L = lip(worlds.walk);
  for (const it of present(t)) {
    const g = 'word:' + it.w.w;
    c.save();
    if (it.kind === 'disc') {
      disc(c, it.x, it.y, it.R, L, it.a);
      probeBox(c, 'disc', it.x - it.R, it.y - it.R, it.x + it.R, it.y + it.R + 7, { role: 'prop', group: g, alpha: it.a });
    } else if (it.kind === 'rosette') {
      rosette(c, it.x, it.y, it.R, K.hibiscus, K.mango, t, it.a);
      probeBox(c, 'rosette', ...itemBox(it), { role: 'prop', group: g, alpha: it.a });
    } else if (it.kind === 'glow') {
      glowBubble(c, it.x, it.y, it.R, it.a);
      probeBox(c, 'bubble', it.x - it.R, it.y - it.R, it.x + it.R, it.y + it.R, { role: 'prop', group: g, alpha: it.a });
    } else if (it.kind === 'spot') {
      c.save(); c.globalAlpha *= it.a; c.beginPath(); c.rect(0, ZONE.top, W, ZONE.bottom - ZONE.top + 20); c.clip(); rays(c, it.x, it.y, 300, t, beatPulse(t), SOUND_COLOR); c.restore();
      disc(c, it.x, it.y, it.R, lip(worlds.walk), it.a);
      probeBox(c, 'spot', it.x - it.R, it.y - it.R, it.x + it.R, it.y + it.R + 7, { role: 'prop', group: g, alpha: it.a });
    } else if (it.kind === 'tile') {
      tile(c, it.x, it.y, it.R * 2, it.num, SOUND_COLOR, L, it.a);
      probeBox(c, 'tile', it.x - it.R - 16, it.y - it.R - 16, it.x + it.R, it.y + it.R + 9, { role: 'prop', group: g, alpha: it.a });
    } else if (it.kind === 'gift') {
      if (it.box.a > 0.01) asRole('prop', g, () => drawImg(c, img.wrapped_gift, it.box.x, it.box.y, 200 * it.box.s, Math.sin(t * 30) * 0.08, it.box.a));
      if (it.a > 0.01) glowBubble(c, it.x, it.y, it.R, it.a * 0.9);
      if (it.a > 0.01) probeBox(c, 'bubble', it.x - it.R, it.y - it.R, it.x + it.R, it.y + it.R, { role: 'prop', group: g, alpha: it.a });
      if (t >= wordAt(it.i) && t < wordAt(it.i) + 0.7) sparkles(c, it.x, it.y, t, wordAt(it.i), K.mango, 8, 170, { hw: it.R * 1.25 + 4, hh: it.R * 1.25 + 4 });
    }
    if (it.kind === 'water') { c.beginPath(); c.rect(0, 0, W, WATER_BOTTOM + (it.jump ? -10 : 10)); c.clip(); }
    if (it.a > 0.01) asRole('prop', g, () => drawImg(c, img['w:' + it.w.w], it.x, it.y, it.size, it.rot || 0, it.a));
    c.restore();
  }
}

// ---------- the scenery plan: palms and trees only where no picture will be at any moment of the walk
function planDecor(world) {
  const kinds = DECOR[world] || [];
  if (!kinds.length || LOOK.river) return [];
  const times = []; for (let t = C.walk + 0.3; t < (C.outroScene ?? C.logo) + 0.6; t += 0.1) times.push(t);
  // (nor behind the letters' heads while they stand still: a palm behind a head looks like a hat)
  const heads = [pair.ax - A.bodyW / 2 - 30, FEET - Math.max(A.height, B.height) - 80, pair.bx + B.bodyW / 2 + 30, FEET - Math.max(A.height, B.height) * 0.45];
  const boxes = times.map(t => ({ t, s: scrollAt(t), b: present(t).concat(claps(t)).map(itemBox).concat(STILL || t >= C.recap + 0.3 ? [heads] : []) }));
  const pad = 28, hit = (a, b) => a[0] < b[2] + pad && a[2] > b[0] - pad && a[1] < b[3] + pad && a[3] > b[1] - pad;
  const out = [];
  for (const d of kinds) {
    const cands = [...(d.prefer || [])];
    for (let x0 = 0; x0 < DECOR_SPAN; x0 += 40) cands.push(x0);
    const want = d.par === 1 ? 3 : 2, taken = [];
    for (const x0 of cands) {
      if (taken.length >= want) break;
      if (taken.some(o => { const dd = Math.abs(o - x0) % DECOR_SPAN; return Math.min(dd, DECOR_SPAN - dd) < 560; })) continue;
      const ok = boxes.every(({ s, b }) => { const x = decorX(x0, s, d.par); if (x < -400 || x > W + 400) return true; const db = decorBox(d, x); return !b.some(bb => hit(db, bb)); });
      if (ok) taken.push(x0);
    }
    for (const x0 of taken) out.push({ ...d, x0 });
  }
  return out;
}
const DECOR_ITEMS = planDecor(worlds.walk);

// ---------- one world layer
// night: the world's sky, hills and ground by moonlight; the gag's things and the words' pictures are drawn after it,
// in their own colours (a tinted bell or cradle went muddy, dark on dark)
function nightSky(c, name, t) {
  if (LOOK.night && !WORLDS[name].night) nightTint(c, W, H, HORIZON);
  if ((LOOK.night || WORLDS[name].night) && LOOK.ambient.includes('stars')) stars(c, t, W, HORIZON);
}
// no sun or clouds where the style hangs something across the sky (bunting, fairy lights) or makes it night: the
// bunting ran across the sun and the clouds, and a moonlit sun under the moon read as a second, muddy moon. The
// chant's stage (after the gag) dims the sky to dusk: under it the sun read as a muddy brown disc and the clouds grey
// (review 2026-12-12), so it has neither.
const CLEAR_SKY = !!LOOK.night || LOOK.ambient.some(a => ['bunting', 'lights'].includes(a));
const clearSky = (intro) => CLEAR_SKY || (!intro && LOOK.ambient.includes('rays'));
function ambientBack(c, name, t, intro) {
  if (LOOK.ambient.includes('moon') && !(intro && gag.sky)) moon(c, img, t);   // one moon (the moon gag has its own)
  if (LOOK.ambient.includes('lights')) fairyLights(c, t, W);
  if (LOOK.ambient.includes('lantern')) starLantern(c, t, 128, 190, 56);
  if (LOOK.ambient.includes('bunting')) bunting(c, t, W);
  if (LOOK.ambient.includes('confetti') && !intro) confetti(c, t, C.recap, W, H);
  if (LOOK.ambient.includes('rays') && !intro) stage(c, t, W, H, beatPulse(t));
}
function worldLayer(c, name, t, scroll, intro) {
  paintWorld(c, name, t, scroll, 3, { sky: intro && gag.sky ? (cc) => gag.sky(cc, t, G) : null, river: !intro && LOOK.river, landmark: intro,
    noSun: clearSky(intro), noClouds: clearSky(intro) });
  nightSky(c, name, t);
  paintDecor(c, name, t, scroll, img, { none: intro, items: DECOR_ITEMS });
  if (intro) gag.world(c, t, G);
  ambientBack(c, name, t, intro);
  if (!intro) drawPresent(c, t);
}

// ---------- cards at the top
const CARD_Y = spec.cardY || 470;
// "sh at the end" (older specs): the words that end with the sound and are sung in the line before "end" (two at most)
const endWords = (() => {
  const all = spec.words.filter(w => w.w.endsWith(GRAPH));
  if (C.end == null) return all.slice(-2);
  const sung = new Set((tl.lyrics || []).filter(x => x.start >= C.end - 2.5 && x.start <= C.end + 0.3).map(x => x.text.toLowerCase().replace(/[^a-z]/g, '')));
  const picked = all.filter(w => sung.has(w.w));
  return (picked.length ? picked : all).slice(-2);
})();
const bump = (t, t0, d = 0.35) => (t < t0 ? 0 : Math.sin(range(t, t0, t0 + d) * Math.PI));
// the words in the cards keep their picture beside them, except where the picture is already big in the middle
const CARD_PIC = !SINGLE;
// the recap: every word in a centred grid of equal cards (one column up to 3 words, then two), one font size
const RECAP = (() => {
  const n = spec.words.length, cols = n <= 3 ? 1 : 2, rows = Math.ceil(n / cols);
  const cw = cols === 1 ? 470 : 360, gx = 24, gy = 20, padX = 26, padY = 10, lipH = 10;
  ctx.font = '700 100px Andika';
  const widest = Math.max(...spec.words.map(w => ctx.measureText(w.w).width));
  // the font: as big as the widest word allows, and small enough for every row to fit the top zone
  const room = (360 - (rows - 1) * gy) / rows - 2 * padY - lipH;
  const fs = Math.floor(Math.min(92, 100 * (cw - 2 * padX) / widest, room / 1.22));
  const lh = Math.round(fs * 1.22), ch = lh + 2 * padY + lipH;
  const total = rows * ch + (rows - 1) * gy, top = clamp(CARD_Y - total / 2, 300, 660 - total);
  const pos = spec.words.map((w, i) => {
    const r = Math.floor(i / cols), inRow = Math.min(cols, n - r * cols), c = i - r * cols;
    return { x: CX + (c - (inRow - 1) / 2) * (cw + gx), y: top + r * (ch + gy) + (ch - lipH) / 2 };
  });
  return { cw, fs, lh, padX, padY, lipH, pos };
})();
function cards(t) {
  const L = lip(worlds.walk);
  for (const seg of TOP) {
    const v = showing(seg, t);
    if (!v) continue;
    if (seg.kind === 'title') {
      // s + h = ?   then (by 3 s)   s + h = sh, pulsing again when they say it together
      const plus = { text: ' + ', color: K.ink }, eq = { text: ' = ', color: K.ink };
      const answered = t >= ANSWER;
      // until the answer the "?" bounces every 0.7 s: a question a muted viewer sees in the first second
      const qb = t < 0.45 ? 0 : Math.max(0, Math.sin(((t - 0.45) % 0.7) / 0.7 * Math.PI));
      if (!answered && qb > 0.6) probeMark('fx:question ' + Math.floor((t - 0.45) / 0.7), 1);
      const qm = { text: '?', color: K.hibiscus, scale: 1 + 0.38 * qb, rot: 0.25 * qb * (Math.floor((t - 0.45) / 0.7) % 2 ? 1 : -1) };
      const parts = [{ text: la.g, color: la.color }, plus, { text: lb.g, color: lb.color }, eq, answered ? { text: GRAPH, color: SOUND_COLOR, mark: true } : qm];
      const s = v.s * (1 + 0.12 * bump(t, ANSWER) + 0.1 * bump(t, cueSound(C)));
      // (no sparkles round the answer: behind the card they were half hidden, and beside it there is no room inside the
      // frame; in the hook's still they read as stray ghosted bits, review 2026-12-12. The card's bump and the hop mark it.)
      card(ctx, CX, CARD_Y, s, [{ parts, font: '700 140px Andika', lh: 160 }], lip(worlds.intro), { alpha: v.a });
    } else if (seg.kind === 'sound') {
      card(ctx, CX, CARD_Y, v.s, [{ parts: [{ text: GRAPH, color: SOUND_COLOR, mark: true }], font: '700 200px Andika', lh: 210 }], L, { minW: 380, alpha: v.a });
    } else if (seg.kind === 'call') {
      // the teacher's call (the chant): "Who says sh?"
      card(ctx, CX, CARD_Y, v.s, [{ parts: [{ text: 'Who says ', color: K.ink }, { text: GRAPH, color: SOUND_COLOR, mark: true }, { text: '?', color: K.hibiscus }], font: '700 104px Andika', lh: 130 }], L, { alpha: v.a });
    } else if (seg.kind === 'word') {
      // the word with its sound marked and its Malayalam meaning (and its picture, unless it is big in the middle)
      const w = spec.words[seg.i];
      ctx.font = '700 150px Andika'; const ww = ctx.measureText(w.w).width;
      const room = CARD_PIC ? 420 : 600;
      const fs = Math.min(150, Math.floor(150 * room / Math.max(room, ww)));   // long words shrink to fit the safe width
      card(ctx, CX, CARD_Y, v.s, [
        CARD_PIC ? { parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 200, img: img['w:' + w.w], size: LOOK.present === 'tiles' ? 244 : 190 }
          : { parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${fs}px Andika`, lh: 172 },
        { text: w.ml, font: '800 72px Baloo', lh: 92, color: K.inkSoft },
      ], L, { minW: 560, alpha: v.a });
    } else if (seg.kind === 'end') {
      const parts = [];
      endWords.forEach((w, i) => { if (i) parts.push({ text: '  ', color: K.ink }); parts.push(...wordParts(w.w, GRAPH, SOUND_COLOR)); });
      card(ctx, CX, CARD_Y, v.s, [{ parts, font: '700 140px Andika', lh: 160 }], L, { alpha: v.a });
    } else if (seg.kind === 'recap') {
      const R = RECAP;
      spec.words.forEach((w, i) => {
        const a = Math.min(v.a, range(t, seg.a + i * 0.08, seg.a + i * 0.08 + 0.12));
        if (a <= 0) return;
        const s = lerp(0.86, 1, backOut(range(t, seg.a + i * 0.08, seg.a + i * 0.08 + 0.3)));
        card(ctx, R.pos[i].x, R.pos[i].y, s, [{ parts: wordParts(w.w, GRAPH, SOUND_COLOR), font: `700 ${R.fs}px Andika`, lh: R.lh }], L,
          { minW: R.cw, maxW: R.cw, padY: R.padY, padX: R.padX, r: 30, lipH: R.lipH, alpha: a });
      });
    } else if (seg.kind === 'logo') {
      const a = range(t, seg.a, seg.a + 0.15);
      badge(ctx, CX, 470, lerp(0.86, 1, backOut(range(t, seg.a, seg.a + 0.35))), icon, a, 1.15);
    }
  }
  // where to download it: under the letters from the recap to the end (fades in; never drawn tiny)
  // (under the snake boat a little lower, clear of its hull)
  if (t >= C.recap + 0.3) storeBadges(ctx, CX, spec.badgesY || (LOOK.river ? 1538 : 1530), 104, gpBadge, asBadge, 1, range(t, C.recap + 0.3, C.recap + 0.55));
}

// ---------- what a letter is doing, for the checks (a new pose is something new on screen)
const GAG_MOUTH = new Set(['sss', 'shh', 'o', 'tongue', 'grin', 'flat']);
const armName = (a) => !a ? 'down' : typeof a === 'string' ? a : a.to ? ((a.k ?? 0) > 0.5 ? (a.to.pose || a.to) : (a.pose || 'down')) : (a.pose || 'down');
const poseOf = (s) => [s.eyes || 'open', GAG_MOUTH.has(s.mouth) ? s.mouth : '', armName(s.armL), armName(s.armR), (s.scale ?? 1) < 0.95 ? 'small' : '', (s.hop || 0) > 20 ? 'hop' : '', Math.abs(s.rot || 0) > 0.1 ? 'tilt' : ''].join(',');

// ---------- the letters after the gag, in the style's motion
const lastWordCue = (t) => { let best = null; spec.words.forEach((w, i) => { const tw = wordAt(i); if (tw != null && tw <= t && (best == null || tw > best)) best = tw; }); return best; };
function styleMotion(t, sA, sB) {
  const m = LOOK.motion, u = t - C.walk;
  if (m === 'walk') {
    const lw = lastWordCue(t);
    if (lw != null) { const j = Math.sin(range(t, lw, lw + 0.35) * Math.PI) * 26; sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j; }
  } else if (m === 'march') {
    // knees up: a little hop on every step, the free arms swinging up and down
    const ph = u * Math.PI * 2 * 2.2;
    sA.walk = walkingAt(t) ? ph : null; sB.walk = walkingAt(t) ? ph + Math.PI : null;
    if (walkingAt(t)) {
      const j = Math.abs(Math.sin(ph)) * 16; sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j;
      const k = (Math.sin(ph) + 1) / 2;
      sA.armL = { pose: 'down', to: 'up', k }; sB.armR = { pose: 'down', to: 'up', k: 1 - k };
    }
  } else if (m === 'sway') {
    const f = GENTLE ? 0.33 : LOOK.night ? 0.45 : 1 / (2 * (beatAt(t).len || 0.6)), amt = GENTLE ? 0.045 : 0.07;
    const r = Math.sin(u * Math.PI * 2 * f) * amt * range(t, C.walk, C.walk + 0.8);
    sA.rot = (sA.rot || 0) + r; sB.rot = (sB.rot || 0) + r;
    if (GENTLE) { sA.eyes = sB.eyes = t > C.recap - 0.2 ? 'closed' : 'happy'; }
  } else if (m === 'row') {
    // the paddling stroke, one every two beats; the outer hands hold the oars
    const b = beatAt(t), ph = ((b.k + b.u) / 2) * Math.PI * 2;
    if (t < C.recap) {
      for (const [st, L, side] of [[sA, A, -1], [sB, B, 1]]) {
        const sh = L.shoulders[side < 0 ? 0 : 1];
        // (the hand reaches at most 0.15 F out, the room the pair's layout keeps: 0.175 F put a wide pair's hand past
        // the safe area once the letters stood 0.07 F apart)
        const to = { pose: 'to', x: sh.x + side * F * (0.095 + 0.055 * Math.cos(ph)), y: sh.y + F * (0.12 + 0.05 * Math.sin(ph)) };
        if (side < 0) st.armL = to; else st.armR = to;
      }
      const lean = Math.sin(ph) * 0.03; sA.rot = (sA.rot || 0) + lean; sB.rot = (sB.rot || 0) + lean;
    }
  } else if (m === 'bounce') {
    const b = beatAt(t);
    if (b.k >= 0 && t < C.recap) {
      const j = Math.max(0, Math.sin(clamp(b.u * 1.6) * Math.PI)) * 14; sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j;
      if (b.k % 2) sA.armL = 'up'; else sB.armR = 'up';
    }
  } else if (m === 'hop') {
    const lw = lastWordCue(t);
    if (lw != null && t < lw + 0.6) {
      const j = Math.sin(range(t, lw, lw + 0.4) * Math.PI) * 24; sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j;
      sA.armL = 'up'; sB.armR = 'up'; sA.eyes = sB.eyes = 'happy';
    }
  }
}
// an echo's burst after the gag: above the heads, left or right, clear of every picture and card while it shows
const ECHO_SPOT = {};
function echoSpot(e) {
  if (e in ECHO_SPOT) return ECHO_SPOT[e];
  // above the heads with room for the hop (34 px) and the pop's overshoot: never over a face
  const y = Math.min(FEET - A.height, FEET - B.height) - 170, hw = 158 * 0.8 * 1.1, hh = 128 * 0.8 * 1.1;
  let pick = null;
  for (const x of [CX - 175, CX + 175]) {
    const bb = [x - hw, y - hh, x + hw, y + hh];
    let clear = true;
    for (let t = e; t < e + 0.9 && clear; t += 0.05) for (const it of present(t)) { const b = itemBox(it); if (bb[0] < b[2] && bb[2] > b[0] && bb[1] < b[3] && bb[3] > b[1]) clear = false; }
    if (clear && bb[1] < 660) clear = false;   // never up into the cards
    if (clear) { pick = { x, y, s: 0.8 }; break; }
  }
  return (ECHO_SPOT[e] = pick);
}
const boatBob = (t) => Math.sin(t * 2.2) * 6;
const boatOn = (t) => LOOK.river && t >= FADE_IN.a && (C.outroScene == null || t < C.outroScene + 0.5);

// ---------- a frame
function renderAt(t) {
  const scroll = scrollAt(t);
  // which world, and the crossfades: intro -> walk at the walk, walk -> intro at outroScene (if the gag returns)
  const toWalk = easeInOut(range(t, FADE_IN.a, FADE_IN.b));
  const back = C.outroScene != null ? easeInOut(range(t, C.outroScene, C.outroScene + 0.5)) : 0;
  ctx.globalAlpha = 1;
  // (probe.layer: things in two worlds crossfading are never checked against each other)
  if (toWalk < 1) { probe.alphaMul = 1 - toWalk; probe.layer = 'intro'; worldLayer(ctx, worlds.intro, t, 0, true); }
  if (toWalk > 0 && back < 1) {
    probe.alphaMul = toWalk * (1 - back); probe.layer = 'walk';
    if (toWalk < 1) { octx.clearRect(0, 0, W, H); worldLayer(octx, worlds.walk, t, scroll, false); ctx.globalAlpha = toWalk; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }
    else worldLayer(ctx, worlds.walk, t, scroll, false);
  }
  if (back > 0) { probe.alphaMul = back; probe.layer = 'outro'; octx.clearRect(0, 0, W, H); worldLayer(octx, worlds.intro, t, 0, true); ctx.globalAlpha = back; ctx.drawImage(off, 0, 0); ctx.globalAlpha = 1; }
  probe.alphaMul = 1; probe.layer = null;

  // the letters
  let sA, sB;
  const inBoat = boatOn(t) && (C.outroScene == null || t < C.outroScene + 0.25);
  if (t < C.walk) ({ A: sA, B: sB } = gag.intro(ctx, t, G));
  else if (C.outroScene != null && t >= C.outroScene + 0.25) ({ A: sA, B: sB } = gag.outro(ctx, t, G));
  else {
    const gliding = !STILL && C.outroScene != null && t >= backStart() && t < backEnd();
    const walking = walkingAt(t) || gliding;
    const ph = (t - C.walk) * Math.PI * 2 * 1.8;
    const hold = (who) => ({ pose: 'to', x: G.handMeet(who), y: -F * 0.02 });
    sA = { t, x: pair.ax, y: FEET, walk: walking ? ph : null, look: 0.6, mouth: 'smile', armL: 'down', armR: hold('A') };
    sB = { t, x: pair.bx, y: FEET, walk: walking ? ph + Math.PI : null, look: -0.4, mouth: 'smile', armL: hold('B'), armR: 'down' };
    styleMotion(t, sA, sB);
    if (inBoat) { const k = range(t, FADE_IN.a, FADE_IN.b); sA.y += boatBob(t) * k; sB.y += boatBob(t) * k; sA.shadow = sB.shadow = false; }
    const s = sing(t);
    if (s > 0) for (const st of [sA, sB]) { st.mouth = 'open'; st.mouthAmt = s; }
    // cheer at the recap
    if (t >= C.recap) {
      const k = range(t, C.recap, C.recap + 0.25), j = Math.max(0, Math.sin(range(t, C.recap, C.recap + 0.5) * Math.PI)) * 50;
      sA.armL = { pose: 'down', to: 'cheer', k }; sB.armR = { pose: 'down', to: 'cheer', k };
      sA.hop = j; sB.hop = j; sA.eyes = sB.eyes = GENTLE ? 'closed' : 'happy';
    }
  }
  // echo beats (made by cues.py in long music breaks): a hop with the sound
  // (a small hop where a picture is up over their heads)
  for (const e of ECHOES) if (t >= e && t < e + 0.5) { const j = Math.sin(range(t, e, e + 0.45) * Math.PI) * (STILL && t >= C.walk && t < C.recap ? 24 : 34); sA.hop = (sA.hop || 0) + j; sB.hop = (sB.hop || 0) + j; sA.eyes = sB.eyes = 'happy'; }
  A.draw(ctx, sA); B.draw(ctx, sB);
  probeMark('pose:A:' + poseOf(sA)); probeMark('pose:B:' + poseOf(sB));

  // the snake boat in front of their legs, the oars from their outer hands
  if (boatOn(t)) {
    const a = toWalk * (1 - back);
    ctx.save(); ctx.globalAlpha = a; probe.alphaMul = a; probe.layer = 'walk';
    if (t >= C.walk && t < C.recap) { const b = beatAt(t), ph = ((b.k + b.u) / 2) * Math.PI * 2; oar(ctx, A.last.hands.L, -1, ph, FEET + 10, F * 0.036); oar(ctx, B.last.hands.R, 1, ph + 0.4, FEET + 10, F * 0.036); }
    snakeBoat(ctx, t, 190, 860, FEET - 52, boatBob(t));
    ctx.restore(); probe.alphaMul = 1; probe.layer = null;
  }
  // sunglasses on (the beach): they slide down onto both faces after the gag
  if (LOOK.ambient.includes('sunglasses') && t >= C.walk + 0.7 && (C.outroScene == null || t < C.outroScene)) {
    const k = easeOut(range(t, C.walk + 0.7, C.walk + 1.0));
    for (const L of [A, B]) {
      const f = L.last.face; if (!f) continue;
      ctx.save(); ctx.translate(f.x, f.y - f.r * 0.12 - (1 - k) * 70); ctx.rotate(f.rot);
      asRole('wear', null, () => drawImg(ctx, img.sunglasses, 0, 0, f.r * 2.25, 0, k));
      ctx.restore();
    }
  }
  // clapping hands on every word (the clap-along), left of the pair where no picture is
  for (const c of claps(t)) asRole('prop', 'claps', () => drawImg(ctx, img.clapping_hands, c.x, c.y, c.size, Math.sin(t * 20) * 0.08, c.a));

  // effects over the letters
  if (t < C.walk + 0.5) gag.fx(ctx, t, G);
  for (const e of ECHOES) if (t >= e && t < e + 0.9) {
    // in the gag's world at the gag's free spot; after the gag over the left or the right letter, whichever side has
    // no picture for the whole burst (none when both have one: the hop alone is the beat)
    const s = pop(t, e, 0.3) * (1 - range(t, e + 0.6, e + 0.9));
    const inGag = t < C.walk + 0.5 || (C.outroScene != null && t >= C.outroScene);
    // in the gag (before the walk) a hop only: the gag's own puffs and bursts are there
    const at = t < C.walk + 0.5 ? null : inGag ? burstSpot(G) : GENTLE ? null : echoSpot(e);   // the lullaby: a hop, no burst
    if (at) burst(ctx, at.x, at.y, s * (at.s ?? 0.85), soundParts(GRAPH + '!'), { rot: -0.1 });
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
