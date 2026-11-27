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
    eg.add(sph(r * 0.18, glintM, [r * 0.25 * s, r * 0.3, r * 1.18], [1, 1, 1], 8));
    const l = new THREE.Mesh(new THREE.SphereGeometry(r * 1.06, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2), lidM);
    l.rotation.x = -Math.PI / 2 + 0.3; eg.add(l);
    out.push({ eg, pu, l });
  }
  return {
    set(blink = 0, look = [0, 0]) {
      for (const e of out) {
        e.l.scale.y = 0.05 + 0.95 * blink; e.l.visible = blink > 0.05;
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
  const bodyM = std(o.color, o.rough ?? 0.75);
  const [bx, by, bz] = o.body;              // body radii
  const bodyY = o.bodyY;
  body.add(sph(1, bodyM, [0, bodyY, 0], [bx, by, bz], 32));
  if (o.belly) body.add(sph(1, std(o.belly, 0.8), [0, bodyY - by * 0.25, bz * 0.12], [bx * 0.8, by * 0.75, bz * 0.85], 24));
  const head = new THREE.Group(); head.position.set(...o.headPos); body.add(head);
  head.add(sph(o.headR, std(o.headColor ?? o.color, 0.7), [0, 0, 0], o.headScale || [1, 1, 1], 30));
  const ey = eyes(head, o.eye);
  const legs = [];
  for (const [x, z] of o.legPos || []) {
    const pivot = new THREE.Group(); pivot.position.set(x, o.legTop, z); body.add(pivot);
    pivot.add(cyl(o.legR, o.legR * 0.9, o.legTop, std(o.legColor ?? o.color, 0.7), [0, -o.legTop / 2, 0], 12));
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

const MAKERS = { sheep, ship, cat, dog, cow, duck, hen, fish, elephant, ball, kite, mango, coconut_tree: coconutTree, umbrella, boat, bus };
export const PROPS = Object.keys(MAKERS);
// the app word each prop is (data/words.json): cards and the app picture use it
export const PROP_WORD = { sheep: 'sheep', ship: 'ship', cat: 'cat', dog: 'dog', cow: 'cow', duck: 'duck', hen: 'hen', fish: 'fish', elephant: 'elephant', ball: 'ball', kite: 'kite', mango: 'mango', coconut_tree: 'coconut', umbrella: 'umbrella', boat: 'boat', bus: 'bus' };
export function makeProp(id) {
  const mk = MAKERS[id];
  if (!mk) throw new Error(`no prop "${id}" (props: ${PROPS.join(', ')})`);
  const P = mk(); P.id = id;
  if (!P.ringMesh && P.kind !== 'vehicle' && P.kind !== 'tree') withRing(P, Math.max(0.2, P.w * 0.55), Math.max(0.06, P.w * 0.16));
  return P;
}
