// render(t) draws frame t (a pure function of time). layoutIssues(t, strict) lists what breaks the layout rules at
// that moment, measured in the page itself (engines/game/README.md, "Checks"). safeIssues(t) is kept for the stills.
// Ported from Kutty Phonics' reel engine (eng_fon marketing/tools/engine.py), rebuilt 2026-11-30 for the game formats.
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out3 = x => 1 - Math.pow(1 - x, 3);
const inout = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const P = (t, a, d) => clamp((t - a) / d);
const $ = id => document.getElementById(id);
const SLIDE = .34;              // a round slides in while the last one slides out, 1080 px apart (they never overlap)
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const COLS = ['#FF4F70', '#FFC23C', '#22B573', '#48B6FF', '#7B4BFF', '#FF8A3D'];

// ------------------------------------------------------------------ effects (all in #fx, which is UNDER the scenes:
// a burst comes out from behind the right card and never covers a picture, a word or a face; review 2026-11-30)
const FX = $('fx');
const bursts = D.fx.map(b => {
  const ns = 'http://www.w3.org/2000/svg';
  const R = 520, n = 14;
  const rays = document.createElementNS(ns, 'svg');
  rays.setAttribute('class', 'ray'); rays.setAttribute('width', 2 * R); rays.setAttribute('height', 2 * R);
  rays.setAttribute('viewBox', `${-R} ${-R} ${2 * R} ${2 * R}`);
  let d = '';
  for (let k = 0; k < n; k++) {
    const a0 = (k / n) * Math.PI * 2, a1 = a0 + Math.PI / n * .9;
    d += `M0 0 L${R * Math.cos(a0)} ${R * Math.sin(a0)} A${R} ${R} 0 0 1 ${R * Math.cos(a1)} ${R * Math.sin(a1)} Z `;
  }
  rays.innerHTML = `<defs><radialGradient id="rg${b.at}"><stop offset="0" stop-color="${b.ray}" stop-opacity=".95"/>` +
    `<stop offset="1" stop-color="${b.ray}" stop-opacity="0"/></radialGradient></defs><path d="${d}" fill="url(#rg${b.at})"/>`;
  rays.style.display = 'none';
  FX.appendChild(rays);
  const ps = [];
  for (let k = 0; k < 64; k++) {
    const e = document.createElement('div'); e.className = 'confetti'; e.style.background = COLS[k % COLS.length]; e.style.display = 'none';
    FX.appendChild(e);
    const ang = rnd() * Math.PI * 2, sp = 650 + rnd() * 750;
    ps.push({ e, x: (rnd() - .5) * b.w * .6, y: (rnd() - .5) * b.h * .6, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 520,
              spin: (rnd() - .5) * 900, delay: rnd() * .12 });
  }
  return { ...b, rays, ps };
});
function drawFx(t) {
  for (const b of bursts) {
    const lc = t - b.at, on = lc >= 0 && t < b.until;
    b.rays.style.display = on ? 'block' : 'none';
    if (on) {
      const s = .35 + .65 * out3(P(lc, 0, .45));
      // softer than before (.75): the rays behind the tiles and the caption read as busy (review 2026-12-08)
      b.rays.style.opacity = .6 * P(lc, 0, .2) * (1 - P(t, b.until - .25, .25));
      b.rays.style.transform = `translate(${b.x - 520}px, ${b.y - 520}px) rotate(${lc * 14}deg) scale(${s})`;
    }
    for (const c of b.ps) {
      const u = lc - c.delay, vis = u > 0 && u < 1.9 && t < b.until;
      c.e.style.display = vis ? 'block' : 'none';
      if (vis) c.e.style.transform = `translate(${b.x + c.x + c.vx * u - 11}px, ${b.y + c.y + c.vy * u + 900 * u * u - 17}px) rotate(${c.spin * u}deg)`;
    }
  }
}

