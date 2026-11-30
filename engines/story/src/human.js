// The cast of "A Story for Papa": makePerson('ammu' | 'amma' | 'papa' | 'roommate', overrides).
// Built on the "Last Recipe" person (same skeleton, pose API and IK), with Kerala looks, a child build, plaits,
// churidar, work shirt, tears and a fuller face rig.
//
//   const p = makePerson('ammu', { outfit: 'nightFrock' });   scene.add(p.root)
//   p.setPose({ joint: [x, y, z], drop })   joints: pelvis spine chest neck head lSh lEl lWr rSh rEl rWr lHip lKn lAn rHip rKn rAn
//   p.setFace({ smile, open, blink, brow, sad, worry, squint, pout, look: [x, y], tears, tear })
//      smile -1..1 (frown..smile), open 0..1 (jaw), blink 0..1, brow -1..1 (down..raised), sad 0..1 (inner brows up,
//      lids heavy), worry 0..1 (brows knit and up), squint 0..1, pout 0..1, tears 0..1 (glossy eyes + wet lower lids),
//      tear 0..1 (one tear running down the right cheek; tearL for the left)
//   p.setHands(curlL, curlR)   0 open .. 1 fist
//   p.setSkirt(sit)            0 standing .. 1 sitting (frock and pinafore skirts spread over the lap)
//   reach(p, 'l' | 'r', targetWorld, poleWorld, hintWorld)   arm IK to a world point (fist centre)
//   p.headPoint([x, y, z])    world point in head space (eyes are about [0, 0.105, 0.09])
// Left/right are the character's own: 'l' is on the character's +x side.
import * as THREE from 'three';
import { fabricBump, skinBump, printFabric, checks } from './textures.js';
import { ikArm } from './anim.js';

// ---------------------------------------------------------------- torso profile (radius by height in spine space)
const KEYS = [
  [-0.16, 0.150], [-0.08, 0.165], [0.0, 0.160], [0.10, 0.148], [0.20, 0.160],
  [0.30, 0.178], [0.40, 0.188], [0.46, 0.180], [0.51, 0.150], [0.55, 0.100], [0.58, 0.055],
];
export function torsoR(y) {
  if (y <= KEYS[0][0]) return KEYS[0][1];
  for (let i = 0; i < KEYS.length - 1; i++) {
    const [y0, r0] = KEYS[i], [y1, r1] = KEYS[i + 1];
    if (y <= y1) { const t = (y - y0) / (y1 - y0); const s = t * t * (3 - 2 * t); return r0 + (r1 - r0) * s; }
  }
  return KEYS[KEYS.length - 1][1];
}
export const TORSO_SX = 1.13, TORSO_SZ = 0.66;
export function torsoShell(y0, y1, offset, { segs = 64, rows = 30, wide = 1 } = {}) {
  const pts = [];
  for (let i = 0; i <= rows; i++) {
    const y = y0 + (y1 - y0) * (i / rows);
    const off = typeof offset === 'function' ? offset(y) : offset;
    pts.push(new THREE.Vector2(torsoR(y) * wide + off, y));
  }
  const g = new THREE.LatheGeometry(pts, segs, Math.PI, Math.PI * 2);
  g.scale(TORSO_SX, 1, TORSO_SZ);
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- small builders
function sph(r, mat, pos = [0, 0, 0], scl = [1, 1, 1], seg = 32) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.75)), mat);
  m.position.set(...pos); m.scale.set(...scl);
  m.castShadow = true; m.receiveShadow = true;
  return m;
}
function cap(r, len, mat, seg = 20) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 8, seg), mat);
  m.position.y = -len / 2;
  m.castShadow = m.receiveShadow = true;
  return m;
}
const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
function shadowAll(o) { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); }
function cloth(color, { map = null, rough = 0.9, bump = 1.3 } = {}) {
  return new THREE.MeshStandardMaterial({ color: map ? 0xffffff : color, map, roughness: rough, bumpMap: fabricBump(), bumpScale: bump });
}
// a flat ribbon of cloth along a curve (dupatta, straps). width w, thickness th
function ribbon(points, w, mat, { th = 0.004, up = new THREE.Vector3(0, 0, 1), segs = 40 } = {}) {
  const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
  const pos = [], idx = [], uv = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, p = curve.getPoint(t), tg = curve.getTangent(t);
    const side = new THREE.Vector3().crossVectors(tg, up).normalize();
    if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
    const nrm = new THREE.Vector3().crossVectors(side, tg).normalize();
    for (const [sx, nz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const v = p.clone().addScaledVector(side, sx * w / 2).addScaledVector(nrm, nz * th / 2);
      pos.push(v.x, v.y, v.z); uv.push(sx > 0 ? 1 : 0, t);
    }
    if (i < segs) {
      const a = i * 4, b = a + 4;
      idx.push(a, b, a + 1, a + 1, b, b + 1, a + 2, a + 3, b + 2, a + 3, b + 3, b + 2, a, a + 2, b, a + 2, b + 2, b, a + 1, b + 1, a + 3, a + 3, b + 1, b + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  const m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true;
  return m;
}

// ---------------------------------------------------------------- the cast
// skin tones are fixed per character: keep them (checked side by side under warm and cool light)
export const PEOPLE = {
  ammu: {
    skin: 0xc08860, hair: 0x15100d, iris: 0x2e1c12, lip: 0xb0605a, blush: 0.34,
    child: true, scale: 0.6, headScale: 1.6, legLen: 0.82, armLen: 0.9, eyeScale: 1.2, noseScale: 0.6, mouthScale: 0.9,
    hairStyle: 'plaits', ribbon: 0xd8344a, earrings: 'stud', anklets: true, browThin: true, lid: -0.6,
    outfit: 'nightFrock',
  },
  amma: {
    skin: 0xb27650, hair: 0x15100d, iris: 0x2b1a10, lip: 0x9a4e48, blush: 0.12,
    // not tired (the kit's phone-problem Amma had dark under-eye shadows that read as a blob on the cheek) and with
    // more open lids, so she looks warm, not bored or sly
    scale: 0.96, hairStyle: 'braid', bindi: 0x8e1b2a, earrings: 'drop', tired: 0, lid: -0.55, browThin: true, noseScale: 0.8, bangles: true,
    outfit: 'churidar', kurta: 0x2f7f78, legs: 0xeee2cc, dupatta: 0xe0a83c,
  },
  papa: {
    skin: 0x9e6644, hair: 0x15100d, iris: 0x24160e, lip: 0x8a4a40, blush: 0.05,
    scale: 1.02, hairStyle: 'short', moustache: true, stubble: 0.22, watch: true, noseScale: 0.86,
    outfit: 'shirt', shirt: 0x9db7d6, trousers: 0x3b3f4a, feet: 0x2d2622, feetKind: 'shoes',
  },
  roommate: {
    skin: 0x8f5c3c, hair: 0x15100d, iris: 0x24160e, lip: 0x7e4438, blush: 0.05,
    scale: 1.0, hairStyle: 'short', moustache: true, stubble: 0.3,
    outfit: 'vest', top: 0xe8e6df, lungi: 0x2f4f86,
  },
};
// five sleeping roommates in Dubai (soft background figures)
export const ROOMMATES = [
  { skin: 0x8f5c3c, top: 0xe8e6df, lungi: 0x2f4f86 },
  { skin: 0xa87048, top: 0x8a3a3a, lungi: 0x3b6b4a, moustache: false, stubble: 0.45 },
  { skin: 0x7f5236, top: 0x3c5a7a, lungi: 0x7a5a2a },
  { skin: 0x9b6a48, top: 0xd9c7a0, lungi: 0x5a3b6b, hairStyle: 'bald' },
  { skin: 0xb07a52, top: 0x4c6b3a, lungi: 0x2f4f86, moustache: false },
];

// ---------------------------------------------------------------- hands
function makeHand(skin, side) {
  const g = new THREE.Group();
  g.add(sph(0.041, skin, [0, -0.052, 0.004], [0.92, 1.06, 0.56]));
  const fingers = [];
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Group();
    f.position.set(-0.0245 + i * 0.0163, -0.088, 0.004);
    const len = [0.032, 0.038, 0.036, 0.028][side > 0 ? 3 - i : i];
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.0102, len, 4, 10), skin);
    m.position.y = -len / 2 - 0.004; f.add(m);
    const tipG = new THREE.Group(); tipG.position.y = -len - 0.004; f.add(tipG);
    const tip = new THREE.Mesh(new THREE.CapsuleGeometry(0.0098, 0.016, 4, 10), skin); tip.position.y = -0.012; tipG.add(tip);
    f.userData.tip = tipG;
    g.add(f); fingers.push(f);
  }
  const th = new THREE.Group(); th.position.set(-side * 0.03, -0.04, 0.018); g.add(th);
  const thm = new THREE.Mesh(new THREE.CapsuleGeometry(0.0115, 0.036, 4, 10), skin); thm.position.y = -0.022; th.add(thm);
  shadowAll(g);
  g.setCurl = (c, thumb = c) => {
    for (const f of fingers) { f.rotation.x = -c * 1.25; f.userData.tip.rotation.x = -c * 1.35; }
    th.rotation.set(-0.5 - thumb * 0.5, 0, side * (0.55 + thumb * 0.45));
  };
  g.setCurl(0.25);
  return g;
}

