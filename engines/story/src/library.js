// The props library: cute, toy-like things the stories need, all procedural (no files), each facing +z with its origin on
// the ground under its middle. Every prop has the same shape so the shot templates can use any of them:
//   { id, root, h (height, m), w (width, m), d (depth, m, for long things), turn (its best yaw toward the camera),
//     kind: 'animal' | 'thing' | 'vehicle' | 'tree', floats (sits on water by itself), ringY (where a swim ring goes),
//     ringMesh, ringW (the swim ring and its width; makeProp adds one to animals and things),
//     seat (vehicles: where a rider stands, root space), set({ t, blink, wave, look: [x, y], ear, ring, moving }) }
// makeProp(id) builds one; PROPS lists the ids. The sheep and the ship come from the sheep-sea sample (sea.js).
import * as THREE from 'three';
import { makeSheep, makeShip } from './sea.js';
import { makeCanvas, canvasTex } from './textures.js';

const std = (color, rough = 0.6, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const shadowAll = (o) => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
const sph = (r, mat, pos = [0, 0, 0], scl = [1, 1, 1], seg = 24) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.max(8, seg * 0.7 | 0)), mat); m.position.set(...pos); m.scale.set(...scl); return m; };
const cyl = (r0, r1, h, mat, pos = [0, 0, 0], seg = 16) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r0, r1, h, seg), mat); m.position.set(...pos); return m; };
const addAt = (parent, m, p, rot = null) => { m.position.set(...p); if (rot) m.rotation.set(...rot); parent.add(m); return m; };
const tube = (pts, r, mat, seg = 24) => new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(...p))), seg, r, 10, false), mat);

// ---------------------------------------------------------------- eyes that blink and look, shared by every animal
function eyes(head, { r = 0.03, spread = 0.05, y = 0.02, z = 0.09, lid = 0x333333, side = false } = {}) {
  const eyeW = std(0xffffff, 0.3), pupilM = std(0x111111, 0.2), glintM = new THREE.MeshBasicMaterial({ color: 0xffffff }), lidM = std(lid, 0.6);
  const out = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group();
    if (side) { eg.position.set(s * spread, y, z); eg.rotation.y = s * 1.2; } else eg.position.set(s * spread, y, z);
    head.add(eg);
    eg.add(sph(r, eyeW, [0, 0, 0], [1, 1, 1], 18));
    const pu = sph(r * 0.58, pupilM, [0, -r * 0.05, r * 0.7], [1, 1, 1], 14); eg.add(pu);
    const gl = sph(r * 0.18, glintM, [r * 0.25 * s, r * 0.3, r * 1.18], [1, 1, 1], 8); eg.add(gl);
    const l = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidM);
    l.rotation.x = -Math.PI / 2 + 0.3; eg.add(l);
    out.push({ eg, pu, l, gl });
  }
  return {
    set(blink = 0, look = [0, 0]) {
      for (const e of out) {
        e.l.scale.y = 0.05 + 0.95 * blink; e.l.visible = blink > 0.05;
        // the pupil and the glint stand proud of the eye: shut eyes (asleep) hide them, or they poke through the lid
        e.pu.visible = e.gl.visible = blink < 0.85;
        e.pu.position.x = look[0] * r * 0.35; e.pu.position.y = -r * 0.05 + look[1] * r * 0.3;
      }
    },
  };
}
// a pink swim ring (with white bands) that any prop can wear at its ringY
function swimRing(radius = 0.34, tubeR = 0.1) {
  const ring = new THREE.Group();
  const tor = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeR, 20, 56), new THREE.MeshPhysicalMaterial({ color: 0xff6f9f, roughness: 0.35, clearcoat: 1 })); tor.rotation.x = Math.PI / 2; ring.add(tor);
  for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.TorusGeometry(radius, tubeR * 1.02, 20, 10, 0.32), std(0xffffff, 0.35)); b.rotation.x = Math.PI / 2; b.rotation.z = k * Math.PI / 2 + 0.3; ring.add(b); }
  return shadowAll(ring);
}
function withRing(P, radius, tubeR) {
  if (P.ringMesh) return P;
  const ring = swimRing(radius, tubeR); ring.position.y = P.ringY; ring.visible = false; P.root.add(ring); P.ringMesh = ring; P.ringW = 2 * (radius + tubeR);
  return P;
}

