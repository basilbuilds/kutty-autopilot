// Shot templates: a daily story is a list of these with parameters (engines/story/README.md); no code per story.
// Each template is ({ makeStage, p, X }) => { scene, camera, update(t, Tg) }, where p are the shot's parameters (cues
// already turned into seconds by story.js) and X the story context: lip(who, t), who(t) (the speaker at t), word(w)
// (an app word: {w, emoji, ml}), sound(id) (data/sounds.json), lite (SwiftShader: lighter scenes), start, end.
// Built from the sheep-sea sample's hand-written shots (the "A Story for Papa" / phone-problem kit).
import * as THREE from 'three';
import { makePerson, POSES, withPose, reach, breathe, blinkAt, lerpPose } from './human.js';
import { phone, blanket, starLantern } from './props.js';
import { pointingHand } from './props2.js';
import { tablet } from './props3.js';
import { checks } from './textures.js';
import { keralaRoom, keralaPorch, KERALA_NIGHT, PORCH_NIGHT, GRADE } from './sets.js';
import { lessonUI, worldsMapUI, emoji, appLesson, K as KC } from './kutty.js';
import { SEA_DAY, seaSet, waveAt, ripples, wordCard, poof } from './sea.js';
import { GARDEN_DAY, GARDEN_NIGHT, gardenSet, nightSet } from './world.js';
import { makeProp, PROP_WORD } from './library.js';
import { badge } from './badge.js';
import { lerp, smooth, easeOut, easeInOut, range, clamp, V, cam, place } from './anim.js';

// ---------------------------------------------------------------- helpers (from the kit)
const focusOn = (c, p) => c.position.distanceTo(p);
function frameFace(c, face, dir, dist, { yFrac = 0.45, xOff = 0 } = {}) {
  const d = V(...dir).normalize();
  const pos = face.clone().addScaledVector(d, dist);
  const half = dist * Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
  const tgt = face.clone(); tgt.y -= (0.5 - yFrac) * 2 * half;
  const side = new THREE.Vector3().crossVectors(d, V(0, 1, 0)).normalize(); tgt.addScaledVector(side, xOff * half);
  place(c, [pos.x, pos.y, pos.z], [tgt.x, tgt.y, tgt.z]);
}
const KNEEL = { lHip: [-1.5, 0.12, 0.08], rHip: [-1.5, -0.12, -0.08], lKn: [2.8, 0, 0], rKn: [2.8, 0, 0], lAn: [0.7, 0, 0], rAn: [0.7, 0, 0], drop: -0.54 };
const AMMA_CASE = 0x2c6e78;
const SCREEN_BRIGHT = 0.9;
const INSERT = { exposure: 1.08, grade: { ...GRADE.kerala, sat: 1.14, vig: 0.32 } };
const WARM = { ...GRADE.kerala, tint: [1.05, 1.0, 0.93], vig: 0.36 };
const SEA_LOOK = { exposure: 1.0, grade: { tint: [1.0, 1.0, 1.0], lift: [0.008, 0.01, 0.016], sat: 1.12, vig: 0.2, grain: 0.014 } };
const DAY_LOOK = { exposure: 1.02, grade: { tint: [1.02, 1.0, 0.97], lift: [0.008, 0.008, 0.01], sat: 1.1, vig: 0.22, grain: 0.014 } };
const pxOf = (ph) => ph.PX || [540, 1170];
const normalOf = (o) => o.localToWorld(V(0, 0, 1)).sub(o.getWorldPosition(V(0, 0, 0))).normalize();
function hideTorso(p) { p.j.head.visible = false; for (const o of [p.j.spine, p.j.chest, p.j.pelvis]) o.children.forEach(ch => { if (ch.isMesh) ch.visible = false; }); }
function screenCam(c, ph, { dist = 0.15, dx = 0, dy = 0, ax = 0, ay = 0, fov = 50, roll = 0 } = {}) {
  ph.updateMatrixWorld(true);
  const sc = ph.screenCenter(), n = normalOf(ph);
  const up = ph.localToWorld(V(0, 1, 0)).sub(ph.getWorldPosition(V(0, 0, 0))).normalize();
  const right = ph.localToWorld(V(1, 0, 0)).sub(ph.getWorldPosition(V(0, 0, 0))).normalize();
  c.fov = fov;
  c.position.copy(sc).addScaledVector(n, dist).addScaledVector(right, dx).addScaledVector(up, dy);
  c.up.copy(up).applyAxisAngle(n, roll);
  const tgt = sc.clone().addScaledVector(right, ax).addScaledVector(up, ay);
  c.lookAt(tgt);
  return tgt;
}
const popK = (t, t0, d = 0.32) => { if (t < t0) return 0; const k = clamp((t - t0) / d); const s = 1.9; const u = k - 1; return 1 + (s + 1) * u * u * u + s * u * u; };
const lite = (X, o) => (X.lite ? { ...o, dof: { focus: 3, aperture: 0, maxblur: 0 } } : o);

// faces: a mood is a set of face values (human.js setFace)
const MOODS = {
  puzzled: { smile: 0.25, brow: 0.85, tilt: 0.55, pout: 0.25, worry: 0.1 },
  surprised: { smile: 0.45, brow: 0.95, open: 0.14, tilt: 0.1 },
  happy: { smile: 0.9, brow: 0.45, tilt: 0.25 },
  proud: { smile: 0.85, brow: 0.6, squint: 0.12, nod: -0.14 },
  thinking: { smile: 0.12, brow: 0.35, pout: 0.25, look: [-0.4, 0.35], tilt: -0.2 },
  listening: { smile: 0.75, brow: 0.45, tilt: 0.35 },
  worried: { smile: -0.1, brow: 0.3, worry: 0.6, sad: 0.25 },
};
const mood = (m) => MOODS[m] || MOODS.happy;

// a card picture on a canvas (the tablet or the hand-held card): the app's picture, the word with letters marked, the
// Malayalam meaning. mark: the letters to colour (vowel red for vowels, consonant blue otherwise)
export function cardDraw(X, word, markLetters) {
  const W0 = X.word(word);
  const vowelish = /^[aeiou]+$/.test(markLetters || '') || /^[aeiou]_e$/.test(markLetters || '');
  const col = vowelish ? KC.vowel : KC.consonant;
  return (g, W, H) => {
    g.fillStyle = '#FFF7E8'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#FFFFFF'; g.beginPath(); g.roundRect(50, 60, W - 100, H - 120, 50); g.fill();
    g.strokeStyle = '#FF8A3D'; g.lineWidth = 14; g.stroke();
    if (W0 && W0.emoji) emoji(g, W0.emoji, W / 2, 400, 470);
    g.font = '700 210px Andika'; g.textBaseline = 'alphabetic';
    const parts = splitMark(word, markLetters).map(([s, m]) => [s, m ? col : KC.ink]);
    let w = parts.reduce((a, [s]) => a + g.measureText(s).width, 0);
    if (w > W - 140) { g.font = `700 ${Math.floor(210 * (W - 140) / w)}px Andika`; w = parts.reduce((a, [s]) => a + g.measureText(s).width, 0); }
    let x = W / 2 - w / 2;
    for (const [s, c] of parts) { g.fillStyle = c; g.fillText(s, x, 860); x += g.measureText(s).width; }
    if (W0 && W0.ml) { g.font = '800 92px Baloo'; g.fillStyle = '#5D5683'; g.textAlign = 'center'; g.fillText(W0.ml, W / 2, 1000); g.textAlign = 'left'; }
  };
}
// a prop from the library, or a picture-card standee "card:<word>[:<mark>]" painted like show_card's card
const propOf = (id, X) => makeProp(id, { cardDraw: (word, mark) => cardDraw(X, word, mark) });
// "ship", "i" -> [["sh", false], ["i", true], ["p", false]]
export function splitMark(word, mark) {
  if (!mark) return [[word, false]];
  const m = mark.replace('_', '');
  const i = word.indexOf(m);
  if (i < 0) return [[word, false]];
  return [[word.slice(0, i), false], [word.slice(i, i + m.length), true], [word.slice(i + m.length), false]].filter(([s]) => s);
}

