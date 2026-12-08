// The story formats' own shots (2026-11-30, Bazi: "every day the same type of story: an animal, a kid, its sound. Bring
// different types of stories every day"). Each is a template like the ones in templates.js ({ makeStage, p, X } =>
// { scene, camera, update(t, Tg) }), framed by measure (fitView) above the caption band, with what it is about tagged
// for the layout check (userData.subject).
//   riddle   a prop as a dark silhouette with a question mark; clues; it lights up on the reveal and its card pops up
//   hunt     three things with the sound hidden in bushes; each jumps out on its word, a counter at the top fills
//   magic    one letter flies into the word card: the word and the thing change (hat -> cat)
//   race     two things race along the path (or the sea) toward a finish flag; the one with the sound wins a trophy
//   mystery  paw prints lead across the garden to a bush; who left them peeks over it, then hops out
import * as THREE from 'three';
import { outdoor, placeProp, floatAt, visH, lite, popK, propOf, pointsOf, projectPts, fitView, REGION, splitMark } from './templates.js';
import { wordCard, poof, ripples, waveAt } from './sea.js';
import { blinkAt } from './human.js';
import { emoji, K as KC } from './kutty.js';
import { makeCanvas, canvasTex } from './textures.js';
import { badge } from './badge.js';
import { lerp, smooth, easeOut, easeInOut, range, clamp, V, cam } from './anim.js';

// ---------------------------------------------------------------- shared pieces
const INK = '#2B2350';
const colOf = (m) => (/^[aeiou_]+$/.test(m || '') ? KC.vowel : KC.consonant);
export const cardParts = (word, mark) => splitMark(word, mark).map(([s, m]) => (m ? { text: s, color: colOf(mark), mark: true } : { text: s, color: INK }));
export { badge };
// a letter tile (the magic letter): the letter in Andika on a mango tile
function letterTile(text, color) {
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#E59A00'; g.beginPath(); g.roundRect(14, 24, 228, 222, 46); g.fill();
  g.fillStyle = '#FFC23C'; g.beginPath(); g.roundRect(14, 10, 228, 222, 46); g.fill();
  g.font = `700 ${text.length > 1 ? 120 : 170}px Andika`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color; g.fillText(text, 128, 120);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, toneMapped: false }));
  sp.renderOrder = 7; return sp;
}
// a hiding bush (the garden's hibiscus look): green balls and a few red flowers
function bush(seed = 1, w = 0.6) {
  const g = new THREE.Group();
  const leaf = new THREE.MeshStandardMaterial({ color: 0x2f8f3c, roughness: 0.85 }), fl = new THREE.MeshStandardMaterial({ color: 0xe0283c, roughness: 0.5 });
  let r = seed * 9301 + 49297; const rnd = () => ((r = (r * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(w * (0.24 + rnd() * 0.1), 16, 12), leaf); m.position.set((rnd() - 0.5) * w * 0.9, w * (0.22 + rnd() * 0.3), (rnd() - 0.5) * w * 0.35); g.add(m); }
  for (let i = 0; i < 6; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(w * 0.06, 10, 8), fl); f.position.set((rnd() - 0.5) * w * 0.9, w * (0.3 + rnd() * 0.32), w * 0.2); f.scale.set(1.3, 0.6, 1.3); g.add(f); }
  g.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return g;
}
// the size every story prop stands at in these shots (about 0.55 m by its height or width; vehicles by their length)
const sizeOf = (P, k = 1) => (P.kind === 'vehicle' ? 0.75 / P.w : P.kind === 'tree' ? 0.8 / P.h : 0.58 / Math.max(0.42, P.h, P.w)) * k;
const cardBox = (pos, w = 0.5) => new THREE.Box3(V(pos.x - w / 2, pos.y - w * 0.21, pos.z - 0.05), V(pos.x + w / 2, pos.y + w * 0.21, pos.z + 0.05));
// the region for a shot: under the hook's plate while the hook shows (the first shot), the full region otherwise;
// top: an extra margin at the top (the hunt's counter)
function regionFor(X, top = 0) {
  const hb = X.hookBottom ? X.hookBottom() : 0;
  return { ...REGION, y0: Math.max(REGION.y0 + top, hb ? hb * 1.5 + 34 : 0) };
}
// two framings for a first shot that runs on after the hook: under the hook's plate while it shows, then the full
// region (a gentle push-in as the hook goes); one framing when there is no hook
function twoFits(c, X, items, opts, top = 0) {
  const hb = X.hookBottom ? X.hookBottom() : 0;
  const full = fitView(c, items, { ...REGION, y0: REGION.y0 + top }, opts);
  const under = hb ? fitView(c, items, regionFor(X, top), opts) : full;
  return { full, under, hookEnd: X.hookEnd ?? 0, hooked: !!hb, tgt: full.tgt };
}
function placeCam(c, F, Tg, push = 1) {
  const k = F.hooked ? smooth(range(Tg, F.hookEnd, F.hookEnd + 0.9)) : 1;
  const tgt = F.under.tgt.clone().lerp(F.full.tgt, k), pos = F.under.pos.clone().lerp(F.full.pos, k);
  c.position.copy(tgt).addScaledVector(pos.sub(tgt), push); c.lookAt(tgt);
  F.tgt = tgt;
}
const bob = (P, O, x, z, Tg, s, extra = 0) => { placeProp(P, O, x, z, Tg, { scale: s, rock: 0.5 }); P.root.position.y += extra; };
// the materials of a prop as a dark silhouette (k 0) or its own colours (k 1)
function silhouette(P) {
  const mats = [];
  P.root.traverse(o => {
    if (!o.isMesh || !o.material) return;
    o.material = o.material.clone();
    const m = o.material;
    mats.push({ m, c: m.color ? m.color.clone() : null, e: m.emissive ? m.emissive.clone() : null, ei: m.emissiveIntensity, env: m.envMapIntensity, map: m.map || null });
  });
  const dark = new THREE.Color(0x1c1838), black = new THREE.Color(0x000000);
  return (k) => {
    for (const x of mats) {
      if (x.c) x.m.color.copy(dark).lerp(x.c, k);
      if (x.e) x.m.emissive.copy(black).lerp(x.e, k);
      if (x.m.envMapIntensity != null && x.env != null) x.m.envMapIntensity = x.env * k;
      if (x.map) { x.m.map = k > 0.5 ? x.map : null; x.m.needsUpdate = true; }
    }
  };
}

