// sheep-sea: the sunny sea Ammu (and Amma) imagine, a sheep floating in a pink swim ring, a toy ship like the app's
// ship emoji, and word cards in the app's style ("sh i p", "sh ee p", the vowel in the app's vowel red).
import * as THREE from 'three';
import { makeCanvas, canvasTex } from './textures.js';

// a bright noon: blue sky, warm sun from the left, soft blue fill from the sky
export const SEA_DAY = {
  shadowSize: 5, sunDir: [-4, 7, 5], sun: 2.6, sunColor: 0xfff0d8, hemi: [0xd6ecff, 0x3d7da0, 0.9], rim: 0.9, rimColor: 0xffffff,
  sky: [0x2f86dc, 0x6bb3f0, 0xcfeaff, 0x2a7fb8], env: 'studio', envIntensity: 1.0, ground: false,
};

const std = (color, rough = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
const shadowAll = (o) => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };

// the sea's height at (x, z) at time t: three slow swells
export function waveAt(x, z, t) {
  return 0.055 * Math.sin(0.85 * x + 1.25 * t) + 0.04 * Math.sin(1.3 * z - 1.05 * t + 0.6) + 0.02 * Math.sin(2.2 * (x + z) + 2.0 * t);
}

// lite (SwiftShader, no GPU): a coarser swell and a plain standard material, much cheaper on the CPU
const LITE = new URLSearchParams(location.search).has('lite');
export function seaSet() {
  const group = new THREE.Group();
  const geo = new THREE.PlaneGeometry(70, 70, LITE ? 120 : 220, LITE ? 120 : 220);
  geo.rotateX(-Math.PI / 2);
  const base = geo.attributes.position.array.slice();
  const water = new THREE.Mesh(geo, LITE ? new THREE.MeshStandardMaterial({ color: 0x0f78c2, roughness: 0.3, metalness: 0.0, envMapIntensity: 0.6 })
    : new THREE.MeshPhysicalMaterial({ color: 0x0f78c2, roughness: 0.32, metalness: 0.0, clearcoat: 0.25, clearcoatRoughness: 0.35, envMapIntensity: 0.55 }));
  water.receiveShadow = true;
  group.add(water);
  // a far Kerala coast: a low green strip with a few coconut palms
  const coast = new THREE.Mesh(new THREE.BoxGeometry(80, 0.5, 2), std(0x3f9a52, 0.9)); coast.position.set(0, 0.1, -32); group.add(coast);
  const sand = new THREE.Mesh(new THREE.BoxGeometry(80, 0.2, 1.2), std(0xf0d59a, 0.95)); sand.position.set(0, 0.02, -30.6); group.add(sand);
  for (let i = 0; i < 14; i++) {
    const x = -26 + i * 4 + Math.sin(i * 7.3) * 1.2, h = 1.6 + Math.sin(i * 3.1) * 0.4;
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, h, 8), std(0x7a5636, 0.9));
    trunk.position.set(x, h / 2, -31.6); trunk.rotation.z = Math.sin(i * 2.1) * 0.15; group.add(trunk);
    for (let k = 0; k < 6; k++) {
      const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.95, 5), std(0x2c7a3a, 0.85));
      leaf.position.set(x + Math.sin(i * 2.1) * -0.15 * h, h, -31.6);
      leaf.rotation.set(Math.PI / 2 + 0.9, 0, k / 6 * Math.PI * 2); leaf.translateY(0.4); group.add(leaf);
    }
  }
  // soft clouds: clusters of white spheres, lit
  const cloudM = std(0xffffff, 1.0, { emissive: 0xffffff, emissiveIntensity: 0.35 });
  for (const [x, y, z, s] of [[-7, 6.5, -40, 1.6], [5, 8, -45, 2.0], [14, 5.5, -38, 1.3], [-16, 7.5, -48, 1.9]]) {
    const c = new THREE.Group();
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(s * (0.55 + 0.25 * Math.sin(k * 2.3)), 20, 14), cloudM); m.position.set((k - 2.5) * s * 0.55, Math.sin(k * 1.7) * s * 0.18, 0); m.scale.y = 0.7; c.add(m); }
    c.position.set(x, y, z); group.add(c);
  }
  // the sun: a glowing disc high on the left
  const sunM = new THREE.MeshBasicMaterial({ color: 0xfff2c0, toneMapped: false });
  const sun = new THREE.Mesh(new THREE.CircleGeometry(2.2, 40), sunM); sun.position.set(-18, 16, -50); sun.lookAt(0, 1, 0); group.add(sun);
  function update(t) {
    const p = geo.attributes.position.array;
    for (let i = 0; i < p.length; i += 3) p[i + 1] = waveAt(base[i], base[i + 2], t);
    geo.attributes.position.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { group, water, update };
}