// ===================================================================== sets with people: the Kerala home at dusk
// the home in a warm evening light (2026-11-30, Bazi: the faces "in dim light", "uncanny"): the kit's night with a
// brighter, warmer sky fill and a soft warm key from the lamp's side
const HOME_WARM = { ...KERALA_NIGHT, hemi: [0xffe2c4, 0x6a4a34, 0.95], envIntensity: 0.6, sun: 0.5, sunColor: 0xffd2a8, rim: 0.4, rimColor: 0xffd9b0 };
function home(makeStage, { amma = true, papa = false } = {}) {
  const scene = makeStage(HOME_WARM);
  const warmKey = new THREE.DirectionalLight(0xffd6ac, 0.9); warmKey.position.set(-0.6, 2.4, 2.2); warmKey.target.position.set(0.6, 0.8, -0.6); scene.add(warmKey, warmKey.target);
  const set = keralaRoom({ door: true, rain: false }); scene.add(set.group);
  set.glass.visible = false;
  const ammu = makePerson('ammu', { outfit: 'nightFrock' }); scene.add(ammu.root);
  ammu.root.position.set(set.anchors.seat.x, 0.5, set.anchors.seat.z);
  const ph = phone({ caseColor: AMMA_CASE }); scene.add(ph);
  const phoneGlow = new THREE.PointLight(0xdfe8ff, 0.0, 0.8, 2.0); scene.add(phoneGlow);
  const kick = new THREE.PointLight(0xffb070, 0.0, 2.5, 1.6); scene.add(kick);
  const lap = blanket({ w: 0.5, d: 0.6, h: 0.14, map: checks('#e9dcc0', 'rgba(170,60,60,0.35)', 'rgba(60,90,150,0.3)', [1.5, 1.5]), seed: 7 });
  scene.add(lap);
  let mom = null;
  if (amma || papa) { mom = makePerson(papa ? 'papa' : 'amma'); scene.add(mom.root); mom.root.position.set(1.86, 0, 0.66); mom.root.rotation.y = -Math.PI / 2; }
  const R = {
    scene, set, ammu, phone: ph, phoneGlow, kick, lap, amma: mom,
    pose(t, { smile = 0.3, look = [0, -0.4], sad = 0, worry = 0, pout = 0, open = 0, blink = null, brow = 0, lean = 0, tilt = 0, nod = 0, bounce = 0, turn = 0, squint = 0, slump = 0 } = {}) {
      const b = Math.abs(Math.sin(t * 9)) * 0.012 * bounce;
      ammu.setPose(withPose(KNEEL, { drop: KNEEL.drop + b - 0.03 * slump, spine: [0.08 + lean * 0.3 + 0.22 * slump, 0, 0], chest: [0.06 + breathe(t) + lean * 0.2 + 0.18 * slump, turn * 0.3, 0], neck: [0.12 + lean * 0.3 + nod + 0.1 * slump, turn * 0.5 + 0.03, tilt * 0.08], head: [0.1 + nod * 0.6 + 0.08 * slump, turn * 0.4 + 0.02, tilt * 0.12] }));
      ammu.setSkirt(1);
      ammu.setFace({ smile, look, sad, worry, pout, open, brow, squint, blink: blink ?? blinkAt(t % 3.7, [1.1, 3.0]) });
      lap.position.copy(ammu.root.position).add(V(0, 0.01, 0.13)); lap.visible = ammu.root.visible;
    },
    hold(where = 'up', { dx = 0, dy = 0, dz = 0, rx = null, oneHand = false } = {}) {
      scene.updateMatrixWorld(true);
      const P = { up: [V(0.05, 0.47, 0.25), 0.12], chest: [V(0.0, 0.37, 0.24), 0.55], low: [V(0.02, 0.32, 0.25), 0.75] };
      const [p, r] = P[where];
      ph.position.copy(ammu.root.localToWorld(p.clone().add(V(dx, dy, dz))));
      ph.rotation.set(rx ?? r, Math.PI, 0);
      scene.updateMatrixWorld(true);
      const Lp = ph.localToWorld(V(-0.043, -0.066, -0.012)), Rp = ph.localToWorld(V(0.043, -0.066, -0.012));
      const back = ph.localToWorld(V(0, 0, -1)).sub(ph.getWorldPosition(V(0, 0, 0)));
      if (!oneHand) reach(ammu, 'r', Rp, ammu.root.localToWorld(V(-0.45, 0.05, 0.0)), back);
      reach(ammu, 'l', Lp, ammu.root.localToWorld(V(0.45, 0.05, 0.0)), back);
      ammu.setHands(0.7, 0.7);
    },
    glow(k = 0.06, color = 0xdfe8ff) { phoneGlow.position.copy(ph.localToWorld(V(0, 0.01, 0.1))); phoneGlow.intensity = k * 0.35; phoneGlow.color.set(color); },
    dusk() { set.clock.set(7, 10, 0); },
  };
  return R;
}
// Amma (or Papa) at the doorway: one hand on the frame, the other at the waist
function poseDoor(R, t, { smile = 0.1, worry = 0.3, look = [0.05, -0.15], sad = 0.1, brow = 0.15, tilt = 0, headTurn = 0, pout = 0, open = 0, squint = 0 } = {}) {
  const m = R.amma;
  m.setPose(withPose(POSES.STAND, { spine: [0.02, 0, 0], chest: [breathe(t, 1.2), 0.08, 0], neck: [0.08, -0.12 + headTurn * 0.5, 0.04 + tilt * 0.08], head: [0.06, -0.1 + headTurn * 0.5, 0.06 + tilt * 0.1] }));
  m.setFace({ smile, worry, look, sad, brow, pout, open, squint, blink: blinkAt(t % 4.2, [1.6, 3.7]) });
  R.scene.updateMatrixWorld(true);
  reach(m, 'l', V(1.96, 1.22, 0.94), m.root.localToWorld(V(0.5, 0.9, -0.2)), V(-1, 0, 0));
  reach(m, 'r', m.root.localToWorld(V(-0.05, 0.98, 0.16)), m.root.localToWorld(V(-0.5, 0.9, -0.1)), V(0, 0, 1));
  m.setHands(0.35, 0.5);
  if (m.hangHair) m.hangHair();
}
const PSIT = POSES.SIT;
const AMMA_SEAT = V(0.72, 0.065, -0.66);
const AMMU_SPOT = V(0.36, 0.5, -0.7);
function together(makeStage, lite = false) {
  const R = home(makeStage);
  const tab = tablet({ caseColor: 0x6f8fc4 }); R.scene.add(tab);
  R.phone.visible = false;
  R.ammu.root.position.copy(AMMU_SPOT);
  const lampG = new THREE.Group(); lampG.position.set(0.14, 0.28, -1.52); R.scene.add(lampG);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, 0.22, 24), new THREE.MeshStandardMaterial({ color: 0xc9a46a, roughness: 0.35, metalness: 0.3 })); base.position.y = 0.68; lampG.add(base);
  const shade = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.15, 0.17, 32, 1, true), new THREE.MeshStandardMaterial({ color: 0xfff0d0, emissive: 0xffb860, emissiveIntensity: 1.4, side: THREE.DoubleSide, roughness: 0.9 }));
  shade.position.y = 0.86; lampG.add(shade);
  // the lamp's shadow is six extra scene passes a frame (a cube map): off under SwiftShader (lite)
  const bulb = new THREE.PointLight(0xffbf78, 1.6, 4.2, 1.5); bulb.position.y = 0.86; bulb.castShadow = !lite; bulb.shadow.mapSize.set(512, 512); bulb.shadow.bias = -0.002; bulb.shadow.radius = 6; lampG.add(bulb);
  const key = new THREE.PointLight(0xffd2a0, 0.9, 3.0, 1.4); R.scene.add(key);
  const fill = new THREE.PointLight(0xffe2c4, 0.35, 3.0, 1.6); R.scene.add(fill);
  return { ...R, tab, key, fill };
}
function poseTogether(R, t, Tg, { mode = 'down', sit = 1, point = 0, ammuSmile = 0.9, ammaSmile = 0.8, camYaw = 0, draw = null, tabUp = 0, tabFwd = 0, tabSide = 0, ammaOpen = 0, ammuOpen = 0 } = {}) {
  R.set.update(Tg); R.dusk();
  // 'end': both smile at us, heads up, the tablet in Amma's lap (the shot under the end card)
  const m = R.amma, show = mode === 'show', each = mode === 'each', facing = show || mode === 'end';
  m.root.rotation.y = -0.15;
  m.root.position.set(AMMA_SEAT.x, lerp(0.0, AMMA_SEAT.y, sit), lerp(AMMA_SEAT.z + 0.2, AMMA_SEAT.z, sit));
  const neck = facing ? [0.1, 0.12, 0.06] : each ? [0.2, -0.36, 0.1] : [0.24, -0.12, 0.06];
  const head = facing ? [0.04, 0.1, 0.08] : each ? [0.1, -0.3, 0.12] : [0.1, -0.08, 0.06];
  m.setPose(lerpPose(withPose(POSES.STAND, { spine: [0.3, 0, 0], neck: [0.25, 0, 0], lKn: [0.3, 0, 0], rKn: [0.3, 0, 0], lHip: [-0.3, 0, 0], rHip: [-0.3, 0, 0] }),
    withPose(PSIT, { spine: [0.08, 0, 0], chest: [0.04 + breathe(t), -0.04, 0], neck, head }), sit));
  m.setSkirt(sit);
  m.setFace({ smile: ammaSmile, open: ammaOpen, look: facing ? [0.05, 0.05] : each ? [-0.4, -0.25] : [-0.15, -0.9], brow: facing ? 0.45 : 0.3, squint: 0, blink: blinkAt(t % 3.9, [1.3, 3.2]) });
  R.scene.updateMatrixWorld(true);
  const tab = R.tab;
  if (show) {
    tab.position.copy(m.root.localToWorld(V(-0.1 + tabSide, 0.74 + tabUp, 0.38 + tabFwd)));
    tab.rotation.set(-0.12, camYaw, 0.0, 'YXZ');
    R.scene.updateMatrixWorld(true);
    const back = tab.localToWorld(V(0, 0, -1)).sub(tab.getWorldPosition(V(0, 0, 0)));
    reach(m, 'l', tab.localToWorld(V(0.125, -0.03, -0.03)), m.root.localToWorld(V(0.5, 0.6, 0.0)), back);
    reach(m, 'r', tab.localToWorld(V(-0.125, -0.04, -0.03)), m.root.localToWorld(V(-0.5, 0.5, 0.0)), back);
  } else {
    tab.position.copy(m.root.localToWorld(V(-0.1, 0.5, 0.3)));
    tab.rotation.set(-1.2, Math.PI + m.root.rotation.y + 0.2, 0, 'YXZ');
    R.scene.updateMatrixWorld(true);
    const back = tab.localToWorld(V(0, 0, -1)).sub(tab.getWorldPosition(V(0, 0, 0)));
    reach(m, 'l', tab.localToWorld(V(-0.088, -0.03, -0.012)), m.root.localToWorld(V(0.5, 0.5, 0.0)), back);
    reach(m, 'r', tab.localToWorld(V(0.088, -0.05, -0.012)), m.root.localToWorld(V(-0.5, 0.5, 0.0)), back);
  }
  m.setHands(0.6, 0.6); m.hangHair();
  R.ammu.root.rotation.y = 0.2;
  const an = facing ? [0.06, -0.3, -0.04] : each ? [0.0, 0.22, -0.08] : [0.2, 0.1, -0.06];
  const ah = facing ? [0.02, -0.2, -0.04] : each ? [-0.12, 0.18, -0.12] : [0.06, 0.08, -0.08];
  R.ammu.setPose(withPose(KNEEL, { drop: KNEEL.drop + 0.06, spine: [facing ? 0.1 : 0.22, 0, -0.08], chest: [0.08 + breathe(t), 0.04, -0.04], neck: an, head: ah }));
  R.ammu.setSkirt(1);
  // in 'show' Ammu looks at the card in Amma's hands (looking past the camera from a turned head read as a side-eye)
  R.ammu.setFace({ smile: ammuSmile, open: ammuOpen, look: show ? [0.4, 0.1] : facing ? [0.0, 0.05] : each ? [0.5, 0.3] : [0.25, -0.9], brow: 0.5, blink: blinkAt(t % 3.3, [0.8, 2.6]) });
  R.lap.visible = false;
  R.scene.updateMatrixWorld(true);
  // only Amma touches the tablet: Ammu's hands stay in her own lap (reaching for the card or Amma's arm put her arm
  // through Amma's bangle arm); she may point at the tablet only when it lies in Amma's lap ('down')
  const pk = show ? 0 : point;
  const tip = tab.localToWorld(V(0.02, 0.02, 0.03));
  const rest = R.ammu.root.localToWorld(V(-0.08, 0.26, 0.16));
  reach(R.ammu, 'r', rest.clone().lerp(tip, 0.92 * pk), R.ammu.root.localToWorld(V(-0.4, 0.2, -0.1)), V(0, 1, 0));
  // her left hand (Amma's side) rests nearer her middle: at x 0.07 it lay behind Amma's arm, only its fingers showing
  // past the sleeve, as if they grew out of it
  reach(R.ammu, 'l', R.ammu.root.localToWorld(V(-0.01, 0.25, 0.16)), R.ammu.root.localToWorld(V(0.4, 0.1, -0.1)), V(0, 1, 0));
  R.ammu.setHands(0.45, 0.3 + 0.4 * pk); R.ammu.hangHair();
  tab.drawUI((g, W, H) => (draw ? draw(g, W, H) : worldsMapUI(g, W, H, { t: Tg, scroll: 0, cur: 0, time: '7:20' }))); tab.setVideo(null); tab.setGlitch({ bright: SCREEN_BRIGHT });
  R.phoneGlow.position.copy(tab.localToWorld(V(0, 0.0, 0.18))); R.phoneGlow.intensity = show ? 0.0 : 0.06; R.phoneGlow.color.set(0xfff2d8);
  R.scene.updateMatrixWorld(true);
  const fa = m.headPoint([0, 0.1, 0.06]), fb = R.ammu.headPoint([0, 0.1, 0.06]);
  const mid = fa.clone().lerp(fb, 0.5);
  R.key.position.copy(mid).add(V(-0.5, 0.35, 0.8)); R.fill.position.copy(mid).add(V(0.7, 0.05, 0.6));
  R.kick.intensity = 0;
  return { fa, fb, mid };
}
// the tablet held up to us ('show'): in front of Amma's chest, under her face and beside Ammu's, clear of the captions
const SHOW_TAB = { tabUp: 0.26, tabFwd: 0.04, tabSide: 0.1 };
// sx: the camera and its target move sideways (m). 0 since 2026-12-01: the pair sits in the frame's middle (the
// 0.05 m shift put it in the safe area's middle, x 489, which Bazi saw as "more to left")
function frameTwo(c, fa, fb, { dist = 1.2, yTop = 0.3, up = 0.06, dx = 0, sx = 0 } = {}) {
  const top = fa.y > fb.y ? fa : fb, mid = fa.clone().lerp(fb, 0.5);
  const half = dist * Math.tan(THREE.MathUtils.degToRad(c.fov / 2));
  const cy = top.y - (0.5 - yTop) * 2 * half;
  place(c, [mid.x + dx + sx, cy + up, mid.z + dist], [mid.x + sx, cy, mid.z]);
  return mid;
}