// ------------------------------------------------------------------ elements
// data-in (s) + data-anim (pop | up | fade): how it comes in; data-out (s): when it goes (default: the scene's end)
// data-cls="0.00:right;0.00:dim": a state from a time; data-lit="a-b,a-b": lit while its sound plays
// data-merge="at:dx": slides dx px at that time (the beads joining into a word); data-flip="at": the mystery card turns
function anim(el, lt, len) {
  const at = parseFloat(el.dataset.in || 0), kind = el.dataset.anim || 'pop';
  const d = kind === 'pop' ? .45 : (kind === 'fade' ? .3 : .4);
  const p = P(lt, at, d);
  const outAt = el.dataset.out !== undefined ? parseFloat(el.dataset.out) : len - .22;
  const o = 1 - P(lt, outAt, .2);
  let tr = '', op = Math.min(1, p * 1.8) * o, moving = (p > 0 && p < 1) || (o > 0 && o < 1);
  if (kind === 'up') tr = `translateY(${(1 - out3(p)) * 48}px)`;
  if (kind === 'pop') tr = `scale(${.5 + .5 * back(p)})`;
  let filter = '';
  for (const part of (el.dataset.cls || '').split(';').filter(Boolean)) {
    const [a, c] = part.split(':'), a0 = parseFloat(a), on = lt >= a0;
    el.classList.toggle(c, on);
    if (!on) continue;
    if (c === 'dim') { const q = P(lt, a0, .3); tr += ` scale(${1 - .07 * out3(q)})`; filter = `grayscale(${q})`; moving = moving || q < 1; }
    if (c === 'right') { const q = P(lt, a0, .5); tr += ` scale(${1 + .05 * Math.sin(Math.PI * q)})`; moving = moving || q < 1; }
  }
  if (el.dataset.lit) {          // a bead hops up and rings while its sound plays
    let hop = 0;
    for (const w of el.dataset.lit.split(',')) {
      const [a, b] = w.split('-').map(parseFloat);
      if (lt >= a - .02 && lt < b + .16) hop = Math.max(hop, Math.min(out3(P(lt, a - .02, .12)), 1 - P(lt, b, .16)));
    }
    el.classList.toggle('lit', hop > .5);
    if (hop > 0) { tr += ` translateY(${-20 * hop}px) scale(${1 + .08 * hop})`; moving = moving || hop < 1; }
  }
  if (el.dataset.merge) {
    const [a, dx] = el.dataset.merge.split(':').map(parseFloat), q = P(lt, a, .5);
    tr = `translateX(${dx * inout(q)}px) ` + tr; moving = moving || (q > 0 && q < 1);
  }
  if (el.dataset.lift) {        // the picture moves up and shrinks to make room for its letters under it
    const q = out3(P(lt, parseFloat(el.dataset.lift), .3));
    tr = `translateY(${-36 * q}px) scale(${1 - .26 * q})`; moving = moving || (q > 0 && q < 1);
  }
  if (el.dataset.flip) {
    const a = parseFloat(el.dataset.flip), q = P(lt, a, .42);
    tr += ` scaleX(${Math.max(.02, Math.abs(Math.cos(Math.PI * q)))})`;
    el.querySelector('.front').style.display = q < .5 ? 'flex' : 'none';
    el.querySelector('.back').style.display = q < .5 ? 'none' : 'flex';
    moving = moving || (q > 0 && q < 1);
  }
  el.style.opacity = op;
  el.style.pointerEvents = op < .04 ? 'none' : '';      // what is not drawn is not "on top" for the check
  el.style.transform = tr;
  el.style.filter = filter;
  el.dataset.tr = moving ? '1' : '0';
}
function count(el, lt) {
  const a = parseFloat(el.dataset.from), n = parseInt(el.dataset.n);
  const u = lt - a;
  el.style.visibility = u >= 0 && u < n ? 'inherit' : 'hidden';
  if (!el.querySelector('.ring')) return;      // the label beside the ring: up as long as the ring is
  const k = Math.max(1, n - Math.floor(Math.max(0, u)));
  el.querySelector('b').textContent = u < n ? k : '';
  el.querySelector('.ring').style.strokeDashoffset = 477.5 * clamp(u / n);   // 2 pi r, r = 76
  el.style.transform = `scale(${1 + .07 * Math.max(0, 1 - (u % 1) * 4)})`;
}

