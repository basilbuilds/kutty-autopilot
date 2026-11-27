// Props for "A Story for Papa" (units: metres, +y up, fronts face +z unless noted). Every animated prop has update(t)
// that depends only on t, so a render can start anywhere.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { makeCanvas, canvasTex, woodTexture, glowTexture, clockDial, calendarCanvas, CAL_PX, bookCover, bookIllustration, drawTextPage, BOOK_PX, rng, fabricBump } from './textures.js';

export const shadow = o => { o.traverse(c => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return o; };
export const std = (color, rough = 0.7, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, ...extra });
export const box = (w, h, d, mat, p = [0, 0, 0], r = [0, 0, 0]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(...p); m.rotation.set(...r); return m; };
export function rbox(w, h, d, mat, r = 0.01, p = [0, 0, 0]) {
  const m = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), mat);
  m.position.set(...p); return m;
}
export function roundedRectShape(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
export function fitUV(geo) {
  geo.computeBoundingBox(); const b = geo.boundingBox, p = geo.attributes.position, uv = geo.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) - b.min.x) / (b.max.x - b.min.x), (p.getY(i) - b.min.y) / (b.max.y - b.min.y));
  return geo;
}
// an emissive canvas material (brightened so tone mapping keeps the colours)
export function screenMat(map, bright = 1.3, extra = {}) {
  return new THREE.MeshBasicMaterial({ map, color: new THREE.Color(bright, bright, bright), ...extra });
}
let _glow = null;
export function glowSprite(color = 0xffffff, size = 1, opacity = 1) {
  _glow = _glow || glowTexture();
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: _glow, color, blending: THREE.AdditiveBlending, transparent: true, opacity, depthWrite: false, toneMapped: false }));
  s.scale.setScalar(size);
  return s;
}
const flick = (t, seed = 0) => 0.85 + 0.09 * Math.sin(t * 17.3 + seed) + 0.05 * Math.sin(t * 31.7 + seed * 2.1) + 0.04 * Math.sin(t * 7.1 + seed * 3.3);

// =====================================================================================================================
// THE PHONE with a live video-call screen
//   const ph = phone(); ph.screen.material is a shader: video (render-target texture) + UI canvas + glitch controls
//   ph.setVideo(texture)   the far-end camera (a liveScreen texture, see rtt.js), or null for a plain background
//   ph.drawUI(fn(ctx, W, H))   redraw the UI layer (transparent canvas 540 x 1170)
//   ph.setGlitch({ pix, glitch, freeze, dim, bright })   pix = blocks across (0 off), glitch 0..1, dim 0..1
// =====================================================================================================================
export const SCREEN_PX = [540, 1170];
const SCREEN_FRAG = `
  uniform sampler2D uVideo, uUI; uniform float uHasVideo, uPix, uGlitch, uTime, uDim, uBright, uGray; uniform vec3 uBg;
  varying vec2 vUv;
  float h1(float n){ return fract(sin(n * 91.345) * 47453.21); }
  void main(){
    vec2 uv = vUv;
    // glitch: torn horizontal bands and a little colour split
    float band = floor(uv.y * 26.0 + floor(uTime * 12.0) * 3.0);
    float tear = step(0.62, h1(band + 0.37)) * (h1(band) - 0.5) * 0.12 * uGlitch;
    vec2 vu = vec2(uv.x + tear, uv.y);
    if (uPix > 0.5) { vec2 n = vec2(uPix, uPix * 2.1667); vu = (floor(vu * n) + 0.5) / n; }
    vec3 v = uBg;
    if (uHasVideo > 0.5) {
      float sh = 0.006 * uGlitch;
      v = vec3(texture2D(uVideo, vu + vec2(sh, 0.0)).r, texture2D(uVideo, vu).g, texture2D(uVideo, vu - vec2(sh, 0.0)).b);
    }
    float l = dot(v, vec3(0.299, 0.587, 0.114));
    v = mix(v, vec3(l), uGray) * (1.0 - uDim);
    vec4 ui = texture2D(uUI, uv);
    vec3 c = mix(v, ui.rgb * 1.25, ui.a) * uBright;
    // true screen colours: undo the frame's ACES tone mapping (it made the app's pastel screens hazy and washed out)
    if (uExpo > 0.0) c = min(untone(mix(v, ui.rgb, ui.a) * min(uBright / 0.9, 1.0)), vec3(4.0));
    gl_FragColor = vec4(c, 1.0);
  }`;