// ---------------------------------------------------------------- a four-legged (or two-legged) animal from a recipe
function critter(o) {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const bodyM = std(o.color, o.rough ?? 0.75, o.map ? { map: o.map } : {});
  const [bx, by, bz] = o.body;              // body radii
  const bodyY = o.bodyY;
  body.add(sph(1, bodyM, [0, bodyY, 0], [bx, by, bz], 32));
  if (o.belly) body.add(sph(1, std(o.belly, 0.8), [0, bodyY - by * 0.25, bz * 0.12], [bx * 0.8, by * 0.75, bz * 0.85], 24));
  const head = new THREE.Group(); head.position.set(...o.headPos); body.add(head);
  head.add(sph(o.headR, std(o.headColor ?? o.color, 0.7, o.headMap ? { map: o.headMap } : {}), [0, 0, 0], o.headScale || [1, 1, 1], 30));
  const ey = eyes(head, o.eye);
  const legs = [];
  for (const [x, z] of o.legPos || []) {
    const pivot = new THREE.Group(); pivot.position.set(x, o.legTop, z); body.add(pivot);
    pivot.add(cyl(o.legR, o.legR * 0.9, o.legTop, std(o.legColor ?? o.color, 0.7, o.legMap ? { map: o.legMap } : {}), [0, -o.legTop / 2, 0], 12));
    if (o.foot) pivot.add(sph(o.legR * 1.2, std(o.foot, 0.6), [0, -o.legTop + o.legR * 0.5, o.legR * 0.4], [1, 0.6, 1.3], 12));
    legs.push(pivot);
  }
  const P = { root, body, head, legs, kind: 'animal', h: o.h, w: o.w, ringY: o.ringY ?? bodyY, floats: !!o.floats, mouth: null };
  if (o.extras) o.extras({ root, body, head, bodyM, P });
  shadowAll(root);
  P.set = ({ t = 0, blink = 0, wave = 0, look = [0, 0], ear = 0, ring = false } = {}) => {
    ey.set(blink, look);
    head.rotation.set(-look[1] * 0.3, look[0] * 0.5, Math.sin(t * 1.6) * 0.05);
    if (P.ears) P.ears.forEach((e, i) => { e.rotation.z = e.userData.z0 + (i ? 1 : -1) * 0.18 * Math.sin(t * 5 + i) * ear; });
    if (P.tail) P.tail.rotation.y = Math.sin(t * (o.tailSpeed ?? 6)) * (o.tailSwing ?? 0.4);
    legs.forEach((l, i) => { l.rotation.set(Math.sin(t * 2 + i) * 0.05, 0, 0); });
    if (wave && legs[1]) legs[1].rotation.set(-wave * 2.1, 0, wave * (0.3 + 0.35 * Math.sin(t * 11)));
    if (P.wing && wave) P.wing.rotation.z = -wave * (0.8 + 0.4 * Math.sin(t * 14));
    body.position.y = Math.sin(t * 2.2) * 0.004;
    if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}

// ---------------------------------------------------------------- the animals
function cat() {
  const P = critter({
    color: 0xf2a045, belly: 0xfff1dc, body: [0.17, 0.15, 0.24], bodyY: 0.25, headPos: [0, 0.44, 0.18], headR: 0.15, headScale: [1.1, 0.95, 0.95],
    eye: { r: 0.035, spread: 0.06, y: 0.02, z: 0.115, lid: 0xe08e35 }, legPos: [[-0.09, 0.14], [0.09, 0.14], [-0.09, -0.14], [0.09, -0.14]], legTop: 0.17, legR: 0.04, foot: 0xfff1dc,
    h: 0.62, w: 0.42, ringY: 0.22,
    extras: ({ head, P }) => {
      const earM = std(0xf2a045, 0.7), inM = std(0xffb3c1, 0.7);
      P.ears = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.1, 14), earM); e.position.set(s * 0.085, 0.13, -0.01); e.rotation.z = s * -0.35; e.userData.z0 = e.rotation.z; head.add(e); const i = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.06, 10), inM); i.position.set(0, -0.012, 0.022); e.add(i); return e; });
      head.add(sph(0.06, std(0xfff1dc, 0.8), [0, -0.05, 0.11], [1.3, 0.8, 0.8], 16));
      head.add(sph(0.018, std(0xff8fa3, 0.4), [0, -0.025, 0.165], [1.2, 0.8, 0.8], 10));
      const wm = std(0x5a4030, 0.5);
      for (const s of [-1, 1]) for (const k of [-1, 1]) { const w = cyl(0.002, 0.002, 0.12, wm, [s * 0.09, -0.045 + k * 0.012, 0.13]); w.rotation.z = Math.PI / 2 + k * 0.12 * s; head.add(w); }
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.3, -0.22);
      P.tail.add(tube([[0, 0, 0], [0, 0.08, -0.08], [0, 0.22, -0.1], [0.03, 0.32, -0.04]], 0.028, std(0xf2a045, 0.7)));
      P.root.add(P.tail);
    },
  });
  return P;
}
function dog() {
  const P = critter({
    color: 0xb9814f, belly: 0xf6e2c6, body: [0.18, 0.16, 0.26], bodyY: 0.27, headPos: [0, 0.47, 0.2], headR: 0.15,
    eye: { r: 0.035, spread: 0.06, y: 0.03, z: 0.115, lid: 0xa06e40 }, legPos: [[-0.1, 0.15], [0.1, 0.15], [-0.1, -0.15], [0.1, -0.15]], legTop: 0.19, legR: 0.045, foot: 0xf6e2c6,
    h: 0.66, w: 0.44, ringY: 0.24, tailSpeed: 12, tailSwing: 0.6,
    extras: ({ head, P }) => {
      const earM = std(0x7a4f2c, 0.75);
      P.ears = [-1, 1].map(s => { const e = sph(0.07, earM, [s * 0.13, 0.02, -0.01], [0.5, 1.2, 0.9], 16); e.rotation.z = s * 0.25; e.userData.z0 = e.rotation.z; head.add(e); return e; });
      head.add(sph(0.075, std(0xf6e2c6, 0.8), [0, -0.05, 0.12], [1.1, 0.8, 1.0], 18));
      head.add(sph(0.03, std(0x231a16, 0.3), [0, -0.02, 0.19], [1.3, 0.9, 0.9], 12));
      const tongue = sph(0.03, std(0xff7f92, 0.5), [0, -0.11, 0.16], [1, 0.4, 1.2], 12); head.add(tongue);
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.33, -0.24);
      P.tail.add(tube([[0, 0, 0], [0, 0.07, -0.05], [0, 0.15, -0.06]], 0.03, std(0xb9814f, 0.7)));
      P.root.add(P.tail);
    },
  });
  return P;
}
function cow() {
  const P = critter({
    color: 0xfbfaf5, body: [0.26, 0.21, 0.36], bodyY: 0.42, headPos: [0, 0.62, 0.33], headR: 0.16, headScale: [1, 1.05, 1.05],
    eye: { r: 0.036, spread: 0.075, y: 0.04, z: 0.115, lid: 0x333333 }, legPos: [[-0.14, 0.22], [0.14, 0.22], [-0.14, -0.22], [0.14, -0.22]], legTop: 0.3, legR: 0.055, foot: 0x3a2f2a,
    h: 0.92, w: 0.6, ringY: 0.38, tailSpeed: 3, tailSwing: 0.3,
    extras: ({ body, head, P }) => {
      const patch = std(0x2a2422, 0.8);
      for (const [x, y, z, s] of [[0.2, 0.47, 0.05, 0.13], [-0.18, 0.4, -0.15, 0.12], [0.1, 0.55, -0.22, 0.1], [-0.22, 0.5, 0.18, 0.08]]) { const m = sph(s, patch, [x, y, z], [0.5, 0.8, 1], 16); m.position.multiplyScalar(1.0); body.add(m); }
      head.add(sph(0.1, std(0xffb6c1, 0.6), [0, -0.08, 0.1], [1.2, 0.8, 0.9], 18));
      for (const s of [-1, 1]) head.add(sph(0.014, std(0x6b3a40, 0.5), [s * 0.04, -0.07, 0.19], [1, 1, 1], 8));
      const hornM = std(0xf3e3b8, 0.5);
      for (const s of [-1, 1]) { const h = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.09, 10), hornM); h.position.set(s * 0.08, 0.15, -0.02); h.rotation.z = s * -0.5; head.add(h); }
      P.ears = [-1, 1].map(s => { const e = sph(0.06, std(0xfbfaf5, 0.7), [s * 0.17, 0.06, -0.02], [1.4, 0.5, 0.8], 14); e.rotation.z = s * -0.2; e.userData.z0 = e.rotation.z; head.add(e); return e; });
      const bell = sph(0.04, std(0xe8b53a, 0.3, { metalness: 0.6 }), [0, 0.47, 0.4], [1, 1, 1], 14); body.add(bell);
      addAt(body, new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 8, 30), std(0xd23a3a, 0.6)), [0, 0.52, 0.36], [0.9, 0, 0]);
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.55, -0.36);
      P.tail.add(tube([[0, 0, 0], [0, -0.12, -0.04], [0, -0.3, -0.05]], 0.012, std(0xfbfaf5, 0.7)));
      P.tail.add(sph(0.035, patch, [0, -0.32, -0.05], [1, 1.5, 1], 10));
      P.root.add(P.tail);
    },
  });
  return P;
}
function duck() {
  const P = critter({
    color: 0xffd23f, body: [0.17, 0.14, 0.21], bodyY: 0.16, headPos: [0, 0.38, 0.12], headR: 0.12,
    eye: { r: 0.03, spread: 0.055, y: 0.03, z: 0.09, lid: 0xe8b82a }, legPos: [], legTop: 0, legR: 0.03,
    h: 0.52, w: 0.36, ringY: 0.12, floats: true,
    extras: ({ body, head, P }) => {
      const bill = std(0xff8a2a, 0.45);
      head.add(sph(0.06, bill, [0, -0.025, 0.12], [1.15, 0.35, 1.1], 16));
      head.add(sph(0.05, bill, [0, -0.045, 0.11], [1.0, 0.3, 1.0], 16));
      P.wing = sph(0.08, std(0xf7c52a, 0.7), [0.15, 0.18, -0.02], [0.35, 0.8, 1.2], 14); body.add(P.wing);
      body.add(sph(0.08, std(0xf7c52a, 0.7), [-0.15, 0.18, -0.02], [0.35, 0.8, 1.2], 14));
      const tail = sph(0.06, std(0xffd23f, 0.7), [0, 0.24, -0.2], [0.8, 0.6, 1], 12); tail.rotation.x = -0.6; body.add(tail);
      for (const s of [-1, 1]) body.add(sph(0.045, bill, [s * 0.07, 0.01, 0.05], [1, 0.25, 1.4], 12));
    },
  });
  return P;
}
function hen() {
  const P = critter({
    color: 0xfaf6ef, body: [0.16, 0.15, 0.19], bodyY: 0.28, headPos: [0, 0.5, 0.1], headR: 0.1,
    eye: { r: 0.026, spread: 0.06, y: 0.02, z: 0.06, lid: 0xd9d2c6, side: false }, legPos: [[-0.06, 0.0], [0.06, 0.0]], legTop: 0.15, legR: 0.016, legColor: 0xf2b13a, foot: 0xf2b13a,
    h: 0.66, w: 0.34, ringY: 0.26,
    extras: ({ body, head, P }) => {
      const red = std(0xe23b3b, 0.5);
      for (const [x, y, z, r] of [[0, 0.11, 0.0, 0.035], [0, 0.12, 0.04, 0.03], [0, 0.11, -0.04, 0.03]]) head.add(sph(r, red, [x, y, z], [0.6, 1, 1], 10));
      head.add(sph(0.025, red, [0, -0.07, 0.07], [0.6, 1.3, 0.8], 10));
      const beak = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.06, 10), std(0xf2b13a, 0.4)); beak.rotation.x = Math.PI / 2; beak.position.set(0, -0.02, 0.11); head.add(beak);
      P.wing = sph(0.08, std(0xf0e8dc, 0.7), [0.14, 0.3, -0.02], [0.35, 0.8, 1.2], 14); body.add(P.wing);
      body.add(sph(0.08, std(0xf0e8dc, 0.7), [-0.14, 0.3, -0.02], [0.35, 0.8, 1.2], 14));
      const tailM = std(0x8a5a2c, 0.7);
      for (let k = 0; k < 4; k++) { const f = sph(0.08, tailM, [0, 0.4 + k * 0.03, -0.18], [0.25, 1, 0.5], 10); f.rotation.x = -0.4 - k * 0.2; f.rotation.z = (k - 1.5) * 0.25; body.add(f); }
    },
  });
  return P;
}
function fish() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // an orange tropical fish with two blue bands, the bands painted on (the body's poles lie along z)
  const [c, g] = makeCanvas(256, 256);
  g.fillStyle = '#ff8a1e'; g.fillRect(0, 0, 256, 256);
  g.fillStyle = '#2f6bff'; g.fillRect(0, 92, 256, 22); g.fillRect(0, 150, 256, 18);
  g.fillStyle = '#ffffff'; g.fillRect(0, 114, 256, 6); g.fillRect(0, 144, 256, 6);
  const geo = new THREE.SphereGeometry(1, 32, 24); geo.rotateX(Math.PI / 2);
  const bm = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.45 })); bm.position.y = 0.2; bm.scale.set(0.13, 0.15, 0.24); body.add(bm);
  const fin = std(0xffc23c, 0.5);
  const tail = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.14, 4), fin); tail.rotation.x = -Math.PI / 2; tail.scale.set(0.25, 1, 1.2); tail.position.set(0, 0.2, -0.28); body.add(tail);
  const dorsal = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 4), fin); dorsal.scale.set(0.2, 1, 1.4); dorsal.position.set(0, 0.36, -0.02); body.add(dorsal);
  for (const sx of [-1, 1]) { const pf = sph(0.04, fin, [sx * 0.12, 0.15, 0.04], [0.3, 0.6, 1.2], 10); pf.rotation.y = sx * 0.5; body.add(pf); }
  const head = new THREE.Group(); head.position.set(0, 0.22, 0.1); body.add(head);
  const ey = eyes(head, { r: 0.032, spread: 0.105, y: 0.01, z: 0.04, lid: 0xe07010, side: true });
  head.add(sph(0.02, std(0x8a3a10, 0.5), [0, -0.05, 0.13], [1.2, 0.6, 0.5], 10));
  shadowAll(root);
  const P = { root, body, head, kind: 'animal', h: 0.42, w: 0.3, d: 0.55, turn: 1.25, ringY: 0.2, floats: true };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => { ey.set(blink, look); tail.rotation.y = Math.sin(t * 9) * 0.5; body.rotation.y = Math.sin(t * 2) * 0.08; if (P.ringMesh) P.ringMesh.visible = ring; };
  return P;
}
function elephant() {
  const grey = 0xa5afc4;
  const P = critter({
    color: grey, body: [0.27, 0.24, 0.33], bodyY: 0.42, headPos: [0, 0.66, 0.3], headR: 0.21,
    eye: { r: 0.034, spread: 0.09, y: 0.05, z: 0.18, lid: 0x8a93a8 }, legPos: [[-0.15, 0.18], [0.15, 0.18], [-0.15, -0.18], [0.15, -0.18]], legTop: 0.28, legR: 0.075, foot: 0xd9dde6,
    h: 0.98, w: 0.75, ringY: 0.38, tailSpeed: 3, tailSwing: 0.3,
    extras: ({ head, P }) => {
      const earM = std(0x96a0b6, 0.75), inM = std(0xffc2cf, 0.7);
      P.ears = [-1, 1].map(s => { const e = new THREE.Group(); e.position.set(s * 0.2, 0.02, -0.04); e.rotation.y = s * 0.5; e.userData.z0 = 0; head.add(e); e.add(sph(0.16, earM, [s * 0.08, 0, 0], [1, 1.1, 0.18], 22)); e.add(sph(0.12, inM, [s * 0.08, 0, 0.02], [1, 1.05, 0.1], 18)); return e; });
      head.add(tube([[0, -0.04, 0.17], [0, -0.14, 0.24], [0, -0.26, 0.25], [0, -0.33, 0.2], [0, -0.3, 0.14]], 0.045, std(grey, 0.7)));
      for (const sx of [-1, 1]) head.add(sph(0.03, std(0xffb6c1, 0.6), [sx * 0.12, -0.07, 0.15], [1, 0.7, 0.5], 10));
      // a little gold forehead ornament, a Kerala festival touch
      const gold = std(0xf0b93a, 0.25, { metalness: 0.7 });
      const orn = new THREE.Mesh(new THREE.CircleGeometry(0.05, 6), gold); orn.position.set(0, 0.13, 0.17); orn.rotation.x = -0.4; head.add(orn);
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.5, -0.33);
      P.tail.add(tube([[0, 0, 0], [0, -0.08, -0.04], [0, -0.2, -0.04]], 0.015, std(grey, 0.7)));
      P.root.add(P.tail);
    },
  });
  return P;
}
function sheep() {
  const S = makeSheep();
  const P = { root: S.root, head: S.head, kind: 'animal', h: 0.78, w: 0.6, ringY: 0.32, floats: false, sheep: S };
  P.set = ({ t = 0, blink = 0, wave = 0, look = [0, 0], ear = 0, ring = false } = {}) => S.set({ t, blink, wave, look, ear, ringOn: ring });
  P.ringMesh = S.ring; P.ringW = 0.88;
  return P;
}

