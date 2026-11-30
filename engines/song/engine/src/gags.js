// The gag library. A gag is the little story at the start that shows WHY two letters make their sound
// (sh: S hisses, Unni is asleep, H says shhh). Each sound gets its own gag, taken from the app's own lesson line
// (data/sounds.json intro). Daily runs never write code: a spec names a gag here (spec.gag).
//
// Each gag has:
//   world(ctx, t, G)    what it adds to the intro world (drawn behind the letters)
//   sky(ctx, t, G)      optional: drawn behind the hills (a moon rising)
//   intro(ctx, t, G)    the two letters' states before the walk: { A, B }
//   fx(ctx, t, G)       effects drawn over the letters (puffs, bursts, the front of a car)
//   outro(ctx, t, G)    the two letters at the end, back in the intro world: { A, B }
// G: { A, B, C (cues), img, spec, sing(t), amp(t), pair, apart, CX, K, F, soundParts, handMeet(who), answerAt }
//
// Layout rules (checked by make.py on every render): the letters stand centred on the frame (G.apart before they
// come together, G.pair after); the gag's things sit above them (y 600 to 990, under the title card) or beside them,
// fully inside the safe area (x 60 to 918), never overlapping each other, and are on screen from the first second.
// Pictures are the app's emoji at 256 px or less; bigger things (palms, a tree, an umbrella) are drawn in props2.js.
//
// Cues every gag uses (engines/song/cues.py finds them in the sung words, in this order):
//   title      "<L1> and <L2>, what do they say? <sound>!"    the title card pops; the letters ask
//   answer     the sound at the end of that first line        the card shows the sound (by 3 s at the latest)
//   gagA       the first gag line                            the first letter's moment
//   gagB       the second gag line                           the second letter's moment (and the prop's)
//   gagBSound  the sound sung inside the second line         the sound effect (a "shhh!", a bell, "ch, ch")
//   together   "<L1> and <L2> together ..."                  they hold hands
//   merge, mergeSound  "... say <sound>!"                    the card pulses; a hop and a burst
//   then the walk (word cues), recap, outro; the director (main.js) draws those.
// shush also uses "baby". Older specs call gagBSound "gagBSh" and mergeSound "mergeSh"; both work.
import { K, clamp, lerp, range, easeOut, easeInOut, pop, window01, drawImg, asRole, probeMark } from './draw.js';
import { puff, burst, cradle, zzz } from './props.js';
import { toyTrain, rails, templeBell, waves, signBoard, rain, rainCloud, leafyTree, palmTree, umbrella, bee, stretched } from './props2.js';
import { FEET, W } from './scene.js';

export const cueSound = (C) => C.mergeSound ?? C.mergeSh;
export const cueBSound = (C) => C.gagBSound ?? C.gagBSh ?? (C.gagB + 0.6);
const between = (t, a, b) => t >= a && t < b;
const gagProps = (fn) => asRole('prop', 'gag', fn);