// three's ACESFilmicToneMapping is out = OUT * fit(IN * x * exposure / 0.6) (the matrices given by columns in its GLSL);
// a screen that shows its own colours needs x for a wanted out, so the shader gets both matrices inverted
const ACES_IN = new THREE.Matrix3().set(0.59719, 0.35458, 0.04823, 0.07600, 0.90834, 0.01566, 0.02840, 0.13383, 0.83777);
const ACES_OUT = new THREE.Matrix3().set(1.60475, -0.53108, -0.07367, -0.10208, 1.10813, -0.00605, -0.00327, -0.07276, 1.07602);
const ACES_IN_INV = ACES_IN.clone().invert(), ACES_OUT_INV = ACES_OUT.clone().invert();
const UNTONE = `
  uniform float uExpo; uniform mat3 uInInv, uOutInv;
  vec3 untone(vec3 lin) {
    vec3 y = clamp(uOutInv * lin, 0.0, 0.97);
    vec3 A = y * 0.983729 - 1.0, B = y * 0.4329510 - 0.0245786, C = y * 0.238081 + 0.000090537;
    vec3 v = (-B - sqrt(max(B * B - 4.0 * A * C, 0.0))) / (2.0 * A);   // the fit's inverse (the positive root)
    return max(uInInv * v, 0.0) * 0.6 / uExpo;
  }`;
// the frame's tone-mapping exposure, shared by every screen (main.js sets it each frame; 0 leaves screens as before)
export const SCREEN_TONE = { value: 0 };
export function callScreenMaterial(uiTex) {
  return new THREE.ShaderMaterial({
    uniforms: {
      uVideo: { value: null }, uUI: { value: uiTex }, uHasVideo: { value: 0 }, uPix: { value: 0 }, uGlitch: { value: 0 }, uTime: { value: 0 },
      uDim: { value: 0 }, uBright: { value: 1.15 }, uGray: { value: 0 }, uBg: { value: new THREE.Color(0x101418) },
      uExpo: SCREEN_TONE, uInInv: { value: ACES_IN_INV }, uOutInv: { value: ACES_OUT_INV },
    },
    vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: UNTONE + SCREEN_FRAG,
  });
}
export function phone({ caseColor = 0x3a6ea5 } = {}) {
  const g = new THREE.Group();
  const W = 0.074, H = 0.158, D = 0.0085;
  const bodyG = new THREE.ExtrudeGeometry(roundedRectShape(W, H, 0.011), { depth: D, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: 3, curveSegments: 10 });
  bodyG.translate(0, 0, -D / 2);
  g.add(new THREE.Mesh(bodyG, std(caseColor, 0.45)));
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(W - 0.002, H - 0.002, 0.01), 10), new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.1, clearcoat: 1 }));
  glass.position.z = D / 2 + 0.0017; g.add(glass);
  const [uc, ug] = makeCanvas(...SCREEN_PX);
  const uiTex = canvasTex(uc);
  const mat = callScreenMaterial(uiTex);
  const screen = new THREE.Mesh(fitUV(new THREE.ShapeGeometry(roundedRectShape(W - 0.006, H - 0.006, 0.0088), 10)), mat);
  screen.position.z = D / 2 + 0.0021; g.add(screen);
  // camera bump on the back, a small front camera dot
  g.add(rbox(0.026, 0.026, 0.003, std(0x222226, 0.3), 0.005, [-0.017, 0.056, -D / 2 - 0.0025]));
  for (const [x, y] of [[-0.023, 0.062], [-0.023, 0.05]]) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.0042, 0.0042, 0.002, 20), std(0x0a0a0c, 0.1, { metalness: 0.5 })); l.rotation.x = Math.PI / 2; l.position.set(x, y, -D / 2 - 0.0042); g.add(l); }
  shadow(g); screen.castShadow = false;
  Object.assign(g, { screen, uiCanvas: uc, ui: ug, uiTex, mat, W, H, D });
  g.setVideo = (tex) => { mat.uniforms.uVideo.value = tex; mat.uniforms.uHasVideo.value = tex ? 1 : 0; };
  g.drawUI = (fn) => { ug.clearRect(0, 0, ...SCREEN_PX); fn(ug, ...SCREEN_PX); uiTex.needsUpdate = true; };
  g.setGlitch = ({ pix = 0, glitch = 0, dim = 0, gray = 0, bright = 1.15, t = 0 } = {}) => {
    const u = mat.uniforms; u.uPix.value = pix; u.uGlitch.value = glitch; u.uDim.value = dim; u.uGray.value = gray; u.uBright.value = bright; u.uTime.value = t;
  };
  g.screenCenter = () => screen.getWorldPosition(new THREE.Vector3());
  return g;
}