// ---------------------------------------------------------------- the mouth's inside
// One ellipsoid for the open mouth, painted in its own object space (y = 1 is the top edge of the opening): dark, the
// upper teeth as a band along the top, the tongue as a bump from the bottom. teeth and tongue (0..1) grow with the jaw.
const MOUTH_R = 0.019;
const smoothK = (x) => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
function mouthInside(teethColor, tongueColor) {
  const teeth = { value: 0 }, tongue = { value: 0 };
  const mat = new THREE.MeshStandardMaterial({ color: 0x2a0d0b, roughness: 0.8 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uTeeth: teeth, uTongue: tongue, cTeeth: { value: new THREE.Color(teethColor) }, cTongue: { value: new THREE.Color(tongueColor) } });
    sh.vertexShader = 'varying vec3 vMouth;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n  vMouth = position / ${MOUTH_R.toFixed(4)};`);
    sh.fragmentShader = 'varying vec3 vMouth;\nuniform float uTeeth, uTongue;\nuniform vec3 cTeeth, cTongue;\n' + sh.fragmentShader.replace('vec4 diffuseColor = vec4( diffuse, opacity );', `vec4 diffuseColor = vec4( diffuse, opacity );
      float aa = max(fwidth(vMouth.y) * 1.2, 0.02);
      float edge = 1.0 - 0.42 * uTeeth;
      float tb = uTeeth * smoothstep(edge - aa, edge + aa, vMouth.y);
      float tg = uTongue * (1.0 - smoothstep(1.0 - aa * 2.0, 1.0 + aa * 2.0, length(vec2(vMouth.x / 0.62, (vMouth.y + 1.05) / 0.62))));
      diffuseColor.rgb = mix(mix(diffuseColor.rgb, cTongue, tg), cTeeth, tb);`);
  };
  return { mat, teeth, tongue };
}