// a ring of little white ripples where something floats
export function ripples() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.5, toneMapped: false, depthWrite: false });
  const rings = [0, 1, 2].map(() => { const r = new THREE.Mesh(new THREE.RingGeometry(0.98, 1.0, 64), m.clone()); r.rotation.x = -Math.PI / 2; g.add(r); return r; });
  g.update = (t, base = 0.42) => rings.forEach((r, i) => { const k = ((t * 0.45 + i / 3) % 1); r.scale.setScalar(base + k * 0.55); r.material.opacity = 0.45 * (1 - k); });
  return g;
}

// ---------------------------------------------------------------- the sheep (faces +z), about 0.75 tall standing
export function makeSheep() {
  const root = new THREE.Group();
  const body = new THREE.Group(); root.add(body);
  const wool = std(0xf7f4ec, 0.95), face = std(0x3b302b, 0.6), dark = std(0x2a221e, 0.7);
  // a woolly body: a core and puffs on an ellipsoid
  const core = new THREE.Mesh(new THREE.SphereGeometry(0.26, 32, 24), wool); core.scale.set(1.0, 0.86, 1.15); core.position.y = 0.42; body.add(core);
  for (let i = 0; i < 26; i++) {
    const u = (i * 0.618034) % 1, v = (i + 0.5) / 26;
    const th = u * Math.PI * 2, ph = Math.acos(1 - 2 * v);
    const x = Math.sin(ph) * Math.cos(th) * 0.27, y = Math.cos(ph) * 0.22, z = Math.sin(ph) * Math.sin(th) * 0.31;
    if (y < -0.16) continue;
    const r = 0.1 + 0.035 * Math.sin(i * 3.7);
    const p = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), wool); p.position.set(x, 0.42 + y, z); body.add(p);
  }
  // the head: dark, a little long, wool on top
  const head = new THREE.Group(); head.position.set(0, 0.58, 0.3); body.add(head);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.12, 28, 20), face); skull.scale.set(0.95, 1.05, 1.1); head.add(skull);
  const snout = new THREE.Mesh(new THREE.SphereGeometry(0.085, 24, 16), face); snout.position.set(0, -0.055, 0.075); snout.scale.set(1, 0.8, 1); head.add(snout);
  for (const [x, y, z, r] of [[0, 0.11, -0.01, 0.06], [-0.05, 0.1, 0.02, 0.05], [0.05, 0.1, 0.02, 0.05], [0, 0.12, 0.05, 0.045]]) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 12), wool); w.position.set(x, y, z); head.add(w);
  }
  const ears = [-1, 1].map(s => { const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), face); e.scale.set(1.6, 0.55, 0.8); e.position.set(s * 0.14, 0.03, -0.01); e.rotation.z = s * -0.35; head.add(e); return e; });
  // eyes: white with dark pupils and a glint, lids for blinks
  const eyeW = std(0xffffff, 0.3), pupilM = std(0x111111, 0.2), glintM = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lids = [];
  for (const s of [-1, 1]) {
    const eg = new THREE.Group(); eg.position.set(s * 0.055, 0.025, 0.1); head.add(eg);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.034, 20, 16), eyeW); eg.add(ball);
    const pu = new THREE.Mesh(new THREE.SphereGeometry(0.019, 16, 12), pupilM); pu.position.set(0, -0.002, 0.024); eg.add(pu);
    const gl = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), glintM); gl.position.set(0.008 * s, 0.01, 0.04); eg.add(gl);
    const lid = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 16, 0, Math.PI * 2, 0, Math.PI / 2), face); lid.rotation.x = -Math.PI / 2 + 0.3; eg.add(lid); lids.push(lid); lid.userData.dots = [pu, gl];
  }
  // a small smile and pink nostrils
  const mouth = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.006, 8, 20, Math.PI), std(0x1a1310, 0.5)); mouth.position.set(0, -0.085, 0.145); mouth.rotation.z = Math.PI; head.add(mouth);
  for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 6), std(0xd27a86, 0.5)); n.position.set(s * 0.02, -0.04, 0.155); head.add(n); }
  // legs: dark, the front right one can wave (pivot at the shoulder)
  const legs = [];
  for (const [x, z] of [[-0.12, 0.17], [0.12, 0.17], [-0.12, -0.17], [0.12, -0.17]]) {
    const pivot = new THREE.Group(); pivot.position.set(x, 0.3, z); body.add(pivot);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.03, 0.26, 12), dark); leg.position.y = -0.13; pivot.add(leg);
    const hoof = new THREE.Mesh(new THREE.SphereGeometry(0.036, 12, 10), dark); hoof.position.y = -0.26; hoof.scale.y = 0.7; pivot.add(hoof);
    legs.push(pivot);
  }
  // the tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), wool); tail.position.set(0, 0.48, -0.33); body.add(tail);
  // the pink swim ring with white bands
  const ring = new THREE.Group(); ring.position.y = 0.32; root.add(ring);
  const tor = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.1, 24, 64), new THREE.MeshPhysicalMaterial({ color: 0xff6f9f, roughness: 0.35, clearcoat: 1 })); tor.rotation.x = Math.PI / 2; ring.add(tor);
  for (let k = 0; k < 4; k++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.102, 24, 10, 0.32), std(0xffffff, 0.35)); band.rotation.x = Math.PI / 2; band.rotation.z = k * Math.PI / 2 + 0.3; ring.add(band);
  }
  shadowAll(root);
  const S = { root, body, head, ring, legs, ears, lids };
  // pose: bob (from the sea), look [x, y], blink 0..1, wave 0..1 (front right leg up and waving), ringOn
  S.set = ({ t = 0, blink = 0, wave = 0, look = [0, 0], ear = 0, ringOn = true } = {}) => {
    ring.visible = ringOn;
    head.rotation.set(-look[1] * 0.4, look[0] * 0.6, Math.sin(t * 1.7) * 0.06);
    ears.forEach((e, i) => { e.rotation.z = (i ? 1 : -1) * (0.35 + 0.25 * Math.sin(t * 5 + i) * ear); });
    lids.forEach(l => { l.scale.y = 0.05 + 0.95 * blink; l.visible = blink > 0.05; for (const d of l.userData.dots || []) d.visible = blink < 0.85; });   // shut (asleep): the pupil would poke through
    const fr = legs[1];
    fr.rotation.set(-wave * 2.2, 0, wave * (0.3 + 0.35 * Math.sin(t * 11)));
    for (const [i, l] of legs.entries()) if (i !== 1) l.rotation.set(Math.sin(t * 2 + i) * 0.08, 0, 0);
    body.position.y = ringOn ? -0.05 : 0;
  };
  return S;
}