// =====================================================================================================================
// NILAVILAKKU: the tall brass lamp with five wicks. lamp.update(t) flickers flames and light. lamp.light
// =====================================================================================================================
export function nilavilakku({ height = 0.62, wicks = 5 } = {}) {
  const g = new THREE.Group();
  const brass = new THREE.MeshPhysicalMaterial({ color: 0xd4a548, metalness: 1, roughness: 0.28, clearcoat: 0.4 });
  const prof = [[0, 0], [0.13, 0], [0.135, 0.012], [0.12, 0.03], [0.07, 0.05], [0.05, 0.08], [0.03, 0.1], [0.022, 0.12]];
  const H = height;
  // stem with rings up to the top bowl
  for (let i = 0; i <= 10; i++) { const y = 0.12 + i / 10 * (H - 0.2); prof.push([0.018 + (i % 3 === 0 ? 0.012 : 0), y]); }
  prof.push([0.03, H - 0.07], [0.06, H - 0.05], [0.115, H - 0.03], [0.125, H - 0.018], [0.118, H - 0.012], [0.11, H - 0.022], [0.0, H - 0.04]);
  const lat = new THREE.Mesh(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 48), brass);
  g.add(lat);
  // the top finial (a little bird-like crest)
  const fin = new THREE.Mesh(new THREE.LatheGeometry([[0, 0], [0.012, 0.0], [0.016, 0.02], [0.008, 0.05], [0.014, 0.065], [0, 0.09]].map(([r, y]) => new THREE.Vector2(r, y)), 24), brass);
  fin.position.y = H - 0.04; g.add(fin);
  // oil surface, wicks and flames
  const oil = new THREE.Mesh(new THREE.CircleGeometry(0.108, 40), new THREE.MeshPhysicalMaterial({ color: 0x6a4a12, roughness: 0.05, clearcoat: 1 }));
  oil.rotation.x = -Math.PI / 2; oil.position.y = H - 0.026; g.add(oil);
  const flameM = new THREE.MeshBasicMaterial({ color: new THREE.Color(6.0, 3.4, 1.0) });
  const coreM = new THREE.MeshBasicMaterial({ color: new THREE.Color(9, 8, 5) });
  const flames = [];
  for (let k = 0; k < wicks; k++) {
    const a = k / wicks * Math.PI * 2 + Math.PI / 2;
    const p = new THREE.Vector3(Math.cos(a) * 0.104, H - 0.012, Math.sin(a) * 0.104);
    const wk = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.02, 8), std(0x2a2018, 0.9)); wk.position.copy(p); wk.rotation.z = Math.cos(a) * 0.5; wk.rotation.x = -Math.sin(a) * 0.5; g.add(wk);
    const f = new THREE.Group(); f.position.copy(p).add(new THREE.Vector3(Math.cos(a) * 0.006, 0.012, Math.sin(a) * 0.006)); g.add(f);
    const outer = new THREE.Mesh(new THREE.SphereGeometry(0.0085, 16, 12), flameM); outer.scale.set(1, 2.4, 1); outer.position.y = 0.014; f.add(outer);
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.0045, 12, 8), coreM); core.scale.set(1, 1.8, 1); core.position.y = 0.008; f.add(core);
    const halo = glowSprite(0xffa040, 0.09, 0.55); halo.position.y = 0.018; f.add(halo);
    flames.push(f);
  }
  shadow(g); flames.forEach(f => f.traverse(o => { o.castShadow = false; o.receiveShadow = false; }));
  const light = new THREE.PointLight(0xff9a40, 1.4, 4.5, 1.6); light.position.set(0, H + 0.06, 0); g.add(light);
  light.castShadow = true; light.shadow.mapSize.set(512, 512); light.shadow.bias = -0.002; light.shadow.radius = 6; light.shadow.camera.near = 0.05;
  g.update = (t) => {
    flames.forEach((f, k) => { const s = flick(t, k * 1.7); f.scale.set(0.9 + (s - 0.85) * 0.6, s, 0.9 + (s - 0.85) * 0.6); f.rotation.z = Math.sin(t * 3.1 + k) * 0.08; });
    light.intensity = g.baseIntensity * flick(t, 9);
  };
  g.baseIntensity = 1.4;
  g.light = light; g.flames = flames; g.topY = H;
  g.update(0);
  return g;
}