// ---------------------------------------------------------------- things
function ball() {
  const [c, g] = makeCanvas(512, 256);
  const cols = ['#FF4F70', '#FFFFFF', '#FFC23C', '#FFFFFF', '#2F6BFF', '#FFFFFF'];
  cols.forEach((col, i) => { g.fillStyle = col; g.fillRect(i * 512 / 6, 0, 512 / 6 + 1, 256); });
  g.fillStyle = '#ffffff'; g.fillRect(0, 0, 512, 22); g.fillRect(0, 234, 512, 22);
  const root = new THREE.Group();
  const b = new THREE.Mesh(new THREE.SphereGeometry(0.2, 40, 28), new THREE.MeshPhysicalMaterial({ map: canvasTex(c), roughness: 0.3, clearcoat: 0.8 })); b.position.y = 0.2; root.add(b);
  shadowAll(root);
  const P = { root, kind: 'thing', h: 0.4, w: 0.4, ringY: 0.2, floats: true };
  P.set = ({ t = 0 } = {}) => { b.rotation.y = t * 0.6; b.rotation.z = Math.sin(t * 1.3) * 0.15; };
  return P;
}
function kite() {
  const root = new THREE.Group(), k = new THREE.Group(); k.position.y = 0.55; root.add(k);
  const [c, g] = makeCanvas(256, 320);
  g.fillStyle = '#FF4F70'; g.beginPath(); g.moveTo(128, 0); g.lineTo(256, 120); g.lineTo(128, 120); g.closePath(); g.fill();
  g.fillStyle = '#FFC23C'; g.beginPath(); g.moveTo(128, 0); g.lineTo(0, 120); g.lineTo(128, 120); g.closePath(); g.fill();
  g.fillStyle = '#2F6BFF'; g.beginPath(); g.moveTo(0, 120); g.lineTo(128, 320); g.lineTo(128, 120); g.closePath(); g.fill();
  g.fillStyle = '#22B573'; g.beginPath(); g.moveTo(256, 120); g.lineTo(128, 320); g.lineTo(128, 120); g.closePath(); g.fill();
  const shape = new THREE.Shape(); shape.moveTo(0, 0.25); shape.lineTo(0.2, 0.06); shape.lineTo(0, -0.38); shape.lineTo(-0.2, 0.06); shape.closePath();
  const geo = new THREE.ShapeGeometry(shape); const uv = geo.attributes.uv, pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) + 0.2) / 0.4, (pos.getY(i) + 0.38) / 0.63);
  k.add(new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: canvasTex(c), roughness: 0.7, side: THREE.DoubleSide })));
  const stick = std(0x8a5a2c, 0.6);
  k.add(cyl(0.006, 0.006, 0.63, stick, [0, -0.065, 0.005])); const cross = cyl(0.006, 0.006, 0.4, stick, [0, 0.06, 0.005]); cross.rotation.z = Math.PI / 2; k.add(cross);
  const tailG = new THREE.Group(); tailG.position.set(0, -0.38, 0); k.add(tailG);
  const bows = [];
  for (let i = 0; i < 4; i++) { const bw = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.05, 4), std(['#FF4F70', '#FFC23C', '#2F6BFF', '#22B573'][i], 0.6)); bw.position.set(0, -0.08 - i * 0.09, 0); bw.rotation.z = Math.PI / 2; tailG.add(bw); bows.push(bw); }
  shadowAll(root);
  const P = { root, kind: 'thing', h: 1.0, w: 0.45, ringY: 0.3, floats: false };
  P.set = ({ t = 0 } = {}) => { k.rotation.z = Math.sin(t * 1.4) * 0.15; k.position.x = Math.sin(t * 0.9) * 0.04; bows.forEach((b, i) => { b.position.x = Math.sin(t * 3 + i * 0.8) * 0.03 * (i + 1); }); };
  return P;
}
function mango() {
  const root = new THREE.Group();
  const [c, g] = makeCanvas(256, 256);
  const gr = g.createLinearGradient(0, 0, 256, 256); gr.addColorStop(0, '#ff6a3d'); gr.addColorStop(0.45, '#ffb22c'); gr.addColorStop(1, '#ffd84a');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.16, 36, 26), new THREE.MeshPhysicalMaterial({ map: canvasTex(c), roughness: 0.35, clearcoat: 0.5 }));
  m.scale.set(0.85, 1.15, 0.8); m.rotation.z = 0.25; m.position.y = 0.18; root.add(m);
  root.add(cyl(0.008, 0.01, 0.05, std(0x5a3a1a, 0.7), [-0.04, 0.37, 0]));
  const leaf = sph(0.07, std(0x2e9a4a, 0.5), [0.02, 0.39, 0], [1.4, 0.2, 0.5], 14); leaf.rotation.z = -0.4; root.add(leaf);
  shadowAll(root);
  const P = { root, kind: 'thing', h: 0.42, w: 0.3, ringY: 0.16, floats: true };
  P.set = ({ t = 0 } = {}) => { m.rotation.y = Math.sin(t * 0.8) * 0.2; };
  return P;
}
function coconutTree() {
  const root = new THREE.Group();
  const trunkM = std(0x8a6a48, 0.85);
  const pts = []; for (let i = 0; i <= 10; i++) { const k = i / 10; pts.push([Math.sin(k * 1.3) * 0.35, k * 3.2, 0]); }
  root.add(tube(pts, 0.11, trunkM, 30));
  for (let i = 1; i < 10; i++) { const k = i / 10; const r = new THREE.Mesh(new THREE.TorusGeometry(0.112, 0.012, 6, 20), std(0x6e5236, 0.9)); r.position.set(Math.sin(k * 1.3) * 0.35, k * 3.2, 0); r.rotation.x = Math.PI / 2; root.add(r); }
  const top = new THREE.Vector3(Math.sin(1.3) * 0.35, 3.2, 0);
  const leafM = std(0x2f8f3e, 0.6, { side: THREE.DoubleSide });
  const fronds = [];
  for (let k = 0; k < 9; k++) {
    const a = k / 9 * Math.PI * 2;
    const geo = new THREE.PlaneGeometry(1.6, 0.42, 16, 2);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i) + 0.8, y = p.getY(i); p.setY(i, y * (1 - x / 1.7) * (0.6 + 0.4 * Math.sin(x * 2))); p.setZ(i, -0.35 * x * x); p.setX(i, x); }
    geo.computeVertexNormals();
    const f = new THREE.Mesh(geo, leafM); f.position.copy(top); f.rotation.set(Math.PI / 2 - 0.25, 0, a, 'YXZ'); f.rotation.y = a; root.add(f); fronds.push(f);
  }
  for (const [x, z] of [[0.12, 0.05], [-0.08, 0.1], [0.02, -0.11]]) root.add(sph(0.09, std(0x6b8a2a, 0.6), [top.x + x, top.y - 0.12, z], [1, 1, 1], 16));
  shadowAll(root);
  const P = { root, kind: 'tree', h: 3.6, w: 2.6, ringY: 1.0, floats: false };
  P.set = ({ t = 0 } = {}) => { fronds.forEach((f, i) => { f.rotation.z = Math.sin(t * 1.1 + i) * 0.04; }); };
  return P;
}
function umbrella() {
  const root = new THREE.Group(), top = new THREE.Group(); top.position.y = 0.72; root.add(top);
  const cols = [0xff4f70, 0xffc23c, 0x2f6bff, 0x22b573, 0xff4f70, 0xffc23c, 0x2f6bff, 0x22b573];
  cols.forEach((col, i) => { const seg = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 10, i / 8 * Math.PI * 2, Math.PI * 2 / 8, 0, Math.PI / 2.4), std(col, 0.55, { side: THREE.DoubleSide })); seg.scale.y = 0.55; top.add(seg); });
  top.add(sph(0.025, std(0x333333, 0.4), [0, 0.24, 0], [1, 1, 1], 10));
  root.add(cyl(0.012, 0.012, 0.95, std(0x444444, 0.4, { metalness: 0.5 }), [0, 0.47, 0]));
  const handle = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.014, 8, 20, Math.PI), std(0x8a5a2c, 0.5)); handle.position.set(0.05, 0.0, 0); handle.rotation.z = Math.PI; root.add(handle);
  shadowAll(root);
  const P = { root, kind: 'thing', h: 1.0, w: 0.85, ringY: 0.4, floats: false };
  P.set = ({ t = 0 } = {}) => { top.rotation.y = t * 0.3; root.rotation.z = Math.sin(t * 1.2) * 0.04; };
  return P;
}
// a Kerala country boat (vallam): a long wooden canoe with raised ends, a yellow rim and two planks; rider stands mid-boat
function boat() {
  const root = new THREE.Group();
  const L = 2.0, W = 0.42, D = 0.22, nu = 40, nv = 16;
  const geo = new THREE.BufferGeometry(), pos = [], idx = [];
  for (let i = 0; i <= nu; i++) {
    const u = i / nu, x = (u - 0.5) * L, wid = Math.pow(Math.sin(Math.PI * u), 0.55) * W / 2, rise = 0.18 * Math.pow(2 * u - 1, 6);
    for (let j = 0; j <= nv; j++) { const a = Math.PI * j / nv; pos.push(x, -Math.sin(a) * D * Math.pow(Math.sin(Math.PI * u), 0.4) + rise + D, Math.cos(a) * wid); }
  }
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { const a = i * (nv + 1) + j, b = a + nv + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
  root.add(new THREE.Mesh(geo, std(0x7a4a26, 0.6, { side: THREE.DoubleSide })));
  const rimPts = []; for (let i = 0; i <= nu; i++) { const u = i / nu; rimPts.push([(u - 0.5) * L, D + 0.18 * Math.pow(2 * u - 1, 6), Math.pow(Math.sin(Math.PI * u), 0.55) * W / 2]); }
  root.add(tube(rimPts, 0.016, std(0xffc23c, 0.5), 60));
  root.add(tube(rimPts.map(([x, y, z]) => [x, y, -z]), 0.016, std(0xffc23c, 0.5), 60));
  for (const x of [-0.45, 0.45]) addAt(root, new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, W * 0.9), std(0x9a6a3a, 0.7)), [x, D * 0.85, 0]);
  root.rotation.y = 0;
  shadowAll(root);
  const P = { root, kind: 'vehicle', h: 0.4, w: L, d: W, turn: 0.35, ringY: 0.2, floats: true, seat: new THREE.Vector3(0.0, D * 0.55, 0) };
  P.set = () => {};
  return P;
}
// a toy bus (no brand): red below, cream above, windows, round wheels; a rider stands on the roof
function bus() {
  const root = new THREE.Group();
  const round = (w, h, d, r, mat, p) => { const s = new THREE.Shape(); s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2); s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2); const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3 }); g.translate(0, 0, -d / 2); const m = new THREE.Mesh(g, mat); m.position.set(...p); return m; };
  root.add(round(1.9, 0.38, 0.72, 0.1, std(0xe63c3c, 0.45), [0, 0.38, 0]));
  root.add(round(1.9, 0.42, 0.72, 0.14, std(0xfff1d6, 0.45), [0, 0.76, 0]));
  const glass = std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.25 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) addAt(root, new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.2, 0.02), glass), [-0.68 + i * 0.32, 0.8, s * 0.385]);
  addAt(root, new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.22, 0.6), glass), [0.975, 0.8, 0]);
  for (const s of [-1, 1]) root.add(sph(0.04, std(0xfff6c0, 0.2, { emissive: 0xffe680, emissiveIntensity: 0.6 }), [0.97, 0.36, s * 0.24], [0.4, 1, 1], 12));
  const wheels = [];
  for (const x of [-0.6, 0.6]) for (const s of [-1, 1]) { const w = new THREE.Group(); w.position.set(x, 0.17, s * 0.36); const t = cyl(0.17, 0.17, 0.12, std(0x222222, 0.8), [0, 0, 0], 24); t.rotation.x = Math.PI / 2; w.add(t); const h = cyl(0.07, 0.07, 0.13, std(0xcccccc, 0.3, { metalness: 0.5 }), [0, 0, 0], 16); h.rotation.x = Math.PI / 2; w.add(h); root.add(w); wheels.push(w); }
  shadowAll(root);
  const P = { root, kind: 'vehicle', h: 1.0, w: 1.95, d: 0.78, turn: 0.55, ringY: 0.5, floats: false, seat: new THREE.Vector3(0.1, 1.0, 0) };
  P.set = ({ t = 0, moving = 0 } = {}) => { wheels.forEach(w => { w.rotation.z = -t * 5 * moving; }); root.children[0].position.y = 0.38 + Math.abs(Math.sin(t * 9)) * 0.006 * moving; };
  return P;
}
function ship() {
  const S = makeShip();
  const P = { root: S.root, kind: 'vehicle', h: 1.15, w: 2.3, d: 0.62, turn: 0.5, ringY: 0.3, floats: true, seat: new THREE.Vector3(0.45, S.deckY - 0.02, 0), ship: S };
  P.set = ({ t = 0 } = {}) => { S.flag.rotation.y = Math.sin(t * 7) * 0.35; };
  return P;
}