// ---------------------------------------------------------------- the ship (bow to +x), about 2.2 long, like the app's ship emoji
export function makeShip() {
  const root = new THREE.Group();
  const L = 2.2, Wd = 0.62;
  const hullShape = new THREE.Shape();
  hullShape.moveTo(-L / 2, -Wd / 2); hullShape.lineTo(L / 2 - 0.45, -Wd / 2); hullShape.quadraticCurveTo(L / 2, -Wd / 4, L / 2 + 0.08, 0);
  hullShape.quadraticCurveTo(L / 2, Wd / 4, L / 2 - 0.45, Wd / 2); hullShape.lineTo(-L / 2, Wd / 2); hullShape.quadraticCurveTo(-L / 2 - 0.08, 0, -L / 2, -Wd / 2);
  const slab = (y0, h, mat, inset = 0) => {
    const g = new THREE.ExtrudeGeometry(hullShape, { depth: h, bevelEnabled: true, bevelThickness: 0.015, bevelSize: 0.015, bevelSegments: 3 });
    g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
    const m = new THREE.Mesh(g, mat); m.scale.set(1 - inset, 1, 1 - inset); return m;
  };
  root.add(slab(-0.18, 0.22, std(0xe8473d, 0.45)));                 // red below the waterline
  root.add(slab(0.04, 0.05, std(0x22314f, 0.5)));                   // a dark band
  root.add(slab(0.09, 0.26, std(0xfafafa, 0.35)));                  // the white hull
  // portholes along both sides
  const portM = std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.25 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 20), portM); p.rotation.x = Math.PI / 2;
    p.position.set(-0.75 + i * 0.27, 0.22, s * (Wd / 2 + 0.012)); root.add(p);
  }
  // decks and cabins
  const cab1 = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.28, 0.48), std(0xffffff, 0.35)); cab1.position.set(-0.15, 0.5, 0); root.add(cab1);
  const win1 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.08, 0.5), std(0x46b8f0, 0.15, { emissive: 0x2a8fd0, emissiveIntensity: 0.2 })); win1.position.set(-0.15, 0.52, 0); root.add(win1);
  const cab2 = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.38), std(0xffffff, 0.35)); cab2.position.set(-0.3, 0.75, 0); root.add(cab2);
  const win2 = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.06, 0.4), std(0x46b8f0, 0.15)); win2.position.set(-0.3, 0.77, 0); root.add(win2);
  const funnel = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.34, 24), std(0x22314f, 0.4)); funnel.position.set(-0.45, 1.0, 0); root.add(funnel);
  const fband = new THREE.Mesh(new THREE.CylinderGeometry(0.096, 0.1, 0.07, 24), std(0xe8473d, 0.4)); fband.position.set(-0.45, 1.08, 0); root.add(fband);
  // a little flag at the stern
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), std(0x888888, 0.4)); pole.position.set(-1.0, 0.52, 0); root.add(pole);
  const flag = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.1), std(0xffc23c, 0.6, { side: THREE.DoubleSide })); flag.position.set(-1.08, 0.64, 0); root.add(flag);
  shadowAll(root);
  return { root, deckY: 0.36, frontDeckX: 0.62, flag };
}

