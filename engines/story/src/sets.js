// Sets for "A Story for Papa": Ammu's room in the Kerala home (night, rain), the porch outside (Part 3, star lantern),
// and Papa's shared room in Dubai (bunk beds, five sleeping roommates). Each returns { group, update(t), anchors... }.
// Lighting presets for makeStage are exported too (KERALA_NIGHT, DUBAI_NIGHT, PORCH_NIGHT) so every part matches.
import * as THREE from 'three';
import { std, box, rbox, shadow, fitUV, screenMat, nilavilakku, wallCalendar, wallClock, pillow, blanket, steelTumbler, waterBottle, readingLamp, hangingClothes, rainStreaks, eaveDrips, starLantern, glowSprite } from './props.js';
import { canvasTex, makeCanvas, limewash, redOxide, roofTiles, printFabric, checks, fleece, keralaNight, rainOnGlass, woodTexture } from './textures.js';
import { makePerson, ROOMMATES, POSES, withPose } from './human.js';

// makeStage presets (dim key, warm env). Shots add their own practical lights from the sets.
export const KERALA_NIGHT = { shadowSize: 2.5, sunDir: [1.5, 2.6, -2.5], sun: 0.32, sunColor: 0x8fb0e8, hemi: [0x3a4a6e, 0x2a1c14, 0.42], rim: 0.25, rimColor: 0x9fb8ff, sky: [0x0a1020, 0x0a1020, 0x0a1020, 0x0a1020], env: 'warm', envIntensity: 0.35, ground: false };
export const DUBAI_NIGHT = { shadowSize: 2.5, sunDir: [-2, 2.4, -1.5], sun: 0.3, sunColor: 0x9ab8ff, hemi: [0x46506e, 0x221c18, 0.4], rim: 0.3, rimColor: 0xa8c0ff, sky: [0x0a1020, 0x0a1020, 0x0a1020, 0x0a1020], env: 'warm', envIntensity: 0.35, ground: false };
export const PORCH_NIGHT = { shadowSize: 4, sunDir: [-2, 5, 3], sun: 0.25, sunColor: 0x8fa8e0, hemi: [0x2a3558, 0x1a140f, 0.35], rim: 0.3, rimColor: 0x8fa8e0, sky: [0x060b1a, 0x0b1630, 0x1a2a48, 0x0a0f18], env: 'warm', envIntensity: 0.3, ground: false };
// colour grades to pass from update(): { grade }
export const GRADE = {
  kerala: { vig: 0.42, tint: [1.03, 0.99, 0.95], lift: [0.008, 0.006, 0.012] },
  dubai: { vig: 0.45, tint: [0.97, 0.99, 1.04], lift: [0.006, 0.008, 0.016] },
};

export function wallWithHole(w, h, holes) {
  const s = new THREE.Shape(); s.moveTo(-w / 2, -h / 2); s.lineTo(w / 2, -h / 2); s.lineTo(w / 2, h / 2); s.lineTo(-w / 2, h / 2); s.closePath();
  for (const [hx, hy, hw, hh] of holes) { const p = new THREE.Path(); p.moveTo(hx, hy); p.lineTo(hx, hy + hh); p.lineTo(hx + hw, hy + hh); p.lineTo(hx + hw, hy); p.closePath(); s.holes.push(p); }
  return fitUV(new THREE.ShapeGeometry(s));
}
const wallMat = (map) => new THREE.MeshStandardMaterial({ map, roughness: 0.92 });