// ---------------------------------------------------------------- the face
// The head is a few overlapping ellipsoids (cranium, lower face, chin, jaw). Each has its own normals, so where they
// meet the shading jumps: a hard line across the cheeks in a strong sun. smoothShell gives every vertex the normal of
// the smooth union of all of them (a soft minimum of their distance fields, blended over about 1.5 cm), so the face
// shades as one surface. The meshes are unrotated spheres with a position and a scale, directly in head or in a group
// in head (the jaw), which is all this needs.
function smoothShell(meshes, head, k = 0.015) {
  const E = meshes.map(m => {
    const off = m.parent && m.parent !== head ? m.parent.position : new THREE.Vector3();
    const r = m.geometry.parameters.radius;
    return { m, c: m.position.clone().add(off), R: new THREE.Vector3(r * m.scale.x, r * m.scale.y, r * m.scale.z), off };
  });
  const p = new THREE.Vector3(), q = new THREE.Vector3(), g = new THREE.Vector3(), n = new THREE.Vector3();
  for (const e of E) {
    const pos = e.m.geometry.attributes.position, nor = e.m.geometry.attributes.normal;
    for (let i = 0; i < pos.count; i++) {
      p.set(pos.getX(i), pos.getY(i), pos.getZ(i)).multiply(e.m.scale).add(e.c);   // head space
      n.set(0, 0, 0);
      const ds = E.map(f => { q.copy(p).sub(f.c).divide(f.R); return (q.length() - 1) * Math.min(f.R.x, f.R.y, f.R.z); });
      const dmin = Math.min(...ds);
      E.forEach((f, j) => {
        const w = Math.exp(-(ds[j] - dmin) / k);
        q.copy(p).sub(f.c); g.set(q.x / (f.R.x * f.R.x), q.y / (f.R.y * f.R.y), q.z / (f.R.z * f.R.z)).normalize();
        n.addScaledVector(g, w);
      });
      n.normalize();
      // a head-space normal n shows up after the mesh's scale S when the stored normal is S n (the normal matrix is S^-1)
      n.multiply(e.m.scale).normalize();
      nor.setXYZ(i, n.x, n.y, n.z);
    }
    nor.needsUpdate = true;
  }
}
function buildFace(P, skin) {
  const head = new THREE.Group();
  const jaw = new THREE.Group(); jaw.position.set(0, 0.06, 0.0); head.add(jaw);
  const child = !!P.child;
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a0d0b, roughness: 0.9 });
  const teethM = new THREE.MeshStandardMaterial({ color: 0xf0ece0, roughness: 0.4 });
  const eyeWhite = new THREE.MeshPhysicalMaterial({ color: 0xf2eee8, roughness: 0.12, clearcoat: 1 });
  // the face's skin: the body's skin without the pore bump (on the small jaw spheres it read as stubble) and with less
  // sheen (it lit the seams between the spheres as bright rims in a strong sun)
  const face = skin.clone(); face.bumpMap = null; face.sheen = 0.12; face.clearcoat = 0;
  const cranium = sph(0.1, face, [0, 0.097, 0], child ? [0.92, 1.04, 1.0] : [0.88, 1.08, 1.0], 48);
  const lowerFace = sph(0.079, face, [0, child ? 0.058 : 0.062, 0.024], child ? [1.12, 0.92, 1.0] : [1.04, 0.86, 1.0], 40);
  const chin = sph(0.046, face, [0, -0.04, 0.058], child ? [1.0, 0.8, 0.8] : [1.0, 0.88, 0.85], 32);
  const jawBall = sph(0.068, face, [0, -0.02, 0.02], child ? [1.1, 0.7, 1.0] : [1.04, 0.74, 1.0], 32);
  head.add(cranium, lowerFace); jaw.add(chin, jawBall);
  smoothShell([cranium, lowerFace, chin, jawBall], head);
  // nose
  const ns = P.noseScale || 1;
  const nose = new THREE.Group(); nose.position.set(0, 0.075, 0.1); nose.scale.setScalar(ns); head.add(nose);
  nose.add(sph(0.015, face, [0, 0.009, 0.003], [0.8, 1.8, 1.1]));
  nose.add(sph(0.0165, face, [0, -0.008, 0.009], [1.2, 0.92, 1.05]));
  for (const s of [-1, 1]) nose.add(sph(0.0085, face, [s * 0.011, -0.009, -0.001], [1, 0.8, 1]));
  // ears
  const ears = [-1, 1].map(s => sph(0.024, face, [s * 0.087, 0.098, -0.005], [0.38, 1, 0.7])); head.add(...ears);
  if (P.earrings) {
    const gold = new THREE.MeshStandardMaterial({ color: 0xd9b45a, metalness: 0.85, roughness: 0.28 });
    for (const s of [-1, 1]) {
      head.add(sph(P.earrings === 'stud' ? 0.0055 : 0.0065, gold, [s * 0.094, 0.073, 0.0]));
    }
  }
  const parts = { lids: [], lower: [], irises: [], brows: [], blush: [], eyes: [], shut: [], wet: [], glints: [] };
  const irisM = new THREE.MeshPhysicalMaterial({ color: P.iris, roughness: 0.2, clearcoat: 1 });
  const hi = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const es = P.eyeScale || 1;
  const wetM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.4, 1.6), transparent: true, opacity: 0, depthWrite: false });
  for (const s of [-1, 1]) {
    const ex = s * (child ? 0.038 : 0.036);
    const eye = new THREE.Group(); eye.position.set(ex, 0.106, 0.079); eye.scale.setScalar(es); head.add(eye);
    const shut = new THREE.Group(); shut.position.set(ex, 0.104, 0.079 + 0.017 * es); shut.scale.setScalar(es); head.add(shut);
    const shutG = new THREE.TorusGeometry(0.0145, 0.0019, 6, 20, Math.PI * 0.75);
    shutG.rotateZ(Math.PI / 2 - Math.PI * 0.375);
    shut.add(new THREE.Mesh(shutG, dark));
    parts.shut.push(shut); parts.eyes.push(eye);
    eye.add(sph(0.0182, eyeWhite, [0, 0, 0]));
    const ir = new THREE.Group(); eye.add(ir);
    // iris and pupil sit proud of the eyeball (no z-fighting at small sizes)
    ir.add(sph(child ? 0.0116 : 0.0106, irisM, [0, 0, 0.0136], [1, 1, 0.5]));
    ir.add(sph(0.0056, dark, [0, 0, 0.0179], [1, 1, 0.4]));
    const h1 = sph(0.0024, hi, [0.0045, 0.0045, 0.0197]); h1.castShadow = false; ir.add(h1);
    // a second, larger glint: eyes look wet when tears come
    const h2 = sph(0.0034, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0 }), [-0.004, -0.0035, 0.0197], [1.4, 1, 0.5]); h2.castShadow = false; ir.add(h2);
    parts.glints.push(h2);
    parts.irises.push(ir);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.0194, 28, 14, 0, Math.PI * 2, 0, 1.2), face);
    lid.rotation.x = 0.0; eye.add(lid); parts.lids.push(lid);
    const lash = new THREE.Mesh(new THREE.TorusGeometry(0.0183, P.moustache ? 0.0012 : 0.0018, 6, 20, Math.PI * 0.8), dark);
    lash.rotation.x = Math.PI / 2; lash.rotation.z = Math.PI * 0.1; lash.position.y = 0.0194 * Math.cos(1.2) - 0.0004; lid.add(lash);
    const low = new THREE.Mesh(new THREE.SphereGeometry(0.0192, 28, 10, 0, Math.PI * 2, Math.PI - 0.95, 0.95), face);
    low.rotation.x = -0.25; eye.add(low); parts.lower.push(low);
    // the wet line along the lower lid
    const wet = new THREE.Mesh(new THREE.TorusGeometry(0.0172, 0.0013, 6, 24, Math.PI * 0.8), wetM);
    wet.rotation.set(0.32, 0, -Math.PI / 2 - Math.PI * 0.4); wet.position.set(0, -0.0008, 0.0042); eye.add(wet); parts.wet.push(wet);
    // tired: soft shadow under the eyes
    if (P.tired) {
      const tm = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.skin).multiplyScalar(0.72), roughness: 0.85, transparent: true, opacity: 0.55 * P.tired, depthWrite: false });
      const bag = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.0026, 6, 20, Math.PI * 0.7), tm);
      bag.rotation.set(0.3, 0, -Math.PI / 2 - Math.PI * 0.35); bag.position.set(ex, 0.1, 0.091); bag.castShadow = false; head.add(bag);
    }
    // brow
    const bw = P.browThin ? 0.0024 : 0.0034;
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(bw, child ? 0.022 : 0.027, 4, 8), new THREE.MeshStandardMaterial({ color: P.hair, roughness: 0.9 }));
    brow.scale.z = 0.6; brow.position.set(s * (child ? 0.039 : 0.037), 0.137, 0.094); head.add(brow);
    brow.userData.s = s; parts.brows.push(brow);
    const bl = sph(0.022, new THREE.MeshStandardMaterial({ color: 0xe8706a, transparent: true, opacity: P.blush, roughness: 0.8, depthWrite: false }), [s * 0.047, 0.066, 0.087], [1.05, 0.68, 0.32]);
    bl.castShadow = false; head.add(bl); parts.blush.push(bl);
  }
  // tears: a drop that runs down each cheek, with a faint wet trail
  const tearM = new THREE.MeshPhysicalMaterial({ color: 0xcfe2f5, roughness: 0.02, transparent: true, opacity: 0.6, clearcoat: 1, emissive: 0x5577aa, emissiveIntensity: 0.18 });
  const trailM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.95, 1.05, 1.2), transparent: true, opacity: 0, depthWrite: false });
  parts.tears = [-1, 1].map(s => {
    const drop = sph(0.0042, tearM, [0, 0, 0], [0.9, 1.35, 0.7], 12); drop.castShadow = false; drop.visible = false; head.add(drop);
    const trail = new THREE.Mesh(new THREE.CylinderGeometry(0.0011, 0.0016, 1, 6), trailM.clone()); trail.visible = false; head.add(trail);
    return { s, drop, trail };
  });
  // bindi
  if (P.bindi) { const b = sph(0.0055, new THREE.MeshStandardMaterial({ color: P.bindi, roughness: 0.4 }), [0, 0.139, 0.094], [1, 1, 0.35]); head.add(b); }
  // mouth: the upper lip line (a smile arc), ONE dark opening, and the lower lip along its bottom edge. The teeth and the tongue
  // are painted inside the opening (mouthInside), so they can never show outside the lips: as separate ellipsoids in
  // front of the face, an open mouth seen from a low camera read as a stack of loose pieces (white teeth above the
  // lip, then the dark, the tongue and the lip; review of 2026-11-27, on the GPU and on SwiftShader alike). The opening
  // sits deeper too (its front 5.5 mm above the skin instead of 8.5), so from the side it is less of a disc on the face.
  const ms = P.mouthScale || 1;
  const mouthG = new THREE.Group(); mouthG.position.set(0, 0.034, 0.1); mouthG.scale.setScalar(ms); head.add(mouthG);
  const ARC = Math.PI * 0.62, R = 0.024;
  const arcG = new THREE.TorusGeometry(R, 0.0033, 8, 28, ARC);
  arcG.rotateZ(-Math.PI / 2 - ARC / 2);
  arcG.translate(0, R * Math.cos(ARC / 2), 0);
  { const p = arcG.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - 4.0 * p.getX(i) ** 2); arcG.computeVertexNormals(); }
  const lipM = new THREE.MeshStandardMaterial({ color: new THREE.Color(P.lip).multiplyScalar(0.6), roughness: 0.5, side: THREE.DoubleSide });
  const arcPivot = new THREE.Group(); mouthG.add(arcPivot);
  arcPivot.add(new THREE.Mesh(arcG, lipM));
  const inside = mouthInside(teethM.color, 0xc8535a);
  const open = sph(MOUTH_R, inside.mat, [0, -0.006, -0.006], [1.15, 1, 0.4]); open.castShadow = false; mouthG.add(open);
  const lipL = sph(0.016, new THREE.MeshStandardMaterial({ color: P.lip, roughness: 0.45 }), [0, -0.012, -0.002], [1.05, 0.22, 0.4]);
  // the lower lip follows the opening's bottom edge (on the jaw it parted from the opening, a strip of skin between)
  const lipLG = new THREE.Group(); mouthG.add(lipLG); lipLG.add(lipL);
  // ---------- hair ----------
  const HM = new THREE.MeshStandardMaterial({ color: P.hair, roughness: 0.62, bumpMap: fabricBump(), bumpScale: 2.2 });
  HM.sheen = 0.6;
  const style = P.hairStyle;
  let hairCap = null;
  if (style !== 'bald') {
    const capM = new THREE.Mesh(new THREE.SphereGeometry(0.107, 48, 24, 0, Math.PI * 2, 0, style === 'short' ? 1.42 : 1.55), HM);
    capM.scale.set(0.95, 1.08, 1.05); capM.position.set(0, 0.106, -0.01); capM.rotation.x = -0.45; head.add(capM); hairCap = capM;
  } else {
    const fringe = new THREE.Mesh(new THREE.SphereGeometry(0.104, 40, 12, 0, Math.PI * 2, 1.55, 0.6), HM);
    fringe.scale.set(0.93, 1.08, 1.04); fringe.position.set(0, 0.104, -0.012); fringe.rotation.x = -0.45; head.add(fringe); hairCap = fringe;
  }
  const partLine = (z0 = 0.06) => { const pl = new THREE.Mesh(new THREE.CapsuleGeometry(0.0022, 0.07, 3, 6), skin); pl.rotation.x = Math.PI / 2 + 0.55; pl.position.set(0, 0.207, z0 - 0.04); head.add(pl); };
  if (style === 'plaits' || style === 'braid') {
    // hair combed flat to both sides of the centre parting, over the ears
    for (const s of [-1, 1]) head.add(sph(0.034, HM, [s * 0.082, 0.112, -0.028], [0.55, 1.1, 1.0]));
    head.add(sph(0.088, HM, [0, 0.085, -0.045], [1.04, 1.0, 0.85]));
  }
  if (style === 'plaits') {
    // two short plaits behind the ears with red ribbon bows
    const RB = new THREE.MeshStandardMaterial({ color: P.ribbon, roughness: 0.45, side: THREE.DoubleSide });
    parts.plaits = [];
    for (const s of [-1, 1]) {
      const pl = new THREE.Group(); pl.position.set(s * 0.075, 0.07, -0.06); head.add(pl);
      for (let k = 0; k < 6; k++) {
        const b = sph(0.017 - k * 0.0007, HM, [s * 0.006 * (k % 2 ? 1 : -1) + s * k * 0.003, -k * 0.022, -k * 0.004], [1, 1.25, 1], 16);
        b.rotation.z = (k % 2 ? 0.5 : -0.5); pl.add(b);
      }
      const bow = new THREE.Group(); bow.position.set(s * 0.018, -0.13, -0.02); pl.add(bow);
      for (const bs of [-1, 1]) { const loop = new THREE.Mesh(new THREE.TorusGeometry(0.014, 0.006, 8, 18), RB); loop.scale.set(1, 0.65, 0.5); loop.position.set(bs * 0.014, 0, 0); loop.rotation.set(0.2, s * 0.5, bs * 0.25); bow.add(loop); }
      bow.add(sph(0.0075, RB, [0, 0, 0.002]));
      for (const bs of [-1, 1]) { const tail = new THREE.Mesh(new THREE.BoxGeometry(0.009, 0.034, 0.002), RB); tail.position.set(bs * 0.007, -0.018, 0); tail.rotation.z = bs * 0.3; bow.add(tail); }
      const tuft = sph(0.012, HM, [s * 0.018, -0.155, -0.024], [1, 1.4, 1], 12); pl.add(tuft);
      pl.rotation.z = s * 0.12; pl.rotation.x = 0.15;
      parts.plaits.push(pl);
    }
  } else if (style === 'braid') {
    // a long single braid down the back, a small bun of volume at the nape
    head.add(sph(0.045, HM, [0, 0.04, -0.085], [1.1, 0.9, 0.9]));
    const br = new THREE.Group(); br.position.set(0, 0.0, -0.1); head.add(br);
    for (let k = 0; k < 11; k++) { const b = sph(0.019 - k * 0.0008, HM, [0.005 * (k % 2 ? 1 : -1), -k * 0.03, -k * 0.006], [1, 1.3, 0.9], 16); b.rotation.z = k % 2 ? 0.5 : -0.5; br.add(b); }
    parts.braid = br;
  } else if (style === 'short') {
    // short, thick, side-parted, a little volume on top; sideburns
    const top = sph(0.075, HM, [-0.012, 0.19, 0.03], [1.12, 0.48, 1.0]); top.rotation.z = 0.18; head.add(top);
    const fr = sph(0.05, HM, [0.02, 0.18, 0.075], [1.2, 0.38, 0.6]); fr.rotation.z = -0.3; head.add(fr);
    for (const s of [-1, 1]) head.add(sph(0.018, HM, [s * 0.085, 0.112, 0.004], [0.36, 1.5, 0.8]));
  }
  if (P.moustache) {
    const MM = new THREE.MeshStandardMaterial({ color: P.hair, roughness: 0.75, bumpMap: fabricBump(), bumpScale: 2 });
    const mst = new THREE.Group(); mst.position.set(0, 0.049, 0.104); head.add(mst);
    for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.CapsuleGeometry(0.0058, 0.022, 4, 10), MM); h.rotation.z = Math.PI / 2 + s * 0.32; h.position.set(s * 0.0128, -0.003, 0); h.scale.set(1, 1, 0.6); mst.add(h); }
    parts.mst = mst;
  }
  if (P.stubble) {
    const stM = new THREE.MeshStandardMaterial({ color: P.hair, roughness: 0.95, transparent: true, opacity: P.stubble, depthWrite: false });
    const st = sph(0.0705, stM, [0, -0.02, 0.022], [1.07, 0.75, 1.01], 32); st.castShadow = false; jaw.add(st);
  }
  shadowAll(head);
  for (const b of parts.blush) b.castShadow = false;
  // the face is built from overlapping spheres (cranium, lower face, jaw, nose): in a strong sun (garden, sea) they
  // shadowed each other and the lower face came out a darker "mask" under a hard line at the cheeks. The skin of the
  // head takes no shadows (it still casts them on the body and the ground), so the face reads as one surface.
  head.traverse(o => { if (o.isMesh && o.material === face) o.receiveShadow = false; });

  // tear path on the cheek (head space), from the lower lid to near the jaw line
  const tearAt = (s, k) => {
    const x = s * (0.044 + k * 0.012), y = 0.088 - k * 0.058;
    const z = 0.086 + Math.sin(Math.min(1, k * 1.3) * Math.PI) * 0.006 - k * 0.006;
    return new THREE.Vector3(x, y, z);
  };
  const LID = P.lid ?? (child ? -0.42 : -0.16), LOW = P.low ?? (child ? 0.18 : 0.04);
  function setFace({ smile = 0, open: op = 0, blink = 0, brow = 0, sad = 0, worry = 0, squint = 0, pout = 0, look = [0, 0], tears = 0, tear = 0, tearL = 0 } = {}) {
    jaw.rotation.x = op * 0.2;
    const sm = smile - pout * 0.35;
    arcPivot.scale.y = sm >= 0 ? 0.25 + sm * 0.85 : sm * 0.9 - 0.05;
    arcPivot.scale.x = 1 + Math.max(0, sm) * 0.12 + op * 0.15 - pout * 0.18;
    arcPivot.position.y = -op * 0.004;
    open.visible = op > 0.03;
    open.scale.set(1.0 + op * 0.25 + Math.max(0, sm) * 0.2 - pout * 0.2, 0.05 + op * 0.95, 0.4);
    open.position.y = -0.006 - op * 0.006;
    inside.teeth.value = smoothK((op - 0.1) / 0.2); inside.tongue.value = smoothK((op - 0.28) / 0.3);
    lipL.scale.set(1.05 - pout * 0.1, 0.22 + pout * 0.18, 0.4 + pout * 0.35); lipL.position.z = -0.002 + pout * 0.004;
    lipL.position.y = Math.min(-0.012, open.position.y - MOUTH_R * open.scale.y - 0.0018);
    const sq = Math.max(squint, Math.max(0, smile) * 0.45);
    const shut = blink > 0.62;
    for (const e of parts.eyes) e.visible = !shut;
    for (const sh of parts.shut) { sh.visible = shut; sh.scale.y = (smile > 0.25 ? 1 : -0.6) * (P.eyeScale || 1); }
    // a smile lifts the lower lids (cheeks) and barely moves the upper ones: upper lids lowered while smiling read as
    // sly or sleepy (review 2026-11-28); only a real squint, sadness or a blink lowers them
    // brows raised high (surprised, puzzled) open the eyes wider: the lids go up past their rest
    const wide = Math.max(0, brow - 0.6) * 1.1 * (1 - blink);
    for (const l of parts.lids) l.rotation.x = LID - wide + Math.max(blink, squint * 0.35, Math.max(0, smile) * 0.04, sad * 0.32, worry * 0.12) * (1.45 - LID);
    for (const l of parts.lower) l.rotation.x = LOW - sq * 0.3 - tears * 0.06;
    for (const b of parts.brows) {
      const s = b.userData.s;
      b.position.y = 0.137 + brow * 0.008 + sad * 0.003 + worry * 0.004;
      b.position.x = s * ((child ? 0.039 : 0.037) - worry * 0.003);
      // + slopes the inner ends down (cross), - lifts them (surprised, sad): the old rest tilt of 0.14 plus brow * 0.05
      // made a raised brow look angrier, so Ammu's "surprised" face read as cross (reviews of 2026-11-27 and -28)
      b.rotation.z = Math.PI / 2 + s * (0.03 - sad * 0.42 - worry * 0.5 - brow * 0.07);
    }
    for (const ir of parts.irises) ir.position.set(look[0] * 0.006, look[1] * 0.005, 0);
    for (const b of parts.blush) b.scale.set(1.05 + Math.max(0, smile) * 0.15 + tears * 0.12, 0.68 + Math.max(0, smile) * 0.12, 0.32);
    for (const w of parts.wet) { w.material.opacity = Math.min(1, tears * 0.9); w.visible = tears > 0.01; }
    for (const gl of parts.glints) { gl.material.opacity = Math.min(1, tears * 1.2); gl.visible = tears > 0.01; }
    for (const T of parts.tears) {
      const k = T.s > 0 ? tearL : tear;
      const on = k > 0.001 && k < 0.999 && !shut;
      T.drop.visible = on;
      if (!on) { T.trail.visible = false; continue; }
      const p = tearAt(T.s, k), p0 = tearAt(T.s, 0);
      T.drop.position.copy(p);
      const d = p.clone().sub(p0), L = d.length();
      T.trail.visible = L > 0.002;
      T.trail.position.copy(p0).add(p).multiplyScalar(0.5); T.trail.scale.set(1, L, 1);
      T.trail.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      T.trail.material.opacity = 0.3 * Math.min(1, (1 - k) * 3);
    }
  }
  setFace({});
  // the head as it shows on screen: the face, the ears and the hair cap (main.js measures faces on screen with it)
  parts.headBox = [cranium, lowerFace, chin, jawBall, ...ears, hairCap].filter(Boolean);
  return { head, jaw, setFace, parts };
}

