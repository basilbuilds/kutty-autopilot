// render(t) draws frame t (a pure function of time); safeIssues() lists what pokes out of the safe area.
// Ported from Kutty Phonics' reel engine (eng_fon marketing/tools/engine.py).
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const out3 = x => 1 - Math.pow(1 - x, 3);
const inout = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
const back = x => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2); };
const P = (t, a, d) => clamp((t - a) / d);
const $ = id => document.getElementById(id);
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const COLS = ['#FF4F70', '#FFC23C', '#22B573', '#48B6FF', '#7B4BFF', '#FF8A3D'];
const bursts = D.bursts.map(at => {
  const box = document.createElement('div'); box.className = 'abs'; box.style.inset = '0'; box.style.zIndex = 50;
  document.body.appendChild(box);
  const ps = [];
  for (let k = 0; k < 80; k++) {
    const e = document.createElement('div'); e.className = 'confetti'; e.style.background = COLS[k % COLS.length]; box.appendChild(e);
    ps.push({ e, x: 540 + (rnd() - .5) * 260, y: 900, vx: (rnd() - .5) * 1500, vy: -900 - rnd() * 1100, spin: (rnd() - .5) * 1000, delay: rnd() * .2 });
  }
  return { at: at[0], x0: at[1], y0: at[2], ps };
});
function anim(el, lt, len) {
  const at = parseFloat(el.dataset.in || 0), kind = el.dataset.anim || 'pop';
  const d = kind === 'slam' ? .32 : (kind === 'pop' ? .5 : .45);
  const p = P(lt, at, d);
  const outAt = el.dataset.out !== undefined ? parseFloat(el.dataset.out) : len - .22;
  const o = 1 - P(lt, outAt, .22);
  let tr = '', op = Math.min(1, p * 1.8) * o;
  if (kind === 'up') tr = `translateY(${(1 - out3(p)) * 70}px)`;
  if (kind === 'pop') tr = `scale(${.4 + .6 * back(p)})`;
  if (kind === 'slam') tr = `scale(${2.2 - 1.2 * out3(p)}) rotate(${(1 - p) * -6}deg)`;
  const cls = el.dataset.cls;
  if (cls) { const [a, c] = cls.split(':'); el.classList.toggle(c, lt >= parseFloat(a)); if (c === 'right' && lt >= parseFloat(a)) tr += ` scale(${1 + .06 * Math.max(0, Math.sin((lt - parseFloat(a)) * 5)) })`; }
  el.style.opacity = op;
  el.style.transform = tr;
}
function count(el, lt) {
  const a = parseFloat(el.dataset.from), n = parseInt(el.dataset.n);
  const u = lt - a;
  const k = Math.max(1, n - Math.floor(Math.max(0, u)));
  el.querySelector('b').textContent = u < n ? k : '';
  el.querySelector('.ring').style.strokeDashoffset = 597 * clamp(u / n);
  el.style.visibility = u >= 0 && u < n ? 'inherit' : 'hidden';
  el.style.transform = `scale(${1 + .12 * Math.max(0, 1 - (u % 1) * 4)})`;
}
function render(t) {
  // the world goes on behind: clouds drift, the boat crosses the backwater, the palms sway
  document.querySelectorAll('.cloud').forEach((c, k) => {
    const [x, y, v] = [[-120, 300, 16], [520, 470, 11], [880, 230, 14], [200, 640, 9]][k % 4];
    c.style.transform = `translate(${((x + t * v + 400) % 1500) - 300}px, ${y}px) scale(${k % 2 ? .8 : 1})`;
  });
  const boat = $('boat');
  if (boat) boat.style.transform = `translateX(${-180 + t * (1300 / D.total)}px) translateY(${Math.sin(t * 2.2) * 5}px)`;
  const waves = $('waves'); if (waves) waves.style.transform = `translateX(${Math.sin(t * .9) * 16}px)`;
  document.querySelectorAll('.star').forEach((s, k) => s.style.opacity = .35 + .65 * Math.abs(Math.sin(t * 1.3 + k)));
  document.querySelectorAll('.palm').forEach((p, k) => p.style.transform = `rotate(${Math.sin(t * 1.1 + k * 1.7) * 2.2}deg)`);
  for (const s of D.scenes) {
    const el = $('s-' + s.id), lt = t - s.t0, len = s.t1 - s.t0;
    const on = t >= s.t0 && t < s.t1;
    el.style.visibility = on ? 'visible' : 'hidden';
    if (!on) continue;
    const p = P(lt, 0, .28);
    let tr = '';
    if (s.enter === 'slide') tr = `translateX(${(1 - out3(p)) * 1080}px)`;
    el.style.transform = tr;
    el.style.opacity = s.enter === 'fade' ? out3(p) : 1;
    el.querySelectorAll('[data-in]').forEach(e => anim(e, lt, s.keep ? 1e9 : len));
    el.querySelectorAll('[data-from]').forEach(e => count(e, lt));
  }
  // captions: a phrase at a time, the word being said lit
  const cap = $('cap');
  const cue = D.caps.find(c => t >= c.a && t < c.b);
  if (cue) {
    cap.style.visibility = 'visible';
    cap.firstChild.innerHTML = cue.w.map(([w, a, b]) => `<i class="${t >= a && t < b + .06 ? 'now' : (t >= a ? 'on' : '')}">${w}</i>`).join(' ');
    const p = P(t, cue.a, .14);
    cap.style.transform = `scale(${.9 + .1 * out3(p)})`;
    cap.style.opacity = p;
  } else cap.style.visibility = 'hidden';
  for (const b of bursts) {
    const lc = t - b.at;
    b.ps.forEach(c => {
      const u = Math.max(0, lc - c.delay), vis = lc > c.delay && lc < 3.2;
      c.e.style.display = vis ? 'block' : 'none';
      if (vis) c.e.style.transform = `translate(${b.x0 - 540 + c.x + c.vx * u * .6}px, ${b.y0 - 900 + c.y + c.vy * u + 1100 * u * u}px) rotate(${c.spin * u}deg)`;
    });
  }
  return true;
}
// what pokes out of the safe area at this moment (text, pictures, the countdown, the end card; the caption box)
function safeIssues(t) {
  const S = D.safe, out = [];
  const TEXT = new Set(['H1', 'H2', 'H3', 'DIV']);
  const els = [...document.querySelectorAll('.scene .chk h1, .scene .chk h2, .scene .chk h3, .scene .chk .pill, .scene .chk .opt, ' +
    '.scene .chk img, .scene .chk .count, .scene .chk div[lang], .scene .chk div[style*="font:600"], #cap .box')].filter(e => {
    if (!e.getClientRects().length) return false;
    let n = e; while (n && n !== document.body) { const c = getComputedStyle(n); if (c.visibility === 'hidden' || c.display === 'none' || parseFloat(c.opacity) < .05) return false; n = n.parentElement; }
    return true;
  });
  for (const e of els) {
    let r = e.getBoundingClientRect();
    if (TEXT.has(e.tagName)) { const g = document.createRange(); g.selectNodeContents(e); r = g.getBoundingClientRect(); }
    if (r.width < 4 || r.height < 4) continue;
    const bad = r.top < S.top - 2 || r.bottom > S.bottom + 2 || r.left < S.left - 2 || r.right > S.right + 2;
    if (bad) out.push(`${t.toFixed(2)}s ${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className : ''} at x ${Math.round(r.left)}-${Math.round(r.right)}, y ${Math.round(r.top)}-${Math.round(r.bottom)}`);
  }
  return out;
}