// ------------------------------------------------------------------ the world goes on behind
// Scenery (class "deco") lives in the sky lane over the safe area and in the foreground under the voice band. What
// drifts (data-x0 to data-x1 over the whole video: clouds, birds, the boat) stays in its lane and in the frame.
function world(t) {
  const u = clamp(t / D.total);
  document.querySelectorAll('.deco[data-x0]').forEach((e, k) => {
    const x = +e.dataset.x0 + (+e.dataset.x1 - +e.dataset.x0) * u;
    const y = +e.dataset.y + Math.sin(t * 1.6 + k * 1.3) * +(e.dataset.bob || 0);
    e.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
  });
  document.querySelectorAll('.wing').forEach((w, k) => w.firstElementChild.style.transform = `scaleY(${(.55 + .45 * Math.abs(Math.sin(t * 5 + k))).toFixed(3)})`);
  const rays = document.querySelector('.sun .rays'); if (rays) rays.setAttribute('transform', `rotate(${(t * 8).toFixed(2)})`);
  // the challenge's alarm clock rings in short bursts
  document.querySelectorAll('.dare .clock').forEach(c => c.style.transform = `rotate(${(-12 + 9 * Math.sin(t * 26) * Math.max(0, Math.sin(t * 2.4))).toFixed(2)}deg)`);
  const waves = $('waves'); if (waves) waves.style.transform = `translateX(${Math.sin(t * .9) * 16}px)`;
  document.querySelectorAll('.star').forEach((s, k) => s.style.opacity = .35 + .65 * Math.abs(Math.sin(t * 1.3 + k)));
  document.querySelectorAll('.palm').forEach((p, k) =>
    p.style.transform = `${p.classList.contains('flip') ? 'scaleX(-1) ' : ''}rotate(${Math.sin(t * 1.1 + k * 1.7) * 1.6}deg)`);
}

function render(t) {
  world(t);
  D.scenes.forEach((s, i) => {
    const el = $('s-' + s.id), lt = t - s.t0, len = s.t1 - s.t0;
    const next = D.scenes[i + 1];
    const exiting = next && next.enter === 'slide' && t >= s.t1 && t < s.t1 + SLIDE;
    const on = (t >= s.t0 && t < s.t1) || exiting;
    el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) return;
    let tr = '', op = 1, moving = false;
    if (exiting) { tr = `translateX(${-1080 * out3(P(t, s.t1, SLIDE))}px)`; moving = true; }
    else if (s.enter === 'slide' && lt < SLIDE) { tr = `translateX(${(1 - out3(P(lt, 0, SLIDE))) * 1080}px)`; moving = true; }
    else if (s.enter === 'fade' && lt < .28) { op = out3(P(lt, 0, .28)); moving = true; }
    el.style.transform = tr;
    el.style.opacity = op;
    el.dataset.tr = moving ? '1' : '0';
    el.querySelectorAll('[data-in]').forEach(e => anim(e, lt, s.keep ? 1e9 : len));
    el.querySelectorAll('[data-from]').forEach(e => count(e, lt));
  });
  // captions: a phrase at a time, the word being said lit; always in the voice band, never more than two lines
  const cap = $('cap'), box = cap.firstElementChild;
  const whole = D.caps.find(c => t >= c.a && t < c.b);
  const cue = whole && capParts(whole, box).find(c => t >= c.a && t < c.b);
  if (cue) {
    cap.style.visibility = 'visible';
    // every word at full contrast: a still that caught the line half said showed grey words and a mango chip on one
    // of them, which read as faded and split oddly (reviews 2026-12-07 and 12-08)
    const html = cue.w.map(([w]) => `<i>${w}</i>`).join(' ');
    box.style.fontSize = `${whole.fs}px`;
    if (box.innerHTML !== html) box.innerHTML = html;
    const p = P(t, cue.a, .14);
    cap.style.transform = `scale(${.92 + .08 * out3(p)})`;
    cap.style.opacity = p;
    cap.dataset.tr = p < 1 ? '1' : '0';
  } else cap.style.visibility = 'hidden';
  drawFx(t);
  return true;
}