// =====================================================================================================================
// AMMU'S ROOM (Kerala home, night). Back wall z = -1.6 with the barred window (centre x 0.45, sill y 0.85),
// the bed along it (mattress top y 0.52, centre x 0.35, z -1.05), the nilavilakku on a stool at x -0.95,
// the calendar on the back wall at x -1.15, the clock at x 1.35. Ammu sits on the bed at anchors.seat facing +z.
// =====================================================================================================================
export function keralaRoom({ rain = true, door = false } = {}) {
  const g = new THREE.Group();
  const WALL = '#a9d3c9';
  const BW = 5, BH = 2.8, BZ = -1.6;
  const win = { x: 0.45, y: 0.85, w: 0.92, h: 1.05 };
  const back = new THREE.Mesh(wallWithHole(BW, BH, [[win.x - win.w / 2, win.y - BH / 2, win.w, win.h]]), wallMat(limewash(WALL, 3, { dado: '#6fa79a', repeat: [3, 1.6] })));
  back.position.set(0, BH / 2, BZ); back.receiveShadow = true; g.add(back);
  // Part 2: the right wall has the doorway to the passage (Amma watches from it); world z 0.5 is local x -0.4
  const DOOR = { z: 0.5, w: 0.95, h: 2.05 };
  for (const s of [-1, 1]) { const sw = new THREE.Mesh(door && s > 0 ? wallWithHole(5, BH, [[DOOR.z - 0.9 - DOOR.w / 2, -BH / 2, DOOR.w, DOOR.h]]) : new THREE.PlaneGeometry(5, BH), wallMat(limewash(WALL, 4 + s, { dado: '#6fa79a', repeat: [3, 1.6] }))); sw.position.set(s * 2.0, BH / 2, 0.9); sw.rotation.y = -s * Math.PI / 2; sw.receiveShadow = true; g.add(sw); }
  let doorLight = null;
  if (door) {
    const dm = new THREE.MeshStandardMaterial({ map: woodTexture(29, '#5a3418'), roughness: 0.55 });
    for (const dz of [-1, 1]) g.add(box(0.1, DOOR.h + 0.05, 0.08, dm, [2.0, (DOOR.h + 0.05) / 2, DOOR.z + dz * (DOOR.w / 2 + 0.04)]));
    g.add(box(0.12, 0.1, DOOR.w + 0.2, dm, [2.0, DOOR.h + 0.05, DOOR.z]));
    g.add(box(0.14, 0.03, DOOR.w, dm, [2.0, 0.015, DOOR.z]));
    // the passage: red oxide floor, a cream wall lit warm by the kitchen light
    const pf = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), new THREE.MeshPhysicalMaterial({ map: redOxide(13), roughness: 0.35, clearcoat: 0.3 }));
    pf.rotation.x = -Math.PI / 2; pf.position.set(2.8, 0.001, DOOR.z); pf.receiveShadow = true; g.add(pf);
    const pw = new THREE.Mesh(new THREE.PlaneGeometry(2.4, BH), wallMat(limewash('#ead9b8', 44, { dado: '#b9a27a', repeat: [1.5, 1.6] }))); pw.position.set(3.4, BH / 2, DOOR.z); pw.rotation.y = -Math.PI / 2; g.add(pw);
    for (const dz of [-1, 1]) { const sw2 = new THREE.Mesh(new THREE.PlaneGeometry(1.5, BH), wallMat(limewash('#e3cfa9', 45 + dz, { repeat: [1, 1.6] }))); sw2.position.set(2.7, BH / 2, DOOR.z + dz * 1.0); sw2.rotation.y = dz > 0 ? Math.PI : 0; g.add(sw2); }
    const pc = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.4), std(0x5a3a26, 0.9)); pc.rotation.x = Math.PI / 2; pc.position.set(2.8, BH, DOOR.z); g.add(pc);
    doorLight = new THREE.PointLight(0xffbe78, 1.5, 3.2, 1.5); doorLight.position.set(2.95, 2.05, DOOR.z - 0.25); g.add(doorLight);
    // a cotton door curtain pushed to one side
    const cg = new THREE.PlaneGeometry(0.22, 1.9, 16, 10); { const p = cg.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 70) * 0.02); cg.computeVertexNormals(); }
    const cur = new THREE.Mesh(cg, new THREE.MeshStandardMaterial({ map: printFabric('#e8d6a8', '#9a4a3a', { seed: 14, kind: 'dot', repeat: [1, 3] }), roughness: 0.95, side: THREE.DoubleSide }));
    cur.rotation.y = -Math.PI / 2; cur.position.set(1.96, 1.05, DOOR.z - DOOR.w / 2 + 0.1); g.add(cur);
  }
  const front = new THREE.Mesh(new THREE.PlaneGeometry(BW, BH), wallMat(limewash(WALL, 8, { dado: '#6fa79a', repeat: [3, 1.6] }))); front.position.set(0, BH / 2, 3.4); front.rotation.y = Math.PI; g.add(front);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshPhysicalMaterial({ map: redOxide(), roughness: 0.32, clearcoat: 0.35, clearcoatRoughness: 0.3 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 0.8; floor.receiveShadow = true; g.add(floor);
  // ceiling: sloping terracotta tiles on wooden rafters (seen from inside)
  const roofM = new THREE.MeshStandardMaterial({ map: roofTiles(4, { under: true }), roughness: 0.9 });
  for (const s of [-1, 1]) { const r = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.9), roofM); r.position.set(0, BH + 0.55, 0.9 + s * 1.3); r.rotation.x = Math.PI / 2 + s * 0.42; g.add(r); }
  const raftM = new THREE.MeshStandardMaterial({ map: woodTexture(23, '#4a2c18'), roughness: 0.7 });
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const rf = box(0.06, 0.08, 2.9, raftM, [-2.2 + i * 0.55, BH + 0.5, 0.9 + s * 1.3], [s * -0.42, 0, 0]); g.add(rf); }
  g.add(box(5, 0.12, 0.12, raftM, [0, BH + 1.05, 0.9]));
  g.add(box(5, 0.1, 0.14, raftM, [0, BH - 0.05, BZ + 0.07]));
  // ---------- the window: night outside, rain, drips from the eaves, wet glass, bars, open shutters ----------
  const W = new THREE.Group(); W.position.set(win.x, win.y, BZ); g.add(W);
  const outside = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.6), screenMat(canvasTex(keralaNight(512, 640)), 0.55)); outside.position.set(0, 0.45, -1.4); W.add(outside);
  const rainOut = rain ? rainStreaks(500, { x: [-1.2, 1.2], y: [-0.9, 2.2], z: [-1.2, -0.25], speed: 6.5, opacity: 0.38 }) : null; if (rainOut) W.add(rainOut);
  const drips = rain ? eaveDrips(10, { x: [-0.6, 0.6], y0: win.h + 0.22, y1: -0.3, z: -0.32 }) : null; if (drips) W.add(drips);
  const eave = box(2.4, 0.06, 0.6, std(0x5a2a18, 0.8), [0, win.h + 0.28, -0.5], [0.35, 0, 0]); W.add(eave);
  const [gc, gg] = makeCanvas(384, 440); const glassTex = canvasTex(gc);
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(win.w, win.h), new THREE.MeshBasicMaterial({ map: glassTex, transparent: true, depthWrite: false, color: new THREE.Color(0.75, 0.8, 0.9) }));
  glass.position.set(0, win.h / 2, -0.09); W.add(glass);
  const frameM = new THREE.MeshStandardMaterial({ map: woodTexture(31, '#2f6f68'), roughness: 0.6 });
  const t = 0.07;
  W.add(rbox(win.w + t * 2, t, 0.18, frameM, 0.01, [0, win.h + t / 2, -0.04]), rbox(win.w + t * 2.6, t, 0.24, frameM, 0.01, [0, -t / 2, 0.0]),
    rbox(t, win.h, 0.18, frameM, 0.01, [-win.w / 2 - t / 2, win.h / 2, -0.04]), rbox(t, win.h, 0.18, frameM, 0.01, [win.w / 2 + t / 2, win.h / 2, -0.04]));
  W.add(box(win.w, 0.035, 0.05, frameM, [0, win.h * 0.5, -0.11]));
  const barM = std(0x1d2428, 0.45, { metalness: 0.6 });
  for (let i = 0; i < 7; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, win.h, 10), barM); b.position.set(-win.w / 2 + (i + 1) * win.w / 8, win.h / 2, -0.03); W.add(b); }
  for (const s of [-1, 1]) {
    const sh = new THREE.Group(); sh.position.set(s * (win.w / 2 + 0.02), 0, 0.04); sh.rotation.y = s * -1.35; W.add(sh);
    sh.add(rbox(win.w / 2, win.h - 0.02, 0.035, frameM, 0.006, [s * win.w / 4, win.h / 2, 0]));
    for (let k = 0; k < 3; k++) sh.add(box(win.w / 2 - 0.1, 0.012, 0.01, std(0x245a54, 0.6), [s * win.w / 4, 0.2 + k * 0.33, 0.022]));
  }
  // curtain rod and a thin cotton curtain pushed to one side
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, win.w + 0.8, 10), std(0x8a6a3a, 0.4, { metalness: 0.5 })); rod.rotation.z = Math.PI / 2; rod.position.set(0, win.h + 0.18, 0.12); W.add(rod);
  { const cw = 0.36, ch = win.h + 0.5; const geo = new THREE.PlaneGeometry(cw, ch, 30, 12); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 60) * 0.018); geo.computeVertexNormals(); const cu = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: printFabric('#f2e6c8', '#c7703a', { seed: 9, kind: 'dot', repeat: [2, 3] }), roughness: 0.95, side: THREE.DoubleSide })); cu.position.set(-win.w / 2 - 0.2, win.h + 0.18 - ch / 2, 0.13); W.add(cu); }
  // ---------- the bed: a wooden cot, thin mattress, floral sheet, pillows ----------
  const bed = new THREE.Group(); bed.position.set(0.35, 0, -1.05); g.add(bed);
  const cotM = new THREE.MeshStandardMaterial({ map: woodTexture(17, '#6b3f22'), roughness: 0.55 });
  bed.add(rbox(1.95, 0.08, 1.0, cotM, 0.01, [0, 0.36, 0]));
  for (const [x, z] of [[-0.92, -0.45], [0.92, -0.45], [-0.92, 0.45], [0.92, 0.45]]) bed.add(box(0.07, 0.36, 0.07, cotM, [x, 0.18, z]));
  bed.add(rbox(0.07, 0.5, 1.0, cotM, 0.01, [-0.98, 0.55, 0]));
  const sheetTex = printFabric('#f4efe2', '#d76a6a', { seed: 5, repeat: [3, 2], leaf: '#6c9e72' });
  bed.add(rbox(1.9, 0.1, 0.96, new THREE.MeshStandardMaterial({ map: sheetTex, roughness: 0.95 }), 0.04, [0, 0.45, 0]));
  const pl1 = pillow({ w: 0.48, d: 0.3, h: 0.11, map: printFabric('#f6f1e6', '#7aa0c8', { seed: 2, kind: 'dot', repeat: [2, 2] }) }); pl1.position.set(-0.7, 0.55, -0.15); pl1.rotation.y = 0.1; bed.add(pl1);
  // ---------- nilavilakku on a little wooden stool ----------
  const stool = new THREE.Group(); stool.position.set(-0.95, 0, -1.2); g.add(stool);
  stool.add(rbox(0.36, 0.04, 0.36, cotM, 0.008, [0, 0.3, 0]));
  for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) stool.add(box(0.035, 0.29, 0.035, cotM, [x, 0.145, z]));
  const lamp = nilavilakku({ height: 0.6 }); lamp.position.set(0, 0.32, 0); stool.add(lamp);
  // ---------- calendar, clock, a little shelf ----------
  const cal = wallCalendar({ today: [11, 15], circle: [12, 25] }, 0.42); cal.position.set(-1.15, 1.95, BZ + 0.012); g.add(cal);
  const clock = wallClock({ r: 0.16 }); clock.position.set(1.42, 1.95, BZ + 0.012); g.add(clock);
  const shelf = rbox(0.6, 0.03, 0.2, cotM, 0.004, [1.42, 1.4, BZ + 0.1]); g.add(shelf);
  const tumb = steelTumbler(); tumb.position.set(1.28, 1.415, BZ + 0.1); g.add(tumb);
  for (let i = 0; i < 4; i++) g.add(rbox(0.035, 0.22 - i * 0.02, 0.15, std([0x8e3e50, 0x4c6e9a, 0xe0b04a, 0x5b8a6a][i], 0.7), 0.004, [1.46 + i * 0.04, 1.415 + (0.22 - i * 0.02) / 2, BZ + 0.1]));
  // a soft zero-watt night bulb glow on the right wall and a door curtain to the right
  const night = new THREE.PointLight(0xffb070, 0.28, 5, 1.6); night.position.set(1.8, 2.2, 0.4); g.add(night);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.03, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.8, 0.8) })); bulb.position.set(1.95, 2.25, door ? -0.5 : 0.4); g.add(bulb);
  const moon = new THREE.SpotLight(0x8fb0ff, 0.9, 6, 0.5, 0.8, 1.5); moon.position.set(win.x, win.y + 0.9, BZ - 1.2); moon.target.position.set(0.3, 0.5, -0.6); g.add(moon, moon.target);
  shadow(g); outside.castShadow = false; glass.castShadow = false;
  if (rainOut) rainOut.castShadow = false;
  bulb.castShadow = false;
  return {
    group: g, lamp, calendar: cal, clock, bed, window: W, glass, nightLight: night, doorLight,
    anchors: {
      door: new THREE.Vector3(2.0, 0, DOOR.z),          // the doorway (Amma stands just inside it, facing -x)
      seat: new THREE.Vector3(0.4, 0.5, -1.0),        // Ammu's hips on the mattress, facing +z
      phoneSpot: new THREE.Vector3(0.42, 0.5, -0.66),   // phone propped on the bed in front of her
      windowCentre: new THREE.Vector3(win.x, win.y + win.h / 2, BZ),
    },
    update(t) {
      lamp.update(t);
      if (rainOut) rainOut.update(t);
      if (drips) drips.update(t);
      rainOnGlass(gg, 384, 440, t); glassTex.needsUpdate = true;
      clock.set(9, 0, (t * 1) % 60);
    },
  };
}