// =====================================================================================================================
// KERALA CHRISTMAS STAR: the big paper star lantern with tails (Part 3 porch). star.update(t) sways it a little
// =====================================================================================================================
export function starLantern({ size = 0.42, color = 0xffb92e, tails = 0xff4a5a } = {}) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) { const a = Math.PI / 2 + k * Math.PI / 5, r = k % 2 ? size * 0.42 : size; const x = Math.cos(a) * r, y = Math.sin(a) * r; k ? s.lineTo(x, y) : s.moveTo(x, y); }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: size * 0.16, bevelEnabled: true, bevelThickness: size * 0.12, bevelSize: size * 0.02, bevelSegments: 2 });
  geo.translate(0, 0, -size * 0.08);
  // paper glowing from inside: emissive, a little translucent-looking edge
  const paper = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.9, bumpMap: fabricBump(), bumpScale: 0.4 });
  const body = new THREE.Mesh(geo, paper); g.add(body);
  // a white rim and tissue fringes (tails) hanging from the two lower points
  const rimM = new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d0, emissiveIntensity: 0.45, roughness: 0.8 });
  const edge = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false }), rimM); edge.scale.setScalar(1.04); edge.position.z = size * 0.17; g.add(edge);
  const tailM = new THREE.MeshStandardMaterial({ color: tails, emissive: tails, emissiveIntensity: 0.35, side: THREE.DoubleSide, roughness: 0.9 });
  const tailsG = [];
  for (const k of [3, 7]) {
    const a = Math.PI / 2 + k * Math.PI / 5 + Math.PI / 5;
    const tip = new THREE.Vector3(Math.cos(a) * size * 0.95, Math.sin(a) * size * 0.95, 0);
    const tg = new THREE.Group(); tg.position.copy(tip); g.add(tg);
    for (let i = 0; i < 6; i++) { const strip = new THREE.Mesh(new THREE.PlaneGeometry(0.018, size * (1.1 + (i % 3) * 0.15)), tailM); strip.position.set((i - 2.5) * 0.012, -size * 0.55, 0); tg.add(strip); }
    tailsG.push(tg);
  }
  const bottomTail = new THREE.Group(); bottomTail.position.set(0, -size * 0.42, 0); g.add(bottomTail);
  const light = new THREE.PointLight(0xffc860, 2.2, 5, 1.6); g.add(light);
  const halo = glowSprite(0xffcf6a, size * 3.2, 0.28); g.add(halo);
  shadow(g); halo.castShadow = false;
  g.update = (t) => {
    g.rotation.z = Math.sin(t * 0.9) * 0.05; g.rotation.y = Math.sin(t * 0.6) * 0.12;
    tailsG.forEach((tg, i) => { tg.rotation.z = Math.sin(t * 1.7 + i) * 0.12; tg.rotation.x = Math.sin(t * 1.3 + i * 2) * 0.15; });
    light.intensity = 2.2 * (0.95 + 0.05 * Math.sin(t * 2.3));
  };
  g.light = light;
  g.update(0);
  return g;
}