// ================================================================ the words the story sounds start with (2026-11-28)
// The hook's prop should start with the story's sound: for a, the cat (a in the middle, k first) was the only prop, and
// a parent heard "a..." over a cat as the cat's sound. Same build as the props above: soft rounded shapes, the kit's
// eyes on the animals and the fruit, a ring on the sea for what does not float, no lights of their own.

// a body of revolution from [radius, height] pairs, smooth (fruit, the rocket)
const lathe = (pts, mat, seg = 32) => new THREE.Mesh(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg), mat);
// a vertical gradient texture (bottom colour first), for fruit skins on a lathe (v runs up the profile)
function vgrad(stops, w = 16, h = 128) {
  const [c, g] = makeCanvas(w, h); const gr = g.createLinearGradient(0, h, 0, 0);
  stops.forEach(([k, col]) => gr.addColorStop(k, col)); g.fillStyle = gr; g.fillRect(0, 0, w, h); return canvasTex(c);
}
// a face on a round thing: the kit's eyes on its front at height y, depth z (fruit)
function frontFace(parent, y, z, { r = 0.03, spread = 0.055, lid = 0x8a2a20 } = {}) {
  const head = new THREE.Group(); head.position.set(0, y, z); parent.add(head);
  return { head, ey: eyes(head, { r, spread, y: 0, z: 0, lid }) };
}

function apple() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  // round, a little wider at the shoulders, a dimple where the stem goes and a softer one underneath
  const R = 0.19, pts = [];
  for (let i = 0; i <= 28; i++) {
    const a = i / 28 * Math.PI, s = Math.sin(a), k = 1 - s;
    pts.push([R * s * (1 + 0.07 * Math.sin(a * 1.6)), R * 0.92 * -Math.cos(a) + (a > Math.PI / 2 ? -0.05 * Math.pow(k, 5) : 0.02 * Math.pow(k, 5))]);
  }
  const skin = new THREE.MeshPhysicalMaterial({ map: vgrad([[0, '#a80d22'], [0.45, '#e2233a'], [0.85, '#f2453f'], [1, '#f7c14a']]), roughness: 0.32, clearcoat: 0.6 });
  const m = lathe(pts, skin, 36); m.position.y = R * 0.92 + 0.005; body.add(m);
  const top = R * 1.84 - 0.04;
  body.add(tube([[0, top, 0], [0.005, top + 0.05, 0], [0.025, top + 0.09, 0]], 0.011, std(0x5a3a1a, 0.7), 8));
  const leaf = sph(0.06, std(0x34a853, 0.5), [0.07, top + 0.07, 0], [1.4, 0.18, 0.6], 14); leaf.rotation.z = -0.5; body.add(leaf);
  const { head, ey } = frontFace(body, R * 1.02, R * 0.93, { r: 0.034, spread: 0.06, lid: 0x9a1424 });
  shadowAll(root);
  const P = { root, body, head, kind: 'thing', h: 0.44, w: 0.42, ringY: 0.17, floats: true };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); head.rotation.set(-look[1] * 0.15, look[0] * 0.25, 0);
    body.rotation.z = Math.sin(t * 1.5) * 0.05; body.scale.y = 1 + Math.sin(t * 3) * 0.012;
    if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}
function ant() {
  // a toy ant seen side on (turn): a big round head with the eyes, a small middle, a round back; six thin legs, two
  // feelers. Dark purple-brown like the app's ant picture, glossy so it reads in shade
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const shell = new THREE.MeshPhysicalMaterial({ color: 0x3b2c4a, roughness: 0.35, clearcoat: 0.7 }), legM = std(0x2a2034, 0.5);
  const Y = 0.17;
  body.add(sph(0.13, shell, [0, Y + 0.02, -0.17], [0.95, 0.85, 1.15], 28));    // back
  body.add(sph(0.07, shell, [0, Y, 0.0], [0.9, 0.85, 1.1], 20));               // middle
  const head = new THREE.Group(); head.position.set(0, Y + 0.06, 0.15); body.add(head);
  head.add(sph(0.11, shell, [0, 0, 0], [1, 0.95, 0.95], 28));
  head.add(sph(0.04, std(0x5a4870, 0.5), [0, -0.05, 0.085], [1.4, 0.7, 0.8], 12));   // muzzle
  const ey = eyes(head, { r: 0.036, spread: 0.05, y: 0.02, z: 0.085, lid: 0x2a2034 });
  const feelers = [-1, 1].map(s => { const f = new THREE.Group(); f.position.set(s * 0.04, 0.08, 0.03); head.add(f); f.add(tube([[0, 0, 0], [s * 0.03, 0.08, 0.02], [s * 0.07, 0.13, 0.08]], 0.008, legM, 10)); f.add(sph(0.018, shell, [s * 0.07, 0.13, 0.08], [1, 1, 1], 10)); return f; });
  // legs: three a side from the middle, bent at the knee, feet on the ground
  const legs = [];
  for (const s of [-1, 1]) for (const [z, sw] of [[0.05, 0.5], [0.0, 0.0], [-0.05, -0.5]]) {
    const L = new THREE.Group(); L.position.set(s * 0.05, Y, z); body.add(L);
    L.add(tube([[0, 0, 0], [s * 0.075, 0.02, sw * 0.08], [s * 0.11, -Y + 0.01, sw * 0.14]], 0.014, legM, 10));
    L.add(sph(0.02, legM, [s * 0.11, -Y + 0.014, sw * 0.14], [1.2, 0.6, 1.4], 8));
    legs.push(L);
  }
  shadowAll(root);
  const P = { root, body, head, legs, kind: 'animal', h: 0.46, w: 0.36, d: 0.66, turn: 0.95, ringY: 0.15, floats: false };
  P.set = ({ t = 0, blink = 0, wave = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look);
    head.rotation.set(-look[1] * 0.3, look[0] * 0.5, Math.sin(t * 1.6) * 0.06);
    feelers.forEach((f, i) => { f.rotation.x = Math.sin(t * 4 + i * 1.7) * 0.18; f.rotation.z = Math.sin(t * 3 + i) * 0.1; });
    legs.forEach((l, i) => { l.rotation.x = Math.sin(t * 2 + i) * 0.04; });
    if (wave) legs[3].rotation.set(-wave * 1.4, 0, wave * (0.4 + 0.3 * Math.sin(t * 11)));   // a front leg (its own right)
    body.position.y = Math.sin(t * 2.2) * 0.004;
    if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}

// a rounded box (an extruded rounded rectangle, depth along z): the van and the train
function rbox3(w, h, d, r, mat) {
  const s = new THREE.Shape();
  s.moveTo(-w / 2 + r, -h / 2); s.lineTo(w / 2 - r, -h / 2); s.quadraticCurveTo(w / 2, -h / 2, w / 2, -h / 2 + r); s.lineTo(w / 2, h / 2 - r); s.quadraticCurveTo(w / 2, h / 2, w / 2 - r, h / 2);
  s.lineTo(-w / 2 + r, h / 2); s.quadraticCurveTo(-w / 2, h / 2, -w / 2, h / 2 - r); s.lineTo(-w / 2, -h / 2 + r); s.quadraticCurveTo(-w / 2, -h / 2, -w / 2 + r, -h / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.02, bevelSegments: 3, curveSegments: 6 }); g.translate(0, 0, -d / 2);
  return new THREE.Mesh(g, mat);
}
// stripes as a texture: bands across u (vertical on a sphere seen from the side) or across v
function stripes(colA, colB, n, { across = 'u', w = 256, h = 256, wobble = 0 } = {}) {
  const [c, g] = makeCanvas(w, h); g.fillStyle = colA; g.fillRect(0, 0, w, h); g.fillStyle = colB;
  for (let i = 0; i < n; i++) {
    g.beginPath();
    if (across === 'u') { const x = (i + 0.25) * w / n, bw = w / n * 0.45; for (let y = 0; y <= h; y += 8) g.lineTo(x + Math.sin(y * 0.05 + i) * wobble, y); for (let y = h; y >= 0; y -= 8) g.lineTo(x + bw + Math.sin(y * 0.05 + i + 1) * wobble, y); }
    else { const y = (i + 0.25) * h / n, bh = h / n * 0.45; g.rect(0, y, w, bh); }
    g.fill();
  }
  return canvasTex(c);
}
// wheels for the toy vehicles: a dark tyre and a light hub, axle along z
function wheel(r, mat = std(0x222222, 0.8)) {
  const w = new THREE.Group(); const t = cyl(r, r, r * 0.6, mat, [0, 0, 0], 20); t.rotation.x = Math.PI / 2; w.add(t);
  const h = cyl(r * 0.45, r * 0.45, r * 0.65, std(0xd8d8d8, 0.3, { metalness: 0.4 }), [0, 0, 0], 14); h.rotation.x = Math.PI / 2; w.add(h); return w;
}