// ---------------------------------------------------------------- skirts (frock, pinafore, kurta): stand/sit morph
function skirtGeo(top, len, flare, { sitSpread = 0.2, segs = 48 } = {}) {
  const pts = [], sitPts = [];
  for (let i = 0; i <= 16; i++) {
    const k = i / 16;
    pts.push(new THREE.Vector2(top + k * flare + 0.012 * Math.sin(k * 3), -k * len));
    // sitting: the cloth spreads forward and out over the lap and drops less
    sitPts.push(new THREE.Vector2(top + k * (flare + sitSpread), -k * len * 0.45));
  }
  const g = new THREE.LatheGeometry(pts, segs);
  const gs = new THREE.LatheGeometry(sitPts, segs);
  // pleats: a soft wave around the hem
  for (const geo of [g, gs]) {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), y = p.getY(i); const a = Math.atan2(z, x); const k = Math.min(1, -y / len) ; const w = 1 + Math.sin(a * 14) * 0.035 * k; p.setX(i, x * w); p.setZ(i, z * w); }
  }
  // sitting: push the front of the skirt forward over the thighs
  { const p = gs.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), y = p.getY(i); if (z > 0) p.setZ(i, z + Math.min(1, -y / (len * 0.45)) * z * 1.6); } }
  g.morphAttributes.position = [gs.attributes.position];
  g.computeVertexNormals();
  return g;
}