// =====================================================================================================================
// WALL CALENDAR (two months on one sheet) hanging from a nail. cal.redraw(opts) to cross days off in later parts
// =====================================================================================================================
export function wallCalendar(opts = {}, w = 0.42) {
  const h = w * CAL_PX[1] / CAL_PX[0];
  const g = new THREE.Group();
  let c = calendarCanvas(opts);
  const tex = canvasTex(c);
  const geo = new THREE.PlaneGeometry(w, h, 8, 12);
  { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i) / h; p.setZ(i, 0.004 * Math.sin((y + 0.5) * 3) + (y < -0.4 ? (-0.4 - y) * 0.06 : 0)); } geo.computeVertexNormals(); }
  const page = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, side: THREE.DoubleSide }));
  page.position.y = -h / 2; g.add(page);
  // a few sheets behind (the year), a metal strip at the top and the nail
  for (let i = 1; i <= 3; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(0xf0ebe0, 0.9)); b.position.set(0.0015 * i, -h / 2 - 0.002 * i, -0.0015 * i); g.add(b); }
  g.add(rbox(w * 1.01, 0.022, 0.008, std(0xb03028, 0.5), 0.003, [0, -0.008, 0.002]));
  const nail = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.02, 10), std(0x777777, 0.3, { metalness: 0.8 })); nail.rotation.x = Math.PI / 2; nail.position.set(0, 0.012, 0.004); g.add(nail);
  const str = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.0015, 4, 20, Math.PI), std(0x333333, 0.8)); str.position.set(0, -0.012, 0.004); g.add(str);
  shadow(g);
  g.page = page; g.w = w; g.h = h; g.canvas = c;
  g.redraw = (o) => { c = calendarCanvas({ ...opts, ...o }); tex.image = c; tex.needsUpdate = true; g.canvas = c; };
  // world point of a day's cell (for camera framing)
  g.dayPoint = (m, d) => { const cell = g.canvas.cells[`${m}-${d}`]; if (!cell) return null; g.updateMatrixWorld(true); return page.localToWorld(new THREE.Vector3((cell[0] / CAL_PX[0] - 0.5) * w, (0.5 - cell[1] / CAL_PX[1]) * h, 0.003)); };
  return g;
}

// =====================================================================================================================
// WALL CLOCK with hands. clock.set(h, m, s)
// =====================================================================================================================
export function wallClock({ r = 0.15, rim = 0x6b3d24 } = {}) {
  const g = new THREE.Group();
  const face = new THREE.Mesh(new THREE.CircleGeometry(r, 48), new THREE.MeshStandardMaterial({ map: canvasTex(clockDial()), roughness: 0.6 }));
  face.position.z = 0.012; g.add(face);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r, r * 0.08, 12, 48), std(rim, 0.4)); ring.position.z = 0.015; g.add(ring);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.02, r * 1.02, 0.024, 48), std(rim, 0.5)).rotateX(Math.PI / 2));
  const glass = new THREE.Mesh(new THREE.CircleGeometry(r * 0.98, 48), new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.08, roughness: 0.05, clearcoat: 1, depthWrite: false })); glass.position.z = 0.024; g.add(glass);
  const hand = (len, wdt, col, z) => { const p = new THREE.Group(); p.position.z = z; const m = new THREE.Mesh(new THREE.BoxGeometry(wdt, len, 0.002), std(col, 0.4)); m.position.y = len / 2 - len * 0.12; p.add(m); g.add(p); return p; };
  const hh = hand(r * 0.5, 0.012, 0x1a1a1a, 0.016), mh = hand(r * 0.75, 0.008, 0x1a1a1a, 0.018), sh = hand(r * 0.82, 0.003, 0xc0392b, 0.02);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.01, 16), std(0x1a1a1a, 0.4)).rotateX(Math.PI / 2).translateY(0.02));
  shadow(g); glass.castShadow = false;
  g.set = (h, m, s = 0) => { sh.rotation.z = -s / 60 * Math.PI * 2; mh.rotation.z = -(m + s / 60) / 60 * Math.PI * 2; hh.rotation.z = -((h % 12) + m / 60) / 12 * Math.PI * 2; };
  g.set(9, 0, 0);
  return g;
}