function pig() {
  const pink = 0xf6a9b9;
  return critter({
    color: pink, body: [0.2, 0.17, 0.27], bodyY: 0.26, headPos: [0, 0.42, 0.22], headR: 0.15,
    eye: { r: 0.033, spread: 0.06, y: 0.04, z: 0.12, lid: 0xe08a9c }, legPos: [[-0.1, 0.15], [0.1, 0.15], [-0.1, -0.15], [0.1, -0.15]], legTop: 0.17, legR: 0.045, foot: 0xd9788c,
    h: 0.62, w: 0.46, ringY: 0.24, tailSpeed: 5, tailSwing: 0.5,
    extras: ({ head, P }) => {
      const snout = cyl(0.065, 0.07, 0.06, std(0xf28da3, 0.6), [0, -0.035, 0.14], 20); snout.rotation.x = Math.PI / 2; head.add(snout);
      for (const s of [-1, 1]) head.add(sph(0.014, std(0xb5546b, 0.6), [s * 0.025, -0.035, 0.172], [1, 1.3, 0.6], 8));
      for (const s of [-1, 1]) head.add(sph(0.03, std(0xff8fa8, 0.7), [s * 0.1, -0.05, 0.09], [1, 0.7, 0.5], 10));
      P.ears = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.1, 3), std(pink, 0.7)); e.position.set(s * 0.09, 0.12, 0.0); e.rotation.set(0.5, 0, s * -0.35); e.userData.z0 = e.rotation.z; head.add(e); return e; });
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.32, -0.26);
      const tp = []; for (let i = 0; i <= 16; i++) { const a = i / 16 * Math.PI * 3; tp.push([Math.cos(a) * 0.03, 0.02 + i * 0.004, -i * 0.006 - Math.sin(a) * 0.03]); }
      P.tail.add(tube(tp, 0.009, std(pink, 0.7), 30)); P.root.add(P.tail);
    },
  });
}
function parrot() {
  // a green Kerala parakeet: a red hooked beak, a dark ring at the neck, a long tail
  const green = 0x2fbf55;
  return critter({
    color: green, belly: 0x9be36b, body: [0.13, 0.17, 0.13], bodyY: 0.32, headPos: [0, 0.55, 0.04], headR: 0.11,
    eye: { r: 0.03, spread: 0.055, y: 0.02, z: 0.08, lid: 0x22994a }, legPos: [[-0.05, 0.0], [0.05, 0.0]], legTop: 0.16, legR: 0.016, legColor: 0x8a8f99, foot: 0x8a8f99,
    h: 0.7, w: 0.3, ringY: 0.26,
    extras: ({ body, head, P }) => {
      const red = std(0xe8302a, 0.4);
      const upper = sph(0.04, red, [0, -0.02, 0.1], [0.75, 1, 1.1], 14); head.add(upper);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.05, 12), red); tip.position.set(0, -0.055, 0.12); tip.rotation.x = Math.PI * 0.85; head.add(tip);
      head.add(sph(0.025, std(0x7a1a1a, 0.5), [0, -0.05, 0.085], [0.7, 0.6, 0.8], 10));
      addAt(body, new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.009, 8, 28), std(0x1f2a24, 0.6)), [0, 0.47, 0.01], [Math.PI / 2 - 0.2, 0, 0]);   // the neck ring
      P.wing = sph(0.08, std(0x22a046, 0.7), [0.12, 0.34, -0.02], [0.3, 0.95, 0.7], 14); body.add(P.wing);
      body.add(sph(0.08, std(0x22a046, 0.7), [-0.12, 0.34, -0.02], [0.3, 0.95, 0.7], 14));
      for (const [s, len] of [[-1, 0.26], [1, 0.3]]) { const f = sph(0.05, std(0x1f9a8a, 0.6), [s * 0.02, 0.12, -0.15], [0.35, 1, 0.3 + len], 12); f.rotation.x = 0.7; body.add(f); }
    },
  });
}
function octopus() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const skin = std(0xb36ad9, 0.5), under = std(0xe3b6f2, 0.6);
  const head = new THREE.Group(); head.position.set(0, 0.3, 0); body.add(head);
  head.add(sph(0.18, skin, [0, 0.04, -0.02], [1, 1.12, 1], 32));
  for (const s of [-1, 1]) head.add(sph(0.03, std(0xff8fc0, 0.7), [s * 0.1, -0.05, 0.15], [1, 0.7, 0.5], 10));
  const ey = eyes(head, { r: 0.04, spread: 0.065, y: 0.0, z: 0.15, lid: 0x9a52bf });
  // eight arms from under the head, out along the ground, the tips curling up
  const arms = [];
  for (let k = 0; k < 8; k++) {
    const a = (k + 0.5) / 8 * Math.PI * 2, arm = new THREE.Group(); arm.position.set(0, 0.17, 0); arm.rotation.y = a; body.add(arm);
    const pts = [[0, 0, 0.06], [0, -0.1, 0.13], [0, -0.15, 0.22], [0, -0.14, 0.3], [0, -0.09, 0.33], [0, -0.06, 0.29]];
    arm.add(tube(pts, 0.03, skin, 20)); arm.add(sph(0.026, under, [0, -0.06, 0.29], [1, 1, 1], 10));
    arms.push(arm);
  }
  shadowAll(root);
  const P = { root, body, head, kind: 'animal', h: 0.54, w: 0.62, ringY: 0.2, floats: true };
  P.set = ({ t = 0, blink = 0, wave = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); head.rotation.set(-look[1] * 0.2, look[0] * 0.35, Math.sin(t * 1.4) * 0.05);
    arms.forEach((a, i) => { a.rotation.x = Math.sin(t * 2 + i * 0.8) * 0.08; });
    if (wave) arms[1].rotation.x = -wave * (0.9 + 0.2 * Math.sin(t * 9));
    head.position.y = 0.3 + Math.sin(t * 2) * 0.008;
    if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}
function orange() {
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const [c, g] = makeCanvas(128, 128); g.fillStyle = '#ff9a1f'; g.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 260; i++) { g.fillStyle = `rgba(${200 + (i % 3) * 20},${100 + (i % 5) * 10},20,0.35)`; g.beginPath(); g.arc((i * 37) % 128, (i * 61) % 128, 1.5, 0, 7); g.fill(); }
  const R = 0.18, m = new THREE.Mesh(new THREE.SphereGeometry(R, 36, 26), new THREE.MeshPhysicalMaterial({ map: canvasTex(c), roughness: 0.55, clearcoat: 0.3 }));
  m.scale.set(1, 0.92, 1); m.position.y = R * 0.92; body.add(m);
  body.add(sph(0.018, std(0x5a7a2a, 0.7), [0, R * 1.84, 0], [1, 0.5, 1], 8));
  const leaf = sph(0.055, std(0x2e9a4a, 0.5), [0.05, R * 1.86, 0], [1.4, 0.18, 0.6], 12); leaf.rotation.z = -0.3; body.add(leaf);
  const { head, ey } = frontFace(body, R, R * 0.96, { r: 0.034, spread: 0.06, lid: 0xd97a10 });
  shadowAll(root);
  const P = { root, body, head, kind: 'thing', h: 0.4, w: 0.38, ringY: 0.16, floats: true };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); head.rotation.set(-look[1] * 0.15, look[0] * 0.25, 0);
    body.rotation.z = Math.sin(t * 1.3) * 0.05; if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}