// ===================================================================== outdoor sets: the sea, the garden, the porch
function outdoor(makeStage, which, { festive = false } = {}) {
  if (which === 'night') { const scene = makeStage(GARDEN_NIGHT); const S = nightSet(); scene.add(S.group); return { scene, set: S, sea: false, night: true, look: { exposure: 1.05, grade: { tint: [0.9, 0.95, 1.1], lift: [0.008, 0.012, 0.035], sat: 0.95, vig: 0.34, grain: 0.014 } } }; }
  if (which === 'sea') { const scene = makeStage(SEA_DAY); const S = seaSet(); scene.add(S.group); return { scene, set: S, sea: true, look: SEA_LOOK }; }
  if (which === 'porch') { const scene = makeStage(PORCH_NIGHT); const S = keralaPorch({ star: false }); scene.add(S.group);   // the eave's big lantern stood cut at the frame's edge: the festive one hangs by the door
    // Christmas: a star lantern and a string of coloured lights where the shots look (the eave's lantern is above
    // the frame in every close shot)
    let deco = null;
    if (festive) {
      deco = new THREE.Group();
      const lan = starLantern({ size: 0.13 }); lan.position.set(-0.42, 0.88, -0.3); deco.add(lan);
      const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.22, 4), new THREE.MeshStandardMaterial({ color: 0x222222 })); wire.position.set(-0.42, 1.08, -0.3); deco.add(wire);
      const cols = [0xff4f70, 0xffc23c, 0x22b573, 0x48b6ff, 0x7b4bff];
      for (let i = 0; i < 11; i++) { const x = -0.5 + i * 0.1, y = 1.15 - 0.06 * Math.sin(i / 10 * Math.PI); const b = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), new THREE.MeshStandardMaterial({ color: cols[i % 5], emissive: cols[i % 5], emissiveIntensity: 1.6 })); b.position.set(x, y + 0.35, -0.3); deco.add(b); }
      lan.position.y += 0.35; wire.position.y += 0.35;   // on the raised porch floor
      scene.add(deco); deco.userData.subject = 'Christmas lights';
    } return { scene, set: S, sea: false, porch: true, deco, look: { exposure: 1.3, grade: GRADE.kerala }, ground: 0.35 }; }
  const scene = makeStage(GARDEN_DAY); const S = gardenSet(); scene.add(S.group); return { scene, set: S, sea: false, look: DAY_LOOK };
}
// sit an object on the swell at (x, z): its height and a gentle tilt follow the waves
function floatAt(obj, x, z, t, { lift = 0, rock = 1 } = {}) {
  const y = waveAt(x, z, t);
  const dx = (waveAt(x + 0.3, z, t) - waveAt(x - 0.3, z, t)) / 0.6, dz = (waveAt(x, z + 0.3, t) - waveAt(x, z - 0.3, t)) / 0.6;
  obj.position.set(x, y + lift, z);
  obj.rotation.x = dz * 0.8 * rock; obj.rotation.z = -dx * 0.8 * rock;
}
// put a prop in a set at (x, z): on the water (in its ring unless it floats) or on the ground
function placeProp(P, O, x, z, Tg, { ring = null, scale = 1, rock = 1 } = {}) {
  const useRing = ring ?? (O.sea && !P.floats);
  if (O.sea) floatAt(P.root, x, z, Tg, { lift: useRing ? -P.ringY * scale + 0.02 : (P.kind === 'vehicle' ? 0.02 : -0.03), rock });
  else P.root.position.set(x, O.ground || 0, z);
  P.root.scale.setScalar(scale);
  return useRing;
}
// the visible middle height of a placed prop (for framing)
const visMid = (P, O, ring, scale = 1) => (O.sea ? (ring ? (P.h - P.ringY) * 0.5 : P.h * 0.4) : (O.ground || 0) + P.h * 0.5) * scale;
const visH = (P, O, ring, scale = 1) => (O.sea && ring ? P.h - P.ringY + 0.1 : P.h) * scale;
// a camera that frames height h at the frame's middle third: fill = share of the frame height
// and width w at fillW of the frame width (the frame is 9:16, so long things like boats set the distance)
function frameObj(c, center, h, { fill = 0.4, fillW = 0.74, side = 0.15, up = 0.25, fov = 30, yFrac = 0.42, w = 0 } = {}) {
  c.fov = fov;
  const dist = Math.max(h / fill, w / (fillW * 9 / 16)) / (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2)));
  const half = dist * Math.tan(THREE.MathUtils.degToRad(fov / 2));
  place(c, [center.x + side * dist, center.y + up * dist, center.z + dist], [center.x, center.y - (0.5 - yFrac) * 2 * half * 0.92, center.z]);
  return dist;
}