// ---------------------------------------------------------------- the person
export function makePerson(kind = 'ammu', over = {}) {
  const P = { ...PEOPLE[kind], ...over };
  // soft, matte skin (2026-11-30: the sheen, the clear coat and the pore bump made bare arms read as varnished wood)
  const skin = new THREE.MeshPhysicalMaterial({ color: P.skin, roughness: 0.66, sheen: 0.12, sheenColor: new THREE.Color(0xe8c8b0), sheenRoughness: 0.7, bumpMap: skinBump(), bumpScale: 0.22, clearcoat: 0 });
  const child = !!P.child;
  const L = P.legLen || 1, A = P.armLen || 1;
  const root = new THREE.Group();
  const body = new THREE.Group(); body.scale.setScalar(P.scale); root.add(body);
  const PELVIS_Y = 0.95 * L + (child ? 0.01 : 0);
  const pelvis = new THREE.Group(); pelvis.position.y = PELVIS_Y; body.add(pelvis);
  const spine = new THREE.Group(); pelvis.add(spine);
  const chest = new THREE.Group(); chest.position.y = 0.2; spine.add(chest);
  const j = { root, body, pelvis, spine, chest };
  const mats = {};
  let skirt = null;

  // ----- materials per outfit -----
  let topM, sleeveM, botM, legM, feetM, sleeveLen = 'long';
  const skinLeg = skin;
  if (P.outfit === 'nightFrock') {
    topM = cloth(0, { map: printFabric(P.frockBase || '#eeb9c6', P.frockMotif || '#c9506e', { seed: 3, repeat: [3, 3] }), bump: 0.8 }); topM.roughness = 0.95;
    sleeveM = topM; botM = topM; legM = skinLeg; feetM = skin; sleeveLen = P.sleeves || 'puffLong';
  } else if (P.outfit === 'pinafore') {
    topM = cloth(0xf7f5ef, { bump: 0.9 }); sleeveM = topM; botM = cloth(P.pinafore || 0x2c3e74, { bump: 1.1 }); legM = skinLeg;
    feetM = std(0x1c1c22, 0.5); sleeveLen = 'short'; mats.socks = std(0xf5f5f0, 0.9);
  } else if (P.outfit === 'churidar') {
    topM = cloth(P.kurta); sleeveM = topM; botM = cloth(P.kurta); legM = cloth(P.legs, { bump: 1.6 }); feetM = skin; sleeveLen = P.sleeves || 'long';
  } else if (P.outfit === 'shirt') {
    topM = cloth(P.shirt, { bump: 0.9 }); sleeveM = topM; botM = cloth(P.trousers, { bump: 1.4 }); legM = botM;
    feetM = P.feetKind === 'shoes' ? std(P.feet, 0.5) : skin; sleeveLen = P.sleeves || 'long';
  } else { // vest + lungi (roommates)
    topM = cloth(P.top, { bump: 1.2 }); sleeveM = P.top === 0xe8e6df ? skin : topM; botM = new THREE.MeshStandardMaterial({ map: checks('#' + new THREE.Color(P.lungi).getHexString()), roughness: 0.9, bumpMap: fabricBump(), bumpScale: 1 });
    legM = botM; feetM = skin; sleeveLen = P.top === 0xe8e6df ? 'none' : 'short';
  }
  Object.assign(mats, { skin, topM, sleeveM, botM, legM, feetM });

  // ----- torso -----
  const wide = child ? 1.06 : 1;
  spine.add(new THREE.Mesh(torsoShell(-0.18, 0.2, 0.004, { wide }), topM));
  const upperG = torsoShell(0.18, 0.56, 0.004, { wide }); upperG.translate(0, -0.2, 0);
  chest.add(new THREE.Mesh(upperG, topM));
  spine.add(new THREE.Mesh(torsoShell(-0.21, -0.08, 0.012, { rows: 8, wide }), P.outfit === 'nightFrock' || P.outfit === 'pinafore' ? botM : botM));

  if (P.outfit === 'nightFrock' || P.outfit === 'pinafore') {
    // gathered skirt from the waist to about the knee (spreads over the lap when sitting: setSkirt)
    const sm = botM.clone(); sm.side = THREE.DoubleSide;
    skirt = new THREE.Mesh(skirtGeo(0.17 * wide * TORSO_SX * 0.95, 0.47, 0.14, { sitSpread: 0.3 }), sm);
    skirt.morphTargetInfluences = [0]; skirt.scale.set(1, 1, 0.78); skirt.position.y = -0.1; pelvis.add(skirt);
    if (P.outfit === 'nightFrock') {
      // a frill at the neckline and a little bow
      const fr = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.012, 8, 40), topM); fr.rotation.x = Math.PI / 2 - 0.2; fr.scale.set(1.2, 0.85, 1); fr.position.set(0, 0.335, 0.004); chest.add(fr);
      chest.add(sph(0.016, std(0xf2f0ea, 0.6), [0, 0.3, torsoR(0.5) * TORSO_SZ * wide + 0.012], [1.4, 0.8, 0.5]));
    } else {
      // pinafore bib and straps over a white blouse, a collar
      const bib = new THREE.Mesh(torsoShell(0.18, 0.44, 0.014, { wide, segs: 32 }), botM); bib.geometry.translate(0, -0.2, 0);
      bib.scale.set(0.62, 1, 1); bib.position.z = 0.02; chest.add(bib);
      for (const s of [-1, 1]) chest.add(ribbon([[s * 0.09, 0.24, 0.1], [s * 0.11, 0.33, 0.07], [s * 0.12, 0.36, 0.0], [s * 0.11, 0.33, -0.08], [s * 0.09, 0.2, -0.1]], 0.045, botM, { th: 0.006, up: new THREE.Vector3(1, 0, 0) }));
      const col = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.016, 8, 40, Math.PI * 1.4), topM); col.rotation.set(Math.PI / 2 - 0.25, 0, Math.PI * 0.3 + Math.PI); col.scale.set(1.15, 0.95, 1); col.position.set(0, 0.34, 0.01); chest.add(col);
    }
  }
  if (P.outfit === 'churidar') {
    // kurta to just above the knee, side slits implied by a split at the hips
    const km = topM.clone(); km.side = THREE.DoubleSide;
    skirt = new THREE.Mesh(skirtGeo(0.185 * TORSO_SX, 0.5, 0.07, { sitSpread: 0.25 }), km);
    skirt.morphTargetInfluences = [0]; skirt.scale.set(1, 1, 0.72); skirt.position.y = -0.12; pelvis.add(skirt);
    const nb = new THREE.Mesh(new THREE.TorusGeometry(0.062, 0.008, 8, 36), std(new THREE.Color(P.kurta).multiplyScalar(0.7), 0.7)); nb.rotation.x = Math.PI / 2 - 0.25; nb.position.set(0, 0.352, 0.012); chest.add(nb);
    // dupatta: over both shoulders, a soft U across the chest, both ends down the back
    const DM = cloth(P.dupatta, { bump: 0.8 }); DM.side = THREE.DoubleSide;
    const zf = (y) => torsoR(y) * TORSO_SZ + 0.02;
    chest.add(ribbon([[-0.16, 0.36, -0.02], [-0.13, 0.29, zf(0.49) - 0.004], [-0.07, 0.13, zf(0.33) + 0.004], [0.0, 0.09, zf(0.29) + 0.008], [0.07, 0.13, zf(0.33) + 0.004], [0.13, 0.29, zf(0.49) - 0.004], [0.16, 0.36, -0.02]], 0.06, DM, { th: 0.006, up: new THREE.Vector3(0, 1, 0.4).normalize() }));
    for (const s of [-1, 1]) chest.add(ribbon([[s * 0.17, 0.36, -0.03], [s * 0.15, 0.3, -zf(0.48)], [s * 0.13, 0.0, -zf(0.3) - 0.01], [s * 0.12, -0.35, -0.16]], 0.1, DM, { th: 0.006, up: new THREE.Vector3(0, 0, 1) }));
  }
  if (P.outfit === 'shirt') {
    // collar, placket and buttons, a chest pocket, a belt
    const col = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 8, 36, Math.PI * 1.55), topM); col.rotation.set(Math.PI / 2 - 0.3, 0, Math.PI * 0.225 + Math.PI); col.position.set(0, 0.35, 0.006); chest.add(col);
    for (const s of [-1, 1]) { const tip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.03, 0.006), topM); tip.position.set(s * 0.028, 0.318, torsoR(0.52) * TORSO_SZ + 0.008); tip.rotation.set(-0.35, 0, s * 0.6); chest.add(tip); }
    const btnM = std(0xf3f1ea, 0.4);
    for (let i = 0; i < 5; i++) { const y = 0.3 - i * 0.1; const z = torsoR(y + 0.2 > 0.2 ? y + 0.2 : y) * TORSO_SZ + 0.006; const b = sph(0.0055, btnM, [0.004, y, z], [1, 1, 0.5]); if (y > 0) chest.add(b); else { b.position.y = y + 0.2; b.position.z = torsoR(y + 0.2) * TORSO_SZ + 0.006; spine.add(b); } }
    const pk = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.06, 0.004), std(new THREE.Color(P.shirt).multiplyScalar(0.92), 0.85)); pk.position.set(0.075, 0.24, torsoR(0.44) * TORSO_SZ + 0.004); pk.rotation.y = 0.28; chest.add(pk);
    const belt = new THREE.Mesh(torsoShell(-0.1, -0.075, 0.016, { rows: 3 }), std(0x2a201a, 0.4)); spine.add(belt);
    spine.add(sph(0.012, std(0xb8b8b0, 0.3, { metalness: 0.8 }), [0, -0.088, torsoR(-0.09) * TORSO_SZ + 0.018], [1.4, 1, 0.5]));
  }
  if (P.outfit === 'vest') {
    // vest straps read as the shoulders; lungi from the waist down
    const lm = botM.clone(); lm.side = THREE.DoubleSide;
    skirt = new THREE.Mesh(skirtGeo(0.18 * TORSO_SX, 0.85, 0.05, { sitSpread: 0.2 }), lm); skirt.morphTargetInfluences = [0]; skirt.scale.set(1, 1, 0.78); skirt.position.y = -0.1; pelvis.add(skirt);
  }

  // ----- neck + head -----
  const neck = new THREE.Group(); neck.position.y = child ? 0.335 : 0.355; chest.add(neck);
  const neckM = new THREE.Mesh(new THREE.CylinderGeometry(child ? 0.04 : 0.045, child ? 0.046 : 0.052, child ? 0.07 : 0.1, 24), skin); neckM.position.y = child ? 0.02 : 0.03; neck.add(neckM);
  const F = buildFace(P, skin);
  F.head.position.y = child ? 0.03 : 0.062; F.head.scale.setScalar(P.headScale || 1.16); neck.add(F.head);
  F.head.userData.face = { who: kind, meshes: F.parts.headBox };
  j.neck = neck; j.head = F.head;

  // ----- arms and legs -----
  const hands = {};
  const limbR = child ? 1.12 : 1;
  for (const s of [1, -1]) {
    const k = s > 0 ? 'l' : 'r';
    const sh = new THREE.Group(); sh.position.set(s * (child ? 0.19 : 0.195), 0.255, -0.005); chest.add(sh);
    const shS = new THREE.Group(); shS.scale.set(1, A, 1); sh.add(shS);
    const upperM = sleeveLen === 'none' ? skin : sleeveM;
    shS.add(sph(0.058 * limbR, sleeveLen === 'none' ? skin : sleeveM, [0, -0.01, 0]));
    if (sleeveLen === 'puff') { shS.add(sph(0.075, sleeveM, [s * 0.008, -0.04, 0], [1, 0.9, 1])); shS.add(cap(0.05 * limbR, 0.24, skin)); }
    else if (sleeveLen === 'puffLong') { shS.add(sph(0.078, sleeveM, [s * 0.008, -0.04, 0], [1, 0.9, 1])); shS.add(cap(0.056 * limbR, 0.24, sleeveM)); }
    else if (sleeveLen === 'short') { shS.add(cap(0.05 * limbR, 0.24, skin)); const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.066, 0.13, 20), sleeveM); sl.position.y = -0.06; shS.add(sl); }
    else shS.add(cap(0.05 * limbR, 0.24, upperM));
    const el = new THREE.Group(); el.position.y = -0.3 * A; sh.add(el);
    const elS = new THREE.Group(); elS.scale.set(1, A, 1); el.add(elS);
    const longS = sleeveLen === 'long' || sleeveLen === 'puffLong';
    const foreM = (longS || sleeveLen === 'threeq') ? sleeveM : skin;
    // the elbow ball as wide as the upper arm, the wrist as wide as the forearm's end: smaller ones left a notch at a
    // bent elbow and a step at the wrist, so the arms looked broken or the hands detached
    elS.add(sph((longS ? 0.054 : 0.05) * limbR, sleeveLen === 'rolled' || longS || sleeveLen === 'threeq' ? sleeveM : skin));
    elS.add(cap((longS ? 0.047 : 0.042) * limbR, 0.2, sleeveLen === 'threeq' ? skin : foreM));
    if (sleeveLen === 'threeq') { const c3 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.048, 0.1, 20), sleeveM); c3.position.y = -0.03; elS.add(c3); }
    if (sleeveLen === 'rolled') { const roll = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.014, 8, 20), sleeveM); roll.rotation.x = Math.PI / 2; roll.position.y = -0.06; elS.add(roll); const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.048, 0.06, 20), sleeveM); sl.position.y = -0.02; elS.add(sl); }
    if (longS) { const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.05, 0.05, 20), sleeveM); cuff.position.y = -0.235; elS.add(cuff); }
    const wr = new THREE.Group(); wr.position.y = -0.27 * A; el.add(wr);
    // the wrist: the forearm tapers into a ball the hand turns on, both flattened like the palm. (The kit's flared
    // cylinder ended in a wide flat cap beside the thin palm: on a hand in a lap or at the tablet it read as a gap, the
    // hand floating off the arm; review of 2026-11-27, on the GPU and on SwiftShader alike.)
    { const r0 = 0.042 * limbR, r1 = 0.031 * limbR;
      const taper = new THREE.Mesh(new THREE.CylinderGeometry(r0 * 0.97, r1, 0.075, 20, 1, true), skin); taper.position.y = -0.2325; taper.scale.z = 0.8; elS.add(taper);
      wr.add(sph(r1, skin, [0, 0, 0], [1, 1, 0.8], 20)); }
    const hand = makeHand(skin, s); if (child) hand.scale.setScalar(0.92); wr.add(hand); hands[k] = hand;
    if (P.watch && s > 0) { const wt = new THREE.Mesh(new THREE.TorusGeometry(0.044, 0.008, 8, 24), std(0x2a2a2a, 0.4)); wt.rotation.x = Math.PI / 2; wt.position.y = 0.012; wr.add(wt); const face = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.008, 20), std(0xd8d4c8, 0.2, { metalness: 0.6 })); face.rotation.z = Math.PI / 2; face.position.set(s * 0.045, 0.012, 0); wr.add(face); }
    if (P.bangles && s < 0) for (let b = 0; b < 2; b++) { const bg = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.004, 6, 24), std(0xd9b45a, 0.3, { metalness: 0.8 })); bg.rotation.x = Math.PI / 2 + 0.1; bg.position.y = 0.01 + b * 0.012; wr.add(bg); }
    j[k + 'Sh'] = sh; j[k + 'El'] = el; j[k + 'Wr'] = wr;
    // legs
    const hip = new THREE.Group(); hip.position.set(s * (child ? 0.085 : 0.092), -0.06, 0); pelvis.add(hip);
    const hipS = new THREE.Group(); hipS.scale.set(1, L, 1); hip.add(hipS);
    hipS.add(cap(0.074 * limbR, 0.34, P.outfit === 'nightFrock' || P.outfit === 'pinafore' ? skin : (P.outfit === 'churidar' ? legM : botM)));
    const kn = new THREE.Group(); kn.position.y = -0.44 * L; hip.add(kn);
    const knS = new THREE.Group(); knS.scale.set(1, L, 1); kn.add(knS);
    knS.add(sph(0.056 * limbR, legM));
    knS.add(cap(0.052 * limbR, 0.36, legM));
    if (P.outfit === 'churidar') for (let b = 0; b < 3; b++) { const ru = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.009, 6, 20), legM); ru.rotation.x = Math.PI / 2; ru.position.y = -0.33 + b * 0.025; knS.add(ru); }
    if (P.outfit === 'pinafore') { const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.047, 0.12, 20), mats.socks); sock.position.y = -0.38; knS.add(sock); }
    const an = new THREE.Group(); an.position.y = -0.45 * L; kn.add(an);
    an.add(new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.1, 20), P.outfit === 'pinafore' ? mats.socks : legM));
    an.add(sph(0.054, feetM, [0, -0.035, 0.045], [0.95, 0.62, 2.1]));
    if (feetM === skin) for (let t = 0; t < 5; t++) an.add(sph(0.0105 - t * 0.0008, skin, [s * (-0.028 + t * 0.013), -0.052, 0.142 - t * 0.008]));
    if (P.anklets) { const ak = new THREE.Mesh(new THREE.TorusGeometry(0.047, 0.004, 6, 28), std(0xd6d8dc, 0.25, { metalness: 0.9 })); ak.rotation.x = Math.PI / 2; ak.position.y = -0.02; an.add(ak); }
    j[k + 'Hip'] = hip; j[k + 'Kn'] = kn; j[k + 'An'] = an;
  }
  shadowAll(root);
  for (const b of F.parts.blush) b.castShadow = false;
  root.traverse(o => { if (o.isMesh && o.material && o.material.transparent && o.material.opacity < 0.95) o.castShadow = false; });

  const person = {
    root, j, kind, P, hands, face: F, skirt, mats,
    armLen: [0.3 * A * P.scale, 0.325 * A * P.scale],
    setFace: F.setFace,
    setHands(l = 0.25, r = l) { hands.l.setCurl(l); hands.r.setCurl(r); },
    setSkirt(sit = 0) { if (skirt) skirt.morphTargetInfluences[0] = sit; },
    setPose(p = {}) {
      for (const k of ['pelvis', 'spine', 'chest', 'neck', 'head', 'lSh', 'lEl', 'lWr', 'rSh', 'rEl', 'rWr', 'lHip', 'lKn', 'lAn', 'rHip', 'rKn', 'rAn']) {
        const v = p[k] || [0, 0, 0];
        j[k].rotation.set(v[0], v[1], v[2], 'YXZ');
      }
      j.pelvis.position.y = PELVIS_Y + (p.drop || 0);
    },
    headPoint(v = [0, 0.1, 0.1]) { root.updateMatrixWorld(true); return F.head.localToWorld(new THREE.Vector3(...v)); },
    // plaits and braid hang toward the floor whatever the head does (stiff = how much they keep their rest angle)
    hangHair(stiff = 0.35) {
      const hair = [...(F.parts.plaits || []), ...(F.parts.braid ? [F.parts.braid] : [])];
      root.updateMatrixWorld(true);
      for (const h of hair) {
        if (!h.userData.rest) h.userData.rest = h.quaternion.clone();
        const pq = h.parent.getWorldQuaternion(new THREE.Quaternion()).invert();
        const down = new THREE.Vector3(0, -1, 0).applyQuaternion(pq).normalize();
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), down);
        h.quaternion.copy(q).slerp(h.userData.rest, stiff);
      }
      root.updateMatrixWorld(true);
    },
  };
  person.setPose({});
  return person;
}

