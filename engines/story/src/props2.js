// Part 2 props: the sheet tent over Ammu, a pointing hand for screen inserts, Papa's half-packed travel bag on his
// bunk (the rewatch clue), Ammu's school bag. Same conventions as props.js (metres, +y up, fronts face +z).
import * as THREE from 'three';
import { std, rbox, box, shadow } from './props.js';
import { printFabric, fabricBump, rng } from './textures.js';

// the floral bedsheet (the same print as the cot's sheet) pulled over her head: a dome open at the front (+z),
// folds running down, the hem spreading on the mattress, the front edges drooping like a hood.
export function tentSheet({ r = 0.5, h = 0.74, open = 1.75, seed = 3 } = {}) {
  const geo = new THREE.SphereGeometry(1, 64, 28, Math.PI / 2 + open / 2, Math.PI * 2 - open, 0, Math.PI / 2);
  const p = geo.attributes.position, R = rng(seed), ph = R() * 6;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const a = Math.atan2(z, -x);                       // the sphere's phi
    const down = 1 - y;                                 // 0 at the top .. 1 at the hem
    const edge = Math.min(Math.abs(a - (Math.PI / 2 + open / 2)), Math.abs(a - (Math.PI / 2 - open / 2 + Math.PI * 2)), Math.abs(a - (Math.PI / 2 - open / 2)));
    const fold = 1 + 0.06 * Math.sin(a * 11 + ph) * down + 0.03 * Math.sin(a * 23 + ph * 2) * down;
    const hem = 1 + 0.22 * Math.max(0, down - 0.7) / 0.3;
    const hood = Math.max(0, 1 - edge / 0.5);           // near the opening: hang lower and a little inward
    x *= fold * hem * (1 - 0.12 * hood); z *= fold * hem * (1 - 0.12 * hood);
    y = y * (1 - 0.18 * hood * (1 - down));
    p.setXYZ(i, x * r, y * h + Math.sin(a * 7 + ph) * 0.01 * down, z * r);
  }
  geo.computeVertexNormals();
  const map = printFabric('#f4efe2', '#d76a6a', { seed: 5, repeat: [3, 2], leaf: '#6c9e72' });
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map, roughness: 0.95, side: THREE.DoubleSide, bumpMap: fabricBump(), bumpScale: 1.0, emissive: 0xffb070, emissiveMap: map, emissiveIntensity: 0.035 }));
  m.castShadow = true; m.receiveShadow = true;
  return m;
}

// a hand with the index finger out, for close inserts on a phone screen. Local frame: the fingertip is at the origin
// and the finger points along +z, so hand.lookAt(a point past the tip) aims it; the forearm runs back along -z.
// skin: a material (use the character's own: person.mats.skin). child: Ammu's size. bangles: Amma's gold bangles.
export function pointingHand(skin, { child = true, bangles = false, sleeve = null } = {}) {
  const k = child ? 0.62 : 0.92;
  const g = new THREE.Group();
  const s = (r, pos, scl) => { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), skin); m.position.set(...pos); m.scale.set(...scl); return m; };
  const cap = (r, len, pos, rot) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, len, 6, 14), skin); m.position.set(...pos); m.rotation.set(...rot); return m; };
  const H = new THREE.Group(); H.scale.setScalar(k); g.add(H);
  // index finger along +z ending at the origin
  H.add(cap(0.0105, 0.05, [0, 0, -0.035], [Math.PI / 2, 0, 0]));
  // palm, knuckles, three curled fingers, thumb
  H.add(s(0.044, [0.006, -0.012, -0.1], [0.95, 0.58, 1.15]));
  for (let i = 0; i < 3; i++) H.add(s(0.0125, [0.018 + i * 0.016, -0.026, -0.058 - i * 0.004], [1, 1, 1.1]));
  H.add(cap(0.011, 0.028, [-0.03, -0.016, -0.078], [Math.PI / 2 - 0.5, 0.7, 0]));
  // wrist and forearm
  H.add(cap(0.032, 0.05, [0.006, -0.014, -0.17], [Math.PI / 2, 0, 0]));
  H.add(cap(0.036, 0.26, [0.006, -0.016, -0.33], [Math.PI / 2, 0, 0]));
  if (bangles) { const gold = std(0xd9b45a, 0.3, { metalness: 0.8 }); for (let b = 0; b < 2; b++) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.0045, 8, 28), gold); t.position.set(0.006, -0.015, -0.2 - b * 0.014); H.add(t); } }
  if (sleeve) { const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.05, 0.16, 20, 1, true), sleeve); sl.rotation.x = Math.PI / 2; sl.position.set(0.006, -0.016, -0.46); H.add(sl); }
  shadow(g);
  return g;
}