// =====================================================================================================================
// THE STORYBOOK "The Little Boat" (Ammu's and Papa's copies). Spine along local y at x = 0; pages open to +x/-x.
//   book.setOpen(k) 0 closed .. 1 open flat   book.turn(k) a page turning from right to left (0..1)
//   book.setAnts(ants, t) redraw the right-hand text page (letters becoming ants)   book.w, book.h
// =====================================================================================================================
export function storybook({ w = 0.2 } = {}) {
  const h = w * BOOK_PX[1] / BOOK_PX[0];
  const g = new THREE.Group();
  const coverM = new THREE.MeshStandardMaterial({ map: canvasTex(bookCover()), roughness: 0.55 });
  const boardM = std(0x1f4f8f, 0.6);
  const leftM = new THREE.MeshStandardMaterial({ map: canvasTex(bookIllustration()), roughness: 0.85 });
  const [pc, pg] = makeCanvas(...BOOK_PX); drawTextPage(pg, 0, 0);
  const pageTex = canvasTex(pc);
  const rightM = new THREE.MeshStandardMaterial({ map: pageTex, roughness: 0.85 });
  const paperM = std(0xf6efdc, 0.9);
  const T = 0.006;
  const mkBoard = (frontMat) => {
    const geo = new THREE.BoxGeometry(w, h, T); geo.translate(w / 2, 0, 0);
    return new THREE.Mesh(geo, [boardM, boardM, boardM, boardM, frontMat, boardM]);
  };
  // left half (stays), right half (the cover that opens). When closed, the right half lies on the left half.
  const leftHalf = new THREE.Group(); g.add(leftHalf);
  const lb = mkBoard(boardM); lb.rotation.y = Math.PI; lb.position.z = -T / 2; leftHalf.add(lb);
  const lp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, h * 0.97, 0.012), [paperM, paperM, paperM, paperM, leftM, paperM]); lp.geometry.translate(-w * 0.485, 0, 0); lp.position.z = 0.006; leftHalf.add(lp);
  const rightHalf = new THREE.Group(); g.add(rightHalf);
  const rp = new THREE.Mesh(new THREE.BoxGeometry(w * 0.97, h * 0.97, 0.012), [paperM, paperM, paperM, paperM, rightM, paperM]); rp.geometry.translate(w * 0.485, 0, 0); rp.position.z = 0.006; rightHalf.add(rp);
  const rb = mkBoard(boardM); rb.position.z = -T / 2; rightHalf.add(rb);
  // the cover art lives on the outside of the right board (seen when closed)
  const cover = new THREE.Mesh(new THREE.PlaneGeometry(w, h), coverM); cover.position.set(w / 2, 0, -T - 0.0002); cover.rotation.y = Math.PI; rightHalf.add(cover);
  // a turning page
  const turnG = new THREE.Group(); g.add(turnG);
  const tp = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.96, h * 0.96, 12, 1), new THREE.MeshStandardMaterial({ color: 0xf8f1df, roughness: 0.9, side: THREE.DoubleSide }));
  tp.geometry.translate(w * 0.48, 0, 0); tp.position.z = 0.0125; turnG.add(tp); turnG.visible = false;
  const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, h, 12, 1, true, 0, Math.PI), boardM); spine.rotation.y = Math.PI / 2; spine.position.z = -0.003; g.add(spine);
  shadow(g);
  g.setOpen = (k) => {
    // closed: right half folded over (rotation.y = -PI), open: flat (0), with a soft V
    rightHalf.rotation.y = -Math.PI * (1 - k) + 0.08 * k;
    leftHalf.rotation.y = -0.08 * k;
  };
  g.turn = (k) => {
    turnG.visible = k > 0.001 && k < 0.999;
    turnG.rotation.y = -Math.PI * k;
    const p = tp.geometry.attributes.position; // bend while it turns
    if (!tp.userData.base) tp.userData.base = p.array.slice();
    const b = tp.userData.base;
    for (let i = 0; i < p.count; i++) { const x = b[i * 3]; p.setZ(i, Math.sin(k * Math.PI) * 0.05 * Math.max(0, x / w) ** 1.5); }
    p.needsUpdate = true; tp.geometry.computeVertexNormals();
  };
  g.setAnts = (ants, t) => { drawTextPage(pg, ants, t); pageTex.needsUpdate = true; };
  g.setOpen(0);
  g.w = w; g.h = h; g.rightPage = rp; g.leftPage = lp;
  return g;
}