// ===================================================================== framing by measurement
// The region of the 1080x1920 frame where what a shot is about may stand: inside the safe area with a margin, above the
// caption band (y 1360) and below the hook when it shows. fitView puts a camera (looking along dir) so that the given
// world boxes, seen from it, fill the region as much as they can and sit in its middle: measured, so a long boat, a
// tall tree and two props side by side all stay whole and clear of the captions (Bazi 2026-11-30: the ship cut by the
// frame's left edge, the fish cut in compare_props).
export const REGION = { x0: 198, x1: 882, y0: 330, y1: 1330 };   // centred on x 540 (2026-12-01), was 96 to 882 (centre 489)
// a head in a close shot: about 40% of the frame's height, its middle at y 700, the shoulders below it above the captions
export const HEAD_REGION = { x0: 265, x1: 815, y0: 390, y1: 1040 };   // centred on x 540 (2026-12-01)
const _p = new THREE.Vector3();
// the world points that stand for what is to be framed: a Box3's 8 corners, or up to ~300 vertices of every visible
// mesh of an object (its real outline: the box of a long boat turned toward us is much bigger than the boat)
function pointsOf(items) {
  const pts = [];
  for (const it of items) {
    if (it && it.isBox3) { for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? it.max.x : it.min.x, i & 2 ? it.max.y : it.min.y, i & 4 ? it.max.z : it.min.z)); continue; }
    it.updateMatrixWorld(true);
    const walk = (x) => {
      if (!x.visible) return;
      if (x.isMesh && x.geometry && x.geometry.attributes.position) {
        const pos = x.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 300));
        for (let i = 0; i < pos.count; i += step) pts.push(new THREE.Vector3().fromBufferAttribute(pos, i).applyMatrix4(x.matrixWorld));
      }
      for (const ch of x.children) walk(ch);
    };
    walk(it);
  }
  return pts;
}
function projectPts(c, pts) {
  c.updateMatrixWorld(true); c.updateProjectionMatrix();
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const q of pts) {
    _p.copy(q).project(c);
    const x = (_p.x + 1) / 2 * 1080, y = (1 - _p.y) / 2 * 1920;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1];
}
// boxes: THREE.Box3 list (world); region: {x0, x1, y0, y1} px of 1080x1920; dir: from the target to the camera;
// fill: how much of the region the boxes may take (1 = edge to edge); anchor: 'center' or 'bottom' (stand on the
// region's lower edge, more sky above). Returns {pos, tgt, dist} (the camera is placed).
export function fitView(c, boxes, region = REGION, { dir = [0.15, 0.28, 1], fov = 30, fill = 0.92, anchor = 'center' } = {}) {
  c.fov = fov; c.aspect = 9 / 16; c.updateProjectionMatrix();
  const pts = pointsOf(boxes);
  const u = new THREE.Box3().setFromPoints(pts);
  const ctr = u.getCenter(new THREE.Vector3()), size = u.getSize(new THREE.Vector3());
  const d = V(...dir).normalize();
  let dist = Math.max(size.x, size.y, size.z, 0.3) * 2.2, tgt = ctr.clone();
  const rw = (region.x1 - region.x0) * fill, rh = (region.y1 - region.y0) * fill;
  const half = (dd) => dd * Math.tan(THREE.MathUtils.degToRad(fov / 2));   // world half-height at distance dd
  for (let it = 0; it < 7; it++) {
    c.position.copy(tgt).addScaledVector(d, dist); c.up.set(0, 1, 0); c.lookAt(tgt);
    const [x0, y0, x1, y1] = projectPts(c, pts);
    const k = Math.max((x1 - x0) / rw, (y1 - y0) / rh);
    dist *= k > 0 ? Math.max(0.5, Math.min(2, k)) : 1;
    c.position.copy(tgt).addScaledVector(d, dist); c.lookAt(tgt);
    const [a0, b0, a1, b1] = projectPts(c, pts);
    // pan so the boxes sit where they should (px to world at the target's depth)
    const wx = ((region.x0 + region.x1) / 2 - (a0 + a1) / 2), wy = anchor === 'bottom' ? (region.y1 - (region.y1 - region.y0) * (1 - fill) / 2 - b1) : ((region.y0 + region.y1) / 2 - (b0 + b1) / 2);
    const hh = half(dist), perPx = hh * 2 / 1920;
    // the camera's right is up x dir, its up is dir x right; content moves right on screen when the camera moves left
    const right = new THREE.Vector3().crossVectors(V(0, 1, 0), d).normalize();
    const up = new THREE.Vector3().crossVectors(d, right).normalize();
    tgt.addScaledVector(right, -wx * perPx).addScaledVector(up, wy * perPx);
  }
  c.position.copy(tgt).addScaledVector(d, dist); c.lookAt(tgt);
  return { pos: c.position.clone(), tgt, dist };
}
// the world box of what shows of an object: visible meshes only (a prop's swim ring is hidden on the ground)
export function boxOf(o) {
  o.updateMatrixWorld(true);
  const b = new THREE.Box3(), mb = new THREE.Box3();
  const walk = (x) => {
    if (!x.visible) return;
    if (x.isMesh && x.geometry) { if (!x.geometry.boundingBox) x.geometry.computeBoundingBox(); mb.copy(x.geometry.boundingBox).applyMatrix4(x.matrixWorld); b.union(mb); }
    for (const c of x.children) walk(c);
  };
  walk(o);
  return b.isEmpty() ? new THREE.Box3().setFromObject(o) : b;
}