function rabbit() {
  const fur = 0xf3efe8;
  return critter({
    color: fur, belly: 0xffffff, body: [0.17, 0.17, 0.19], bodyY: 0.2, headPos: [0, 0.42, 0.1], headR: 0.13, headScale: [1, 0.95, 0.95],
    eye: { r: 0.032, spread: 0.055, y: 0.03, z: 0.1, lid: 0xd8d0c4 }, legPos: [[-0.07, 0.13], [0.07, 0.13]], legTop: 0.12, legR: 0.035, foot: 0xffffff,
    h: 0.78, w: 0.38, ringY: 0.18,
    extras: ({ body, head, P }) => {
      head.add(sph(0.018, std(0xff8fa8, 0.5), [0, -0.025, 0.125], [1.2, 0.8, 0.8], 10));
      head.add(sph(0.05, std(0xffffff, 0.8), [0, -0.055, 0.09], [1.3, 0.8, 0.8], 14));
      for (const s of [-1, 1]) head.add(sph(0.025, std(0xffb3c1, 0.7), [s * 0.085, -0.04, 0.075], [1, 0.7, 0.5], 10));
      P.ears = [-1, 1].map(s => {
        const e = new THREE.Group(); e.position.set(s * 0.05, 0.1, -0.01); e.rotation.z = s * -0.15; e.userData.z0 = e.rotation.z; head.add(e);
        const o = new THREE.Mesh(new THREE.CapsuleGeometry(0.035, 0.18, 6, 14), std(fur, 0.7)); o.position.y = 0.12; o.scale.z = 0.55; e.add(o);
        const i = new THREE.Mesh(new THREE.CapsuleGeometry(0.02, 0.15, 6, 10), std(0xffb3c1, 0.7)); i.position.set(0, 0.12, 0.012); i.scale.z = 0.4; e.add(i); return e;
      });
      for (const s of [-1, 1]) body.add(sph(0.06, std(fur, 0.75), [s * 0.11, 0.05, 0.03], [0.8, 0.45, 1.5], 14));   // big hind feet
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.17, -0.19); P.tail.add(sph(0.05, std(0xffffff, 0.9), [0, 0, 0], [1, 1, 1], 12)); P.root.add(P.tail);
    },
  });
}
function rocket() {
  // a toy rocket standing on three fins: white, a red nose and band, a round blue window
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const white = new THREE.MeshPhysicalMaterial({ color: 0xf7f7f2, roughness: 0.35, clearcoat: 0.6 }), red = std(0xe63c3c, 0.4);
  const R = 0.14, H = 0.62, y0 = 0.16;
  // the profile: a slight taper at the bottom, straight, then an ogive to the tip; the top fifth is the red nose
  const prof = (k) => R * (k < 0.06 ? 0.85 + 2.5 * k : k < 0.55 ? 1 : Math.sqrt(Math.max(0, 1 - Math.pow((k - 0.55) / 0.45, 2))));
  const part = (k0, k1) => { const pts = []; for (let i = 0; i <= 16; i++) { const k = k0 + (k1 - k0) * i / 16; pts.push([prof(k), k * H]); } return pts; };
  const bodyM = lathe(part(0, 0.8), white, 32); bodyM.position.y = y0; body.add(bodyM);
  const nose = lathe(part(0.8, 1), red, 32); nose.position.y = y0; body.add(nose);
  const band = cyl(R * 1.01, R * 1.01, 0.04, red, [0, y0 + 0.07, 0], 32); body.add(band);
  const win = cyl(0.055, 0.055, 0.02, std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.3 }), [0, y0 + 0.3, R * 0.95], 24); win.rotation.x = Math.PI / 2; body.add(win);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.058, 0.012, 8, 24), std(0xbfc6d0, 0.3, { metalness: 0.5 })); rim.position.set(0, y0 + 0.3, R * 0.98); body.add(rim);
  for (let k = 0; k < 3; k++) {
    const a = k / 3 * Math.PI * 2 + Math.PI / 6, fs = new THREE.Shape(); fs.moveTo(0, 0); fs.lineTo(0.13, -0.02); fs.quadraticCurveTo(0.12, 0.12, 0.0, 0.2); fs.closePath();
    const fg = new THREE.ExtrudeGeometry(fs, { depth: 0.025, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 2 }); fg.translate(0, 0, -0.0125);
    const f = new THREE.Mesh(fg, red); f.position.set(Math.sin(a) * R * 0.85, 0.02, Math.cos(a) * R * 0.85); f.rotation.y = a - Math.PI / 2; body.add(f);
  }
  body.add(cyl(0.07, 0.09, 0.06, std(0x6b7280, 0.4, { metalness: 0.5 }), [0, y0 - 0.02, 0], 20));
  shadowAll(root);
  const P = { root, body, kind: 'thing', h: 0.8, w: 0.4, ringY: 0.3, floats: false };
  P.set = ({ t = 0, ring = false } = {}) => { body.rotation.z = Math.sin(t * 1.2) * 0.02; if (P.ringMesh) P.ringMesh.visible = ring; };
  return P;
}
function van() {
  // a toy van (no brand): teal below, white above, a sloped front, windows, round wheels; a rider stands on the roof
  const root = new THREE.Group(), shell = new THREE.Group(); root.add(shell);
  const teal = std(0x1fa3a8, 0.45), cream = std(0xfdf7ea, 0.45);
  const low = rbox3(1.25, 0.34, 0.62, 0.1, teal); low.position.y = 0.34; shell.add(low);
  const up = rbox3(1.0, 0.32, 0.6, 0.12, cream); up.position.set(-0.1, 0.66, 0); shell.add(up);
  const nose = rbox3(0.32, 0.3, 0.6, 0.1, cream); nose.position.set(0.42, 0.6, 0); nose.rotation.z = -0.45; shell.add(nose);
  const glass = std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.25 });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) addAt(shell, new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.02), glass), [-0.45 + i * 0.3, 0.68, s * 0.325]);
  const ws = new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.2, 0.5), glass); ws.position.set(0.5, 0.64, 0); ws.rotation.z = -0.45; shell.add(ws);
  for (const s of [-1, 1]) shell.add(sph(0.04, std(0xfff6c0, 0.2, { emissive: 0xffe680, emissiveIntensity: 0.6 }), [0.64, 0.36, s * 0.2], [0.4, 1, 1], 12));
  addAt(shell, rbox3(0.06, 0.06, 0.66, 0.02, std(0x888888, 0.4)), [0.65, 0.2, 0]);   // the bumper
  const wheels = [];
  for (const x of [-0.38, 0.38]) for (const s of [-1, 1]) { const w = wheel(0.14); w.position.set(x, 0.14, s * 0.3); root.add(w); wheels.push(w); }
  shadowAll(root);
  const P = { root, kind: 'vehicle', h: 0.86, w: 1.3, d: 0.68, turn: 0.55, ringY: 0.4, floats: false, seat: new THREE.Vector3(-0.1, 0.84, 0) };
  P.set = ({ t = 0, moving = 0 } = {}) => { wheels.forEach(w => { w.rotation.z = -t * 6 * moving; }); shell.position.y = Math.abs(Math.sin(t * 9)) * 0.006 * moving; };
  return P;
}
function violin() {
  // a violin standing on its end: a varnished body with a waist, f-holes, a black fingerboard and tailpiece, four
  // strings, the scroll on top
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const wood = new THREE.MeshPhysicalMaterial({ color: 0xb5651d, roughness: 0.35, clearcoat: 0.9 }), ebony = std(0x1c1814, 0.4);
  const s = new THREE.Shape(), Hb = 0.46, y0 = 0.03;
  s.moveTo(0, 0); s.bezierCurveTo(0.17, 0, 0.17, 0.17, 0.11, 0.21); s.bezierCurveTo(0.08, 0.24, 0.08, 0.27, 0.11, 0.3);
  s.bezierCurveTo(0.15, 0.36, 0.13, Hb, 0, Hb); s.bezierCurveTo(-0.13, Hb, -0.15, 0.36, -0.11, 0.3); s.bezierCurveTo(-0.08, 0.27, -0.08, 0.24, -0.11, 0.21); s.bezierCurveTo(-0.17, 0.17, -0.17, 0, 0, 0);
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.012, bevelSegments: 4, curveSegments: 16 }); g.translate(0, 0, -0.03);
  const b = new THREE.Mesh(g, wood); b.position.y = y0; body.add(b);
  for (const sx of [-1, 1]) { const f = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.005, 6, 12, Math.PI * 1.4), ebony); f.position.set(sx * 0.05, y0 + 0.22, 0.047); f.rotation.z = sx > 0 ? 0.6 : 2.5; f.scale.set(0.5, 1.4, 1); body.add(f); }
  addAt(body, new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.36, 0.025), ebony), [0, y0 + 0.43, 0.055]);          // fingerboard
  addAt(body, new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.035), wood), [0, y0 + 0.52, 0.03]);            // neck
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.012), ebony); tail.position.set(0, y0 + 0.09, 0.05); body.add(tail);
  addAt(body, new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.025, 0.012), std(0xe8d3a8, 0.6)), [0, y0 + 0.17, 0.058]);   // bridge
  const strM = std(0xf2f0e6, 0.3, { metalness: 0.5 });
  for (const x of [-0.015, -0.005, 0.005, 0.015]) body.add(cyl(0.0022, 0.0022, 0.5, strM, [x, y0 + 0.39, 0.07], 6));
  body.add(sph(0.032, wood, [0, y0 + 0.66, 0.02], [0.8, 1, 1], 14));
  addAt(body, new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.01, 8, 16), wood), [0, y0 + 0.7, 0.02]);   // the scroll's curl
  for (const sx of [-1, 1]) for (const yy of [0.6, 0.64]) { const peg = cyl(0.007, 0.007, 0.06, ebony, [sx * 0.035, y0 + yy, 0.02], 8); peg.rotation.z = Math.PI / 2; body.add(peg); }
  body.rotation.x = -0.12;
  shadowAll(root);
  const P = { root, body, kind: 'thing', h: 0.78, w: 0.36, ringY: 0.12, floats: false };
  P.set = ({ t = 0, ring = false } = {}) => { body.rotation.z = Math.sin(t * 1.3) * 0.03; if (P.ringMesh) P.ringMesh.visible = ring; };
  return P;
}
function watermelon() {
  // a big slice standing on its rind (as the app's picture): red with black seeds, a white band, green rind; eyes on the red
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const R = 0.3, D = 0.12;
  const sh = new THREE.Shape(); sh.moveTo(-R, 0); sh.absarc(0, 0, R, Math.PI, Math.PI * 2, false); sh.lineTo(-R, 0);
  const g = new THREE.ExtrudeGeometry(sh, { depth: D, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3, curveSegments: 32 }); g.translate(0, 0, -D / 2);
  const [c, cg] = makeCanvas(256, 128);
  cg.fillStyle = '#2f9a3e'; cg.fillRect(0, 0, 256, 128);
  const arc = (r, col) => { cg.fillStyle = col; cg.beginPath(); cg.moveTo(128 - r, 0); cg.arc(128, 0, r, 0, Math.PI, false); cg.closePath(); cg.fill(); };
  arc(126, '#7cc96a'); arc(118, '#f4f7e8'); arc(106, '#f2384f');
  cg.fillStyle = '#231a1a';
  for (const [x, y] of [[62, 14], [194, 14], [44, 4], [212, 4], [86, 80], [170, 80], [112, 96], [144, 96]]) { cg.beginPath(); cg.ellipse(x, y, 4, 7, 0, 0, 7); cg.fill(); }
  const tex = canvasTex(c); tex.repeat.set(1 / (2 * R), -1 / R); tex.offset.set(0.5, 0);   // caps: uv = shape x, y (y from 0 down to -R)
  const flesh = std(0xffffff, 0.55, { map: tex }), rind = std(0x2f9a3e, 0.5);
  const m = new THREE.Mesh(g, [flesh, rind]); m.position.y = R + 0.015; body.add(m);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(2 * R + 0.02, D + 0.03), std(0xf2384f, 0.55)); top.rotation.x = -Math.PI / 2; top.position.y = R + 0.031; body.add(top);
  const { head, ey } = frontFace(body, R * 0.62, D / 2 + 0.02, { r: 0.035, spread: 0.07, lid: 0xc22a3d });
  shadowAll(root);
  const P = { root, body, head, kind: 'thing', h: 0.36, w: 0.64, d: 0.16, turn: 0.15, ringY: 0.12, floats: true };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => { ey.set(blink, look); body.rotation.z = Math.sin(t * 1.4) * 0.04; if (P.ringMesh) P.ringMesh.visible = ring; };
  return P;
}
function whale() {
  // a round blue whale lying on its belly, a pale belly, fins and tail flukes, a little fountain from its blowhole
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const blue = std(0x4a86d9, 0.45), pale = std(0xdfeaf7, 0.6);
  body.add(sph(1, blue, [0, 0.24, 0], [0.3, 0.24, 0.42], 32));
  body.add(sph(1, pale, [0, 0.17, 0.06], [0.26, 0.16, 0.36], 24));
  const head = new THREE.Group(); head.position.set(0, 0.28, 0.26); body.add(head);
  const ey = eyes(head, { r: 0.036, spread: 0.12, y: 0.02, z: 0.08, lid: 0x3a6fb8 });
  for (const s of [-1, 1]) head.add(sph(0.03, std(0xff9ab4, 0.7), [s * 0.17, -0.05, 0.06], [1, 0.7, 0.5], 10));
  for (const s of [-1, 1]) { const f = sph(0.09, blue, [s * 0.27, 0.12, 0.1], [1, 0.25, 0.6], 14); f.rotation.z = s * -0.5; body.add(f); }
  const tail = new THREE.Group(); tail.position.set(0, 0.28, -0.38); body.add(tail);
  tail.add(tube([[0, 0, 0.05], [0, 0.04, -0.08], [0, 0.12, -0.16]], 0.07, blue, 12));
  for (const s of [-1, 1]) { const fl = sph(0.1, blue, [s * 0.09, 0.15, -0.2], [1, 0.22, 0.55], 14); fl.rotation.y = s * 0.5; tail.add(fl); }
  const spout = new THREE.Group(); spout.position.set(0, 0.48, 0.1); body.add(spout);
  const water = new THREE.MeshStandardMaterial({ color: 0xd8f0ff, roughness: 0.2, transparent: true, opacity: 0.85 });
  const drops = [];
  for (let k = 0; k < 7; k++) { const d = sph(0.025 - k * 0.002, water, [0, 0, 0], [1, 1, 1], 10); spout.add(d); drops.push(d); }
  shadowAll(root); drops.forEach(d => { d.castShadow = false; });
  const P = { root, body, head, tail, kind: 'animal', h: 0.58, w: 0.64, d: 0.95, turn: 0.6, ringY: 0.2, floats: true };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); tail.rotation.x = Math.sin(t * 2) * 0.15;
    drops.forEach((d, k) => { const ph = (t * 0.9 + k / 7) % 1, a = (k % 2 ? 1 : -1) * (0.3 + (k % 3) * 0.2); d.position.set(Math.sin(a) * ph * 0.1, Math.sin(ph * Math.PI) * 0.16, Math.cos(a) * ph * 0.03); d.scale.setScalar(1 - ph * 0.5); });
    body.position.y = Math.sin(t * 1.6) * 0.006; if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}