// =====================================================================================================================
// PAPA'S SHARED ROOM IN DUBAI (night). Two bunks along the back wall z = -1.4 (four sleepers) and one along the left
// wall (one sleeper). Papa sits on a plastic chair in the middle at anchors.seat facing +z, reading to his phone,
// which stands on a stool in front of him (anchors.phoneSpot, screen facing -z toward him). From the phone's front
// camera the bunks and the sleeping roommates are behind him.
// =====================================================================================================================
function bunk({ curtain = null, seed = 1 } = {}) {
  const g = new THREE.Group();
  const M = std(0x4a5a6a, 0.45, { metalness: 0.6 });
  for (const [x, z] of [[-0.95, -0.42], [0.95, -0.42], [-0.95, 0.42], [0.95, 0.42]]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.75, 10), M); p.position.set(x, 0.875, z); g.add(p); }
  for (const y of [0.32, 1.32]) {
    for (const z of [-0.42, 0.42]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 8), M); r.rotation.z = Math.PI / 2; r.position.set(0, y, z); g.add(r); }
    g.add(rbox(1.86, 0.09, 0.8, std(0xe9e4d8, 0.95), 0.03, [0, y + 0.06, 0]));
  }
  for (const z of [-0.42, 0.42]) { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 1.9, 8), M); r.rotation.z = Math.PI / 2; r.position.set(0, 1.58, z); g.add(r); }
  for (let k = 0; k < 3; k++) { const rr = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.84, 8), M); rr.rotation.x = Math.PI / 2; rr.position.set(0.95, 0.6 + k * 0.25, 0); g.add(rr); }
  if (curtain) {
    const geo = new THREE.PlaneGeometry(0.7, 0.95, 24, 8); const p = geo.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 40 + seed) * 0.02); geo.computeVertexNormals();
    const cu = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: printFabric(curtain[0], curtain[1], { seed, kind: 'dot', repeat: [2, 2] }), roughness: 0.95, side: THREE.DoubleSide }));
    cu.position.set(0.6, 1.88, 0.44); g.add(cu);
  }
  return shadow(g);
}
function sleeper(variant, { flip = false, seed = 1 } = {}) {
  // a roommate asleep on his side under a fleece blanket: head on the pillow, the body a soft lump (bunk-local, along x)
  const g = new THREE.Group();
  const p = makePerson('roommate', variant);
  p.setPose(withPose(POSES.LIE, { lHip: [-0.5, 0, 0.05], rHip: [-0.6, 0, -0.05], lKn: [0.9, 0, 0], rKn: [1.0, 0, 0], neck: [0.1, 0, 0], head: [0.1, 0, 0] }));
  p.setFace({ blink: 1, smile: 0.05 });
  for (const k of ['lSh', 'rSh']) p.j[k].visible = false;   // arms under the blanket
  const holder = new THREE.Group(); holder.add(p.root);
  p.root.rotation.set(0, 0, 0);
  // lay him down: feet toward -x, head toward +x, facing the room (+z), on his side
  holder.rotation.set(0, 0, -Math.PI / 2); holder.position.set(-0.98, 0.17, -0.05);
  g.add(holder);
  const bl = blanket({ w: 0.6, d: 1.15, h: 0.24, map: fleece(['#7b2f3a', '#2d4f7a', '#5a3b6b', '#3b5f3b', '#8a5a2a'][seed % 5], ['#e9a7a0', '#9cc0e8', '#c9a7e0', '#a8d8a0', '#f0c890'][seed % 5], seed), seed });
  bl.rotation.z = Math.PI / 2; bl.position.set(-0.3, 0.1, 0.0); g.add(bl);
  const pl = pillow({ w: 0.36, d: 0.3, h: 0.1, color: 0xf0ece2 }); pl.position.set(0.72, 0.06, -0.04); g.add(pl);
  g.userData.blanket = bl;
  if (flip) g.rotation.y = Math.PI;
  return g;
}
export function dubaiRoom({ asleep = [0, 1, 2, 3, 4] } = {}) {
  const g = new THREE.Group();
  const WALL = '#e8e2d2';
  const back = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), wallMat(limewash(WALL, 21, { repeat: [3, 1.6] })));
  back.position.set(0, 1.4, -1.4); back.receiveShadow = true; g.add(back);
  const right = new THREE.Mesh(wallWithHole(5, 2.8, [[-1.2, 1.1 - 1.4, 0.8, 0.6]]), wallMat(limewash('#e2dccb', 23, { repeat: [3, 1.6] })));
  right.position.set(1.9, 1.4, 1.0); right.rotation.y = -Math.PI / 2; right.receiveShadow = true; g.add(right);
  const left = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), wallMat(limewash('#e2dccb', 24, { repeat: [3, 1.6] }))); left.position.set(-1.9, 1.4, 1.0); left.rotation.y = Math.PI / 2; g.add(left);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.8), wallMat(limewash('#e2dccb', 25, { repeat: [3, 1.6] }))); front.position.set(0, 1.4, 3.0); front.rotation.y = Math.PI; g.add(front);
  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), std(0xdcd6c8, 0.95)); ceil.rotation.x = Math.PI / 2; ceil.position.set(0, 2.8, 0.8); g.add(ceil);
  const [fc, fg] = makeCanvas(256); fg.fillStyle = '#9a9184'; fg.fillRect(0, 0, 256, 256); fg.fillStyle = '#cfc5b2'; for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) fg.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(6, 6), new THREE.MeshPhysicalMaterial({ map: canvasTex(fc, { repeat: [10, 10] }), roughness: 0.4, clearcoat: 0.2 }));
  floor.rotation.x = -Math.PI / 2; floor.position.z = 0.8; floor.receiveShadow = true; g.add(floor);
  // small window on the right wall: city lights, a window AC under it
  const [nc, ng] = makeCanvas(256, 200); const sk = ng.createLinearGradient(0, 0, 0, 200); sk.addColorStop(0, '#0b1430'); sk.addColorStop(1, '#2a2d4a'); ng.fillStyle = sk; ng.fillRect(0, 0, 256, 200);
  for (let i = 0; i < 40; i++) { ng.fillStyle = `rgba(255,${200 + (i * 7) % 50},${120 + (i * 13) % 80},${0.4 + (i % 5) * 0.12})`; ng.fillRect((i * 37) % 256, 90 + (i * 23) % 100, 4, 6); }
  const view = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.7), screenMat(canvasTex(nc), 0.7)); view.rotation.y = -Math.PI / 2; view.position.set(2.05, 1.4, 1.8); g.add(view);
  const ac = rbox(0.3, 0.36, 0.6, std(0xe8e6e0, 0.5), 0.02, [1.78, 0.85, 1.8]); g.add(ac);
  const acLed = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 3, 0.6) })); acLed.position.set(1.625, 0.98, 1.6); g.add(acLed);
  // bunks: A and B against the back wall, C along the left wall
  const bA = bunk({ curtain: null, seed: 2 }); bA.position.set(-0.85, 0, -0.95); g.add(bA);
  const bB = bunk({ curtain: null, seed: 4 }); bB.position.set(1.0, 0, -0.95); g.add(bB);
  const bC = bunk({ curtain: null, seed: 5 }); bC.rotation.y = Math.PI / 2; bC.position.set(-1.42, 0, 0.95); g.add(bC);
  const sleepers = [];
  const put = (parent, v, y, flip, seed) => { if (!asleep.includes(v)) return; const s = sleeper(ROOMMATES[v], { flip, seed }); s.position.y = y; parent.add(s); sleepers.push(s); };
  put(bA, 0, 0.42, true, 0); put(bA, 1, 1.42, false, 1);
  put(bB, 2, 0.42, false, 2); put(bB, 3, 1.42, true, 3);
  put(bC, 4, 0.42, false, 4);
  // clothes on a line above the bunks, bags under them, a shoe rack
  const line = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.003, 3.2, 6), std(0x333333, 0.8)); line.rotation.z = Math.PI / 2; line.position.set(0, 2.25, -1.33); g.add(line);
  const cl = hangingClothes(6, 3); cl.position.set(-1.3, 2.24, -1.3); g.add(cl);
  for (let i = 0; i < 3; i++) g.add(rbox(0.55, 0.22, 0.4, std([0x5a2a2a, 0x2a3a5a, 0x3a4a2a][i], 0.6), 0.03, [-1.2 + i * 0.95, 0.11, -0.85]));
  // Papa's plastic chair and the stool with his phone, water bottle and a little lamp
  const plM = std(0x3a7ad8, 0.45);
  const chair = new THREE.Group(); chair.position.set(0.2, 0, -0.25); g.add(chair);
  chair.add(rbox(0.44, 0.03, 0.42, std(0xe8e4dc, 0.5), 0.02, [0, 0.44, 0]));
  for (const [x, z] of [[-0.18, -0.17], [0.18, -0.17], [-0.18, 0.17], [0.18, 0.17]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.022, 0.44, 10), std(0xe8e4dc, 0.5)); l.position.set(x, 0.22, z); chair.add(l); }
  chair.add(rbox(0.44, 0.36, 0.03, std(0xe8e4dc, 0.5), 0.02, [0, 0.66, -0.2]));
  const stool = new THREE.Group(); stool.position.set(0.22, 0, 0.36); g.add(stool);
  stool.add(rbox(0.32, 0.03, 0.32, plM, 0.01, [0, 0.42, 0]));
  for (const [x, z] of [[-0.13, -0.13], [0.13, -0.13], [-0.13, 0.13], [0.13, 0.13]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 0.42, 10), plM); l.position.set(x, 0.21, z); stool.add(l); }
  const wb = waterBottle(); wb.position.set(0.0, 0.435, 0.08); stool.add(wb);
  const lampP = readingLamp(); lampP.position.set(-0.11, 0.435, 0.08); lampP.rotation.y = Math.PI - 0.6; stool.add(lampP);
  lampP.spot.intensity = 1.6;
  lampP.visible = false;   // its glare reads badly on camera: a warm light stands in for it
  const lampGlow = new THREE.PointLight(0xffc888, 0.22, 2.4, 1.6); lampGlow.position.set(0.45, 1.45, -0.3); stool.add(lampGlow);
  const city = new THREE.SpotLight(0x7f9fe8, 0.8, 6, 0.7, 0.8, 1.5); city.position.set(2.2, 1.6, 1.8); city.target.position.set(0.2, 0.8, -0.4); g.add(city, city.target);
  const fill = new THREE.PointLight(0xffc890, 0.22, 5, 1.6); fill.position.set(0.2, 1.8, 0.9); g.add(fill);
  shadow(g); view.castShadow = false; acLed.castShadow = false;
  return {
    group: g, sleepers, lamp: lampP, stool, chair, bunks: [bA, bB, bC],
    anchors: {
      seat: new THREE.Vector3(0.2, 0.0, -0.22),          // Papa's root on the chair (seat 0.45), facing +z
      phoneSpot: new THREE.Vector3(0.22, 0.455, 0.42),    // phone base on the stool (screen toward -z)
    },
    update(t) {
      sleepers.forEach((s, i) => { s.userData.blanket.scale.z = 1 + Math.sin(t * 1.3 + i * 1.7) * 0.04; });
    },
  };
}

