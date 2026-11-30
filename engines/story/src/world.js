// Sets besides the kit's Kerala home and porch (sets.js) and the sunny sea (sea.js): a sunny Kerala courtyard (garden).
// Each set: { group, anchors: { spot }, update(t) }, lit by its own makeStage(...) light setting.
import * as THREE from 'three';
import { makeCanvas, canvasTex, roofTiles, limewash, rng } from './textures.js';
import { rbox } from './props.js';
import { makeProp } from './library.js';

const std = (color, rough = 0.8, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });

// a warm late morning: high sun from the left, a bright sky
export const GARDEN_DAY = {
  shadowSize: 4, sunDir: [-4, 7, 4], sun: 2.4, sunColor: 0xfff0d8, hemi: [0xd6ecff, 0x6a8a4a, 0.85], rim: 0.8, rimColor: 0xffffff,
  sky: [0x2f86dc, 0x5ea8ec, 0xa8d2f4, 0x6a8a4a],   // a clear blue down to the horizon (a pale one read as flat grey) env: 'studio', envIntensity: 0.9, ground: false,
};

function grassTex() {
  const [c, g] = makeCanvas(512, 512); const r = rng(11);
  g.fillStyle = '#4fae4a'; g.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 2600; i++) { const x = r() * 512, y = r() * 512; g.strokeStyle = r() < 0.5 ? 'rgba(40,120,40,0.45)' : 'rgba(140,210,90,0.4)'; g.lineWidth = 1.4; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 4, y - 6 - r() * 6); g.stroke(); }
  return canvasTex(c, { repeat: [10, 10] });
}
function lateriteTex() {
  const [c, g] = makeCanvas(512, 256); const r = rng(5);
  g.fillStyle = '#b5563a'; g.fillRect(0, 0, 512, 256);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 5; col++) { const x = col * 104 + (row % 2) * 52, y = row * 64; g.fillStyle = `rgb(${170 + r() * 30},${78 + r() * 18},${52 + r() * 14})`; g.fillRect(x + 3, y + 3, 98, 58); }
  for (let i = 0; i < 900; i++) { g.fillStyle = 'rgba(90,30,20,0.35)'; g.beginPath(); g.arc(r() * 512, r() * 256, 1 + r() * 2.2, 0, 7); g.fill(); }
  return canvasTex(c, { repeat: [4, 1] });
}