// Papa's travel bag, half packed: open top, folded shirts and a towel inside, one sleeve over the side
export function openBag({ color = 0x2f3a4a } = {}) {
  const g = new THREE.Group();
  const M = new THREE.MeshStandardMaterial({ color, roughness: 0.75, bumpMap: fabricBump(), bumpScale: 1.5 });
  // body as an open box (no top), rounded look from thick walls
  g.add(rbox(0.55, 0.04, 0.28, M, 0.02, [0, 0.02, 0]));
  for (const sx of [-1, 1]) g.add(rbox(0.04, 0.26, 0.28, M, 0.015, [sx * 0.255, 0.13, 0]));
  for (const sz of [-1, 1]) g.add(rbox(0.55, 0.26, 0.035, M, 0.015, [0, 0.13, sz * 0.123]));
  // the lid flopped back with its zip
  const lid = rbox(0.55, 0.03, 0.3, M, 0.015, [0, 0, 0]); const lidG = new THREE.Group(); lidG.position.set(0, 0.26, -0.14); lidG.rotation.x = -1.9; lidG.add(lid); lid.position.z = -0.15; g.add(lidG);
  g.add(box(0.5, 0.008, 0.01, std(0x1a1a1a, 0.5), [0, 0.262, 0.14]));
  // clothes: folded shirts, a towel, a little gift box with a ribbon (for home)
  const cols = [0x9db7d6, 0xe8e2d2, 0x6b8a5a];
  cols.forEach((c, i) => g.add(rbox(0.2, 0.05, 0.2, std(c, 0.9), 0.012, [-0.13 + i * 0.12, 0.21 + (i % 2) * 0.02, -0.01])));
  g.add(rbox(0.12, 0.08, 0.1, std(0xc0392b, 0.6), 0.008, [0.15, 0.25, 0.04]));
  g.add(box(0.125, 0.084, 0.018, std(0xf0c040, 0.4), [0.15, 0.25, 0.04]));
  const sleeveG = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.18, 4, 10), std(0x9db7d6, 0.9)); sleeveG.rotation.set(1.2, 0, 0.3); sleeveG.position.set(-0.12, 0.2, 0.18); g.add(sleeveG);
  return shadow(g);
}

// Ammu's school bag, dropped by the cot
export function schoolBag({ color = 0xc0392b } = {}) {
  const g = new THREE.Group();
  const M = new THREE.MeshStandardMaterial({ color, roughness: 0.7, bumpMap: fabricBump(), bumpScale: 1.2 });
  g.add(rbox(0.3, 0.36, 0.13, M, 0.05, [0, 0.18, 0]));
  g.add(rbox(0.22, 0.16, 0.05, std(new THREE.Color(color).multiplyScalar(0.8), 0.7), 0.02, [0, 0.12, 0.085]));
  for (const sx of [-1, 1]) { const st = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.012, 6, 18, Math.PI), std(0x2a2a2a, 0.7)); st.rotation.set(0, Math.PI / 2, 0); st.position.set(sx * 0.08, 0.2, -0.08); g.add(st); }
  g.add(box(0.06, 0.03, 0.02, std(0xf0c040, 0.4), [0, 0.3, 0.07]));
  g.rotation.set(-1.2, 0.4, 0); g.position.y = 0.07;
  return shadow(g);
}