// ---------- shared pieces
// both letters on their spots from the first frame (apart, centred); they ask the question and react to the answer
function base(t, G, { a = G.apart.ax, b = G.apart.bx } = {}) {
  const sA = { t, x: a, y: FEET, mouth: 'smile', look: 1, armL: 'down', armR: 'down' };
  const sB = { t, x: b, y: FEET, mouth: 'smile', look: -1, armL: 'down', armR: 'down' };
  // the first half second: a little hello hop, so the very first frames move
  const hi = Math.max(0, Math.sin(range(t, 0.12, 0.5) * Math.PI)) * 30;
  sA.hop = hi; sB.hop = hi;
  hook(t, G, sA, sB);
  return { sA, sB };
}
// where bursts go in the gag's world: a spot that covers neither the card nor the gag's things (each gag may set
// `spot`); by default over the pair's right shoulder
export function burstSpot(G) {
  const g = GAGS[G.spec.gag], top = G.A.last && G.B.last ? Math.min(G.A.last.top, G.B.last.top) : 980;
  return (g && g.spot && g.spot(G, top)) || { x: G.CX + 170, y: top - 150, s: 0.9 };
}
// the first line: they sing the question and the answer; on the answer a happy hop
function hook(t, G, sA, sB) {
  const a = G.answerAt;
  if (t < a + 0.6) singing(t, G, [sA, sB], 0);
  if (t >= a && t < a + 0.75) {
    const j = Math.max(0, Math.sin(range(t, a, a + 0.45) * Math.PI)) * 40;
    for (const s of [sA, sB]) { s.hop = (s.hop || 0) + j; s.eyes = 'happy'; }
    sA.armL = 'cheer'; sB.armR = 'cheer';
  }
}
// together: both step to the pair spots and hold hands from `at` (default the together cue)
function together(t, G, sA, sB, from = G.apart, at = G.C.together) {
  const { pair, F } = G;
  if (t < at) return;
  const k = easeInOut(range(t, at, at + 0.8));
  sA.x = lerp(from.ax, pair.ax, k); sB.x = lerp(from.bx, pair.bx, k);
  if (k < 1) { if (Math.abs(from.ax - pair.ax) > 10) sA.walk = t * Math.PI * 2 * 1.4; if (Math.abs(from.bx - pair.bx) > 10) sB.walk = t * Math.PI * 2 * 1.4 + Math.PI; }
  sA.look = 1; sB.look = -1;
  const hold = range(t, at + 0.6, at + 1.0);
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
// the "<sound>!" burst when they say it together, at the gag's burst spot
function mergeBurst(ctx, t, G, text) {
  const { A, B, C } = G;
  const m = cueSound(C);
  // gone before the first word's picture comes (a take with a short break brings it early)
  const end = Math.min(C.walk + 0.4, m + 1.9, (G.firstWord ?? 1e9) - 0.05);
  const s = pop(t, m, 0.3) * (1 - range(t, end - 0.3, end));
  const at = burstSpot(G);
  if (A.last && B.last) burst(ctx, at.x, at.y, s * (at.s ?? 1), G.soundParts(text || G.spec.sound + '!'), {});
}
// is a burst (the merge burst or an echo) on screen at t? (a gag's moving subject keeps clear of it)
const burstUp = (t, G) => {
  const m = cueSound(G.C);
  return (t >= m - 0.3 && t < Math.min(G.C.walk + 0.5, m + 2.0)) || (G.echoes || []).some(e => t >= e - 0.3 && t < e + 1.0);
};
// a word burst over one letter between two times
function sayBurst(ctx, t, L, t0, t1, text, edge, dx = 0, at = null) {
  if (!L.last) return;
  const s = pop(t, t0, 0.3) * (1 - range(t, t1, t1 + 0.3));
  // over the letter's head, high enough to stay clear of its face when it hops (or at a gag's own spot)
  if (at) burst(ctx, at.x, at.y, s * (at.s ?? 1), [{ text, color: K.ink }], { edge });
  else burst(ctx, L.last.x + dx, L.last.top - 150, s * 0.9, [{ text, color: K.ink }], { edge });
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
function ride(st, x, y, scale) { st.x = x; st.y = y; st.scale = scale; st.walk = null; st.shadow = false; st.free = true; }
function hopArc(st, from, to, u, scaleFrom, scaleTo) {
  u = clamp(u);
  st.x = lerp(from.x, to.x, easeInOut(u)); st.y = lerp(from.y, to.y, easeInOut(u)) - Math.sin(u * Math.PI) * 140;
  st.scale = lerp(scaleFrom, scaleTo, u); st.shadow = u >= 1 ? st.shadow : false; st.walk = null; st.free = u < 1;
}
const easeIn2 = (u) => u * u;

// ---------- the gags
export const GAGS = {
  // sh: S hisses, Unni sleeps in a cradle hanging from a palm above them, H puts a finger on its lips: "shhh".
  shush: {
    world(ctx, t, G) {
      const C = G.C;
      const hiss = window01(t, C.gagA + 0.3, C.gagB, 0.2);
      gagProps(() => {
        // the crown under y 665: under the title card and under a word card that comes in while this world fades
        const p = palmTree(ctx, 140, 1340, 560, t, { lean: 190, frondLen: 0.4, coconuts: false });
        const c = cradle(ctx, t, p.crown.x + 40, p.crown.y + 15, G.img, { len: 150, jolt: hiss * Math.sin(t * 22) * 0.06, smile: t > C.outro });
        zzz(ctx, t, c.x + 20, c.y - 60, G.img, 1 - hiss * 0.7);
        G._cradle = c;
      });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      if (between(t, C.gagA, C.gagB + 0.45)) { sA.rot = Math.sin(t * 16) * 0.07; sA.mouth = 'sss'; sA.eyes = 'happy'; sA.armL = 'cheer'; sA.armR = 'cheer'; sA.lookY = -0.6; }
      const baby = C.baby ?? (C.gagA + C.gagB) / 2;
      if (between(t, C.gagA + 0.4, baby)) { sB.look = -1; sB.mouth = 'flat'; sB.eyes = 'wide'; }
      if (between(t, baby, C.gagB)) { sB.look = -1; sB.lookY = -1; }
      if (t >= C.gagB) {
        sB.look = -1; sB.mouth = 'shh';
        sB.armR = { pose: 'down', to: 'mouth', k: easeOut(range(t, C.gagB, C.gagB + 0.3)) };
        if (t >= C.gagB + 0.35) {
          sA.rot = 0; sA.armL = 'down'; sA.armR = 'down';
          sA.eyes = t < C.together ? 'wide' : 'open'; sA.mouth = t < C.together ? 'o' : 'smile';
          sA.hop = Math.max(0, Math.sin(range(t, C.gagB + 0.35, C.gagB + 0.75) * Math.PI)) * 40;
        }
      }
      if (t >= C.together) {
        together(t, G, sA, sB); sA.tiptoe = t < C.together + 0.8;
        if (t < C.merge - 0.1) { sB.armR = { pose: 'mouth', to: 'down', k: range(t, C.together, C.together + 0.4) }; sB.mouth = 'smile'; }
        else sB.armR = 'down';
      }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { A, B, C } = G;
      // S's hiss rises to the cradle
      if (t >= C.gagA && t < C.gagB + 0.5 && A.last) {
        for (let k = 0; k < 8; k++) {   // one after another, never on top of each other
          const t0 = C.gagA + k * 0.45; if (t < t0 || t0 > C.gagB) continue;
          const u = range(t, t0, t0 + 0.85); if (u >= 1) continue;
          // from above their heads, between the cradle and H: never over a face or the cradle
          puff(ctx, G.CX + 84 + (k % 2 ? 16 : -6), Math.min(A.last.top, B.last.top) - 40 - u * 180, 'sss', G.spec.letters[0].color, Math.sin(u * Math.PI), 0.8 + u * 0.3);
        }
      }
      if (B.last) burst(ctx, B.last.x + 40, B.last.top - 150, pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together + 0.2, C.together + 0.5)), [{ text: 'shhh!', color: K.ink }], { edge: G.spec.letters[1].color });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      sA.look = sB.look = -1; sA.lookY = sB.lookY = -0.6;
      if (k > 0.5) { sA.mouth = sB.mouth = 'shh'; }
      sA.armL = { pose: 'down', to: 'mouth', k }; sB.armR = { pose: 'down', to: 'mouth', k };
      return { A: sA, B: sB };
    },
  },

  // ch: "like a train". A toy train rolls along the hill with H riding in its car; C points; the train goes ch, ch, ch;
  // H hops down beside C and the train chugs away.
  train: {
    _x(t, C) {   // the locomotive's x: rolls in, stops, chugs, then leaves to the left
      const inK = easeOut(range(t, 0, Math.max(1.2, C.gagA - 0.1)));
      let x = lerp(590, 330, inK);
      x += Math.sin(Math.max(0, t - C.gagB) * 9) * 5 * window01(t, C.gagB, C.together, 0.1);
      x -= easeIn2(range(t, C.together + 0.6, C.together + 2.2)) * 900;
      return x;
    },
    world(ctx, t, G) {
      const C = G.C, x = GAGS.train._x(t, C);
      rails(ctx, 1000);
      const moving = t < C.gagA || (t > C.gagB && t < C.together) || t > C.together + 0.6;
      const alpha = clamp((x - 150) / 120);   // fades out as it leaves, before it reaches the frame's edge
      if (alpha > 0) gagProps(() => { G._train = toyTrain(ctx, G.img, x, 1000, t, { moving, alpha }); });
      else G._train = null;
    },
    intro(ctx, t, G) {
      const { C, pair, CX } = G;
      const { sA, sB } = base(t, G, { a: CX });
      const tr = G._train || { car: { x: 790, cy: 916, size: 220 } };
      const seat = { x: tr.car.x, y: tr.car.cy + tr.car.size * 0.14 };
      // H rides in the car, then on "together" hops down to its spot beside C
      const off = range(t, C.together - 0.1, C.together + 0.6);
      if (between(t, C.gagA, C.together)) { sA.armR = 'point'; sA.lookY = -0.8; sA.eyes = t < C.gagB ? 'wide' : 'happy'; sA.mouth = t < C.gagB ? 'o' : 'smile'; }
      together(t, G, sA, sB, { ax: CX, bx: pair.bx });   // C steps aside to make room for H
      if (off <= 0) { ride(sB, seat.x, seat.y, 0.5); sB.look = -1; sB.armR = t > C.gagB ? 'wave' : 'hips'; sB.armL = 'hips'; }
      else if (off < 1) { hopArc(sB, seat, { x: pair.bx, y: FEET }, off, 0.5, 1); sB.armL = 'cheer'; sB.armR = 'cheer'; }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G, tr = G._train;
      // the car's front over H while it rides
      if (tr && t < C.together + 0.1) gagProps(() => {
        ctx.save(); ctx.beginPath(); ctx.rect(0, tr.car.cy - tr.car.size * 0.1, W, 600); ctx.clip();
        drawImg(ctx, G.img.railway_car, tr.car.x, tr.car.cy, tr.car.size); ctx.restore();
      });
      // "ch" puffs from the chimney while it chugs
      if (tr) for (let k = 0; k < 6; k++) {   // one after another, never on top of each other
        const t0 = cueBSound(C) + k * 0.45; if (t < t0 || t0 > C.together) continue;
        const u = range(t, t0, t0 + 0.45); if (u >= 1) continue;   // one puff at a time
        puff(ctx, tr.chimney.x + (k % 2 ? 22 : -12), tr.chimney.y - 20 - u * 80, 'ch', G.spec.soundColor || K.consonant, Math.sin(u * Math.PI), 0.9 + u * 0.3);
      }
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.armL = 'cheer'; sB.armR = 'cheer'; sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // th: "a tongue-out sound, don't be shy". T is shy and hides its eyes from the start; H shows its tongue; both do it.
  shy: {
    world() {},
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      const peek = t >= cueBSound(C) + 0.3;
      if (t >= 0.25 && t < C.together && !peek && !(t >= G.answerAt && t < G.answerAt + 0.75)) {
        sA.armL = 'eyes'; sA.armR = 'eyes'; sA.rot = -0.06 + Math.sin(t * 3) * 0.02; sA.mouth = 'flat'; sA.eyes = 'closed';
        // on "T is shy" it turns away and hides even more
        if (t >= C.gagA) { const k = Math.sin(range(t, C.gagA, C.gagA + 0.5) * Math.PI / 2); sA.rot = lerp(sA.rot, -0.16, k); sA.hop = 14 * Math.sin(range(t, C.gagA, C.gagA + 0.3) * Math.PI); }
        probeMark('gag:shy');
      }
      if (between(t, C.gagA, C.together) && peek) { sA.mouth = 'o'; sA.eyes = 'wide'; sA.look = 1; }
      if (between(t, C.gagB, C.together)) { sB.mouth = 'tongue'; sB.eyes = 'happy'; sB.armL = 'hips'; sB.armR = 'cheer'; probeMark('gag:tongue'); }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together);
      const m = cueSound(C);
      if (t >= m && t < m + 0.9) { sA.mouth = sB.mouth = 'tongue'; sA.eyes = sB.eyes = 'happy'; }
      mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      sayBurst(ctx, t, B, cueBSound(C), C.together, 'thhh!', G.spec.letters[1].color, 40);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.mouth = sB.mouth = 'tongue'; sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // ng: "a ringing sound". A temple bell hangs over them; N pulls its rope; G hums along with the bell: nnng.
  bell: {
    spot: () => ({ x: 812, y: 842, s: 0.62 }),   // right of the bell's post, above G's head (and its hop)
    world(ctx, t, G) {
      const C = G.C;
      const swing = Math.sin(t * 5) * 0.18 * window01(t, C.gagA + 0.2, C.together + 0.5, 0.3) + Math.sin(t * 1.4) * 0.025;
      // the rope ends at N's raised hands (worked out from its spot, so any frame can be drawn alone)
      const A = G.A, ax = G.apart.ax;
      const rope = t < C.together ? { x: ax + A.shoulders[1].x * 0.4, y: FEET - A.legLen + A.shoulders[1].y - G.F * 0.24 } : null;
      gagProps(() => { G._bell = templeBell(ctx, G.img, G.CX, 640, swing, { rope, postH: 360, group: 'gag' }); });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      if (between(t, C.gagA, C.together)) { sA.armR = 'pull'; sA.armL = 'pull'; sA.eyes = 'happy'; sA.look = 0.5; sA.lookY = -0.6; }
      if (between(t, C.gagB, C.together)) { sB.eyes = 'closed'; sB.mouth = 'shh'; sB.rot = Math.sin(t * 4) * 0.04; }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      const bl = G._bell || { x: G.CX, y: 780 };
      waves(ctx, bl.x, bl.y, t, window01(t, C.gagA + 0.3, C.together + 0.4, 0.3));
      if (B.last && t >= cueBSound(C) && t < C.together + 0.3) {
        const u = range(t, cueBSound(C), C.together);
        // from above G's head (never over its face), rising inside the safe area
        puff(ctx, Math.min(826, B.last.mouth.x + 90 + u * 60), B.last.top - 30 - u * 140, 'nnng', G.spec.soundColor || K.consonant, Math.sin(clamp(u * 1.2) * Math.PI), 1);
      }
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.eyes = sB.eyes = 'closed'; sA.mouth = sB.mouth = 'shh'; }
      return { A: sA, B: sB };
    },
  },

  // qu: "Q never goes anywhere without his friend U". Q stands alone looking around; a duck swims by; U comes; "quack!".
  friends: {
    world(ctx, t, G) {
      gagProps(() => drawImg(ctx, G.img.duck, 165 + Math.sin(t * 0.8) * 12, 1105 + Math.sin(t * 2.4) * 5, 180, Math.sin(t * 2.4) * 0.05));
    },
    intro(ctx, t, G) {
      const { C, apart, CX } = G;
      const arrive = range(t, C.gagB - 0.9, C.gagB);
      const { sA, sB } = base(t, G, { a: lerp(CX, apart.ax, easeInOut(arrive)), b: lerp(W + 260, apart.bx, easeOut(arrive)) });
      if (arrive < 1) { sB.walk = t * Math.PI * 2 * 1.9; sB.entering = true; }
      if (between(t, C.gagA, C.gagB)) { sA.look = Math.sin(t * 2.6) > 0 ? 1 : -1; sA.eyes = 'wide'; sA.mouth = 'flat'; sA.armL = 'hips'; sA.armR = 'head'; }
      if (between(t, C.gagB, C.together)) { sA.eyes = 'happy'; sA.mouth = 'smile'; sA.armL = 'cheer'; sA.armR = 'cheer'; sB.armL = 'wave'; }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G;
      const s = pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together + 0.3, C.together + 0.6));
      burst(ctx, 200, 915, s * 0.75, [{ text: 'quack!', color: K.ink }], { edge: '#FFC23C' });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) {
      const { sA, sB, k } = outroBase(t, G);
      if (k > 0.5) { sA.eyes = sB.eyes = 'happy'; }
      return { A: sA, B: sB };
    },
  },

  // ck: "C and K are holding hands; together they make one sound at the end of a word". A sign over them reads "du_";
  // C and K hold hands, jump, and the sign reads "duck".
  hands: {
    spot: () => ({ x: 806, y: 800, s: 0.62 }),   // where the duck was, clear of the sign
    world(ctx, t, G) {
      const C = G.C, done = t >= cueBSound(C);
      const s = G.spec, graph = s.sound, word = (s.gagWord || 'duck'), stem = word.slice(0, word.length - graph.length);
      gagProps(() => {
        signBoard(ctx, G.CX, 880, 300, 180, (x, y) => {
          ctx.font = '700 104px Andika'; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
          const full = done ? word : stem + '_';
          const w = ctx.measureText(full).width; let cx = x - w / 2;
          ctx.fillStyle = K.ink; ctx.fillText(stem, cx, y); cx += ctx.measureText(stem).width;
          ctx.fillStyle = done ? (s.soundColor || K.consonant) : K.inkSoft; ctx.fillText(done ? graph : '_', cx, y);
          ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
          probeMark('gag:sign:' + full);
        }, 560);
        if (done && t < cueSound(C)) drawImg(ctx, G.img[s.gagEmoji || 'duck'], 805, 790, 170 * pop(t, cueBSound(C), 0.35) * (1 - range(t, cueSound(C) - 0.2, cueSound(C))));
      });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      together(t, G, sA, sB, G.apart, C.gagA);   // they take hands on the first gag line
      if (t >= C.gagA) { sA.eyes = sB.eyes = 'happy'; }
      if (between(t, C.gagB, C.together)) {   // they point at the gap in the sign, jump on the sound, and it completes
        const j = Math.max(0, Math.sin(range(t, cueBSound(C) - 0.3, cueBSound(C) + 0.2) * Math.PI)) * 70;
        sA.hop = j; sB.hop = j; sA.lookY = sB.lookY = -0.8;
        if (t < cueBSound(C) + 0.3) { sA.armL = 'up'; sB.armR = 'up'; } else { sA.armL = 'cheer'; sB.armR = 'cheer'; }
      }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) { mergeBurst(ctx, t, G); },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sA.armL = 'cheer'; sB.armR = 'cheer'; sA.eyes = sB.eyes = 'happy'; } return { A: sA, B: sB }; },
  },

  // ee: "a long, happy sound, like a bee in a tree". A big tree behind them, a bee looping round it; both smile big: eee.
  bee: {
    // the bee loops round the tree on the left; it pops in at the start and rests on the tree while a burst is up.
    // The right of the frame stays free for the bursts (the tree's canopy is under the title card, y 655 to 990).
    _rest: { x: 250, y: 720 },
    _tree: { x: 330, w: 440, h: 335, ch: 250 },
    _restK(t, G) {
      let k = 0;
      for (let u = -0.35; u <= 0.35; u += 0.05) k = Math.max(k, burstUp(t + u, G) ? 1 - Math.abs(u) / 0.35 : 0);
      return easeInOut(k);
    },
    world(ctx, t, G) {
      const T = GAGS.bee._tree;
      gagProps(() => {
        leafyTree(ctx, T.x, 1000, T.h, T.w, t, { ch: T.ch });
        const fly = { x: T.x + Math.cos(t * 2.4) * 175, y: 790 + Math.sin(t * 4.8) * 55 }, r = GAGS.bee._rest, k = GAGS.bee._restK(t, G);
        const x = lerp(fly.x, r.x, k), y = lerp(fly.y, r.y + Math.sin(t * 9) * 4 * k, k);
        const dir = Math.cos(t * 2.4 + Math.PI / 2) > 0 ? 1 : -1;
        // buzz lines trailing it (drawn lines, not text: nothing to read over the tree)
        const a = pop(t, 0.15, 0.4) * (1 - k);
        if (a > 0.05) {
          ctx.save(); ctx.strokeStyle = `rgba(43,35,80,${0.45 * a})`; ctx.lineWidth = 5; ctx.lineCap = 'round';
          for (let i = 0; i < 3; i++) { const ox = x - dir * (95 + i * 6), oy = y - 30 + i * 30; ctx.beginPath(); ctx.arc(ox, oy, 14, dir > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, dir > 0 ? Math.PI * 1.4 : Math.PI * 0.4); ctx.stroke(); }
          ctx.restore();
        }
        drawImg(ctx, G.img.honeybee, x, y, 160 * pop(t, 0.15, 0.4), k > 0.5 ? -0.15 : (dir > 0 ? 0.2 : -0.2));
        G._bee = { x, y };
      });
    },
    spot: (G, top) => ({ x: 750, y: Math.min(top - 150, 860), s: 0.85 }),   // right of the tree, over the right letter
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      const bx = G._bee ? G._bee.x : G.CX;
      if (between(t, C.gagA, C.together)) { sA.look = clamp((bx - sA.x) / 250, -1, 1); sB.look = clamp((bx - sB.x) / 250, -1, 1); sA.lookY = sB.lookY = -0.8; }
      if (between(t, C.gagB, C.together)) { sA.mouth = sB.mouth = 'grin'; sA.eyes = sB.eyes = 'happy'; sA.armL = 'cheer'; sB.armR = 'cheer'; }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      const m = cueSound(C); if (t >= m && t < m + 0.8) { sA.mouth = sB.mouth = 'grin'; }
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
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

  // oa: "O and A together say oh, like a boat on the water". O hops into a canoe; it wobbles; O says "oh!".
  boat: {
    _boat(t, C) { return { x: 200, y: 1108 + Math.sin(t * 2) * 6, rot: Math.sin(t * 7) * 0.14 * window01(t, C.gagB, C.together, 0.2) }; },
    world(ctx, t, G) {
      const b = GAGS.boat._boat(t, G.C);
      gagProps(() => drawImg(ctx, G.img.canoe, b.x, b.y, 256, b.rot));
      G._boatPos = b;
    },
    intro(ctx, t, G) {
      const { C, pair, apart } = G;
      const { sA, sB } = base(t, G);
      const b = G._boatPos || GAGS.boat._boat(t, C);
      const inn = range(t, C.gagA + 0.2, C.gagA + 0.9), out = range(t, C.together - 0.1, C.together + 0.6);
      const seat = { x: b.x + 10, y: b.y + 10 };
      if (between(t, C.gagB, C.together)) { sA.mouth = 'o'; sA.eyes = 'wide'; sA.armL = 'cheer'; sA.armR = 'cheer'; sB.eyes = 'happy'; sB.look = -1; }
      together(t, G, sA, sB, { ax: pair.ax, bx: apart.bx });
      if (inn > 0 && out <= 0) { if (inn < 1) hopArc(sA, { x: apart.ax, y: FEET }, seat, inn, 1, 0.55); else ride(sA, seat.x, seat.y, 0.55); sA.rot = b.rot; sA.free = true; }
      else if (out > 0 && out < 1) { hopArc(sA, seat, { x: pair.ax, y: FEET }, out, 0.55, 1); }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { C } = G, b = G._boatPos;
      // the boat's side over O while it sits in it
      if (b && t >= C.gagA + 0.5 && t < C.together + 0.1) gagProps(() => {
        ctx.save(); ctx.beginPath(); ctx.rect(0, b.y - 10, W, 400); ctx.clip();
        drawImg(ctx, G.img.canoe, b.x, b.y, 256, b.rot); ctx.restore();
      });
      // gone before O hops out of the canoe (it would hop up into it)
      if (b) burst(ctx, b.x + 70, b.y - 340, pop(t, cueBSound(C), 0.3) * (1 - range(t, C.together - 0.4, C.together - 0.1)), [{ text: 'oh!', color: K.ink }], { edge: G.spec.letters[0].color });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sA.mouth = sB.mouth = 'o'; } return { A: sA, B: sB }; },
  },

  // ai: "the sound in rain, like the rain on our roof". Rain from the first second; they look up; an umbrella opens over
  // both ("our roof") and the drops tap on it: drip drop.
  rain: {
    spot: () => ({ x: 192, y: 890, s: 0.62 }),   // left of the umbrella, under the cloud
    _umb(t, G) {   // the umbrella: open from the second line until the walk
      const C = G.C;
      return pop(t, C.gagB, 0.35) * (1 - range(t, C.walk + 0.2, C.walk + 0.5));
    },
    world(ctx, t, G) {
      const C = G.C;
      const r = Math.max(0.5 * range(t, 0, 0.4) * (1 - range(t, C.together + 0.6, C.together + 1.4)), window01(t, C.gagA, C.together + 0.8, 0.4));
      if (r > 0.3) probeMark('gag:rain', r);
      const u = GAGS.rain._umb(t, G), rim = G._umbRim ?? 930;
      // two rain clouds under the title card, the rain falling from them
      const ca = clamp(0.35 + r);
      gagProps(() => { rainCloud(ctx, 232 + Math.sin(t * 0.5) * 8, 718, 280, ca); rainCloud(ctx, 776 + Math.sin(t * 0.4 + 1) * 5, 708, 240, ca); });
      rain(ctx, t, r, { x0: 90, x1: 920, y0: 770, y1: 1450, skip: u > 0.6 ? (x, y) => x > G.CX - 230 && x < G.CX + 230 && y > rim - 170 : null });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      if (between(t, C.gagA, C.gagB)) { sA.lookY = sB.lookY = -1; sA.eyes = sB.eyes = 'wide'; sA.armL = 'head'; sB.armR = 'head'; }
      // under the umbrella on the second line: they step together and smile
      together(t, G, sA, sB, G.apart, C.gagB);
      if (between(t, C.gagB, C.together)) { sA.eyes = sB.eyes = 'happy'; sA.lookY = sB.lookY = -0.7; sA.mouth = sB.mouth = 'open'; sA.mouthAmt = sB.mouthAmt = 0.5; }
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { A, B, C } = G;
      const u = GAGS.rain._umb(t, G);
      if (A.last && B.last && u > 0.01) {
        const rim = Math.min(A.last.top, B.last.top) - 25;
        G._umbRim = rim;
        gagProps(() => umbrella(ctx, G.CX, rim, 420, u, { c1: K.hibiscus }));
      }
      const sp = GAGS.rain.spot();
      burst(ctx, sp.x, sp.y, pop(t, cueBSound(C), 0.3) * 0.62 * (1 - range(t, C.together, C.together + 0.3)), [{ text: 'drip drop!', color: K.ink }], { edge: '#48B6FF' });
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sA.eyes = sB.eyes = 'happy'; } return { A: sA, B: sB }; },
  },

  // oo (long): "like the moon". At night the moon rises from behind the hills; both look up: ooo.
  moon: {
    spot: (G, top) => ({ x: 330, y: top - 150, s: 0.85 }),   // clear of the moon and the faces
    _y(t, C) { return lerp(905, 735, easeOut(range(t, 0, C.gagB + 0.4))); },
    sky(ctx, t, G) {
      const y = GAGS.moon._y(t, G.C), k = range(905 - y, 0, 170);
      ctx.save(); ctx.fillStyle = `rgba(255,240,180,${0.12 + 0.18 * k})`; ctx.beginPath(); ctx.arc(775, y, 150, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      gagProps(() => drawImg(ctx, G.img.crescent_moon, 775, y, 230, -0.2));
    },
    world() {},
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      if (between(t, C.gagA, C.together)) { sA.lookY = sB.lookY = -1; sA.look = sB.look = 1; sA.eyes = sB.eyes = 'wide'; sA.armR = 'point'; }
      if (between(t, C.gagB, C.together)) { sA.mouth = sB.mouth = 'o'; }
      together(t, G, sA, sB);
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

  // ow: "like when you bump your toe!". A palm leans over W; a coconut drops on it: "ow!". O helps.
  coconut: {
    spot: (G, top) => ({ x: 300, y: top - 150, s: 0.8 }),   // clear of the palm, the coconut and the faces
    _fall(t, C) { return range(t, C.gagB - 0.5, C.gagB); },
    world(ctx, t, G) {
      gagProps(() => { G._palm = palmTree(ctx, 865, 1270, 560, t, { lean: -205, frondLen: 0.4 }); });
    },
    intro(ctx, t, G) {
      const { C } = G;
      const { sA, sB } = base(t, G);
      sB.look = 1;
      const hit = C.gagB, ow = cueBSound(C);
      // "they like to play": both dance under the palm
      if (between(t, C.gagA, hit - 0.5)) {
        const j = Math.max(0, Math.sin((t - C.gagA) * Math.PI * 2.4)) * 26;
        sA.hop = j; sB.hop = Math.max(0, Math.sin((t - C.gagA) * Math.PI * 2.4 + Math.PI)) * 26;
        sA.armL = 'cheer'; sB.armR = 'cheer'; sA.eyes = sB.eyes = 'happy';
      }
      if (between(t, hit - 0.5, hit)) { sB.lookY = -1; sB.look = 0; sB.eyes = 'wide'; }
      if (between(t, hit, C.together)) {
        sB.eyes = 'closed'; sB.mouth = 'flat'; sB.armL = 'head'; sB.armR = 'head'; sB.rot = Math.sin(t * 20) * 0.05 * (1 - range(t, hit, hit + 0.8));
        sA.eyes = 'wide'; sA.mouth = 'o'; sA.armR = 'point';
        if (t >= ow) { sB.mouth = 'o'; sB.hop = Math.max(0, Math.sin(range(t, ow, ow + 0.5) * Math.PI)) * 60; }
      }
      together(t, G, sA, sB);
      singing(t, G, [sA, sB], C.together); mergeHop(t, G, sA, sB);
      return { A: sA, B: sB };
    },
    fx(ctx, t, G) {
      const { B, C } = G;
      const u = GAGS.coconut._fall(t, C);
      const crown = (G._palm && G._palm.crown) || { x: 660, y: 710 };
      if (B.last && u > 0) gagProps(() => {
        if (u < 1) drawImg(ctx, G.img.coconut, crown.x - 10, lerp(crown.y + 60, B.last.top - 10, u * u), 110, u * 6);
        else if (t < C.together) drawImg(ctx, G.img.coconut, 760 + range(t, C.gagB, C.gagB + 0.6) * 60, 1480, 110, 2);
      });
      // left of the trunk, under the crown, over W's side of the gap between them; bonk! is gone before ow! comes
      const at = { x: 520, y: 955, s: 0.72 };
      sayBurst(ctx, t, B, C.gagB, cueBSound(C) - 0.35, 'bonk!', '#8A5A2B', 0, at);
      sayBurst(ctx, t, B, cueBSound(C), C.together, 'ow!', G.spec.letters[1].color, 0, at);
      mergeBurst(ctx, t, G);
    },
    outro(ctx, t, G) { const { sA, sB, k } = outroBase(t, G); if (k > 0.5) { sB.armR = 'head'; sA.eyes = sB.eyes = 'happy'; } return { A: sA, B: sB }; },
  },
};

// which world each gag's intro happens in (a spec may choose another)
export const GAG_WORLD = { shush: 'backwaters', train: 'munnar', shy: 'vallamkali', bell: 'pooram', friends: 'backwaters', hands: 'munnar', bee: 'spice', boat: 'backwaters', rain: 'munnar', moon: 'night', coconut: 'kovalam' };