export function gardenSet() {
  const group = new THREE.Group();
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; group.add(ground);
  // a red-earth path running back from the camera
  const path = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 14), std(0xc77a52, 0.95)); path.rotation.x = -Math.PI / 2; path.position.set(0.9, 0.004, -2); path.receiveShadow = true; group.add(path);
  // a low laterite wall across the back
  const wall = rbox(22, 0.7, 0.35, new THREE.MeshStandardMaterial({ map: lateriteTex(), roughness: 0.9 }), 0.02, [0, 0.35, -6.5]); group.add(wall);
  // the corner of a pale yellow house with a tiled roof, back left: a red-oxide plinth, green wooden windows with bars
  // (a plain white wall filled the side of close shots and looked like a placeholder)
  const house = rbox(3.2, 2.4, 2.4, new THREE.MeshStandardMaterial({ map: limewash('#f3dca0', 7, { repeat: [2, 1.5] }), roughness: 0.9 }), 0.02, [-4.6, 1.2, -4.6]); group.add(house);
  group.add(rbox(3.26, 0.32, 2.46, std(0x9a3b2a, 0.7), 0.01, [-4.6, 0.16, -4.6]));
  const winM = std(0x2f6b5a, 0.6), barM = std(0x1c1c1c, 0.4, { metalness: 0.5 }), darkM = std(0x1a1410, 0.9);
  const windowAt = (x, z, ry) => {
    const w = new THREE.Group(); w.position.set(x, 1.35, z); w.rotation.y = ry; group.add(w);
    w.add(rbox(0.9, 0.95, 0.05, darkM, 0.01, [0, 0, 0]));
    for (const s of [-1, 1]) w.add(rbox(0.42, 0.95, 0.04, winM, 0.01, [s * 0.66, 0, 0.03]));   // the shutters, open
    w.add(rbox(1.0, 0.08, 0.08, winM, 0.01, [0, 0.5, 0.03])); w.add(rbox(1.0, 0.08, 0.1, winM, 0.01, [0, -0.5, 0.04]));
    for (let i = 0; i < 5; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 8), barM); b.position.set(-0.32 + i * 0.16, 0, 0.04); w.add(b); }
  };
  windowAt(-5.4, -3.37, 0); windowAt(-2.97, -4.4, Math.PI / 2);
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 1.8), new THREE.MeshStandardMaterial({ map: roofTiles(5), roughness: 0.8, side: THREE.DoubleSide }));
  roof.position.set(-4.6, 2.75, -3.75); roof.rotation.x = -Math.PI / 2 + 0.55; group.add(roof);
  const door = rbox(0.8, 1.6, 0.06, std(0x5a3218, 0.6), 0.01, [-3.8, 0.8, -3.38]); group.add(door);
  // coconut palms behind the wall and a hibiscus bush with red flowers
  const palms = [[-1.6, -8.2, 1.0], [2.4, -9.4, 1.1], [5.6, -7.8, 0.95], [-6.5, -9.0, 1.05]].map(([x, z, s]) => { const p = makeProp('coconut_tree'); p.root.position.set(x, 0, z); p.root.scale.setScalar(s); p.root.rotation.y = x; group.add(p.root); return p; });
  const bush = new THREE.Group(); bush.position.set(2.8, 0, -5.4); group.add(bush);
  const r = rng(3);
  for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.32 + r() * 0.15, 16, 12), std(0x2e8a3a, 0.8)); m.position.set((r() - 0.5) * 0.9, 0.35 + r() * 0.45, (r() - 0.5) * 0.5); bush.add(m); }
  for (let i = 0; i < 10; i++) { const f = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), std(0xe0283c, 0.5)); f.position.set((r() - 0.5) * 1.0, 0.4 + r() * 0.6, 0.15 + r() * 0.2); f.scale.set(1.3, 0.6, 1.3); bush.add(f); }
  // soft clouds and the sun
  const cloudM = std(0xffffff, 1.0, { emissive: 0xffffff, emissiveIntensity: 0.35 });
  for (const [x, y, z, s] of [[-7, 7.5, -30, 1.6], [6, 9, -34, 2.0], [14, 6.5, -28, 1.3], [-12, 4.2, -30, 1.4], [3, 4.8, -32, 1.2], [9, 3.9, -27, 1.0]]) {
    const c = new THREE.Group();
    for (let k = 0; k < 6; k++) { const m = new THREE.Mesh(new THREE.SphereGeometry(s * (0.55 + 0.25 * Math.sin(k * 2.3)), 18, 12), cloudM); m.position.set((k - 2.5) * s * 0.55, Math.sin(k * 1.7) * s * 0.18, 0); m.scale.y = 0.7; c.add(m); }
    c.position.set(x, y, z); group.add(c);
  }
  group.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  ground.castShadow = false;
  return { group, anchors: { spot: new THREE.Vector3(0, 0, 0) }, update(t) { palms.forEach(p => p.set({ t })); } };
}

// a moonlit night in the same courtyard (the bedtime stories): a deep blue sky, a big soft moon, stars, cool moonlight
// from the left and a warm glow from the house's window
export const GARDEN_NIGHT = {
  shadowSize: 4, sunDir: [-3, 6, 3], sun: 0.62, sunColor: 0xa8bcff, hemi: [0x4a5c98, 0x141e1a, 0.6], rim: 0.6, rimColor: 0x9fb4ff,
  sky: [0x0a1238, 0x16245a, 0x2b3f7a, 0x10180f], env: 'studio', envIntensity: 0.35, ground: false,
};
export function nightSet() {
  const S = gardenSet();
  const moonM = new THREE.MeshBasicMaterial({ color: 0xfff3cf, toneMapped: false });
  const moon = new THREE.Mesh(new THREE.CircleGeometry(1.9, 48), moonM); moon.position.set(8, 6.5, -40); moon.lookAt(0, 1, 0); S.group.add(moon);
  const halo = new THREE.Mesh(new THREE.CircleGeometry(3.4, 48), new THREE.MeshBasicMaterial({ color: 0xfff3cf, transparent: true, opacity: 0.16, toneMapped: false, depthWrite: false }));
  halo.position.copy(moon.position).add(new THREE.Vector3(0, 0, -0.1)); halo.lookAt(0, 1, 0); S.group.add(halo);
  const r = rng(17), pts = [];
  for (let i = 0; i < 260; i++) { const a = (r() - 0.5) * 2.4, e = 0.08 + r() * 0.9; pts.push(Math.sin(a) * 60 * Math.cos(e), 60 * Math.sin(e), -Math.cos(a) * 60 * Math.cos(e)); }
  const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  const stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, toneMapped: false })); S.group.add(stars);
  // the clouds read as grey lumps at night: dim them
  S.group.traverse(o => { if (o.isMesh && o.material && o.material.emissive && o.material.emissiveIntensity === 0.35) { o.material = o.material.clone(); o.material.color.set(0x3a4a7a); o.material.emissiveIntensity = 0.05; } });
  // the house's windows glow warm
  const glow = new THREE.PointLight(0xffb468, 2.2, 6, 1.6); glow.position.set(-4.2, 1.5, -2.6); S.group.add(glow);
  return S;
}