// A spoken line that needs more than two lines in the band is shown in parts, measured here with the real font: whole
// words, as many as fit; a part ends after punctuation where it can, never on a lone "this" (ഈ, ഇത്, ആ) and never
// leaves one short word alone. Each part is up from its first word (the first from the line's start) to the next part.
const GLUE = new Set(['ഈ', 'ഇത്', 'ആ', 'ഈ', 'the', 'this', 'these', 'a', 'an']);
const TWO_LINES = 172;
function capParts(cue, box) {
  if (cue.parts) return cue.parts;
  const fits = ws => { box.innerHTML = ws.map(w => `<i>${w[0]}</i>`).join(' '); return box.offsetHeight <= TWO_LINES; };
  const vis = box.parentElement.style.visibility;
  box.parentElement.style.visibility = 'hidden';
  // a line a little too long for two lines is set a little smaller (down to 84%) rather than shown in parts: a still
  // that caught the last part of a split question ("ചിത്രം ഏതാണ്?") read as a fragment (2026-12-08)
  box.style.fontSize = '';
  const base = parseFloat(getComputedStyle(box).fontSize);
  cue.fs = base;
  for (const k of [1, .92, .84]) { box.style.fontSize = `${base * k}px`; if (fits(cue.w)) { cue.fs = base * k; break; } }
  box.style.fontSize = `${cue.fs}px`;
  let parts = [];
  if (fits(cue.w)) parts = [cue.w];
  else {
    let cur = [];
    for (const w of cue.w) { if (cur.length && !fits([...cur, w])) { parts.push(cur); cur = []; } cur.push(w); }
    parts.push(cur);
    for (let j = 1; j < parts.length; j++) {
      const prev = parts[j - 1], next = parts[j];
      const move = k => { const m = prev.splice(prev.length - k, k); next.unshift(...m); };
      // end the earlier part after punctuation when the words after it still fit in the next part
      const pi = prev.slice(0, -1).map(w => /[.!?,:]$/.test(w[0])).lastIndexOf(true);
      if (pi >= 0 && fits([...prev.slice(pi + 1), ...next])) move(prev.length - 1 - pi);
      while (prev.length > 1 && GLUE.has(prev[prev.length - 1][0]) && fits([prev[prev.length - 1], ...next])) move(1);
      while (prev.length > 1 && next.map(w => w[0]).join(' ').length < 10 && fits([prev[prev.length - 1], ...next])) move(1);
    }
    parts = parts.filter(p => p.length);
  }
  box.parentElement.style.visibility = vis;
  box.innerHTML = '';
  cue.parts = parts.map((w, j) => ({ w, a: j ? w[0][1] - .05 : cue.a, b: j < parts.length - 1 ? parts[j + 1][0][1] - .05 : cue.b }));
  return cue.parts;
}