// =====================================================================================================================
// small things
// =====================================================================================================================
// stainless steel tumbler (props the phone up on the bed)
export function steelTumbler() {
  const pts = [[0, 0], [0.032, 0], [0.034, 0.004], [0.04, 0.1], [0.041, 0.103], [0.038, 0.1], [0.032, 0.006], [0, 0.006]].map(([r, y]) => new THREE.Vector2(r, y));
  const m = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshPhysicalMaterial({ color: 0xd8dade, metalness: 1, roughness: 0.18, clearcoat: 0.6, side: THREE.DoubleSide }));
  return shadow(m);
}
export function waterBottle() {
  const g = new THREE.Group();
  const bodyM = new THREE.MeshPhysicalMaterial({ color: 0xcfe6f5, transparent: true, opacity: 0.5, roughness: 0.05, clearcoat: 1, depthWrite: false });
  const pts = [[0, 0], [0.034, 0], [0.036, 0.01], [0.036, 0.17], [0.03, 0.2], [0.014, 0.22], [0.014, 0.235]].map(([r, y]) => new THREE.Vector2(r, y));
  g.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 32), bodyM));
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.12, 24), new THREE.MeshPhysicalMaterial({ color: 0x9cc8e8, transparent: true, opacity: 0.35, roughness: 0.05, depthWrite: false })); water.position.y = 0.065; g.add(water);
  const capM = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 20), std(0x2a6fd0, 0.4)); capM.position.y = 0.244; g.add(capM);
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.0365, 0.0365, 0.06, 32, 1, true), std(0x3a8ad8, 0.5)); label.position.y = 0.1; g.add(label);
  return g;
}
export function pillow({ w = 0.5, d = 0.32, h = 0.11, color = 0xf3efe6, map = null } = {}) {
  const geo = new THREE.SphereGeometry(0.5, 32, 16); geo.scale(w, h, d);
  const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / w, z = p.getZ(i) / d; p.setY(i, p.getY(i) * (1 - 0.35 * (x * x + z * z) * 2)); }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: map ? 0xffffff : color, map, roughness: 0.95, bumpMap: fabricBump(), bumpScale: 0.8 }));
  return shadow(m);
}
// a draped blanket/sheet over a lump: plane displaced over a box-ish body (w x d), height h
export function blanket({ w = 0.9, d = 1.7, h = 0.18, map = null, color = 0x7b2f3a, seed = 3 } = {}) {
  const geo = new THREE.PlaneGeometry(w * 1.25, d * 1.1, 40, 60);
  const r = rng(seed);
  const p = geo.attributes.position;
  const ph = r() * 6;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / (w * 0.62), y = p.getY(i) / (d * 0.55);
    const body = Math.max(0, 1 - x * x * 1.6) * Math.max(0, 1 - Math.max(0, Math.abs(y) - 0.6) * 2.5);
    const z = h * Math.pow(body, 0.6) - Math.max(0, Math.abs(x) - 0.7) * 0.25 + Math.sin(p.getY(i) * 7 + ph) * 0.012 + Math.sin(p.getX(i) * 11 + ph) * 0.008;
    p.setZ(i, z);
  }
  geo.computeVertexNormals();
  const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: map ? 0xffffff : color, map, roughness: 0.95, side: THREE.DoubleSide, bumpMap: fabricBump(), bumpScale: 1.2 }));
  m.rotation.x = -Math.PI / 2;
  return shadow(m);
}
// a small clip-on reading lamp
export function readingLamp({ color = 0xe8e2d6 } = {}) {
  const g = new THREE.Group(); const M = std(color, 0.4);
  g.add(rbox(0.08, 0.02, 0.06, M, 0.008, [0, 0.01, 0]));
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.22, 8), M); arm.position.set(0, 0.12, 0); arm.rotation.z = 0.25; g.add(arm);
  const head = new THREE.Group(); head.position.set(-0.03, 0.23, 0.02); head.rotation.set(0.5, 0, 0.6); g.add(head);
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.07, 24, 1, true), M.clone()); shade.material.side = THREE.DoubleSide; head.add(shade);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.016, 12, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.25, 0.95) })); bulb.position.y = -0.026; head.add(bulb);
  const spot = new THREE.SpotLight(0xffd29a, 2.2, 3, 1.0, 0.7, 1.6); spot.position.set(0, -0.02, 0); head.add(spot);
  const tgt = new THREE.Object3D(); tgt.position.set(0, -1, 0); head.add(tgt); spot.target = tgt;
  spot.castShadow = true; spot.shadow.mapSize.set(1024, 1024); spot.shadow.bias = -0.0008; spot.shadow.radius = 5; spot.shadow.camera.near = 0.05;
  shadow(g); bulb.castShadow = false;
  g.spot = spot; g.bulb = bulb;
  return g;
}
// soft travel bag (Part 3)
export function travelBag({ color = 0x2f3a4a } = {}) {
  const g = new THREE.Group();
  const M = new THREE.MeshStandardMaterial({ color, roughness: 0.75, bumpMap: fabricBump(), bumpScale: 1.5 });
  const body = rbox(0.55, 0.3, 0.28, M, 0.07, [0, 0.15, 0]); g.add(body);
  const zipM = std(0x1a1a1a, 0.5);
  g.add(box(0.5, 0.008, 0.012, zipM, [0, 0.3, 0]));
  for (const s of [-1, 1]) { const hd = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.012, 8, 20, Math.PI), std(0x1c1c1c, 0.6)); hd.position.set(s * 0.06, 0.3, 0); hd.rotation.y = Math.PI / 2; g.add(hd); }
  g.add(box(0.12, 0.08, 0.004, std(0xd9c9a0, 0.6), [0.16, 0.18, 0.142]));
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.012, 6, 40, Math.PI), std(0x1c1c1c, 0.6)); strap.scale.set(0.95, 0.9, 1); strap.position.set(0, 0.3, 0); g.add(strap);
  return shadow(g);
}
// steel almirah-style cupboard door, clothes hanging on a nail line (Dubai room dressing)
export function hangingClothes(n = 4, seed = 4) {
  const g = new THREE.Group(); const r = rng(seed);
  const cols = [0x8aa7c8, 0xd9d4c7, 0x6b7a5a, 0xa65a4a, 0x3c4a6a, 0xe0c890];
  for (let i = 0; i < n; i++) {
    const w = 0.34 + r() * 0.08, h = 0.55 + r() * 0.25;
    const geo = new THREE.PlaneGeometry(w, h, 8, 10); const p = geo.attributes.position;
    for (let k = 0; k < p.count; k++) p.setZ(k, Math.sin(p.getX(k) * 18 + i) * 0.015 + Math.sin(p.getY(k) * 9) * 0.01);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ color: cols[i % cols.length], roughness: 0.9, side: THREE.DoubleSide, bumpMap: fabricBump(), bumpScale: 1 }));
    m.position.set(i * 0.22, -h / 2, i * 0.03); m.rotation.y = (r() - 0.5) * 0.3; g.add(m);
  }
  return shadow(g);
}

