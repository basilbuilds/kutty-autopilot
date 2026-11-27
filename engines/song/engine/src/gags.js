// The gag library. A gag is the little story at the start that shows WHY two letters make their sound
// (sh: S hisses, Unni is asleep, H says shhh). Each sound gets its own gag, taken from the app's own lesson line
// (data/sounds.json intro). Daily runs never write code: a spec names a gag here (spec.gag).
//
// Each gag has:
//   world(ctx, t, G)    what it adds to the intro world (drawn behind the letters)
//   intro(ctx, t, G)    the two letters' states before the walk: { A, B }
//   fx(ctx, t, G)       effects drawn over the letters (puffs, bursts, the front of a car)
//   outro(ctx, t, G)    the two letters at the end, back in the intro world: { A, B }
// G: { A, B, C (cues), img, spec, sing(t), amp(t), pair: {ax, bx}, K, F, soundParts, handMeet(who) }
//
// Cues every gag uses (engines/song/cues.py finds them in the sung words, in this order):
//   title      "<L1> and <L2>, what do they say?"            the letters arrive, the title card pops
//   gagA       the first gag line                            the first letter's moment
//   gagB       the second gag line                           the second letter's moment (and the prop's)
//   gagBSound  the sound sung inside the second line         the sound effect (a "shhh!", a bell, "ch, ch")
//   together   "<L1> and <L2> together ..."                  they walk to each other and hold hands
//   merge, mergeSound  "... say <sound>!"                    the title card shows the sound; a hop and a burst
//   then the walk (word cues), recap, outro; the director (main.js) draws those.
// shush also uses "baby". Older specs call gagBSound "gagBSh" and mergeSound "mergeSh"; both work.
import { K, clamp, lerp, range, easeOut, easeInOut, pop, window01, drawImg } from './draw.js';
import { puff, burst, cradle, zzz } from './props.js';
import { toyTrain, templeBell, waves, signBoard, rain, keralaHouse, bigTree, bee, stretched } from './props2.js';
import { FEET, W } from './scene.js';

export const cueSound = (C) => C.mergeSound ?? C.mergeSh;
export const cueBSound = (C) => C.gagBSound ?? C.gagBSh ?? (C.gagB + 0.6);

const A_HOME = 215, B_HOME = 560;