// ---------------------------------------------------------------- word cards in the app's PlaceCard style, as billboards
// parts: [{text, color, stretch}]; redraw with card.draw(parts) (stretch widens a part, for the long ee)
export function wordCard(w = 0.9) {
  const PX = [720, 300];
  const [c, g] = makeCanvas(...PX);
  const tex = canvasTex(c);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, w * PX[1] / PX[0]), new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false, depthWrite: false }));
  mesh.renderOrder = 5;
  mesh.draw = (parts, { lip = '#DB6413' } = {}) => {
    g.clearRect(0, 0, ...PX);
    const r = 60, x0 = 40, y0 = 30, cw = PX[0] - 80, ch = PX[1] - 90;
    const rr = (x, y, ww, hh) => { g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + ww, y, x + ww, y + hh, r); g.arcTo(x + ww, y + hh, x, y + hh, r); g.arcTo(x, y + hh, x, y, r); g.arcTo(x, y, x + ww, y, r); g.closePath(); };
    g.fillStyle = 'rgba(43,35,80,0.25)'; rr(x0 + 8, y0 + 30, cw, ch); g.fill();
    g.fillStyle = lip; rr(x0, y0 + 18, cw, ch); g.fill();
    g.fillStyle = '#FFFFFF'; rr(x0, y0, cw, ch); g.fill();
    // long words (watermelon) get smaller letters, so the word stays on the card
    g.font = '700 150px Andika'; g.textBaseline = 'alphabetic';
    const natural = parts.reduce((a, p) => a + g.measureText(p.text).width + (p.gap || 0), 0);
    if (natural > cw - 60) g.font = `700 ${Math.floor(150 * (cw - 60) / natural)}px Andika`;
    const widths = parts.map(p => g.measureText(p.text).width * (p.stretch || 1) + (p.gap || 0));
    let x = PX[0] / 2 - widths.reduce((a, b) => a + b, 0) / 2;
    parts.forEach((p, i) => {
      g.save(); g.translate(x + (p.gap || 0) / 2, y0 + ch * 0.74); g.scale(p.stretch || 1, 1);
      g.fillStyle = p.color; g.fillText(p.text, 0, 0); g.restore();
      if (p.mark) { g.fillStyle = 'rgba(255,61,95,0.22)'; g.beginPath(); g.roundRect(x + 4, y0 + ch * 0.8, widths[i] - 8, 16, 8); g.fill(); }
      x += widths[i];
    });
    tex.needsUpdate = true;
  };
  return mesh;
}

// a sparkly poof (white puffs that grow and fade), for a swap
export function poof() {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, toneMapped: false, depthWrite: false });
  const puffs = Array.from({ length: 12 }, (_, i) => { const p = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), m.clone()); g.add(p); return { p, a: i / 12 * Math.PI * 2, y: Math.sin(i * 2.1) * 0.25 }; });
  g.update = (k) => {   // k 0..1 through the poof, <0 or >1 hidden
    g.visible = k > 0 && k < 1;
    for (const { p, a, y } of puffs) { const r = 0.15 + 0.55 * k; p.position.set(Math.cos(a) * r, 0.45 + y * k + 0.2 * k, Math.sin(a) * r * 0.4); p.scale.setScalar(0.6 + 1.2 * k); p.material.opacity = 0.95 * (1 - k); }
  };
  return g;
}
