// The director: reads the story's timeline (made by make.py from the spec and its voices) and turns the spec's shot list
// into SHOTS, CAPTIONS, OVERLAYS, FADES and SFX for main.js. Every time in a spec is a cue on the spoken words:
//   "L3"             line 3 starts            "L3!end"          line 3 ends
//   "L3@word"        that word starts         "L3@word#2!end"   the 2nd "word" in line 3 ends
//   "L3@word~0.2"    0.2 s after it           a number          seconds from the start
// (or the object form {"line": 3, "word": "...", "n": 0, "edge": "end", "offset": 0.2}).
import { TEMPLATES as BASE, PROP_WORD } from './templates.js';
import { FORMAT_TEMPLATES, setWordPics } from './formats.js';
const TEMPLATES = { ...BASE, ...FORMAT_TEMPLATES };
import { loadEmoji } from './kutty.js';

const qs = new URLSearchParams(location.search);
const O = qs.get('o') || '/o/';
const TL = await (await fetch(O + 'timeline.json')).json();
const WORDS = (await (await fetch('/data/words.json')).json()).words;
const SOUNDS = (await (await fetch('/data/sounds.json')).json()).sounds;
const spec = TL.spec;

export const DURATION = TL.duration;
const lines = TL.lines;           // [{i, who, show, start, end, words: [{w, s, e}]}]
const bare = (s) => (s || '').toLowerCase().replace(/[.,!?…:;"“”'’()]/g, '');

export function cue(c) {
  if (c == null) return null;
  if (typeof c === 'number') return c;
  let o = c;
  if (typeof c === 'string') {
    const m = c.match(/^L(\d+)(?:@(.+?))?(?:#(\d+))?(!end)?(?:~([+-]?\d*\.?\d+))?$/);
    if (!m) throw new Error(`bad cue "${c}"`);
    o = { line: +m[1], word: m[2], n: m[3] ? +m[3] - 1 : 0, edge: m[4] ? 'end' : 'start', offset: m[5] ? +m[5] : 0 };
  }
  const L = lines[o.line];
  if (!L) throw new Error(`cue: no line ${o.line}`);
  let t;
  if (o.word) {
    const hits = L.words.filter(w => bare(w.w) === bare(o.word) || bare(w.say) === bare(o.word));
    const w = hits[o.n || 0];
    if (!w) throw new Error(`cue: no word "${o.word}" in line ${o.line} (${L.words.map(w => w.w).join(' ')})`);
    t = o.edge === 'end' ? w.e : w.s;
  } else t = o.edge === 'end' ? L.end : L.start;
  return t + (o.offset || 0);
}
const isCue = (v) => (typeof v === 'string' && /^L\d+/.test(v)) || (v && typeof v === 'object' && !Array.isArray(v) && 'line' in v);
function resolve(v) {
  if (isCue(v)) return cue(v);
  if (Array.isArray(v)) return v.map(resolve);
  if (v && typeof v === 'object') { const o = {}; for (const [k, x] of Object.entries(v)) o[k] = resolve(x); return o; }
  return v;
}

// ---------------------------------------------------------------- the story context the templates get
const wordIndex = Object.fromEntries(WORDS.map(w => [w.w, w]));
const soundOf = (id) => {
  const s = SOUNDS.find(x => x.id === id) || SOUNDS[0];
  const kw = (s.kw || []).map(k => wordIndex[k]).find(w => w && w.emoji);
  return { ...s, kwPic: kw ? kw.emoji : null, kwWord: kw ? kw.w : '' };
};
// the sounds that count as this one (the same Malayalam bridge: c, k and ck are all ക്; v and w never)
const sameAs = (id) => { const s = SOUNDS.find(x => x.id === id); if (!s) return new Set([id]); const out = new Set(SOUNDS.filter(x => x.ml === s.ml).map(x => x.id)); if (id === 'v') out.delete('w'); if (id === 'w') out.delete('v'); return out; };
const letters = (id) => { const s = SOUNDS.find(x => x.id === id); return s ? s.g : id; };
// a word split into [text, marked] pieces, the sound's letters marked, by the app's own breakdown (parts "f i sh"); a
// split sound (a_e) marks its first letter and the e at the end. Falls back to the letters in the word.
export function markWord(w, id) {
  const word = typeof w === 'string' ? wordIndex[w] || { w } : w;
  const same = sameAs(id), text = word.w;
  const marks = new Array(text.length).fill(false);
  let ok = false;
  if (word.parts) {
    let i = 0, tailE = [];
    ok = true;
    for (const p of word.parts.split(' ')) {
      const pid = p.split('=')[0], g = letters(pid);
      const [head, tail] = g.includes('_') ? g.split('_') : [g, null];
      if (text.slice(i, i + head.length) !== head) { ok = false; break; }
      if (same.has(pid)) { for (let j = i; j < i + head.length; j++) marks[j] = true; if (tail) tailE.push(tail); }
      i += head.length;
      if (tail && !same.has(pid)) i += 0;
    }
    if (ok && tailE.length && text.endsWith('e')) marks[text.length - 1] = true;
    if (ok && !marks.some(Boolean)) ok = false;
  }
  if (!ok) {
    marks.fill(false);
    const g = letters(id).split('_')[0], i = text.indexOf(g);
    if (i >= 0) for (let j = i; j < i + g.length; j++) marks[j] = true;
    if (letters(id).includes('_') && text.endsWith('e')) marks[text.length - 1] = true;
  }
  const out = [];
  for (let j = 0; j < text.length; j++) { if (out.length && out[out.length - 1][1] === marks[j]) out[out.length - 1][0] += text[j]; else out.push([text[j], marks[j]]); }
  return out;
}
const lipOf = (who, t, k = 1) => {
  const a = TL.lips[who]; if (!a) return 0;
  const i = t * TL.lips_fps, i0 = Math.floor(i), f = i - i0;
  return Math.min(1, Math.max(0, ((a[i0] || 0) * (1 - f) + (a[i0 + 1] || 0) * f) * k));
};
const LITE = qs.has('lite');

// ---------------------------------------------------------------- shots
const HOOK_END = spec.hook && spec.hook.until != null ? cue(spec.hook.until) : (lines[1] ? lines[1].start - 0.1 : 3);
const defs = spec.shots.map((s, i) => ({ ...s, idx: i, t: i === 0 ? 0 : Math.max(0, cue(s.at) - (s.lead ?? 0.1)) }));
export const SHOTS = defs.map((d, i) => {
  const start = d.t, end = i + 1 < defs.length ? defs[i + 1].t : DURATION + 1;
  const p = resolve(d.params || {});
  const tpl = TEMPLATES[d.template];
  if (!tpl) throw new Error(`no template "${d.template}"`);
  // hookBottom(): where the hook headline's last row ends (px of 1280, main.js measures it once the fonts are in), for
  // the shots under it; 0 when there is no hook
  const X = { start, end, lite: LITE, lip: lipOf, word: (w) => wordIndex[w], sound: soundOf, markWord, lang: spec.lang || 'ml', hookEnd: HOOK_END, hookBottom: () => (HOOK && start < hookEnd ? window.HOOK_BOTTOM || 0 : 0) };
  return { start, end, template: d.template, build: ({ makeStage }) => tpl({ makeStage, p, X }) };
});

// ---------------------------------------------------------------- captions: short cards, each on its first word
export const CAPTIONS = [];
for (const L of lines) {
  const ws = L.words;
  let cards = (spec.lines[L.i] || {}).cards;
  if (!cards) {   // whole phrases: up to 3 words or 24 letters a card, a new card after ! ? : or a full stop and after the
    // sound said on its own ("a... a..." | "ഈ ശബ്ദം കേൾക്കൂ."), never between Naina Teacher, Arun Sir or Kutty Phonics
    // (two words a card cut Malayalam phrases in half: "രണ്ടിന്റെയും ആദ്യ" | "ശബ്ദം ഒന്ന്", review of 2026-11-28)
    const glue = (a, b) => /^(Naina|Arun|Kutty)$/.test(a) && /^(Teacher|Sir|Phonics)\S*$/.test(b);   // Teacher-ഉം too
    const ends = (w) => /[!?:]$/.test(w) || /[^.]\.$/.test(w);
    const dots = (w) => /(\.\.\.|…)$/.test(w);
    // a comma ends a card of two words or more ("h പോയി," | "c വന്നു:" | "cat!"), and a lone last word joins the one
    // before ("sheep-ലും bee-ലും" | "ഒരേ ee.", not "sheep-ലും bee-ലും ഒരേ" | "ee."; review 2026-11-30)
    cards = []; let cur = [];
    for (const { w } of ws) {
      const t = [...cur, w].join(' '), last = cur[cur.length - 1];
      const full = cur.length >= 3 || t.length > 24 || (last && dots(last) && !dots(w));
      if (cur.length && full && !glue(last, w)) { cards.push(cur.join(' ')); cur = [w]; } else cur.push(w);
      if (ends(w) || (/,$/.test(w) && cur.length >= 2)) { cards.push(cur.join(' ')); cur = []; }
    }
    if (cur.length) cards.push(cur.join(' '));
    for (let j = 1; j < cards.length; j++) {
      const a = cards[j - 1].split(' '), b = cards[j].split(' '), w = a[a.length - 1];
      if (b.length === 1 && a.length >= 3 && !/[!?:.,]$/.test(w) && !dots(w)) { cards[j - 1] = a.slice(0, -1).join(' '); cards[j] = w + ' ' + cards[j]; }
    }
  }
  const counts = cards.map(c => c.split(' ').length);
  if (counts.reduce((a, b) => a + b, 0) !== ws.length) throw new Error(`cards of line ${L.i} do not match its ${ws.length} words`);
  const next = lines[L.i + 1];
  let n = 0;
  cards.forEach((c, j) => {
    const first = ws[n]; n += counts[j];
    const end = j === cards.length - 1 ? Math.min(next ? next.start - 0.05 : 99, L.end + 0.35) : null;
    CAPTIONS.push([first.s, c, end, L.who === 'ammu' ? 'q' : undefined]);
  });
}
CAPTIONS.sort((a, b) => a[0] - b[0]);

// ---------------------------------------------------------------- hook, end card, fades, sound cues
const hookEnd = spec.hook && spec.hook.until != null ? cue(spec.hook.until) : (lines[1] ? lines[1].start - 0.1 : 3);
const endAt = spec.end_at != null ? cue(spec.end_at) - 0.05 : lines[lines.length - 1].start - 0.05;
export const OVERLAYS = { hook: [0, hookEnd], end: [endAt, 99] };
export const FADES = [[DURATION - 0.4, DURATION, 99, 100]];
export const SFX = [];
for (const d of defs) {
  if (d.template !== 'compare_props') continue;
  const p = resolve(d.params || {});
  const i = SHOTS[d.idx];
  SFX.push([p.left_card_at ?? i.start + 0.3, 'tap', 0.45], [p.right_card_at ?? i.start + 1.2, 'tap', 0.45]);
  if (p.morph_at != null) SFX.push([p.morph_at, 'drop', 0.5]);
  if (p.morph_back != null) SFX.push([p.morph_back, 'drop', 0.5]);
}
for (const [c, name, gain] of spec.sfx || []) SFX.push([cue(c), name, gain ?? 0.45]);
export const HOOK = spec.hook || null;
export const LANG = spec.lang || 'ml';
export const COVER_T = spec.cover_at != null ? cue(spec.cover_at) : Math.min(hookEnd - 0.4, Math.max(0.6, hookEnd * 0.55));

// the app pictures this story draws (cards, lesson keyword pictures) are loaded before the first frame
const pics = [];
for (const d of defs) {
  const p = d.params || {};
  const more = [...(p.items || []), ...(p.racers || []), p.from, p.to].filter(Boolean);
  for (const w of [p.word, p.left && p.left.word, p.right && p.right.word, ...more.map(x => x.word)]) if (w && wordIndex[w]) pics.push(wordIndex[w].emoji);
  for (const x of more) if (typeof x.prop === 'string' && x.prop.startsWith('card:')) { const w = x.prop.split(':')[1]; if (wordIndex[w]) pics.push(wordIndex[w].emoji); }
  // picture-card standees ("card:thumb") and the props' own app words
  for (const id of [p.prop, p.rider, p.vehicle, p.with && p.with.prop, p.left && p.left.prop, p.right && p.right.prop]) {
    const w = typeof id === 'string' && id.startsWith('card:') ? id.split(':')[1] : null;
    if (w && wordIndex[w]) pics.push(wordIndex[w].emoji);
  }
  if (p.sound) { const s = soundOf(p.sound); if (s.kwPic) pics.push(s.kwPic); }
}
await loadEmoji(pics);
setWordPics(Object.fromEntries(WORDS.filter(w => w.emoji).map(w => [w.w, w.emoji])));
export { PROP_WORD };