// arm IK sized to the person (arm lengths follow scale and the child's shorter arms)
export function reach(p, side, target, pole, hint) {
  ikArm(p, side, target, pole, hint, p.armLen[0], p.armLen[1]);
}

// blend two pose objects
export function lerpPose(a, b, t) {
  const o = {};
  for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
    if (k === 'drop') { o.drop = (a.drop || 0) + ((b.drop || 0) - (a.drop || 0)) * t; continue; }
    const va = a[k] || [0, 0, 0], vb = b[k] || [0, 0, 0];
    o[k] = [0, 1, 2].map(i => va[i] + (vb[i] - va[i]) * t);
  }
  return o;
}
// add extra rotations onto a base pose
export function withPose(base, extra = {}) {
  const o = { ...base };
  for (const [k, v] of Object.entries(extra)) o[k] = Array.isArray(v) && Array.isArray(o[k]) ? o[k].map((x, i) => x + v[i]) : v;
  return o;
}
// ready poses
export const POSES = {
  STAND: { lSh: [0.05, 0, 0.12], rSh: [0.05, 0, -0.12], lEl: [-0.2, 0, 0], rEl: [-0.2, 0, 0], lHip: [0, 0, 0.05], rHip: [0, 0, -0.05], lAn: [0, 0, -0.05], rAn: [0, 0, 0.05] },
  // on a chair or bunk edge (seat about 0.46 x scale)
  SIT: { lHip: [-1.52, 0.06, 0.06], rHip: [-1.52, -0.06, -0.06], lKn: [1.5, 0, 0], rKn: [1.5, 0, 0], lAn: [0.05, 0, 0], rAn: [0.05, 0, 0], drop: -0.37 },
  // cross-legged on a bed or the floor (pelvis lowered to the surface)
  CROSS: { lHip: [-1.45, 0.75, 0.0], rHip: [-1.45, -0.75, 0.0], lKn: [2.35, 0, 0], rKn: [2.35, 0, 0], lAn: [0.2, 0, 0.4], rAn: [0.2, 0, -0.4] },
  // lying on the back, legs straight (rotate root.x = -PI/2 to lay down)
  LIE: { lHip: [0, 0, 0.04], rHip: [0, 0, -0.04], lSh: [0.1, 0, 0.18], rSh: [0.1, 0, -0.18], lEl: [-0.3, 0, 0], rEl: [-0.3, 0, 0] },
};
export const breathe = (t, k = 1) => Math.sin(t * 1.5) * 0.012 * k;
export const blinkAt = (t, times) => Math.max(0, ...times.map(b => 1 - Math.abs(t - b) / 0.09));