// ===================================================================== riddle: who am I?
// params: prop (the answer: a story word's prop or card standee), word, mark, set (garden | sea | porch | night),
// clue_at: [cues] (the question mark bounces on each clue), reveal_at (cue: the colours come back with a puff, the
// question mark turns into a tick and the word card pops up above it)
function riddle({ makeStage, p, X }) {
  const O = outdoor(makeStage, p.set || 'garden', { festive: p.festive });
  const P = propOf(p.prop, X); O.scene.add(P.root); P.root.userData.subject = p.prop;
  const s = sizeOf(P, 1.15);
  const sil = silhouette(P);
  const q = badge('red_question_mark', 0.34), tick = badge('check_mark_button', 0.3); O.scene.add(q, tick);
  q.userData.subject = 'question mark'; tick.userData.subject = 'tick';
  const card = wordCard(0.62); O.scene.add(card); card.draw(cardParts(p.word || '', p.mark)); card.userData.subject = `${p.word} card`;
  const pf = poof(); O.scene.add(pf);
  const rip = O.sea ? ripples() : null; if (rip) O.scene.add(rip);
  const glow = new THREE.PointLight(0xfff0d0, 0, 3, 1.5); O.scene.add(glow);
  const c = cam(30); let fit = null;
  const rv = p.reveal_at ?? X.start + 2, clues = p.clue_at || [];
  return {
    scene: O.scene, camera: c,
    update(t, Tg) {
      O.set.update(Tg);
      const ring = placeProp(P, O, 0, 0, Tg, { scale: s, rock: 0.5 });
      P.root.rotation.y = 0.3 + Math.sin(Tg * 0.6) * 0.06;
      P.set({ t: Tg, blink: blinkAt(t % 3.4, [1.1, 2.7]), look: [0.1, 0.05], ear: 1, ring, wave: Tg > rv + 0.4 ? smooth(range(Tg, rv + 0.4, rv + 0.8)) : 0 });
      if (rip) { rip.visible = ring || P.floats; rip.position.set(0, waveAt(0, 0, Tg) + 0.012, 0); rip.update(Tg, Math.max(0.3, P.w * s * 0.6)); }
      const k = smooth(range(Tg, rv, rv + 0.45));
      sil(k);
      glow.intensity = 1.4 * Math.sin(range(Tg, rv, rv + 0.9) * Math.PI);
      const top = visH(P, O, ring, s) + (O.ground || 0);
      // the question mark above, bouncing on each clue; the tick takes its place on the reveal
      let b = 0; for (const cl of clues) b = Math.max(b, Math.sin(clamp((Tg - cl) / 0.45) * Math.PI) * (Tg >= cl ? 1 : 0));
      q.position.set(0.0, top + 0.26 + 0.03 * Math.sin(Tg * 3), 0.05);
      q.scale.setScalar(q.userData.size * (1 + 0.35 * b) * (1 - smooth(range(Tg, rv, rv + 0.2))) + 0.0001);
      q.visible = Tg < rv + 0.2;
      tick.position.set(0.36, top + 0.1, 0.1); tick.scale.setScalar(tick.userData.size * popK(Tg, rv + 0.35) + 0.0001); tick.visible = Tg >= rv + 0.35;
      card.position.set(0, top + 0.3, 0.05); card.scale.setScalar(Math.max(0.001, popK(Tg, rv + 0.2)));
      pf.position.set(0, O.sea ? waveAt(0, 0, Tg) : (O.ground || 0), 0); pf.scale.setScalar(s * 1.2); pf.update(range(Tg, rv, rv + 0.6));
      glow.position.set(0.4, top + 0.4, 0.8);
      if (!fit) {
        const cb = cardBox(V(0, top + 0.3, 0.05), 0.62);
        // framed with the question mark AND the tick: a flat picture card ("card:ring", 2026-12-08) is short, so the
        // word card's width set the framing and the tick, left out of it, ran past the safe area's right edge (x 979 of 918)
        const tb = new THREE.Box3().setFromCenterAndSize(V(0.36, top + 0.1, 0.1), V(tick.userData.size, tick.userData.size, 0.1));
        fit = twoFits(c, X, [P.root, cb, new THREE.Box3().setFromCenterAndSize(V(0, top + 0.26, 0.05), V(0.36, 0.4, 0.1)), tb], { dir: [0.16, 0.26, 1], fill: 0.9 });
      }
      const kk = easeInOut(range(t, 0, 5));
      placeCam(c, fit, Tg, lerp(1.02, 0.98, kk));
      card.lookAt(c.position);
      return lite(X, { dof: { focus: c.position.distanceTo(fit.tgt), aperture: 0.001, maxblur: 0.005 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
    },
  };
}

// ===================================================================== hunt: three things with the sound
// params: set (garden | porch | night), items: [{prop, word, mark, at}] x3 (each jumps out of its bush on its cue and
// its card pops up), hud (default true: a counter at the top with the sound and three slots that fill)
function hunt({ makeStage, p, X }) {
  const O = outdoor(makeStage, p.set || 'garden', { festive: p.festive });
  const items = (p.items || []).slice(0, 3);
  // a triangle seen from above: two at the back, the last one in front (a row of three was too small in a tall frame)
  const XS = [-0.56, 0.56, 0.0], ZS = [-0.5, -0.5, 0.42];   // spread so the front one never covers the back two
  const parts = items.map((it, i) => {
    const P = propOf(it.prop, X); O.scene.add(P.root); P.root.userData.subject = it.prop;
    const s = sizeOf(P, 1.2);
    const B = bush(i + 3, 0.5); B.position.set(XS[i], O.ground || 0, ZS[i] + 0.1); O.scene.add(B); B.userData.subject = 'bush';
    const card = wordCard(0.46); card.draw(cardParts(it.word, it.mark)); O.scene.add(card); card.userData.subject = `${it.word} card`;
    const pf = poof(); O.scene.add(pf);
    return { it, P, s, B, card, pf, at: it.at ?? X.start + 1 + i * 1.5 };
  });
  const c = cam(30); let fit = null;
  const hudOn = p.hud !== false;
  const snd = p.sound ? X.sound(p.sound) : null;
  return {
    scene: O.scene, camera: c,
    update(t, Tg) {
      O.set.update(Tg);
      let maxTop = 0;
      for (const [i, q] of parts.entries()) {
        const jump = range(Tg, q.at, q.at + 0.45);
        const up = Tg < q.at ? -0.35 : lerp(-0.35, 0, easeOut(jump)) + Math.sin(jump * Math.PI) * 0.18;
        q.P.root.visible = Tg >= q.at - 0.02;
        placeProp(q.P, O, XS[i], ZS[i], Tg, { scale: q.s * (Tg < q.at ? 0.001 : Math.min(1, 0.4 + jump * 1.6)), rock: 0.4, ring: false });
        q.P.root.position.y += up * q.s;
        q.P.root.rotation.y = (i - 1) * -0.35 + Math.sin(Tg * 0.7 + i) * 0.06;
        q.P.set({ t: Tg + i, blink: blinkAt((Tg + i) % 3.3, [1.2]), look: [0.2 * (1 - i), 0.05], ear: 1, ring: false, wave: Tg > q.at + 0.4 && Tg < q.at + 1.3 ? smooth(range(Tg, q.at + 0.4, q.at + 0.7)) : 0 });
        // the bush shakes before, and steps aside (shrinks away with a puff) as the thing jumps out
        const gone = smooth(range(Tg, q.at, q.at + 0.35));
        q.B.scale.setScalar(Math.max(0.001, 1 - gone)); q.B.visible = gone < 0.99;
        q.B.rotation.z = Tg < q.at ? Math.sin(Tg * 14) * 0.04 * smooth(range(Tg, q.at - 0.8, q.at)) : 0;
        q.pf.position.set(XS[i], O.ground || 0, ZS[i] + 0.1); q.pf.scale.setScalar(0.6); q.pf.update(range(Tg, q.at, q.at + 0.55));
        const top = visH(q.P, O, false, q.s) + (O.ground || 0);
        maxTop = Math.max(maxTop, top);
        q.card.position.set(XS[i], 0, ZS[i]);
        q.card.scale.setScalar(Math.max(0.001, popK(Tg, q.at + 0.25)));
      }
      for (const q of parts) q.card.position.y = (q.P.root.visible ? visH(q.P, O, false, q.s) : maxTop) + (O.ground || 0) + 0.17;
      if (!fit) {
        // framed with every thing out and its card up
        const pts = [];
        for (const [i, q] of parts.entries()) {
          const vis = q.P.root.visible, sc = q.P.root.scale.x, y = q.P.root.position.y;
          q.P.root.visible = true; placeProp(q.P, O, XS[i], ZS[i], Tg, { scale: q.s, ring: false });
          pts.push(...pointsOf([q.P.root])); pts.push(cardBox(V(XS[i], visH(q.P, O, false, q.s) + (O.ground || 0) + 0.17, ZS[i]), 0.46));
          q.P.root.visible = vis; q.P.root.scale.setScalar(sc); q.P.root.position.y = y;
          pts.push(new THREE.Box3().setFromObject(q.B));
        }
        fit = twoFits(c, X, [new THREE.Box3().setFromPoints(pts.filter(x => x.isVector3)), ...pts.filter(x => x.isBox3)], { dir: [0, 0.8, 1.25], fill: 0.97 }, hudOn ? 150 : 0);
      }
      const kk = easeInOut(range(t, 0, 6));
      placeCam(c, fit, Tg, lerp(1.02, 0.985, kk));
      for (const q of parts) q.card.lookAt(c.position);
      const hb = X.hookBottom ? X.hookBottom() : 0;
      const hudA = !hudOn ? 0 : (X.hookEnd != null && Tg < X.hookEnd + 0.05 && hb) ? 0 : clamp((Tg - Math.max(X.start, hb ? X.hookEnd : X.start)) / 0.3);
      const r = lite(X, { dof: { focus: c.position.distanceTo(fit.tgt), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
      if (hudOn) r.app = (g, W, H) => huntHud(g, W, H, { snd, parts, Tg, alpha: hudA, moving: hudA > 0 && hudA < 1 });
      return r;
    },
  };
}
// the counter: the sound's letter and three slots that fill with the found things' pictures (no words: any language)
function huntHud(g, W, H, { snd, parts, Tg, alpha, moving }) {
  g.clearRect(0, 0, W, H);
  if (alpha <= 0.001) return [];
  const k = W / 1080; g.save(); g.setTransform(k, 0, 0, k, 0, 0); g.globalAlpha = alpha;
  const cx = 540, y = 378, h = 128, slot = 104, gap = 22, tileW = 120;
  const w = tileW + 3 * slot + 4 * gap + 36;
  g.fillStyle = 'rgba(43,35,80,0.22)'; g.beginPath(); g.roundRect(cx - w / 2, y - h / 2 + 8, w, h, 40); g.fill();
  g.fillStyle = '#fff'; g.beginPath(); g.roundRect(cx - w / 2, y - h / 2, w, h, 40); g.fill();
  let x = cx - w / 2 + 18;
  const col = snd && snd.vowel ? KC.vowel : KC.consonant;
  g.fillStyle = col; g.beginPath(); g.roundRect(x, y - 46, tileW, 92, 26); g.fill();
  g.fillStyle = '#fff'; g.font = `700 ${snd && snd.g.length > 2 ? 52 : 68}px Andika`; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(snd ? snd.g.replace('_', '') : '', x + tileW / 2, y - 2);
  x += tileW + gap;
  for (const q of parts) {
    const on = Tg >= q.at + 0.15, pk = on ? popK(Tg, q.at + 0.15) : 0;
    g.fillStyle = on ? '#EFFFF6' : '#F1ECE2'; g.beginPath(); g.roundRect(x, y - slot / 2, slot, slot, 26); g.fill();
    g.strokeStyle = on ? KC.leaf : '#DCD3C3'; g.lineWidth = 6; g.setLineDash(on ? [] : [12, 9]); g.stroke(); g.setLineDash([]);
    if (on) { const w0 = q.it.word && X_WORDS[q.it.word]; if (w0) emoji(g, w0, x + slot / 2, y, 80 * Math.max(0.01, pk)); }
    x += slot + gap;
  }
  g.restore();
  return [{ what: 'hunt counter', box: [cx - w / 2, y - h / 2, cx + w / 2, y + h / 2 + 8], opacity: alpha, moving }];
}
let X_WORDS = {};

// ===================================================================== magic: one letter changes the word
// params: set, from: {prop, word}, to: {prop, word, mark}, swap_at (cue: the new letter flies into the card; the thing
// puffs and turns into the new one), letter (the new letter(s); default the marked letters of to.word)
function magic({ makeStage, p, X }) {
  const O = outdoor(makeStage, p.set || 'garden', { festive: p.festive });
  const A = propOf(p.from.prop, X), Bp = propOf(p.to.prop, X); O.scene.add(A.root, Bp.root);
  A.root.userData.subject = p.from.prop; Bp.root.userData.subject = p.to.prop;
  const sA = sizeOf(A, 1.3), sB = sizeOf(Bp, 1.3);
  const card = wordCard(0.72); O.scene.add(card); card.userData.subject = 'word card';
  const lt = letterTile(p.letter || (p.to.mark || '').replace('_', '') || '?', colOf(p.to.mark)); O.scene.add(lt); lt.userData.subject = 'magic letter';
  const wand = badge('magic_wand', 0.3); O.scene.add(wand); wand.userData.subject = 'wand';
  const pf = poof(), pf2 = poof(); O.scene.add(pf, pf2);
  const rip = O.sea ? ripples() : null; if (rip) O.scene.add(rip);
  const c = cam(30); let fit = null;
  const sw = p.swap_at ?? X.start + 1.5, fly = 0.6;
  return {
    scene: O.scene, camera: c,
    update(t, Tg) {
      O.set.update(Tg);
      const done = Tg >= sw + fly;
      const outA = range(Tg, sw + fly - 0.05, sw + fly + 0.12), inB = popK(Tg, sw + fly + 0.05);
      A.root.visible = outA < 1; Bp.root.visible = Tg >= sw + fly + 0.05;
      const ringA = placeProp(A, O, 0, 0, Tg, { scale: sA * Math.max(0.001, 1 - outA), rock: 0.5 });
      const ringB = placeProp(Bp, O, 0, 0, Tg, { scale: sB * Math.max(0.001, inB), rock: 0.5 });
      A.root.rotation.y = Bp.root.rotation.y = 0.3 + Math.sin(Tg * 0.6) * 0.06;
      A.set({ t: Tg, blink: blinkAt(t % 3.1, [1.0, 2.4]), look: [0.3, 0.3], ear: 1, ring: ringA });
      Bp.set({ t: Tg, blink: blinkAt(t % 3.1, [2.0]), look: [0.1, 0.05], ear: 1, ring: ringB, wave: done ? smooth(range(Tg, sw + fly + 0.5, sw + fly + 0.9)) : 0 });
      if (rip) { rip.visible = true; rip.position.set(0, waveAt(0, 0, Tg) + 0.012, 0); rip.update(Tg, 0.4); }
      const top = Math.max(visH(A, O, ringA, sA), visH(Bp, O, ringB, sB), 0.35) + (O.ground || 0);
      const cy = top + 0.24;
      card.position.set(0, cy, 0.05);
      card.draw(done ? cardParts(p.to.word, p.to.mark).map(x => (x.mark ? { ...x, stretch: 1 + 0.25 * Math.sin(range(Tg, sw + fly, sw + fly + 0.6) * Math.PI) } : x)) : cardParts(p.from.word, null));
      card.scale.setScalar(Math.max(0.001, popK(Tg, X.start + 0.15)) * (1 + 0.1 * Math.sin(range(Tg, sw + fly, sw + fly + 0.35) * Math.PI)));
      // the letter: waits above right, then flies in an arc into the card
      const f = easeInOut(range(Tg, sw, sw + fly));
      // the letter waits above the card (a tall shot: beside it, the shot was a wide, small strip), then drops in
      const from = V(0, cy + 0.46, 0.12), to = V(0, cy, 0.12);
      lt.position.copy(from).lerp(to, f).add(V(Math.sin(f * Math.PI) * 0.1, Math.sin(f * Math.PI) * 0.06, 0));
      lt.scale.setScalar((0.26 + 0.02 * Math.sin(Tg * 5)) * (Tg < sw ? popK(Tg, X.start + 0.4) : 1 - smooth(range(Tg, sw + fly - 0.1, sw + fly))) + 0.0001);
      lt.visible = Tg < sw + fly;
      wand.position.set(0.27, cy + 0.5, 0.1); wand.material.rotation = -0.4 + Math.sin(range(Tg, sw - 0.2, sw + 0.3) * Math.PI) * 0.7;
      wand.scale.setScalar(wand.userData.size * (Tg < sw + fly + 0.4 ? popK(Tg, X.start + 0.5) : 1 - smooth(range(Tg, sw + fly + 0.4, sw + fly + 0.7))) + 0.0001);
      wand.visible = Tg < sw + fly + 0.7;
      pf.position.set(0, O.sea ? waveAt(0, 0, Tg) : (O.ground || 0), 0); pf.scale.setScalar(0.9); pf.update(range(Tg, sw + fly - 0.05, sw + fly + 0.55));
      pf2.position.set(0, cy - 0.45, 0.1); pf2.scale.setScalar(0.45); pf2.update(range(Tg, sw + fly - 0.05, sw + fly + 0.45));
      if (!fit) {
        const vA = A.root.visible, vB = Bp.root.visible; A.root.visible = Bp.root.visible = true;
        placeProp(A, O, 0, 0, Tg, { scale: sA }); placeProp(Bp, O, 0, 0, Tg, { scale: sB });
        fit = twoFits(c, X, [A.root, Bp.root, cardBox(V(0, cy, 0.05), 0.72), new THREE.Box3().setFromCenterAndSize(V(0.08, cy + 0.48, 0.12), V(0.6, 0.36, 0.1))], { dir: [0.12, 0.22, 1], fill: 0.92 });
        A.root.visible = vA; Bp.root.visible = vB;
      }
      const kk = easeInOut(range(t, 0, 6));
      placeCam(c, fit, Tg, lerp(1.02, 0.985, kk));
      card.lookAt(c.position);
      return lite(X, { dof: { focus: c.position.distanceTo(fit.tgt), aperture: 0.001, maxblur: 0.005 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
    },
  };
}

// ===================================================================== race: the one with the sound wins
// params: set (garden: down the red-earth path | sea), racers: [{prop, word, mark}, {prop, word, mark}] (left lane,
// right lane), winner (0 or 1), go_at (cue: they start), win_at (cue: the winner crosses the finish line). They run
// toward us from far down the path (small, high in the frame) to the finish in front (big, low): a tall frame's race.
// The cards pop up over them at the finish and a trophy over the winner.
function race({ makeStage, p, X }) {
  const O = outdoor(makeStage, p.set || 'garden', { festive: p.festive });
  const PX = O.sea ? 0 : 0.9;   // the garden path's middle
  const R = (p.racers || []).slice(0, 2).map((r, i) => {
    const P = propOf(r.prop, X); O.scene.add(P.root); P.root.userData.subject = r.prop;
    const card = wordCard(0.52); card.draw(cardParts(r.word, r.mark)); O.scene.add(card); card.userData.subject = `${r.word} card`;
    return { r, P, s: sizeOf(P, 1.0), card };
  });
  const win = p.winner === 1 ? 1 : 0;
  const trophy = badge('trophy', 0.34); O.scene.add(trophy); trophy.userData.subject = 'trophy';
  const flags = [badge('chequered_flag', 0.24), badge('chequered_flag', 0.24)]; O.scene.add(...flags);
  flags.forEach(f => { f.userData.subject = 'finish flag'; });
  const tapeM = new THREE.MeshStandardMaterial({ color: 0xff4f70, roughness: 0.6 });
  const tape = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.025, 0.012), tapeM); O.scene.add(tape);
  const ZF = 0.15, ZS0 = -3.3, lane = [-0.36, 0.36];
  const go = p.go_at ?? X.start + 0.6, wt = p.win_at ?? go + 2.5;
  const c = cam(30); let fit = null;
  const posOf = (i, k) => V(PX + lane[i], 0, lerp(ZS0, ZF, k));
  const place1 = (q, i, k, Tg, hop = 0) => {
    const pos = posOf(i, k);
    if (O.sea) floatAt(q.P.root, pos.x, pos.z, Tg, { lift: q.P.floats ? (q.P.kind === 'vehicle' ? 0.02 : -0.03) : -q.P.ringY * q.s + 0.02, rock: 0.5 });
    else q.P.root.position.set(pos.x, (O.ground || 0) + hop, pos.z);
    q.P.root.scale.setScalar(q.s);
    // vehicles face along +x: turned to come at us (a little side on); animals face us already
    q.P.root.rotation.y = q.P.kind === 'vehicle' ? -Math.PI / 2 + (i ? -0.45 : 0.45) : (i ? -0.35 : 0.35);
    return pos;
  };
  return {
    scene: O.scene, camera: c,
    update(t, Tg) {
      O.set.update(Tg);
      const gy = O.sea ? 0.16 : (O.ground || 0) + 0.16;
      flags[0].position.set(PX - 0.74, gy + 0.12, ZF + 0.25); flags[1].position.set(PX + 0.74, gy + 0.12, ZF + 0.25);
      if (!fit) {
        // framed with both at the finish (their cards up) and at the start, the flags and the trophy
        const items = [];
        for (const [i, q] of R.entries()) for (const k of [0, 1]) {
          const pos = place1(q, i, k, Tg);
          items.push(new THREE.Box3().setFromPoints(pointsOf([q.P.root])));
          if (k === 1) { const tp = visH(q.P, O, O.sea && !q.P.floats, q.s) + (O.ground || 0); items.push(cardBox(V(pos.x, tp + 0.2, pos.z), 0.52)); if (i === win) items.push(new THREE.Box3().setFromCenterAndSize(V(pos.x, tp + 0.52, pos.z), V(0.36, 0.36, 0.1))); }
        }
        for (const f of flags) items.push(new THREE.Box3().setFromCenterAndSize(f.position, V(0.24, 0.26, 0.05)));
        fit = twoFits(c, X, items, { dir: [0, 0.22, 1], fill: 0.95, anchor: 'bottom' });
      }
      let topW = 0, posW = null;
      for (const [i, q] of R.entries()) {
        const k = i === win ? easeInOut(range(Tg, go, wt)) : easeInOut(range(Tg, go, wt + 1.2)) * 0.97;
        const moving = Tg > go && Tg < (i === win ? wt : wt + 1.2);
        const hop = q.P.kind === 'animal' && !O.sea && moving ? Math.abs(Math.sin(Tg * 9 + i)) * 0.05 : 0;
        const pos = place1(q, i, k, Tg, hop);
        q.P.set({ t: Tg, blink: blinkAt((Tg + i) % 3.2, [1.4]), look: [0, 0.05], ear: 1, moving: moving ? 1 : 0, ring: O.sea && !q.P.floats, wave: i === win && Tg > wt + 0.3 ? smooth(range(Tg, wt + 0.3, wt + 0.6)) : 0 });
        const top = visH(q.P, O, O.sea && !q.P.floats, q.s) + (O.ground || 0);
        q.card.position.set(pos.x, top + 0.2, pos.z + 0.02);
        q.card.scale.setScalar(Math.max(0.001, popK(Tg, i === win ? wt + 0.15 : wt + 0.55)));
        q.card.visible = q.card.scale.x > 0.01;
        if (i === win) { topW = top; posW = pos; }
      }
      if (posW) { trophy.position.set(posW.x, topW + 0.52, posW.z + 0.05); }   // over the winner's card
      trophy.scale.setScalar(trophy.userData.size * popK(Tg, wt + 0.35) + 0.0001); trophy.visible = Tg >= wt + 0.35;
      tape.position.set(PX, gy, ZF + 0.25); tape.scale.x = 1.46; tape.visible = Tg < wt;
      placeCam(c, fit, Tg);
      for (const q of R) q.card.lookAt(c.position);
      return lite(X, { dof: { focus: c.position.distanceTo(fit.tgt), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
    },
  };
}

// ===================================================================== mystery: who left these prints?
// params: prop (the one who hid: an animal), word, mark, set (garden | night | porch), prints_at (cue: the prints appear
// one by one toward the bush, a magnifying glass over them), peek_at (cue: its head comes up over the bush), reveal_at
// (cue: it hops out in front of the bush, its card pops up)
function mystery({ makeStage, p, X }) {
  const O = outdoor(makeStage, p.set || 'garden', { festive: p.festive });
  const P = propOf(p.prop, X); O.scene.add(P.root); P.root.userData.subject = p.prop;
  const s = sizeOf(P, 1.25);
  const B = bush(7, 0.8); B.position.set(0.32, O.ground || 0, -0.5); O.scene.add(B); B.userData.subject = 'bush';
  const card = wordCard(0.6); card.draw(cardParts(p.word || '', p.mark)); O.scene.add(card); card.userData.subject = `${p.word} card`;
  const glass = badge('magnifying_glass_tilted_left', 0.3); O.scene.add(glass); glass.userData.subject = 'magnifying glass';
  // the prints: the app's paw prints picture, flat on the ground, in a curve from the front left to the bush
  const [pc, pg] = makeCanvas(256, 256); emoji(pg, 'paw_prints', 128, 128, 230);
  const pmat = new THREE.MeshBasicMaterial({ map: canvasTex(pc), transparent: true, depthWrite: false, toneMapped: false, opacity: 1 });
  const N = 4, prints = [];
  for (let i = 0; i < N; i++) {
    const k = i / (N - 1);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.34), pmat.clone()); m.rotation.x = -Math.PI / 2;
    const x = lerp(-0.62, 0.12, k) + Math.sin(k * Math.PI) * -0.05, z = lerp(0.55, -0.28, k);
    m.position.set(x, (O.ground || 0) + 0.004, z); m.rotation.z = Math.atan2(0.74, 0.83) + (i % 2 ? 0.25 : -0.25); O.scene.add(m); prints.push(m); m.userData.subject = 'paw prints';
  }
  const pf = poof(); O.scene.add(pf);
  const c = cam(30); let fit = null;
  const pa = p.prints_at ?? X.start + 0.3, pk = p.peek_at ?? pa + 1.6, rv = p.reveal_at ?? pk + 1.4;
  const hide = V(0.32, 0, -0.66), out = V(0.02, 0, 0.0);
  let bushTop = null;
  return {
    scene: O.scene, camera: c,
    update(t, Tg) {
      O.set.update(Tg);
      prints.forEach((m, i) => { const a = clamp((Tg - pa - i * 0.28) / 0.2); m.material.opacity = a; m.visible = a > 0.01; m.scale.setScalar(0.7 + 0.3 * a); });
      const gk = range(Tg, pa, pa + N * 0.28 + 0.4);
      const gp = prints[Math.min(N - 1, Math.floor(gk * (N - 1) + 0.5))].position;
      glass.position.set(gp.x + 0.05, (O.ground || 0) + 0.24 + 0.02 * Math.sin(Tg * 4), gp.z + 0.05);
      glass.scale.setScalar(glass.userData.size * popK(Tg, pa) * (1 - smooth(range(Tg, rv - 0.2, rv + 0.1))) + 0.0001); glass.visible = Tg >= pa && Tg < rv + 0.1;
      // hidden behind the bush, then the head comes up over it, then a hop out in front
      const h = s * P.h;
      const peek = smooth(range(Tg, pk, pk + 0.4)), hop = easeInOut(range(Tg, rv, rv + 0.55));
      const pos = hide.clone().lerp(out, hop);
      // the head comes up over the bush (its top at about 0.45 m): 85% of the animal shows above the ground behind it
      if (bushTop == null) { B.updateMatrixWorld(true); bushTop = new THREE.Box3().setFromObject(B).max.y - (O.ground || 0); }
      const yPeek = bushTop - h * 0.62;   // the head and ears (the top 38%) over the bush
      const y = (O.ground || 0) + lerp(lerp(-h, yPeek, peek) + Math.sin(Tg * 6) * 0.012 * peek, 0, hop) + Math.sin(hop * Math.PI) * 0.22;
      P.root.position.set(pos.x, y, pos.z); P.root.scale.setScalar(s);
      P.root.visible = Tg >= pk - 0.05;
      P.root.rotation.y = lerp(-0.2, 0.25, hop) + Math.sin(Tg * 1.3) * 0.08 * peek;
      P.set({ t: Tg, blink: blinkAt(t % 3.3, [1.3]), look: [lerp(-0.4, 0.1, hop), 0.1], ear: 1, ring: false, wave: Tg > rv + 0.6 ? smooth(range(Tg, rv + 0.6, rv + 0.9)) : 0 });
      pf.position.set(out.x, O.ground || 0, out.z); pf.scale.setScalar(0.7); pf.update(range(Tg, rv + 0.4, rv + 0.95));
      const top = (O.ground || 0) + h;
      card.position.set(out.x, top + 0.2, out.z); card.scale.setScalar(Math.max(0.001, popK(Tg, rv + 0.5)));
      if (!fit) {
        P.root.position.set(out.x, O.ground || 0, out.z); P.root.visible = true;
        const pv = prints.map(m => m.visible); prints.forEach(m => { m.visible = true; });   // measured as they will show
        fit = twoFits(c, X, [P.root, B, ...prints, cardBox(V(out.x, top + 0.2, out.z), 0.6)], { dir: [-0.1, 0.5, 1], fill: 0.9 });
        prints.forEach((m, i) => { m.visible = pv[i]; });
        P.root.position.set(pos.x, y, pos.z); P.root.visible = Tg >= pk - 0.05;
      }
      const kk = easeInOut(range(t, 0, 6));
      placeCam(c, fit, Tg, lerp(1.02, 0.985, kk));
      card.lookAt(c.position);
      return lite(X, { dof: { focus: c.position.distanceTo(fit.tgt), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
    },
  };
}

export const FORMAT_TEMPLATES = { riddle, hunt, magic, race, mystery };
export function setWordPics(map) { X_WORDS = map; }