// ---------- shared pieces
// the default intro: A walks in from the left before gagA, B stands at its spot
function base(t, G, { aHome = A_HOME, bHome = B_HOME, bEnters = false } = {}) {
  const C = G.C;
  const enter = range(t, 0, C.gagA - 0.15);
  const sA = { t, x: lerp(-260, aHome, easeOut(enter)), y: FEET, walk: enter < 1 ? t * Math.PI * 2 * 1.9 : null, mouth: 'smile', look: 1, armL: 'down', armR: 'down' };
  const sB = { t, x: bHome, y: FEET, mouth: 'smile', look: -1, armL: 'hips', armR: 'hips' };
  if (bEnters) {
    const e = range(t, C.gagB - 0.9, C.gagB);
    sB.x = lerp(W + 280, bHome, easeOut(e)); sB.walk = e < 1 ? t * Math.PI * 2 * 1.9 : null;
  }
  return { sA, sB };
}
// together: both walk to the pair spots and hold hands; from = where they were
function together(t, G, sA, sB, from = { ax: A_HOME, bx: B_HOME }) {
  const { C, pair, F } = G;
  if (t < C.together) return;
  const k = easeInOut(range(t, C.together, C.together + 1.1));
  sA.x = lerp(from.ax, pair.ax, k); sB.x = lerp(from.bx, pair.bx, k);
  if (k < 1) { sA.walk = t * Math.PI * 2 * 1.4; if (Math.abs(from.bx - pair.bx) > 20) sB.walk = t * Math.PI * 2 * 1.4 + Math.PI; }
  sA.look = 1; sB.look = -1;
  const hold = range(t, C.together + 0.9, C.together + 1.3);
  sA.armR = { pose: 'down', to: { pose: 'to', x: G.handMeet('A'), y: -F * 0.02 }, k: hold };
  sB.armL = { pose: 'down', to: { pose: 'to', x: G.handMeet('B'), y: -F * 0.02 }, k: hold };
}
// both sing (mouths move with the song) from `from` on
function singing(t, G, sts, from) {
  if (t < from) return;
  const s = G.sing(t);
  if (s > 0) for (const st of sts) { st.mouth = 'open'; st.mouthAmt = s; }
}
// the hop on the sound said together
function mergeHop(t, G, sA, sB) {
  const m = cueSound(G.C);
  const h = Math.max(0, Math.sin(range(t, m, m + 0.4) * Math.PI)) * 36;
  sA.hop = (sA.hop || 0) + h; sB.hop = (sB.hop || 0) + h;
}
// the "<sound>!" burst over the pair
function mergeBurst(ctx, t, G, text) {
  const { A, B, C } = G;
  const m = cueSound(C);
  const s = pop(t, m, 0.3) * (1 - range(t, C.walk + 0.1, C.walk + 0.4));
  if (A.last && B.last) burst(ctx, (A.last.x + B.last.x) / 2 - 130, Math.min(A.last.top, B.last.top) - 90, s, G.soundParts(text || G.spec.sound + '!'), {});
}
// a word burst over one letter between two times
function sayBurst(ctx, t, L, t0, t1, text, edge, dx = 0) {
  if (!L.last) return;
  const s = pop(t, t0, 0.3) * (1 - range(t, t1, t1 + 0.3));
  burst(ctx, L.last.x + dx, L.last.top - 110, s, [{ text, color: K.ink }], { edge });
}
// the plain outro: holding hands, singing, then a gag pose on the last sound
function outroBase(t, G) {
  const { C, pair, F } = G;
  const sA = { t, x: pair.ax, y: FEET, look: 1, mouth: 'smile', armL: 'down', armR: { pose: 'to', x: G.handMeet('A'), y: -F * 0.02 } };
  const sB = { t, x: pair.bx, y: FEET, look: -1, mouth: 'smile', armL: { pose: 'to', x: G.handMeet('B'), y: -F * 0.02 }, armR: 'down' };
  if (t < C.outro - 0.15) singing(t, G, [sA, sB], 0);
  const k = easeOut(range(t, C.outro - 0.15, C.outro + 0.2));
  return { sA, sB, k };
}
// a letter drawn small, riding in something (a train car, a boat)
function ride(st, x, y, scale) { st.x = x; st.y = y; st.scale = scale; st.walk = null; st.shadow = false; }
function hopArc(st, from, to, u, scaleFrom, scaleTo) {
  u = clamp(u);
  st.x = lerp(from.x, to.x, easeInOut(u)); st.y = lerp(from.y, to.y, easeInOut(u)) - Math.sin(u * Math.PI) * 140;
  st.scale = lerp(scaleFrom, scaleTo, u); st.shadow = u >= 1 ? st.shadow : false; st.walk = null;
}

// ---------- the gags
const CRADLE = { x: 770, y: 600 };
const PALM = { x: 905, y: 1035, size: 820 };
function palmAndCradle(ctx, t, G, opts = {}) {
  drawImg(ctx, G.img.palm_tree, PALM.x, PALM.y, PALM.size);
  const c = cradle(ctx, t, CRADLE.x, CRADLE.y, G.img, opts);
  zzz(ctx, t, c.x + 10, c.y - 70, G.img, opts.zzz ?? 1);
  return c;
}