// =====================================================================================================================
// rain: falling streaks in a box (deterministic in t). rain.update(t)
// =====================================================================================================================
export function rainStreaks(count = 600, { x = [-1, 1], y = [0, 2.5], z = [-0.3, 0.3], speed = 6.5, len = 0.09, seed = 21, color = [0.75, 0.82, 0.95], opacity = 0.5 } = {}) {
  const r = rng(seed);
  const pos = new Float32Array(count * 6);
  const P = Array.from({ length: count }, () => [x[0] + r() * (x[1] - x[0]), r(), z[0] + r() * (z[1] - z[0]), 0.8 + r() * 0.4]);
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const m = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: new THREE.Color(...color), transparent: true, opacity, depthWrite: false }));
  m.frustumCulled = false;
  const H = y[1] - y[0];
  m.update = (t) => {
    for (let i = 0; i < count; i++) {
      const [px, ph, pz, sp] = P[i];
      const yy = y[1] - (((ph * H) + t * speed * sp) % H);
      pos.set([px, yy, pz, px + 0.004, yy - len * sp, pz], i * 6);
    }
    geo.attributes.position.needsUpdate = true;
  };
  m.update(0);
  return m;
}
// drips falling from a roof edge (a row of drops) for the eaves outside the window
export function eaveDrips(n = 14, { x = [-0.6, 0.6], y0 = 2.2, y1 = 0, z = 0, seed = 5 } = {}) {
  const r = rng(seed);
  const g = new THREE.Group();
  const M = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.8, 0.88, 1.0), transparent: true, opacity: 0.6, depthWrite: false });
  const drops = [];
  for (let i = 0; i < n; i++) { const d = new THREE.Mesh(new THREE.SphereGeometry(0.006, 8, 6), M); d.scale.set(1, 4, 1); d.userData = { x: x[0] + (i + r() * 0.6) / n * (x[1] - x[0]), ph: r(), sp: 0.9 + r() * 0.5 }; g.add(d); drops.push(d); }
  g.update = (t) => { for (const d of drops) { const u = d.userData; const k = ((t * u.sp * 0.9 + u.ph) % 1); d.position.set(u.x, y0 - (y0 - y1) * k * k, z); } };
  g.update(0);
  return g;
}

export const KIT_VIEWS = [];