// ------------------------------------------------------------------ checks
// Every element that is read or that the video is about carries class "blk" (data-name says what it is). At any moment:
// no two of them overlap (text on text, text on a card, card on card), none is covered by anything else (confetti, a
// stray element), none is cut by the frame or outside the safe area, and none is half visible unless it is moving in
// or out (strict, at the stills: not even then).
function effOpacity(e) {
  let o = 1;
  for (let n = e; n && n !== document.body; n = n.parentElement) {
    const c = getComputedStyle(n);
    if (c.visibility === 'hidden' || c.display === 'none') return 0;
    o *= parseFloat(c.opacity);
  }
  return o;
}
function moving(e) { for (let n = e; n && n !== document.body; n = n.parentElement) if (n.dataset && n.dataset.tr === '1') return true; return false; }
function rectOf(e) {
  if (e.matches('h1,h2')) { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); }
  return e.getBoundingClientRect();
}
function label(e) {
  if (!e || !e.closest) return String(e);
  const b = e.closest('.blk') || e.closest('#cap .box');
  if (b && b.dataset.name) return b.dataset.name;
  if (b && b.closest('#cap')) return `caption "${b.textContent.slice(0, 40)}"`;
  return (e.tagName || '').toLowerCase() + (e.className && typeof e.className === 'string' ? '.' + e.className.split(' ')[0] : '') + (e.id ? '#' + e.id : '');
}
const DECO_GAP = 8;
function layoutIssues(t, strict) {
  const S = D.safe, out = [];
  const all = [];
  D.scenes.forEach(s => { const el = $('s-' + s.id); if (el.style.visibility === 'visible') el.querySelectorAll('.blk').forEach(b => all.push({ el: b, sc: el })); });
  const cap = $('cap');
  if (cap.style.visibility === 'visible') all.push({ el: cap.firstElementChild, sc: cap });
  const bs = [];
  for (const b of all) {
    const op = effOpacity(b.el); if (op < .04) continue;
    const r = rectOf(b.el); if (r.width < 3 || r.height < 3) continue;
    bs.push({ ...b, op, r, mv: moving(b.el), smv: b.sc.dataset.tr === '1', nm: label(b.el) });
  }
  const pos = r => `x ${Math.round(r.left)}-${Math.round(r.right)}, y ${Math.round(r.top)}-${Math.round(r.bottom)}`;
  for (const b of bs) {
    if (b.op < .96 && (strict || !b.mv)) out.push(`half visible: ${b.nm} (opacity ${b.op.toFixed(2)})`);
    if (b.smv) continue;      // a round sliding in or out crosses the frame edge on purpose
    if (b.r.left < -1 || b.r.top < -1 || b.r.right > 1081 || b.r.bottom > 1921) out.push(`cut by the frame: ${b.nm} at ${pos(b.r)}`);
    else if (b.r.top < S.top - 2 || b.r.bottom > S.bottom + 2 || b.r.left < S.left - 2 || b.r.right > S.right + 2) out.push(`outside the safe area: ${b.nm} at ${pos(b.r)}`);
  }
  for (let i = 0; i < bs.length; i++) for (let j = i + 1; j < bs.length; j++) {
    const a = bs[i], b = bs[j];
    if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left), iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
    if (ix > 2 && iy > 2) out.push(`overlap: ${a.nm} and ${b.nm} (${Math.round(ix)}x${Math.round(iy)} px)`);
  }
  // scenery (class "deco": clouds, sun, moon, stars, birds, bunting, palms, the boat) never sits behind anything that is
  // read or a card, with an 8 px gap (it has pointer-events off, so the elementFromPoint test below cannot see it), and
  // the pieces marked data-whole are never cut by the frame. A round sliding in or out crosses the scenery on purpose.
  for (const d of document.querySelectorAll('.deco')) {
    if (effOpacity(d) < .04) continue;
    const r = d.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    const nm = d.dataset.name || 'scenery';
    if (d.dataset.whole && (r.left < -1 || r.top < -1 || r.right > 1081 || r.bottom > 1921)) out.push(`scenery cut by the frame: ${nm} at ${pos(r)}`);
    for (const b of bs) {
      if (b.smv) continue;
      const ix = Math.min(r.right, b.r.right + DECO_GAP) - Math.max(r.left, b.r.left - DECO_GAP);
      const iy = Math.min(r.bottom, b.r.bottom + DECO_GAP) - Math.max(r.top, b.r.top - DECO_GAP);
      if (ix > 0 && iy > 0) out.push(`scenery behind: ${nm} and ${b.nm} at ${pos(r)}`);
    }
  }
  // inside one card: its picture, its letters, its dots never overlap (class "sub"; the tick badge sits in a corner)
  for (const b of bs) {
    const subs = [...b.el.querySelectorAll('.sub')].filter(e => effOpacity(e) > .04 && e.getClientRects().length).map(e => ({ e, r: e.getBoundingClientRect() }));
    for (let i = 0; i < subs.length; i++) for (let j = i + 1; j < subs.length; j++) {
      const a = subs[i], c = subs[j];
      if (a.e.contains(c.e) || c.e.contains(a.e)) continue;
      const ix = Math.min(a.r.right, c.r.right) - Math.max(a.r.left, c.r.left), iy = Math.min(a.r.bottom, c.r.bottom) - Math.max(a.r.top, c.r.top);
      if (ix > 2 && iy > 2) out.push(`overlap inside ${b.nm}: ${a.e.className.baseVal ?? a.e.className} and ${c.e.className.baseVal ?? c.e.className} (${Math.round(ix)}x${Math.round(iy)} px)`);
    }
  }
  for (const b of bs) {
    if (b.op < .96 || b.mv || b.smv) continue;
    for (const [fx, fy] of [[.5, .5], [.22, .3], [.78, .3], [.22, .7], [.78, .7]]) {
      const x = b.r.left + fx * b.r.width, y = b.r.top + fy * b.r.height;
      if (x < 0 || y < 0 || x >= 1080 || y >= 1920) continue;
      const top = document.elementFromPoint(x, y);
      if (top && top !== b.el && !b.el.contains(top)) { out.push(`covered: ${b.nm} under ${label(top)} at ${Math.round(x)},${Math.round(y)}`); break; }
    }
  }
  return out.map(s => `${t.toFixed(2)}s ${s}`);
}
// the older check, for the stills: what pokes out of the safe area
function safeIssues(t) { return layoutIssues(t, true).filter(s => /outside the safe area|cut by the frame/.test(s)); }