export const GAGS = {
  // sh: S hisses, Unni is asleep, H puts a finger on its lips: "shhh". Together they say sh.
  shush: {
    world(ctx, t, G) {
      const C = G.C;
      const hiss = window01(t, C.gagA + 0.3, C.gagB, 0.2);
      G._cradle = palmAndCradle(ctx, t, G, { jolt: hiss * Math.sin(t * 22) * 0.06, zzz: 1 - hiss * 0.7, smile: t > C.outro });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      sB.look = 1;
      if (t >= C.gagA && t < C.gagB + 0.45) { sA.rot = Math.sin(t * 16) * 0.07; sA.mouth = 'sss'; sA.eyes = 'happy'; sA.armL = 'cheer'; sA.armR = 'cheer'; }
      const baby = C.baby ?? (C.gagA + C.gagB) / 2;
      if (t >= C.gagA + 0.4 && t < baby) { sB.look = -1; sB.mouth = 'flat'; sB.eyes = 'wide'; }
      if (t >= baby && t < C.gagB) { sB.look = 1; sB.lookY = -1; }
      if (t >= C.gagB) {
        sB.look = -1; sB.mouth = 'shh';
        sB.armR = { pose: 'hips', to: 'mouth', k: easeOut(range(t, C.gagB, C.gagB + 0.3)) };
        if (t >= C.gagB + 0.35) {
          sA.rot = 0; sA.armL = 'down'; sA.armR = 'down';
          sA.eyes = t < C.together ? 'wide' : 'open'; sA.mouth = t < C.together ? 'o' : 'smile';
          sA.hop = Math.max(0, Math.sin(range(t, C.gagB + 0.35, C.gagB + 0.75) * Math.PI)) * 40;
        }
      }
      if (t >= C.together) {
        together(t, G, sA, sB); sA.tiptoe = t < C.together + 1.1;
        if (t < C.merge - 0.1) { sB.armR = { pose: 'mouth', to: 'down', k: range(t, C.together, C.together + 0.4) }; sB.mouth = 'smile'; }
        else sB.armR = 'down';
      }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { A, B, C } = G;
      if (t >= C.gagA && t < C.gagB + 0.5 && A.last) {
        for (let k = 0; k < 8; k++) {
          const t0 = C.gagA + k * 0.38; if (t < t0 || t0 > C.gagB) continue;
          const u = range(t, t0, t0 + 1.4); if (u >= 1) continue;
          puff(ctx, A.last.mouth.x + 60 + u * 330, A.last.mouth.y - 40 - u * 160 + Math.sin(u * 9 + k) * 18, 'sss', G.spec.letters[0].color, Math.sin(u * Math.PI), 0.8 + u * 0.4);
        }
      }
      if (B.last) burst(ctx, B.last.x - 70, B.last.top - 110, pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together + 0.2, C.together + 0.5)), [{ text: 'shhh!', color: K.ink }], { edge: G.spec.letters[1].color });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      sA.look = sB.look = 1;
      if (k > 0.5) { sA.mouth = sB.mouth = 'shh'; }
      sA.armL = { pose: 'down', to: 'mouth', k }; sB.armR = { pose: 'down', to: 'mouth', k };
      return { A: sA, B: sB };
    },
  },

  // ch: "like a train". A toy train rolls in with H on board; C points; the train goes ch, ch, ch; H hops off.
  train: {
    _x(t, C) {   // the locomotive's x: rolls in, stops, chugs, then leaves to the right
      const inK = easeOut(range(t, C.title - 0.3, C.gagA - 0.1));
      let x = lerp(1300, 450, inK);
      x += Math.sin(Math.max(0, t - C.gagB) * 9) * 6 * window01(t, C.gagB, C.together, 0.1);
      x += easeIn2(range(t, C.together + 0.6, C.together + 2.0)) * 900;
      return x;
    },
    world(ctx, t, G) {
      const C = G.C, x = GAGS.train._x(t, C);
      const moving = t < C.gagA || (t > C.gagB && t < C.together) || t > C.together + 0.6;
      G._train = toyTrain(ctx, G.img, x, 1250, 1.25, t, 1, { moving });
    },
    intro(ctx, t, G) {
      const { C, pair } = G;
      const { sA, sB } = base(t, G, { aHome: 200 });
      const tr = G._train; const top = tr ? tr.tops[0] : { x: 740, y: 1060, cy: 1130, size: 310 };
      const seat = { x: top.x, y: top.cy + top.size * 0.08 };
      // H rides in the car, then on "together" hops off straight to its spot beside C
      const off = range(t, C.together - 0.1, C.together + 0.6);
      if (t >= C.gagA && t < C.together) { sA.armR = 'point'; sA.eyes = t < C.gagB ? 'wide' : 'happy'; sA.mouth = t < C.gagB ? 'o' : 'smile'; }
      together(t, G, sA, sB, { ax: 200, bx: pair.bx });
      if (off <= 0) { ride(sB, seat.x, seat.y, 0.68); sB.look = -1; sB.armR = t > C.gagB ? 'wave' : 'hips'; sB.armL = 'hips'; }
      else if (off < 1) { hopArc(sB, seat, { x: pair.bx, y: FEET }, off, 0.68, 1); sB.armL = 'cheer'; sB.armR = 'cheer'; }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G, tr = G._train;
      // the car's front over H while it rides
      if (tr && t < C.together + 0.1) for (const tp of tr.tops) { ctx.save(); ctx.beginPath(); ctx.rect(0, tp.cy - tp.size * 0.12, W, 600); ctx.clip(); drawImg(ctx, G.img.railway_car, tp.x, tp.cy, tp.size); ctx.restore(); }
      // "ch" puffs from the chimney while it chugs
      if (tr) for (let k = 0; k < 6; k++) {
        const t0 = cueBSound(C) + k * 0.35; if (t < t0 || t0 > C.together) continue;
        const u = range(t, t0, t0 + 1.2); if (u >= 1) continue;
        puff(ctx, tr.chimney.x - u * 120, tr.chimney.y - u * 220, 'ch', G.spec.soundColor || K.consonant, Math.sin(u * Math.PI), 0.9 + u * 0.5);
      }
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.armL = 'cheer'; sB.armR = 'cheer'; sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // th: "a tongue-out sound, don't be shy". T is shy and hides its eyes; H shows its tongue; both do it.
  shy: {
    world() {},
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      if (t >= C.gagA && t < C.together) {
        const peek = t >= cueBSound(C) + 0.3;
        sA.armL = peek ? 'down' : 'eyes'; sA.armR = peek ? 'down' : 'eyes';
        sA.rot = peek ? 0 : -0.06; sA.mouth = peek ? 'o' : 'flat'; sA.eyes = peek ? 'wide' : 'closed';
        sA.look = 1;
      }
      if (t >= C.gagB && t < C.together) { sB.mouth = 'tongue'; sB.eyes = 'happy'; sB.armL = 'hips'; sB.armR = 'cheer'; }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together);
      const m = cueSound(C);
      if (t >= m && t < m + 0.9) { sA.mouth = sB.mouth = 'tongue'; sA.eyes = sB.eyes = 'happy'; }
      mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      sayBurst(ctx, t, B, cueBSound(C), C.together, 'thhh!', G.spec.letters[1].color, -70);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.mouth = sB.mouth = 'tongue'; sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // ng: "a ringing sound". N pulls a temple bell's rope; G hums along with the bell: nnng.
  bell: {
    world(ctx, t, G) {
      const C = G.C;
      const swing = Math.sin(t * 5) * 0.18 * window01(t, C.gagA + 0.2, C.together + 0.5, 0.3);
      const A = G.A;
      const rope = A.last ? { x: A.last.x + G.F * 0.02, y: A.last.top - 30 } : { x: 250, y: 900 };
      templeBell(ctx, G.img, 250, 720, swing, { rope: t < C.together ? rope : null });
      G._bellSwing = swing;
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 250, bHome: 600 });
      if (t >= C.gagA && t < C.together) { sA.armR = 'pull'; sA.armL = 'pull'; sA.eyes = 'happy'; sA.look = 0; }
      if (t >= C.gagB && t < C.together) { sB.eyes = 'closed'; sB.mouth = 'shh'; sB.rot = Math.sin(t * 4) * 0.04; }
      together(t, G, sA, sB, { ax: 250, bx: 600 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      waves(ctx, 250, 860, t, window01(t, C.gagA + 0.3, C.together + 0.4, 0.3));
      if (B.last && t >= cueBSound(C) && t < C.together + 0.3) {
        const u = range(t, cueBSound(C), C.together);
        puff(ctx, B.last.mouth.x + 70 + u * 120, B.last.mouth.y - 60 - u * 140, 'nnng', G.spec.soundColor || K.consonant, Math.sin(clamp(u * 1.2) * Math.PI), 1);
      }
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.eyes = sB.eyes = 'closed'; sA.mouth = sB.mouth = 'shh'; }
      return { A: sA, B: sB };
    },
  },

  // qu: "Q never goes anywhere without his friend U". Q is lost alone; U comes; a duck quacks.
  friends: {
    world() {},   // the duck walks in front of the letters, so it is drawn in fx
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 300, bHome: 600, bEnters: true });
      if (t >= C.gagA && t < C.gagB) { sA.look = Math.sin(t * 2.6) > 0 ? 1 : -1; sA.eyes = 'wide'; sA.mouth = 'flat'; sA.armL = 'hips'; sA.armR = 'head'; }
      if (t >= C.gagB && t < C.together) { sA.eyes = 'happy'; sA.mouth = 'smile'; sA.armL = 'cheer'; sA.armR = 'cheer'; sB.armR = 'wave'; }
      together(t, G, sA, sB, { ax: 300, bx: 600 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G;
      // a duck waddles across the front from the right while the second line is sung; "quack!" above it
      const s = pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together + 0.3, C.together + 0.6));
      const u = range(t, C.gagB - 0.5, C.together + 1.8), dx = lerp(1000, 770, u);
      if (u > 0 && u < 1) drawImg(ctx, G.img.duck, dx, 1500 - Math.abs(Math.sin(t * 8)) * 10, 170, Math.sin(t * 8) * 0.08);
      burst(ctx, dx - 30, 1330, s * 0.75, [{ text: 'quack!', color: K.ink }], { edge: '#FFC23C' });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // ck: "C and K are holding hands; together they make one sound at the end of a word". A sign reads "du_";
  // C and K hold hands, jump into the gap, and the sign reads "duck".
  hands: {
    world(ctx, t, G) {
      const C = G.C, done = t >= cueBSound(C);
      const s = G.spec, graph = s.sound, word = (s.gagWord || 'duck'), stem = word.slice(0, word.length - graph.length);
      signBoard(ctx, 790, 960, 250, 170, (x, y) => {
        ctx.font = '700 96px Andika'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
        const full = done ? word : stem + '_';
        const w = ctx.measureText(full).width; let cx = x - w / 2;
        ctx.fillStyle = K.ink; ctx.fillText(stem, cx, y); cx += ctx.measureText(stem).width;
        ctx.fillStyle = done ? (s.soundColor || K.consonant) : K.inkSoft; ctx.fillText(done ? graph : '_', cx, y);
        ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
      });
      if (done && t < C.walk + 0.5) drawImg(ctx, G.img[s.gagEmoji || 'duck'], 790, 690, 160 * pop(t, cueBSound(C), 0.35));
    },
    intro(ctx, t, G) {
      const { C, F } = G;
      const { sA, sB } = base(t, G, { aHome: 200, bHome: 470 });
      if (t >= C.gagA && t < C.together) {
        const hold = range(t, C.gagA, C.gagA + 0.4);
        const mid = (200 + 470) / 2;
        sA.armR = { pose: 'down', to: { pose: 'to', x: mid - 200 - F * 0.02, y: -F * 0.02 }, k: hold };
        sB.armL = { pose: 'down', to: { pose: 'to', x: mid - 470 + F * 0.02, y: -F * 0.02 }, k: hold };
        sA.look = 1; sB.look = -1; sA.eyes = sB.eyes = 'happy';
      }
      if (t >= C.gagB && t < C.together) {   // a jump together towards the sign on the sound
        const j = Math.max(0, Math.sin(range(t, cueBSound(C) - 0.3, cueBSound(C) + 0.2) * Math.PI)) * 70;
        sA.hop = j; sB.hop = j; sA.look = sB.look = 1;
      }
      together(t, G, sA, sB, { ax: 200, bx: 470 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) { mergeBurst(ctx, t, G); },
    outro(ctx, t, G) { const { sA, sB } = outroBase(t, G); return { A: sA, B: sB }; },
  },

  // ee: "a long, happy sound, like a bee in a tree". A bee buzzes round a tree; both smile big: eee.
  bee: {
    world(ctx, t, G) {
      bigTree(ctx, G.img, 830, 1180, 560, t);
      G._bee = bee(ctx, G.img, t, 790, 760, 150, 60);
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 200, bHome: 480 });
      const bx = G._bee ? G._bee.x : 790;
      if (t >= C.gagA && t < C.together) { sA.look = sB.look = clamp((bx - 340) / 300, -1, 1); sA.lookY = sB.lookY = -0.6; }
      if (t >= C.gagB && t < C.together) { sA.mouth = sB.mouth = 'grin'; sA.eyes = sB.eyes = 'happy'; sA.armL = 'cheer'; sB.armR = 'cheer'; }
      together(t, G, sA, sB, { ax: 200, bx: 480 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      const m = cueSound(C); if (t >= m && t < m + 0.8) { sA.mouth = sB.mouth = 'grin'; }
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { A, B, C } = G;
      const k = range(t, cueBSound(C), cueBSound(C) + 1.0), a = 1 - range(t, C.together, C.together + 0.4);
      if (B.last && t >= cueBSound(C)) stretched(ctx, B.last.mouth.x + 60, B.last.mouth.y - 160, 'e', G.spec.soundColor || K.vowel, k, a);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.mouth = sB.mouth = 'grin'; sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // oa: "O and A together say oh, like a boat on the water". O hops into a boat; it wobbles; O says "oh!".
  boat: {
    _boat(t, C) { return { x: 250, y: 1120 + Math.sin(t * 2) * 6, rot: Math.sin(t * 7) * 0.14 * window01(t, C.gagB, C.together, 0.2) }; },
    world(ctx, t, G) {
      const b = GAGS.boat._boat(t, G.C);
      drawImg(ctx, G.img.canoe, b.x, b.y, 300, b.rot);
      G._boatPos = b;
    },
    intro(ctx, t, G) {
      const { C, pair } = G;
      const { sA, sB } = base(t, G, { aHome: 430, bHome: 660 });
      const b = G._boatPos || { x: 250, y: 1120, rot: 0 };
      const inn = range(t, C.gagA + 0.2, C.gagA + 0.9), out = range(t, C.together - 0.1, C.together + 0.6);
      const seat = { x: b.x + 10, y: b.y + 10 };
      if (t >= C.gagB && t < C.together) { sA.mouth = 'o'; sA.eyes = 'wide'; sA.armL = 'cheer'; sA.armR = 'cheer'; sB.eyes = 'happy'; sB.look = -1; }
      together(t, G, sA, sB, { ax: pair.ax, bx: 660 });
      if (inn > 0 && out <= 0) { if (inn < 1) hopArc(sA, { x: 430, y: FEET }, seat, inn, 1, 0.55); else ride(sA, seat.x, seat.y, 0.55); sA.rot = b.rot; }
      else if (out > 0 && out < 1) { hopArc(sA, seat, { x: pair.ax, y: FEET }, out, 0.55, 1); }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G, b = G._boatPos;
      // the boat's side over O while it sits in it
      if (b && t >= G.C.gagA + 0.5 && t < C.together + 0.1) {
        ctx.save(); ctx.beginPath(); ctx.rect(0, b.y - 10, W, 400); ctx.clip();
        drawImg(ctx, G.img.canoe, b.x, b.y, 300, b.rot); ctx.restore();
      }
      if (b) burst(ctx, b.x + 160, b.y - 330, pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together, C.together + 0.3)), [{ text: 'oh!', color: K.ink }], { edge: G.spec.letters[0].color });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sA.mouth = sB.mouth = 'o'; } return { A: sA, B: sB }; },
  },

  // ai: "the sound in rain, like the rain on our roof". Rain comes; drops tap the roof; A and I share an umbrella.
  rain: {
    world(ctx, t, G) {
      const C = G.C;
      keralaHouse(ctx, 800, 1220, 0.9);
      const r = window01(t, C.gagA, C.together + 1.0, 0.4);
      drawImg(ctx, G.img.cloud_with_rain, 760, 700 + Math.sin(t) * 6, 260, 0, Math.max(r, 0.0));
      rain(ctx, t, r, { x0: 0, x1: 1080, y0: 760, y1: 1450 });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 200, bHome: 470 });
      if (t >= C.gagA && t < C.gagB) { sA.lookY = sB.lookY = -1; sA.eyes = sB.eyes = 'wide'; sA.armL = 'head'; sB.armR = 'head'; }
      if (t >= C.gagB && t < C.together) { sA.look = 1; sB.look = -1; sA.eyes = sB.eyes = 'happy'; sA.mouth = sB.mouth = 'open'; sA.mouthAmt = sB.mouthAmt = 0.5; }
      together(t, G, sA, sB, { ax: 200, bx: 470 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { A, B, C } = G;
      // an umbrella over both from the second line until the walk
      const u = pop(t, C.gagB, 0.35) * (1 - range(t, C.walk + 0.2, C.walk + 0.5));
      if (A.last && B.last && u > 0.01) drawImg(ctx, G.img.umbrella, (A.last.x + B.last.x) / 2, Math.min(A.last.top, B.last.top) - 120, 360 * u);
      burst(ctx, 820, 905, pop(t, cueBSound(C), 0.3) * 0.65 * (1 - range(t, C.together, C.together + 0.3)), [{ text: 'drip drop!', color: K.ink }], { edge: '#48B6FF' });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sA.eyes = sB.eyes = 'happy'; } return { A: sA, B: sB }; },
  },

  // oo (long): "like the moon". At night the moon rises; both look up: ooo.
  moon: {
    world(ctx, t, G) {
      const C = G.C, k = easeOut(range(t, C.gagA, C.gagB + 0.4));
      const y = lerp(1000, 720, k);
      ctx.save(); ctx.fillStyle = `rgba(255,240,180,${0.25 * k})`; ctx.beginPath(); ctx.arc(780, y, 150, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      drawImg(ctx, G.img.crescent_moon, 780, y, 230, -0.2, k > 0 ? 1 : 0);
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 200, bHome: 470 });
      if (t >= C.gagA && t < C.together) { sA.lookY = sB.lookY = -1; sA.look = sB.look = 1; sA.eyes = sB.eyes = 'wide'; sA.armR = 'point'; }
      if (t >= C.gagB && t < C.together) { sA.mouth = sB.mouth = 'o'; }
      together(t, G, sA, sB, { ax: 200, bx: 470 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      const m = cueSound(C); if (t >= m && t < m + 0.8) { sA.mouth = sB.mouth = 'o'; }
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      const k = range(t, cueBSound(C), cueBSound(C) + 1.0), a = 1 - range(t, C.together, C.together + 0.4);
      if (B.last && t >= cueBSound(C)) stretched(ctx, B.last.mouth.x + 60, B.last.mouth.y - 170, 'o', '#FFE680', k, a);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); sA.lookY = sB.lookY = -0.6; if (k > 0.5) { sA.mouth = sB.mouth = 'o'; } return { A: sA, B: sB }; },
  },

  // ow: "like when you bump your toe!". Under a palm, a coconut drops on W's toe: "ow!". O helps.
  coconut: {
    _fall(t, C) { return range(t, cueBSound(C) - 0.55, cueBSound(C)); },
    world(ctx, t, G) {
      drawImg(ctx, G.img.palm_tree, 860, 1000, 760);
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G, { aHome: 230, bHome: 600 });
      sB.look = 1;
      const hit = cueBSound(C);
      if (t >= C.gagA && t < hit) { sA.look = 1; sB.lookY = -0.6; sB.look = 0; }
      if (t >= hit && t < C.together) {
        const j = Math.max(0, Math.sin(range(t, hit, hit + 0.5) * Math.PI)) * 60;
        sB.hop = j; sB.eyes = 'closed'; sB.mouth = 'o'; sB.armL = 'head'; sB.armR = 'head'; sB.rot = Math.sin(t * 20) * 0.05 * (1 - range(t, hit, hit + 0.8));
        sA.eyes = 'wide'; sA.mouth = 'o'; sA.armR = 'point';
      }
      together(t, G, sA, sB, { ax: 230, bx: 600 });
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      const u = GAGS.coconut._fall(t, C);
      if (B.last && u > 0) {
        if (u < 1) drawImg(ctx, G.img.coconut, 640, lerp(640, B.last.top - 10, u * u), 110, u * 6);
        else if (t < C.together) drawImg(ctx, G.img.coconut, 700 + range(t, cueBSound(C), cueBSound(C) + 0.6) * 90, 1470, 110, 2);
      }
      sayBurst(ctx, t, B, cueBSound(C), C.together, 'ow!', G.spec.letters[1].color, 60);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sB.armR = 'head'; sA.eyes = sB.eyes = 'happy'; } return { A: sA, B: sB }; },
  },
};

function easeIn2(u) { return u * u; }

// which world each gag's intro happens in (a spec may choose another)
export const GAG_WORLD = { shush: 'backwaters', train: 'munnar', shy: 'vallamkali', bell: 'pooram', friends: 'backwaters', hands: 'munnar', bee: 'spice', boat: 'backwaters', rain: 'munnar', moon: 'night', coconut: 'kovalam' };