function zebra() {
  const coat = stripes('#ffffff', '#1e1e24', 9, { across: 'u', wobble: 4 });
  const legs = stripes('#ffffff', '#1e1e24', 5, { across: 'v', w: 64, h: 128 });
  return critter({
    color: 0xffffff, map: coat, body: [0.21, 0.19, 0.32], bodyY: 0.47, headPos: [0, 0.78, 0.33], headR: 0.12, headScale: [0.85, 0.95, 1.3], headColor: 0xffffff, headMap: coat,
    eye: { r: 0.032, spread: 0.075, y: 0.04, z: 0.08, lid: 0x55555c }, legPos: [[-0.12, 0.2], [0.12, 0.2], [-0.12, -0.2], [0.12, -0.2]], legTop: 0.34, legR: 0.045, legColor: 0xffffff, legMap: legs, foot: 0x1e1e24,
    h: 1.0, w: 0.5, ringY: 0.42, tailSpeed: 3, tailSwing: 0.4,
    extras: ({ body, head, P }) => {
      head.add(sph(0.075, std(0x2a2a30, 0.6), [0, -0.06, 0.13], [1, 0.8, 0.9], 16));
      for (const s of [-1, 1]) head.add(sph(0.012, std(0x55555c, 0.5), [s * 0.03, -0.05, 0.2], [1, 1, 1], 8));
      P.ears = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.ConeGeometry(0.035, 0.1, 10), std(0xffffff, 0.7)); e.position.set(s * 0.06, 0.13, -0.04); e.rotation.z = s * -0.3; e.userData.z0 = e.rotation.z; head.add(e); return e; });
      for (let k = 0; k < 6; k++) body.add(sph(0.04, std(0x1e1e24, 0.7), [0, 0.88 - k * 0.04, 0.27 - k * 0.07], [0.35, 1, 0.9], 10));
      P.tail = new THREE.Group(); P.tail.position.set(0, 0.6, -0.31);
      P.tail.add(tube([[0, 0, 0], [0, -0.1, -0.04], [0, -0.22, -0.05]], 0.012, std(0xffffff, 0.7)));
      P.tail.add(sph(0.035, std(0x1e1e24, 0.8), [0, -0.25, -0.05], [1, 1.6, 1], 10)); P.root.add(P.tail);
    },
  });
}
function snail() {
  // a soft yellow snail with its eyes on stalks and a brown spiral shell (beads of shell along a spiral)
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const soft = std(0xf3d58f, 0.55);
  body.add(sph(1, soft, [0, 0.06, 0.02], [0.11, 0.07, 0.3], 24));
  const neck = sph(1, soft, [0, 0.13, 0.22], [0.08, 0.11, 0.08], 18); body.add(neck);
  const stalkM = std(0xe9c776, 0.6);
  for (const s of [-1, 1]) body.add(tube([[s * 0.025, 0.2, 0.24], [s * 0.04, 0.27, 0.25], [s * 0.05, 0.33, 0.25]], 0.012, stalkM, 8));
  const head = new THREE.Group(); head.position.set(0, 0.34, 0.25); body.add(head);
  const ey = eyes(head, { r: 0.03, spread: 0.05, y: 0, z: 0.0, lid: 0xd9b45e });
  body.add(sph(0.022, std(0xff9ab4, 0.7), [0, 0.12, 0.29], [1.4, 0.6, 0.5], 10));
  const shell = new THREE.Group(); shell.position.set(0, 0.25, -0.06); body.add(shell);
  const shades = [std(0xb5651d, 0.45), std(0xd98a3a, 0.45)];
  for (let i = 0; i < 18; i++) {
    const a = i / 18 * Math.PI * 3.2, k = 1 - a / (Math.PI * 3.8), rr = 0.14 * k;
    shell.add(sph(0.075 * k + 0.012, shades[i % 2], [0, Math.sin(a) * rr, Math.cos(a) * rr], [0.9, 1, 1], 14));
  }
  shell.add(sph(0.15, shades[0], [0, 0, 0], [0.55, 1, 1], 20));
  shadowAll(root);
  const P = { root, body, head, kind: 'animal', h: 0.46, w: 0.3, d: 0.66, turn: 0.95, ringY: 0.1, floats: false };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); head.position.y = 0.34 + Math.sin(t * 2) * 0.006; head.rotation.y = look[0] * 0.4;
    neck.scale.y = 0.11 + Math.sin(t * 2) * 0.004; if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}