// =====================================================================================================================
// THE PORCH (Kerala home from outside, night): tiled roof with eaves, two round pillars, the sit-out ledge, wooden
// double door (doorL/doorR swing with setDoor(k)), barred windows glowing warm, and the star lantern on the eave.
// Front faces +z; the door is at x 0, z -0.6. For Part 3.
// =====================================================================================================================
export function keralaPorch({ star = true, rain = false } = {}) {
  const g = new THREE.Group();
  const wallM = wallMat(limewash('#e9e0c8', 41, { dado: '#b7a98a', repeat: [3, 1.4] }));
  const front = new THREE.Mesh(wallWithHole(7, 3.2, [[-0.55, -1.6, 1.1, 2.1], [-2.3, -0.75, 0.9, 1.0], [1.4, -0.75, 0.9, 1.0]]), wallM);
  front.position.set(0, 1.6, -0.6); g.add(front);
  const floorM = new THREE.MeshPhysicalMaterial({ map: redOxide(12), roughness: 0.3, clearcoat: 0.3 });
  const sitout = rbox(5.4, 0.35, 2.2, floorM, 0.02, [0, 0.175, 0.5]); g.add(sitout);
  for (let k = 0; k < 2; k++) g.add(rbox(1.6, 0.17, 0.32, std(0x8a8070, 0.8), 0.01, [0, 0.085 - k * 0.0, 1.75 + k * 0.3]));
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(20, 20), std(0x2a2a20, 0.95)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.001; g.add(ground);
  // low ledge (charupadi) along the sides and two round pillars
  for (const s of [-1, 1]) { g.add(rbox(1.6, 0.45, 0.3, wallM, 0.02, [s * 1.9, 0.57, 1.45])); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 2.45, 24), std(0xf0e8d4, 0.7)); p.position.set(s * 1.1, 1.57, 1.45); g.add(p); }
  // roof: sloping tiles over the porch with a wooden fascia
  const tiles = new THREE.MeshStandardMaterial({ map: roofTiles(7), roughness: 0.85 });
  const roof = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 3.4), tiles); roof.position.set(0, 3.3, 0.6); roof.rotation.x = -Math.PI / 2 + 0.5; g.add(roof);
  const fascia = box(6.4, 0.18, 0.05, new THREE.MeshStandardMaterial({ map: woodTexture(8, '#3a2214'), roughness: 0.7 }), [0, 2.62, 2.12]); g.add(fascia);
  const under = new THREE.Mesh(new THREE.PlaneGeometry(6.4, 2.8), std(0x6a3a22, 0.9)); under.position.set(0, 2.78, 0.75); under.rotation.x = Math.PI / 2 + 0.2; g.add(under);
  // the door (two leaves) and warm windows
  const doorM = new THREE.MeshStandardMaterial({ map: woodTexture(15, '#5a3218'), roughness: 0.55 });
  const mkLeaf = (s) => { const pv = new THREE.Group(); pv.position.set(s * 0.55, 0.35, -0.6); g.add(pv); const lf = rbox(0.54, 2.08, 0.05, doorM, 0.01, [-s * 0.275, 1.05, 0]); pv.add(lf); for (let k = 0; k < 3; k++) pv.add(rbox(0.38, 0.5, 0.02, doorM, 0.01, [-s * 0.275, 0.4 + k * 0.62, 0.03])); const knob = new THREE.Mesh(new THREE.SphereGeometry(0.02, 12, 8), std(0xc9a24a, 0.3, { metalness: 0.8 })); knob.position.set(-s * 0.5, 1.0, 0.05); pv.add(knob); return pv; };
  const doorL = mkLeaf(-1), doorR = mkLeaf(1);
  const inside = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 2.2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.4, 0.95, 0.55) })); inside.position.set(0, 1.45, -0.9); g.add(inside);
  for (const x of [-1.85, 1.85]) { const wv = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 1.0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 0.85, 0.45) })); wv.position.set(x, 1.35, -0.75); g.add(wv); for (let i = 0; i < 6; i++) { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 1.0, 8), std(0x1d2428, 0.5)); b.position.set(x - 0.45 + (i + 1) * 0.9 / 7, 1.35, -0.62); g.add(b); } }
  const porchLight = new THREE.PointLight(0xffb060, 0.6, 6, 1.6); porchLight.position.set(0, 2.3, 0.2); g.add(porchLight);
  // coconut palms and plantains as dark shapes behind
  const palmM = std(0x0d1510, 0.9);
  for (const [x, z, h] of [[-4.2, -2.5, 6], [3.8, -3.2, 7]]) { const tr = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, h, 10), palmM); tr.position.set(x, h / 2, z); tr.rotation.z = x < 0 ? 0.08 : -0.06; g.add(tr); for (let k = 0; k < 8; k++) { const lf = new THREE.Mesh(new THREE.ConeGeometry(0.25, 2.2, 4), palmM); lf.scale.z = 0.15; lf.position.set(x, h, z); lf.rotation.set(0, k * Math.PI / 4, 1.3); lf.translateY(1.0); g.add(lf); } }
  let lantern = null;
  if (star) { lantern = starLantern({ size: 0.4 }); lantern.position.set(1.1, 2.0, 1.9); g.add(lantern); const wire = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.55, 4), std(0x222222, 0.8)); wire.position.set(1.1, 2.52, 1.9); g.add(wire); }
  const rainOut = rain ? rainStreaks(900, { x: [-3.5, 3.5], y: [0, 4], z: [2.2, 4], speed: 7, opacity: 0.35 }) : null; if (rainOut) g.add(rainOut);
  shadow(g); inside.castShadow = false;
  return {
    group: g, lantern, doorL, doorR, porchLight,
    anchors: { door: new THREE.Vector3(0, 0.35, -0.55), sitout: new THREE.Vector3(0, 0.35, 0.6) },
    setDoor(k) { doorL.rotation.y = -k * 1.4; doorR.rotation.y = k * 1.4; },
    update(t) { if (lantern) lantern.update(t); if (rainOut) rainOut.update(t); },
  };
}