// ===================================================================== the templates
export const TEMPLATES = {
  // a prop in a set, bobbing on the sea in a swim ring or standing on the ground; blinks, looks, can wave
  prop_in_world({ makeStage, p, X }) {
    const O = outdoor(makeStage, p.set || 'sea', { festive: p.festive });
    // sleep: eyes shut and a little zzz over the head (the bedtime stories)
    const zz = p.sleep ? badge('zzz', 0.2) : null; if (zz) { O.scene.add(zz); zz.userData.subject = 'zzz'; }
    const P = propOf(p.prop || 'sheep', X); O.scene.add(P.root); P.root.userData.subject = p.prop || 'sheep';
    const rip = O.sea ? ripples() : null; if (rip) O.scene.add(rip);
    const c = cam(30);
    // a swim ring may run a little past the frame's sides in hero and close shots (as the sheep-sea hook does)
    if (O.porch) { const fillL = new THREE.PointLight(0xffe2c0, 0.9, 5, 1.4); fillL.position.set(0.6, 1.4, 1.6); O.scene.add(fillL); }
    const sideK = p.side === -1 ? -1 : 1;
    // an optional second prop beside it (p.with: {prop, offset: [x, y, z], scale, string}), e.g. a kite on a string
    const W2 = p.with ? propOf(p.with.prop, X) : null;
    // the string and the raised paw only for a kite (or string: true): an apple beside the ant got a kite string, a
    // white line the review took for a glitch (test-20261128-0005)
    const tethered = !!(W2 && (p.with.string ?? p.with.prop === 'kite'));
    let fit = null;
    const off = W2 ? (p.with.offset || [0.42 * sideK, P.h * 0.3, -0.25]) : null;
    let str = null;
    if (W2) {
      O.scene.add(W2.root); W2.root.scale.setScalar(p.with.scale ?? 1); W2.root.userData.subject = p.with.prop;
      if (tethered) { str = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0xf5f0e6 })); O.scene.add(str); }
    }
    return {
      scene: O.scene, camera: c,
      update(t, Tg) {
        O.set.update(Tg);
        const ring = placeProp(P, O, 0, 0, Tg, { ring: p.ring });
        P.root.rotation.y = (p.turn ?? P.turn ?? 0.28) * sideK + Math.sin(Tg * 0.6) * 0.08;
        const wave = p.wave != null ? smooth(range(Tg, p.wave, p.wave + 0.35)) : tethered ? 0.55 : 0;
        P.set({ t: Tg, blink: p.sleep ? 1 : blinkAt(t, [1.2, 2.6, 4.4]), look: p.look || (W2 ? [0.3 * sideK, 0.5] : [-0.3 * sideK, -0.05]), ear: 1, wave: p.sleep ? 0 : wave, ring });
        if (p.sleep) { P.root.rotation.y = (p.turn ?? P.turn ?? 0.28) * sideK; }
        if (zz) { const top = visH(P, O, ring) + (O.ground || 0); const k2 = (Tg * 0.5) % 1; zz.position.set(P.w * 0.3, top + 0.08 + 0.12 * k2, 0.05); zz.material.opacity = Math.sin(k2 * Math.PI); zz.scale.setScalar(0.16 + 0.08 * k2); }
        if (p.tilt) P.root.children[0] && (P.head ? (P.head.rotation.z += 0.25 * smooth(range(t, 0.2, 0.8))) : 0);
        if (rip) { rip.visible = ring || P.floats; rip.position.set(0, waveAt(0, 0, Tg) + 0.012, 0); rip.update(Tg, Math.max(0.3, P.w * 0.6)); }
        let extraH = 0;
        if (W2) {
          W2.root.position.set(off[0] + Math.sin(Tg * 0.9) * 0.04, off[1] + Math.sin(Tg * 1.3) * 0.03, off[2]);
          W2.set({ t: Tg, blink: blinkAt(t % 3.1, [1.5]), look: [-0.2 * sideK, 0] });
          if (str) {   // the string from the raised paw to the kite's tail end
            O.scene.updateMatrixWorld(true);
            const paw = P.legs && P.legs[1] ? P.legs[1].localToWorld(V(0, -0.2, 0.05)) : P.root.localToWorld(V(0.1, P.h * 0.5, 0.1));
            const tail = W2.root.localToWorld(V(0, 0.2, 0));
            const mid = paw.clone().lerp(tail, 0.5).add(V(0, -0.08, 0));
            str.geometry.setFromPoints(new THREE.QuadraticBezierCurve3(paw, mid, tail).getPoints(16));
          }
          extraH = Math.max(0, off[1] + W2.h * (p.with.scale ?? 1) - P.h);
        }
        const k = easeInOut(range(t, 0, 3.2));
        // measured once: the prop (with its ring) and the one beside it fill the region above the captions; under the
        // hook (the first shot) the region starts below the hook's plate, so the headline never covers the prop
        if (!fit) {
          const hb = X.hookBottom ? X.hookBottom() : 0;
          const region = { ...REGION, y0: hb ? Math.max(REGION.y0, hb * 1.5 + 34) : REGION.y0 };
          const fill = { hero: 0.84, close: 0.9, wide: 0.5 }[p.camera || 'hero'] || 0.84;
          const bx = [P.root]; if (W2) bx.push(W2.root); if (O.deco) bx.push(O.deco);
          if (zz) { const top = visH(P, O, placeProp(P, O, 0, 0, Tg, { ring: p.ring })) + (O.ground || 0); bx.push(new THREE.Box3().setFromCenterAndSize(V(P.w * 0.3, top + 0.2, 0.05), V(0.26, 0.3, 0.1))); }
          fit = fitView(c, bx, region, { dir: [0.15 * sideK, 0.24, 1], fill });
        }
        c.position.copy(fit.tgt).addScaledVector(fit.pos.clone().sub(fit.tgt), lerp(1.02, 0.985, k)); c.lookAt(fit.tgt);
        const center = fit.tgt;
        return lite(X, { dof: { focus: c.position.distanceTo(center), aperture: 0.0012, maxblur: 0.006 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
      },
    };
  },

  // a close face (Amma or Papa at the door, Ammu on the cot) with a mood; the mouth moves when that person speaks
  face_react({ makeStage, p, X }) {
    const who = p.who || 'amma';
    const M = mood(p.mood);
    const set = p.set || 'home';
    const c = cam(32);
    if (set === 'home') {
      const R = home(makeStage, { papa: who === 'papa' });
      const phoneOn = who === 'ammu' && p.phone;
      R.phone.visible = !!phoneOn;
      const snd = p.sound ? X.sound(p.sound) : null;
      return {
        scene: R.scene, camera: c,
        update(t, Tg) {
          R.set.update(Tg); R.dusk();
          const w = smooth(range(t, 0.05, 0.55));
          const talk = X.lip(who, Tg, 1.4);
          if (who === 'ammu') {
            R.pose(t, { smile: lerp(0.5, M.smile, w), brow: M.brow ?? 0.4, look: phoneOn ? [0, -0.38] : (M.look || [0.05, 0.2]), lean: phoneOn ? 0.2 : 0.02, tilt: (M.tilt || 0) * w, nod: M.nod || 0, open: (M.open || 0) * w + 0.22 * talk, squint: M.squint || 0, pout: (M.pout || 0) * w, blink: blinkAt(t, [0.1, 2.4]) });
            if (phoneOn) {
              R.hold(phoneOn === 'chest' ? 'chest' : 'up', phoneOn === 'chest' ? { dy: -0.05, dz: 0.02, rx: 0.9 } : { dy: -0.1, dz: 0.02, rx: 0.42 });
              R.phone.drawUI((g, W, H) => lessonUI(g, W, H, { step: 'intro', lt: 4, t: Tg, talk: true, time: '7:11', sound: snd }));
              R.phone.setVideo(null); R.phone.setGlitch({ bright: SCREEN_BRIGHT }); R.glow(0.07, 0xfff2d8);
            } else R.ammu.setHands(0.3, 0.3);
            R.ammu.hangHair();
            poseDoor(R, t, { worry: 0.1, smile: 0.4, look: [0.3, -0.3] });
            const face = R.ammu.headPoint([0, 0.1, 0.06]);
            R.kick.position.copy(face).add(V(0.35, 0.1, 0.5)); R.kick.intensity = 0.17;
            const k = easeInOut(range(t, 0, 2.8));
            // her head (with the plaits and the turn toward the door) sits in the middle of the safe area
            frameFace(c, face, phoneOn ? [lerp(-0.32, -0.24, k), 0.06, 1] : [lerp(0.4, 0.34, k), 0.03, 1], lerp(1.05, 0.95, k), { yFrac: 0.42, xOff: phoneOn ? 0 : -0.14 });
            return lite(X, { dof: { focus: focusOn(c, face), aperture: 0.006, maxblur: 0.014 }, bloom: 0.6, bloomThreshold: 0.7, exposure: 1.33, grade: GRADE.kerala });
          }
          // Amma or Papa in the doorway, Ammu on the cot looking at them
          R.pose(t, { smile: 0.85, look: [0.4, 0.05], lean: 0.05, open: 0.15, brow: 0.6, turn: 0.5 });
          R.ammu.setHands(0.3, 0.3); R.ammu.hangHair();
          poseDoor(R, t, { smile: lerp(0.05, M.smile, w), worry: (M.worry || 0) * w, sad: M.sad || 0, brow: lerp(0.3, M.brow ?? 0.5, w), look: M.look || [0.3, -0.3], tilt: (M.tilt || 0) * w, headTurn: 0.12 * w, pout: (M.pout || 0) * w, open: (M.open || 0) * w + 0.25 * talk, squint: M.squint || 0 });
          R.scene.updateMatrixWorld(true);
          const face = R.amma.headPoint([0, 0.1, 0.06]);
          R.kick.position.copy(face).add(V(-0.6, 0.15, -0.25)); R.kick.intensity = 0.45;
          const k = easeInOut(range(t, 0, 1.6));
          // her whole head in the middle of the safe area (xOff -0.22 put it at the frame's left edge: review 2026-11-27)
          frameFace(c, face, [-1, 0.04, -0.28], lerp(1.45, 1.36, k), { yFrac: 0.42, xOff: -0.02 });
          return lite(X, { dof: { focus: focusOn(c, face), aperture: 0.006, maxblur: 0.014 }, bloom: 0.6, bloomThreshold: 0.7, exposure: 1.3, grade: GRADE.kerala });
        },
      };
    }
    // outdoors (garden or porch): the person stands facing us
    const O = outdoor(makeStage, set);
    const person = makePerson(who === 'ammu' ? 'ammu' : who === 'papa' ? 'papa' : 'amma', who === 'ammu' ? { outfit: 'nightFrock' } : {});
    O.scene.add(person.root); person.root.position.set(0, O.ground || 0, 0); person.root.rotation.y = -0.25;
    // a warm key from the front and a soft fill: a bright, friendly face (in the sun alone it read flat and dim)
    const key = new THREE.PointLight(0xffe6c8, set === 'porch' ? 1.1 : 0.75, 3, 1.4); O.scene.add(key);
    let fit = null;
    const fillF = new THREE.PointLight(0xfff4e8, set === 'porch' ? 0.5 : 0.35, 3, 1.6); O.scene.add(fillF);
    return {
      scene: O.scene, camera: c,
      update(t, Tg) {
        O.set.update(Tg);
        const w = smooth(range(t, 0.05, 0.55));
        const talk = X.lip(who, Tg, 1.4);
        person.setPose(withPose(POSES.STAND, { chest: [breathe(t, 1.2), 0.05, 0], neck: [0.04, 0.05, (M.tilt || 0) * w * 0.1], head: [0.02 + (M.nod || 0), 0.06, (M.tilt || 0) * w * 0.12] }));
        person.setFace({ smile: lerp(0.3, M.smile, w), brow: M.brow ?? 0.4, worry: M.worry || 0, sad: M.sad || 0, pout: (M.pout || 0) * w, squint: M.squint || 0, open: (M.open || 0) * w + 0.25 * talk, look: M.look || [0.1, 0.05], blink: blinkAt(t % 3.8, [1.4, 3.1]) });
        if (person.setSkirt) person.setSkirt(0);
        if (person.hangHair) person.hangHair();
        O.scene.updateMatrixWorld(true);
        const face = person.headPoint([0, 0.1, 0.06]);
        key.position.copy(face).add(V(0.45, 0.35, 0.8)); fillF.position.copy(face).add(V(-0.6, 0.05, 0.7));
        const k = easeInOut(range(t, 0, 2.4));
        // head and shoulders, measured: the head (hair and ears too) fills a fixed box in the middle of the safe area,
        // the same size for Ammu, Amma and Papa (a waist-up shot showed the stiff arms)
        if (!fit) {
          fit = fitView(c, person.face.parts.headBox, HEAD_REGION, { dir: [0.3, 0.05, 1], fov: 32, fill: 1 });
        }
        c.position.copy(fit.tgt).addScaledVector(fit.pos.clone().sub(fit.tgt), lerp(1.04, 1.0, k)); c.lookAt(fit.tgt);
        return lite(X, { dof: { focus: focusOn(c, face), aperture: 0.005, maxblur: 0.012 }, bloom: 0.3, bloomThreshold: 0.85, ...O.look });
      },
    };
  },

  // Amma holds up a picture card (the app's picture, the word with its letters marked, the Malayalam meaning) beside
  // Ammu, who points at it; both smile at us
  show_card({ makeStage, p, X }) {
    const R = together(makeStage, X.lite);
    R.tab.userData.subject = `${p.word} card`;
    const c = cam(32);
    const draw = cardDraw(X, p.word, p.mark);
    return {
      scene: R.scene, camera: c,
      update(t, Tg) {
        const pt = smooth(range(t, 0.15, 0.6));
        const { fa, fb } = poseTogether(R, t + 3, Tg, { mode: 'show', point: pt, ammuSmile: 0.95, ammaSmile: 0.8, camYaw: -0.12, draw, ...SHOW_TAB, ammaOpen: 0.25 * X.lip('amma', Tg), ammuOpen: 0.22 * X.lip('ammu', Tg) });
        R.tab.setGlitch({ bright: 0.82 });
        const k = easeInOut(range(t, 0, 2.6));
        c.fov = 32;
        // both heads inside the safe area: a little wider than before and moved left (Amma's head ran past x 918 and
        // above y 290, under the app's buttons and the hook)
        const mid = frameTwo(c, fa, fb, { dist: lerp(1.96, 1.86, k), yTop: 0.3, up: 0.1, dx: 0.05 });
        return lite(X, { dof: { focus: focusOn(c, R.tab.getWorldPosition(V(0, 0, 0)).lerp(mid, 0.3)), aperture: 0.0012, maxblur: 0.005 }, bloom: 0, exposure: 1.35, grade: WARM });   // the card sharp, no glow
      },
    };
  },

  // two props side by side under word cards; the marked letters pulse or stretch on their cues; the left prop can turn
  // into the right one (and back) on cue words, its card changing with it
  compare_props({ makeStage, p, X }) {
    const O = outdoor(makeStage, p.set || 'sea', { festive: p.festive });
    const L = propOf(p.left.prop, X), Rr = propOf(p.right.prop, X), L2 = propOf(p.right.prop, X);
    O.scene.add(L.root, Rr.root, L2.root);
    L.root.userData.subject = p.left.prop; Rr.root.userData.subject = p.right.prop; L2.root.userData.subject = p.right.prop;
    const rip = O.sea ? ripples() : null; if (rip) O.scene.add(rip);
    const cardL = wordCard(0.5), cardR = wordCard(0.5); O.scene.add(cardL, cardR);
    cardL.userData.subject = `${p.left.word} card`; cardR.userData.subject = `${p.right.word} card`;
    const pf = poof(); O.scene.add(pf);
    const ink = '#2B2350';
    const colOf = (m) => (/^[aeiou_]+$/.test(m || '') ? '#FF3D5F' : '#2F6BFF');
    const parts = (word, mark, { stretch = 1, pulse = 0 } = {}) => splitMark(word, mark).map(([s, m]) => (m ? { text: s, color: colOf(mark), mark: true, stretch: stretch * (1 + 0.25 * pulse), gap: 30 } : { text: s, color: ink }));
    // sizes: each prop scaled so its visible height is about 0.5 m (the sample's sheep), vehicles a little bigger
    // (and no wider than that: a wide, low thing like the watermelon slice ran out of the frame at its height's size)
    const fit_ = (P) => (P.kind === 'vehicle' ? 0.7 / P.w : P.kind === 'tree' ? 0.75 / P.h : 0.62 / Math.max(0.45, P.h, P.w));
    const sL = fit_(L), sR = fit_(Rr);
    // a diagonal: the left one further back, the right one in front, so the pair uses the tall frame's height (side by side
    // they were small, with the lower half of the frame empty)
    const LX = -0.27, RX = 0.27, LZ = O.porch ? -0.2 : -0.62, RZ = O.porch ? 0.6 : 0.3;   // the porch's front wall is at z -0.6
    const c = cam(30);
    const t0 = X.start;
    const cardLAt = p.left_card_at ?? t0 + 0.3, cardRAt = p.right_card_at ?? t0 + 1.2;
    let fit = null; const fit2 = fit_(L2);
    return {
      scene: O.scene, camera: c,
      update(t, Tg) {
        O.set.update(Tg);
        const swap = p.morph_at, back = p.morph_back ?? 1e9;
        const morphed = swap != null && Tg >= swap + 0.12 && Tg < back + 0.1;
        const out1 = swap != null ? range(Tg, swap, swap + 0.18) : 0, in1 = swap != null ? popK(Tg, swap + 0.12) : 0;
        const out2 = range(Tg, back, back + 0.15), in2 = popK(Tg, back + 0.1);
        const lScale = swap == null || Tg < swap ? 1 : Tg < back + 0.1 ? 1 - out1 : in2;
        L.root.visible = lScale > 0.01;
        const ringL = placeProp(L, O, LX, LZ, Tg, { scale: sL * Math.max(0.001, lScale), rock: 0.6 });
        L.root.rotation.y = L.kind === 'vehicle' ? 0.95 : 0.25;
        L.set({ t: Tg + 0.7, blink: p.sleep ? 1 : blinkAt(Tg % 3.3, [1.0]), look: [0.15, 0], ear: 1, ring: ringL });
        L2.root.visible = morphed;
        const ringL2 = placeProp(L2, O, LX, LZ, Tg, { scale: fit2 * Math.max(0.001, Tg < back ? in1 : 1 - out2), rock: 0.6 });
        L2.root.rotation.y = 0.2;
        L2.set({ t: Tg + 1.3, blink: blinkAt(Tg % 3, [1.1]), look: [0.1, 0], ear: 1, ring: ringL2 });
        const ringR = placeProp(Rr, O, RX, RZ, Tg, { scale: sR, rock: 0.6 });
        Rr.root.rotation.y = Rr.kind === 'vehicle' ? -0.95 : -0.3;
        Rr.set({ t: Tg, blink: p.sleep ? 1 : blinkAt(t, [1.6, 4.2, 7.1]), look: [-0.2, 0.05], ear: 1, ring: ringR });
        if (rip) { rip.position.set(RX, waveAt(RX, RZ, Tg) + 0.012, RZ); rip.update(Tg, 0.38); rip.visible = ringR || Rr.floats; }
        const pk = swap == null ? -1 : Tg < back ? range(Tg, swap, swap + 0.55) : range(Tg, back, back + 0.55);
        const gy = O.ground || 0;   // the porch floor is raised
        pf.position.set(LX, O.sea ? waveAt(LX, LZ, Tg) : gy, LZ); pf.scale.setScalar(0.8); pf.update(pk);
        // the cards: they pop in on their cues; the left mark pulses on pulse_at, the right one stretches
        const pulse = p.pulse_at != null ? Math.sin(clamp((Tg - p.pulse_at) / 0.5) * Math.PI) : 0;
        const st = p.stretch_from != null ? 1 + 0.75 * smooth(range(Tg, p.stretch_from, p.stretch_to ?? p.stretch_from + 1)) - 0.3 * smooth(range(Tg, (p.stretch_to ?? p.stretch_from + 1) + 0.3, (p.stretch_to ?? p.stretch_from + 1) + 0.9)) : 1;
        cardL.draw(morphed ? parts(p.right.word, p.right.mark) : parts(p.left.word, p.left.mark, { pulse }));
        cardR.draw(parts(p.right.word, p.right.mark, { stretch: st }));
        const s1 = popK(Tg, cardLAt), s2 = popK(Tg, cardRAt);
        const bump = swap == null ? 1 : 1 + 0.12 * Math.sin(range(Tg, swap + 0.1, swap + 0.4) * Math.PI) + 0.12 * Math.sin(range(Tg, back + 0.1, back + 0.4) * Math.PI);
        cardL.scale.setScalar(Math.max(0.001, s1 * bump)); cardR.scale.setScalar(Math.max(0.001, s2));
        const topL = Math.max(visH(L, O, ringL, sL), 0.3) + (O.sea ? 0.2 : 0.18), topR = Math.max(visH(Rr, O, ringR, sR), 0.3) + (O.sea ? 0.2 : 0.18);
        const topL2 = p.morph_at != null ? Math.max(visH(L2, O, ringL2, fit2), 0.3) + (O.sea ? 0.2 : 0.18) : 0;
        const cy = Math.max(topL, topR, topL2, 0.6);
        const topLv = Math.max(topL, topL2), topRv = topR;   // each card just over its own prop
        cardL.position.set(LX, topLv + gy, LZ); cardR.position.set(RX, topRv + gy, RZ);
        const k = easeInOut(range(t, 0, 9));
        // the camera is measured once: both props (and the one the left turns into) and both cards inside the region
        // above the captions, centred on the safe area; then a slow push-in of 4%
        if (!fit) {
          const cardBox = (x, z, y) => new THREE.Box3(V(x - 0.25, y + gy - 0.11, z - 0.05), V(x + 0.25, y + gy + 0.11, z + 0.05));
          const l2 = L2.root.visible; L2.root.visible = true;
          const sc2 = L2.root.scale.x; L2.root.scale.setScalar(fit2);
          fit = fitView(c, [L.root, Rr.root, ...(p.morph_at != null ? [L2.root] : []), cardBox(LX, LZ, topLv), cardBox(RX, RZ, topRv), ...(O.deco ? [O.deco] : [])], REGION, { dir: [0, O.sea ? 1.5 : 1.25, 4.9], fill: 0.94 });
          L2.root.visible = l2; L2.root.scale.setScalar(sc2);
        }
        c.position.copy(fit.tgt).addScaledVector(fit.pos.clone().sub(fit.tgt), lerp(1.03, 0.99, k)); c.lookAt(fit.tgt);
        cardL.lookAt(c.position); cardR.lookAt(c.position);
        return lite(X, { dof: { focus: c.position.distanceTo(V(0, 0.4, 0)), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
      },
    };
  },

  // the Kutty Phonics lesson for a sound, as a flat app screen (kutty.js appLesson): the letter card, "In Malayalam"
  // with the sound bridge, the story's own word on a word card (params.word: a word the voice says; default the
  // lesson's first keyword), both teachers. One fixed layout above the caption band; no 3D (the old close-up of
  // Ammu's phone was a stretched screen with empty space, the pill still fading in and the caption on the word card:
  // Bazi 2026-11-30). view 'phone' is kept for old specs and draws the same screen.
  app_lesson({ makeStage, p, X }) {
    const scene = makeStage({ ground: null, sun: 0 });
    const c = cam(30); place(c, [0, 1, 3], [0, 1, 0]);
    const snd = X.sound(p.sound || 's');
    const wd = (p.word && X.word(p.word)) || (snd.kwWord && X.word(snd.kwWord)) || null;
    const parts = wd ? X.markWord(wd, p.sound || 's') : null;
    return {
      scene, camera: c,
      update(t, Tg) {
        return { flat: true, app: (g, W, H) => appLesson(g, W, H, { sound: snd, word: wd, parts, lt: t + 0.1, t: Tg, en: X.lang === 'en' }) };
      },
    };
  },

  // Amma and Ammu together on the cot with the tablet: 'down' (both look at it), 'show' (held up to us, Ammu points),
  // 'each' (they look at each other); the tablet shows the map, the lesson for a sound, or a word card
  two_shot({ makeStage, p, X }) {
    const R = together(makeStage, X.lite);
    const c = cam(32);
    const mode = p.end ? 'end' : (p.mode || 'each');   // end: both smile at us (under the end card)
    if (mode === 'show') R.tab.userData.subject = p.screen === 'card' ? `${p.word} card` : 'the tablet';
    const snd = p.sound ? X.sound(p.sound) : null;
    const draw = p.screen === 'card' ? cardDraw(X, p.word, p.mark) : p.screen === 'lesson' ? (g, W, H, Tg) => lessonUI(g, W, H, { step: 'intro', lt: 4, t: Tg, talk: true, time: '7:20', sound: snd }) : null;
    return {
      scene: R.scene, camera: c,
      update(t, Tg) {
        const pt = mode === 'show' ? smooth(range(t, 0.2, 0.7)) : 0;
        const sit = mode === 'down' && p.sit_in ? easeInOut(range(t, -0.25, 0.45)) : 1;
        const { fa, fb } = poseTogether(R, t + 6, Tg, { mode, sit, point: pt, ammuSmile: 0.95, ammaSmile: 0.85, camYaw: -0.12, draw: draw ? (g, W, H) => draw(g, W, H, Tg) : null, ...(mode === 'show' ? SHOW_TAB : {}), ammaOpen: 0.25 * X.lip('amma', Tg), ammuOpen: 0.22 * X.lip('ammu', Tg) });
        const k = easeInOut(range(t, 0, 4.0));
        c.fov = 32;
        if (mode === 'show') {   // the screen faces us: dimmer, and a softer bloom, so the card does not glow white
          R.tab.setGlitch({ bright: 0.82 });
          const mid = frameTwo(c, fa, fb, { dist: lerp(1.93, 1.86, k), yTop: 0.3, up: 0.1, dx: 0.05 });
          return lite(X, { dof: { focus: focusOn(c, R.tab.getWorldPosition(V(0, 0, 0)).lerp(mid, 0.3)), aperture: 0.0012, maxblur: 0.005 }, bloom: 0, exposure: 1.35, grade: WARM });   // the card sharp, no glow
        }
        // the end: both whole faces centred above the end card (it covers y 760 to 960 of 1280)
        // both heads inside the safe area (x 60 to 918, y 290 to 1600): wider than the kit's framing and moved left
        const mid = mode === 'end' ? frameTwo(c, fa, fb, { dist: lerp(2.2, 2.12, k), yTop: 0.295, up: 0.08, dx: 0.06 })
          : frameTwo(c, fa, fb, { dist: lerp(1.84, 1.77, k), yTop: 0.325, up: 0.08, dx: -0.03 });
        return lite(X, { dof: { focus: focusOn(c, mid), aperture: 0.003, maxblur: 0.01 }, bloom: 0.55, bloomThreshold: 0.75, exposure: 1.4, grade: WARM });
      },
    };
  },

  // the payoff: a vehicle moves through a set with a rider on it, waving at us (ship or boat on the sea, bus in the garden)
  payoff({ makeStage, p, X }) {
    const set = p.set || (['bus', 'van', 'train'].includes(p.vehicle) ? 'garden' : 'sea');   // the ship and the boat sail, the rest drive
    const O = outdoor(makeStage, set);
    const Vh = propOf(p.vehicle || 'ship', X); O.scene.add(Vh.root); Vh.root.userData.subject = p.vehicle || 'ship';
    const rider = p.rider ? propOf(p.rider, X) : null;
    const vScale = Vh.kind === 'vehicle' ? 1.25 / Vh.w : 0.6;
    if (rider) { Vh.root.add(rider.root); rider.root.position.copy(Vh.seat); rider.root.scale.setScalar(Math.min(0.8, 0.62 / rider.h) / vScale * 0.78 * (Vh.id === 'ship' ? 1.45 : 1)); rider.root.rotation.y = -0.35; rider.root.userData.subject = p.rider; }   // big enough to see who rides (a tiny fish on the ship's deck did not read: review 2026-11-30)
    const c = cam(30);
    const dir = p.direction === -1 ? -1 : 1;
    let fit = null;
    return {
      scene: O.scene, camera: c,
      update(t, Tg) {
        O.set.update(Tg);
        const dur = Math.max(2, X.end - X.start);
        const x = lerp(-0.12 * dir, 0.12 * dir, range(t, 0, dur)) * (set === 'sea' ? 1 : 6);
        const gy = O.ground || 0;
        if (O.sea) floatAt(Vh.root, x, -0.2, Tg, { lift: 0.02, rock: 0.5 }); else Vh.root.position.set(x - 0.4 * dir, gy, -0.2);
        Vh.root.scale.setScalar(vScale);
        Vh.root.rotation.y = (O.sea ? 0.62 : 0.45) * dir + (dir < 0 ? Math.PI : 0);
        Vh.set({ t: Tg, moving: 1 });
        if (rider) rider.set({ t: Tg, ring: false, wave: p.wave === false ? 0 : smooth(range(t, 0.25, 0.6)), blink: blinkAt(t, [1.8, 3.9]), look: [0.1, 0.05], ear: 1 });
        const k = easeInOut(range(t, 0, 5));
        // measured once: the vehicle (and its rider) at the start and at the end of its run, whole and inside the
        // region above the captions (the ship ran off the frame's left edge: Bazi 2026-11-30); on the ground the camera
        // follows it, so only its own size counts there
        if (!fit) {
          const at = (xx) => { if (O.sea) floatAt(Vh.root, xx, -0.2, Tg, { lift: 0.02, rock: 0 }); else Vh.root.position.set(xx - 0.4 * dir, gy, -0.2); return new THREE.Box3().setFromPoints(pointsOf([Vh.root])).expandByVector(V(0, 0.05, 0)); };
          const xs = O.sea ? [lerp(-0.12 * dir, 0.12 * dir, 0), lerp(-0.12 * dir, 0.12 * dir, 1)] : [x];
          const bx = xs.map(at);
          fit = fitView(c, bx, REGION, { dir: [0.05, O.sea ? 1.25 : 0.88, 4.3], fill: 0.88 });
          if (O.sea) floatAt(Vh.root, x, -0.2, Tg, { lift: 0.02, rock: 0.5 }); else Vh.root.position.set(x - 0.4 * dir, gy, -0.2);
          fit.x0 = x - 0.4 * dir;
        }
        const follow = O.sea ? 0 : (x - 0.4 * dir) - fit.x0;
        const tg = fit.tgt.clone().add(V(follow, 0, 0));
        c.position.copy(tg).addScaledVector(fit.pos.clone().sub(fit.tgt), lerp(1.03, 0.99, k)); c.lookAt(tg);
        return lite(X, { dof: { focus: c.position.distanceTo(V(x, 0.4, -0.2)), aperture: 0.0008, maxblur: 0.004 }, bloom: 0.2, bloomThreshold: 0.92, ...O.look });
      },
    };
  },

  // the shot under the end card: the two of them smiling at each other, a little wider (home), or a calm prop in a set
  end_card({ makeStage, p, X }) {
    if (!p.set || p.set === 'home') return TEMPLATES.two_shot({ makeStage, p: { end: true }, X });
    return TEMPLATES.prop_in_world({ makeStage, p: { set: p.set, prop: p.prop || 'sheep', camera: 'wide', ring: p.ring, sleep: p.sleep, festive: p.festive }, X });
  },
};
export const TEMPLATE_IDS = Object.keys(TEMPLATES);
// for the story formats' templates (formats.js)
export { outdoor, placeProp, floatAt, visH, visMid, lite, popK, propOf, pointsOf, projectPts, mood, MOODS };
export { PROP_WORD };