function train() {
  // a toy steam engine (no face, no brand): a red boiler, a blue cab, a black chimney with a puff of smoke, six wheels
  const root = new THREE.Group(), shell = new THREE.Group(); root.add(shell);
  const red = std(0xe63c3c, 0.4), blue = std(0x2f6bff, 0.45), black = std(0x26262c, 0.5), gold = std(0xf0b93a, 0.3, { metalness: 0.6 });
  const boiler = cyl(0.2, 0.2, 0.75, red, [0.2, 0.42, 0], 28); boiler.rotation.z = Math.PI / 2; shell.add(boiler);
  const front = cyl(0.205, 0.205, 0.06, black, [0.59, 0.42, 0], 28); front.rotation.z = Math.PI / 2; shell.add(front);
  shell.add(sph(0.06, std(0xfff6c0, 0.2, { emissive: 0xffe680, emissiveIntensity: 0.6 }), [0.63, 0.5, 0], [0.5, 1, 1], 12));
  shell.add(cyl(0.06, 0.09, 0.2, black, [0.42, 0.7, 0], 16)); shell.add(cyl(0.1, 0.1, 0.04, black, [0.42, 0.81, 0], 16));
  shell.add(sph(0.08, gold, [0.1, 0.62, 0], [1, 0.8, 1], 16));
  for (const x of [0.0, 0.3]) { const band = cyl(0.207, 0.207, 0.025, gold, [x, 0.42, 0], 28); band.rotation.z = Math.PI / 2; shell.add(band); }
  const cab = rbox3(0.42, 0.5, 0.5, 0.06, blue); cab.position.set(-0.36, 0.55, 0); shell.add(cab);
  const roof = rbox3(0.52, 0.06, 0.58, 0.03, black); roof.position.set(-0.36, 0.83, 0); shell.add(roof);
  const glass = std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.25 });
  for (const s of [-1, 1]) addAt(shell, new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.16, 0.02), glass), [-0.36, 0.65, s * 0.265]);
  const base = rbox3(1.25, 0.08, 0.46, 0.03, black); base.position.set(0.05, 0.22, 0); shell.add(base);
  const catcher = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.16, 4), std(0xffc23c, 0.5)); catcher.rotation.set(0, Math.PI / 4, -Math.PI / 2); catcher.scale.set(1, 1, 0.6); catcher.position.set(0.7, 0.15, 0); shell.add(catcher);
  const wheels = [];
  for (const [x, r] of [[0.42, 0.11], [0.16, 0.11], [-0.32, 0.15]]) for (const s of [-1, 1]) { const w = wheel(r, red); w.position.set(x, r, s * 0.24); root.add(w); wheels.push([w, r]); }
  const puff = new THREE.Group(); puff.position.set(0.42, 0.85, 0); shell.add(puff);
  const smoke = std(0xf4f4f4, 0.9, { transparent: true, opacity: 0.85 });
  const puffs = [0, 1, 2].map(() => { const m = sph(0.06, smoke, [0, 0, 0], [1, 1, 1], 12); m.castShadow = false; puff.add(m); return m; });
  shadowAll(root); puffs.forEach(m => { m.castShadow = false; });
  const P = { root, kind: 'vehicle', h: 0.95, w: 1.4, d: 0.56, turn: 0.55, ringY: 0.4, floats: false, seat: new THREE.Vector3(-0.36, 0.86, 0) };
  P.set = ({ t = 0, moving = 0 } = {}) => {
    wheels.forEach(([w, r]) => { w.rotation.z = -t * 0.9 / r * moving; });
    puffs.forEach((m, k) => { const ph = (t * 0.6 + k / 3) % 1; m.position.set(-ph * 0.15, ph * 0.3, 0); m.scale.setScalar(0.6 + ph * 1.1); m.material.opacity = 0.85 * (1 - ph); });
  };
  return P;
}
function bee() {
  // a round striped bee hovering: yellow and dark bands, see-through wings that flutter, feelers; no sting
  const root = new THREE.Group(), body = new THREE.Group(); root.add(body);
  const geo = new THREE.SphereGeometry(1, 30, 22); geo.rotateX(Math.PI / 2);
  const bm = new THREE.Mesh(geo, std(0xffffff, 0.5, { map: stripes('#ffcc1a', '#2a2228', 4, { across: 'v', w: 64, h: 256 }) }));
  bm.scale.set(0.13, 0.12, 0.17); bm.position.set(0, 0.24, -0.04); body.add(bm);
  const head = new THREE.Group(); head.position.set(0, 0.27, 0.13); body.add(head);
  head.add(sph(0.1, std(0xffcc1a, 0.5), [0, 0, 0], [1, 0.95, 0.95], 24));
  const ey = eyes(head, { r: 0.032, spread: 0.045, y: 0.015, z: 0.075, lid: 0xe0a812 });
  for (const s of [-1, 1]) head.add(sph(0.022, std(0xff9ab4, 0.7), [s * 0.065, -0.035, 0.065], [1, 0.7, 0.5], 8));
  for (const s of [-1, 1]) { head.add(tube([[s * 0.03, 0.07, 0.02], [s * 0.05, 0.13, 0.05], [s * 0.08, 0.16, 0.08]], 0.007, std(0x2a2228, 0.5), 8)); head.add(sph(0.016, std(0x2a2228, 0.5), [s * 0.08, 0.16, 0.08], [1, 1, 1], 8)); }
  const wingM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2, transparent: true, opacity: 0.55, depthWrite: false });
  const wings = [-1, 1].map(s => { const w = new THREE.Group(); w.position.set(s * 0.04, 0.33, -0.06); body.add(w); const m = sph(0.1, wingM, [s * 0.06, 0.08, 0], [0.6, 1, 0.12], 16); m.rotation.z = s * -0.5; w.add(m); return w; });
  shadowAll(root); wings.forEach(w => w.traverse(o => { o.castShadow = false; }));
  const P = { root, body, head, kind: 'animal', h: 0.5, w: 0.4, d: 0.36, turn: 0.6, ringY: 0.14, floats: false };
  P.set = ({ t = 0, blink = 0, look = [0, 0], ring = false } = {}) => {
    ey.set(blink, look); head.rotation.set(-look[1] * 0.2, look[0] * 0.4, 0);
    wings.forEach((w, i) => { w.rotation.y = (i ? -1 : 1) * (0.2 + 0.3 * Math.sin(t * 40)); });
    body.position.y = 0.03 + Math.sin(t * 2.4) * 0.025; if (P.ringMesh) P.ringMesh.visible = ring;
  };
  return P;
}

// ---------------------------------------------------------------- a picture-card standee ("card:thumb", "card:thumb:th")
// For the sounds no prop can show (th: thumb, three; this, that; ng; oi): the app's own picture card, the same as
// show_card draws it (the picture, the word with its marked letters, the Malayalam meaning), on a thick rounded board
// with two little feet, standing in the set. It never blinks or waves. draw: (g, W, H) => paints the card (templates.js
// cardDraw, given by the template); the canvas is the tablet's (800 x 1140), so the card reads the same.
const CARD_PX = [800, 1140];
function cardStandee(draw) {
  const root = new THREE.Group(), board = new THREE.Group(); root.add(board);
  const W = 0.42, H = W * CARD_PX[1] / CARD_PX[0], D = 0.035, lift = 0.06;
  const s = new THREE.Shape(), r = 0.05;
  s.moveTo(-W / 2 + r, -H / 2); s.lineTo(W / 2 - r, -H / 2); s.quadraticCurveTo(W / 2, -H / 2, W / 2, -H / 2 + r); s.lineTo(W / 2, H / 2 - r); s.quadraticCurveTo(W / 2, H / 2, W / 2 - r, H / 2);
  s.lineTo(-W / 2 + r, H / 2); s.quadraticCurveTo(-W / 2, H / 2, -W / 2, H / 2 - r); s.lineTo(-W / 2, -H / 2 + r); s.quadraticCurveTo(-W / 2, -H / 2, -W / 2 + r, -H / 2);
  const g = new THREE.ExtrudeGeometry(s, { depth: D, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008, bevelSegments: 3, curveSegments: 8 }); g.translate(0, 0, -D / 2);
  const edge = new THREE.Mesh(g, std(0xff8a3d, 0.55)); edge.position.y = lift + H / 2; board.add(edge);
  const [c, cg] = makeCanvas(...CARD_PX); if (draw) draw(cg, ...CARD_PX);
  const tex = canvasTex(c);
  // a printed card: lit by the set, with a little light of its own so it reads at night on the porch too
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.03, H - 0.03), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.3 }));
  face.position.set(0, lift + H / 2, D / 2 + 0.0095); board.add(face);
  for (const x of [-W * 0.3, W * 0.3]) board.add(sph(0.05, std(0xc96a2a, 0.6), [x, 0.035, 0], [1, 0.7, 1.6], 14));
  shadowAll(root); face.castShadow = false;
  const P = { root, body: board, kind: 'thing', card: true, h: lift + H + 0.01, w: W + 0.02, d: 0.16, turn: 0.12, ringY: 0.12, floats: false };
  P.set = ({ t = 0, ring = false } = {}) => { board.rotation.z = Math.sin(t * 1.1) * 0.015; if (P.ringMesh) P.ringMesh.visible = ring; };
  return P;
}

const MAKERS = { sheep, ship, cat, dog, cow, duck, hen, fish, elephant, ball, kite, mango, coconut_tree: coconutTree, umbrella, boat, bus,
  apple, ant, pig, parrot, octopus, orange, rabbit, rocket, van, violin, watermelon, whale, zebra, snail, train, bee };
export const PROPS = Object.keys(MAKERS);
// the app word each prop is (data/words.json): cards and the app picture use it, and pipeline/kinds.py picks the story's
// props from it (the ones that start with the sound). A card standee "card:<word>" pictures its own word.
export const PROP_WORD = { sheep: 'sheep', ship: 'ship', cat: 'cat', dog: 'dog', cow: 'cow', duck: 'duck', hen: 'hen', fish: 'fish', elephant: 'elephant', ball: 'ball', kite: 'kite', mango: 'mango', coconut_tree: 'coconut', umbrella: 'umbrella', boat: 'boat', bus: 'bus',
  apple: 'apple', ant: 'ant', pig: 'pig', parrot: 'parrot', octopus: 'octopus', orange: 'orange', rabbit: 'rabbit', rocket: 'rocket', van: 'van', violin: 'violin',
  watermelon: 'watermelon', whale: 'whale', zebra: 'zebra', snail: 'snail', train: 'train', bee: 'bee' };
// makeProp(id, { cardDraw }): cardDraw(word, mark) gives the painter for a standee "card:<word>[:<mark>]" (templates.js)
export function makeProp(id, ctx = {}) {
  let P;
  if (typeof id === 'string' && id.startsWith('card:')) {
    const [, word, mark] = id.split(':');
    P = cardStandee(ctx.cardDraw ? ctx.cardDraw(word, mark) : null);
  } else {
    const mk = MAKERS[id];
    if (!mk) throw new Error(`no prop "${id}" (props: ${PROPS.join(', ')}, or card:<word>)`);
    P = mk();
  }
  P.id = id;
  if (!P.ringMesh && P.kind !== 'vehicle' && P.kind !== 'tree') withRing(P, Math.max(0.2, P.w * 0.55), Math.max(0.06, P.w * 0.16));
  return P;
}