// ---------------------------------------------------------------- kit views (kitcheck.js)
import { cam, place } from './anim.js';
function view(buildSet, light, camPos, look, fov = 40, extra = null) {
  return ({ makeStage }) => {
    const scene = makeStage(light);
    const S = buildSet(); scene.add(S.group);
    if (extra) extra(scene, S);
    const c = cam(fov);
    return { scene, camera: c, update(t) { S.update(t); place(c, camPos, look); return { exposure: 1.0, bloom: 0.6, bloomThreshold: 0.6, grade: GRADE.kerala }; } };
  };
}
export const KIT_VIEWS = [
  { start: 8, end: 9, build: view(() => keralaRoom(), KERALA_NIGHT, [0.2, 1.35, 2.2], [0.1, 1.0, -1.2], 50, (scene, S) => { const a = makePerson('ammu'); a.root.position.copy(S.anchors.seat).setY(0); a.setPose(withPose(POSES.CROSS, { drop: -0.555 + 0.5 / 0.6 * 0.0 })); a.root.position.y = 0.5 - 0.56 * 0.6 + 0.02; a.setSkirt(1); scene.add(a.root); }) },
  { start: 9, end: 10, build: view(() => dubaiRoom(), DUBAI_NIGHT, [0.35, 1.05, 1.9], [0.15, 1.0, -0.6], 50, (scene, S) => { const p = makePerson('papa'); p.root.position.copy(S.anchors.seat); p.setPose(POSES.SIT); p.setFace({ smile: 0.5 }); scene.add(p.root); }) },
  { start: 10, end: 11, build: view(() => keralaPorch(), PORCH_NIGHT, [0.4, 1.6, 6.5], [0.2, 1.4, 0], 45) },
];
