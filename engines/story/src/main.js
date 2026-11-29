// Renderer, lights, post (depth of field, bloom, grade), overlays and window.renderAt(t).
// The 3D kit from claude-animation-skills (MIT, Artem Novitckii; LICENSE-kit.md); the edit comes from story.js.
// ?lite=1 (render.mjs sets it under SwiftShader, GitHub's GPU-less runners): no depth of field or bloom, smaller
// shadow maps, 2x instead of 4x multisampling, no shadows from point and spot lights (getShot).
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { BokehPass } from 'three/addons/postprocessing/BokehPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { setRenderer } from './rtt.js';
import { SCREEN_TONE } from './props.js';

const qs = new URLSearchParams(location.search);
let FORCE_HOOK = qs.has('hook'); // cover stills: the hook headline on any frame, no end card
const DBGCAM = qs.get('dbgcam') ? qs.get('dbgcam').split(',').map(Number) : null;
const LITE = qs.has('lite');
const EDIT = await import('./story.js');
const { SHOTS, CAPTIONS, DURATION, FADES, OVERLAYS, SFX, HOOK, COVER_T } = EDIT;
const CAP_BACK = EDIT.CAP_BACK || [];   // [start, end] ranges where captions get a soft dark backing
const CAP_LOWS = EDIT.CAP_LOWS || [];   // ranges where captions sit low, under the phone (app shots)

const W = 720, H = 1280;
const renderer = new THREE.WebGLRenderer({ antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.0;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = LITE ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
document.getElementById('stage').prepend(renderer.domElement);
setRenderer(renderer);

// ---------- shared environment (soft reflections) ----------
const SKY_FRAG = `
  uniform vec3 top, mid, horizon, floorC; varying vec3 vDir;
  void main(){
    vec3 d = normalize(vDir);
    float y = d.y;
    vec3 c = y > 0.0 ? mix(mix(horizon, mid, smoothstep(0.0,0.12,y)), top, smoothstep(0.1,0.8,y))
                     : mix(horizon, floorC, smoothstep(0.0,-0.08,y));
    gl_FragColor = vec4(c,1.0);
    #include <colorspace_fragment>
  }`;
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      top: { value: new THREE.Color(0x2b78d6) }, mid: { value: new THREE.Color(0x5b9fea) },
      horizon: { value: new THREE.Color(0x92c3f2) }, floorC: { value: new THREE.Color(0xa9cdf1) },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = (modelMatrix*vec4(position,1.)).xyz - cameraPosition; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); gl_Position.z = gl_Position.w; }`,
    fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, toneMapped: false,
  });
}
const pmrem = new THREE.PMREMGenerator(renderer);
function buildEnv(warm) {
  const envScene = new THREE.Scene();
  const s = new THREE.Mesh(new THREE.SphereGeometry(20, 64, 32), skyMaterial());
  s.material.toneMapped = true; envScene.add(s);
  const u = s.material.uniforms;
  if (warm) { u.top.value.set(0x6e5a4c); u.mid.value.set(0x8a7462); u.horizon.value.set(0xb59c84); u.floorC.value.set(0x3a2e26); }
  else { u.top.value.set(0x9aa6b6); u.mid.value.set(0xb7c2cf); u.horizon.value.set(0xe2e6ea); u.floorC.value.set(0x5c6066); }
  const panel = (w, h, pos, inten, col = [1, 1, 1]) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(inten * col[0], inten * col[1], inten * col[2]), side: THREE.DoubleSide }));
    m.position.set(...pos); m.lookAt(0, 0, 0); envScene.add(m);
  };
  panel(8, 4, [-6, 8, 6], warm ? 2.2 : 3.2, warm ? [1, 0.85, 0.65] : [1, 1, 1]);
  panel(4, 10, [9, 3, -2], warm ? 0.9 : 1.6);
  panel(10, 3, [0, 4, -9], 1.0);
  const fl = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshBasicMaterial({ color: warm ? 0x3a2e26 : 0x55595f }));
  fl.rotation.x = -Math.PI / 2; fl.position.y = -1.2; envScene.add(fl);
  return pmrem.fromScene(envScene, 0.02).texture;
}
const ENV = { studio: buildEnv(false), warm: buildEnv(true) };

// makeStage: a scene with sky, optional ground shadow catcher and lights. Interiors pass their own sky colours and lights.
export function makeStage({
  shadowSize = 3, sunDir = [-3, 6, 4], sun = 2.3, sunColor = 0xfff3e6,
  sky = null, hemi = [0xcfe4ff, 0x7f93ad, 0.75], rim = 1.2, rimColor = 0xdbe9ff,
  ground = { color: 0x1a3a66, opacity: 0.32 }, env = 'studio', envIntensity = 1.0, shadowMap = 1536,
} = {}) {
  const scene = new THREE.Scene();
  scene.environment = ENV[env];
  scene.environmentIntensity = envIntensity;
  const skyM = new THREE.Mesh(new THREE.SphereGeometry(80, 48, 24), skyMaterial());
  skyM.frustumCulled = false; skyM.renderOrder = -10;
  if (sky) { const u = skyM.material.uniforms; u.top.value.set(sky[0]); u.mid.value.set(sky[1]); u.horizon.value.set(sky[2]); u.floorC.value.set(sky[3]); }
  scene.add(skyM); scene.userData.sky = skyM;
  if (ground) {
    const g = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.ShadowMaterial({ color: ground.color, opacity: ground.opacity }));
    g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  }
  const hl = new THREE.HemisphereLight(hemi[0], hemi[1], hemi[2]); scene.add(hl);
  const key = new THREE.DirectionalLight(sunColor, sun);
  key.position.set(...sunDir); key.castShadow = sun > 0;
  key.shadow.mapSize.set(LITE ? 768 : shadowMap, LITE ? 768 : shadowMap);
  const c = key.shadow.camera; c.left = c.bottom = -shadowSize; c.right = c.top = shadowSize; c.near = 0.5; c.far = 30;
  key.shadow.bias = -0.0004; key.shadow.normalBias = 0.02; key.shadow.radius = 4;
  scene.add(key, key.target);
  const rl = new THREE.DirectionalLight(rimColor, rim); rl.position.set(4, 3, -5); scene.add(rl);
  scene.userData.key = key; scene.userData.hemi = hl; scene.userData.rim = rl;
  return scene;
}

// ---------- post ----------
const rt = new THREE.WebGLRenderTarget(W, H, { samples: LITE ? 2 : 4, type: THREE.HalfFloatType });
const composer = new EffectComposer(renderer, rt);
const dummyScene = new THREE.Scene(), dummyCam = new THREE.PerspectiveCamera();
const renderPass = new RenderPass(dummyScene, dummyCam);
const bokeh = new BokehPass(dummyScene, dummyCam, { focus: 2, aperture: 0.002, maxblur: 0.01 });
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.25, 0.4, 1.6);
const grade = new ShaderPass({
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.28 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uLift: { value: new THREE.Vector3(0, 0, 0) }, uSat: { value: 1 }, uGrain: { value: 0.02 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uTime, uVig, uSat, uGrain; uniform vec3 uTint, uLift; varying vec2 vUv;
    float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      float l = dot(c.rgb, vec3(0.299,0.587,0.114));
      c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = c.rgb * uTint + uLift * (1.0 - c.rgb);
      vec2 q = vUv - 0.5; q.x *= 0.5625;
      c.rgb *= 1.0 - uVig * smoothstep(0.18, 0.62, length(q));
      c.rgb += (h(vUv*1280.0) - 0.5) * uGrain;
      gl_FragColor = c; }`,
});
composer.addPass(renderPass);
if (!LITE) { composer.addPass(bokeh); composer.addPass(bloom); }
composer.addPass(new OutputPass());
composer.addPass(grade);

// ---------- overlays: captions, hook headline, end card ----------
const capEl = document.getElementById('cap');
const fadeEl = document.getElementById('fade');
const hookEl = document.getElementById('hook');
const endEl = document.getElementById('end');
const hud = document.getElementById('hud');
// an English story (spec lang "en"): the end card's ask in English (the page's default is the Malayalam one)
if (EDIT.LANG === 'en') endEl.querySelector('.ask').innerHTML = 'Comment <b style="margin:0 4px">APP</b> for the link';
if (HOOK) hookEl.innerHTML = `<div class="head">${(HOOK.lines || []).map(l => l.replace(/[<>&]/g, '')).join('<br>')}${HOOK.gold ? `<br><b>${HOOK.gold.replace(/[<>&]/g, '')}</b>` : ''}</div>`;
else hookEl.style.display = 'none';
window.STORY = { DURATION, SFX, COVER_T, SHOTS: SHOTS.map(s => ({ start: s.start, end: s.end, template: s.template })), CAPTIONS };
const CAP_FONT = 46, CAP_MIN = 34;   // the box runs from x 76 to 567 (114 to 850 of 1080) for the long Malayalam words
const QUOTE_SET = new Set(CAPTIONS.filter(c => c[3] === 'q').map(c => c[1]));
let capText = null;
function setCaption(text) {
  if (text === capText) return;
  capText = text;
  capEl.classList.toggle('quote', !!(text && QUOTE_SET.has(text)));
  capEl.classList.remove('wrap');
  capEl.textContent = '';
  const s = text ? capEl.appendChild(Object.assign(document.createElement('span'), { textContent: text })) : null;
  // the pill (its padding too) must fit the box: smaller words first, then two rows
  const over = () => s && s.scrollWidth > s.clientWidth + 1;
  let fs = CAP_FONT;
  capEl.style.fontSize = fs + 'px';
  while (fs > CAP_MIN && over()) { fs -= 1; capEl.style.fontSize = fs + 'px'; }
  if (over()) capEl.classList.add('wrap');
}

const built = new Map();
function getShot(i) {
  if (!built.has(i)) {
    const shot = SHOTS[i].build({ makeStage, W, H, renderer });
    // lite: no shadows from point or spot lights. The nilavilakku's flame light cast one: a cube map, six more scene
    // passes a frame and six-sided lookups in every lit pixel, 15% of a home frame on SwiftShader, for a soft shadow
    // in the corner of the room (the key light's shadow stays)
    if (LITE) shot.scene.traverse(o => { if ((o.isPointLight || o.isSpotLight) && o.castShadow) o.castShadow = false; });
    built.set(i, shot);
  }
  return built.get(i);
}
const opacityIn = (t, [a, b], fi = 0, fo = 0.3) => t < a || t >= b ? 0 : Math.min(1, fi ? (t - a) / fi : 1, fo ? (b - t) / fo : 1);

window.DURATION = DURATION;

// every person's face on screen: its box in 1080x1920 px, from the head as it shows (the face, the ears, the hair cap),
// so make.py can check that faces are whole in the frame and inside the safe area. Measured in the 3D scene, it is the
// same on a GPU and on SwiftShader. behind: some of the face is behind the camera.
const _v = new THREE.Vector3(), _c = new THREE.Vector3();
function faceBoxes(scene, cam) {
  scene.updateMatrixWorld(true); cam.updateMatrixWorld(true);
  const out = [];
  scene.traverse(o => {
    const F = o.userData.face;
    if (!F) return;
    let vis = o.visible; o.traverseAncestors(a => { vis = vis && a.visible; });
    if (!vis) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, behind = 0, n = 0;
    for (const m of F.meshes) {
      const pos = m.geometry.attributes.position;
      for (let i = 0; i < pos.count; i += 2) {
        _v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (_c.copy(_v).applyMatrix4(cam.matrixWorldInverse).z > -cam.near) { behind++; continue; }
        _v.project(cam);
        const x = (_v.x + 1) / 2 * 1080, y = (1 - _v.y) / 2 * 1920;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++;
      }
    }
    if (n) out.push({ who: F.who, box: [x0, y0, x1, y1].map(Math.round), behind });
  });
  return out;
}
// the props a shot is about (templates tag their roots userData.subject): their boxes in 1080x1920 px, for the check
// that the hook headline does not cover them
function subjectBoxes(scene, cam) {
  const out = [];
  scene.traverse(o => {
    if (!o.userData.subject) return;
    let vis = o.visible; o.traverseAncestors(a => { vis = vis && a.visible; });
    if (!vis) return;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, n = 0;
    o.traverse(m => {
      if (!m.isMesh || !m.visible || !m.geometry.attributes.position) return;
      const pos = m.geometry.attributes.position, step = Math.max(1, Math.floor(pos.count / 200));
      for (let i = 0; i < pos.count; i += step) {
        _v.fromBufferAttribute(pos, i).applyMatrix4(m.matrixWorld);
        if (_c.copy(_v).applyMatrix4(cam.matrixWorldInverse).z > -cam.near) continue;
        _v.project(cam);
        const x = (_v.x + 1) / 2 * 1080, y = (1 - _v.y) / 2 * 1920;
        x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); n++;
      }
    });
    if (n) out.push({ what: o.userData.subject, box: [x0, y0, x1, y1].map(Math.round) });
  });
  return out;
}
// pose the shot at time t and set its camera (no drawing)
function poseAt(t) {
  let idx = SHOTS.findIndex(s => t >= s.start && t < s.end);
  if (idx < 0) idx = SHOTS.length - 1;
  const def = SHOTS[idx];
  const shot = getShot(idx);
  const lt = t - def.start;
  const r = shot.update(lt, t) || {};
  const cam = shot.camera;
  if (DBGCAM) { cam.fov = DBGCAM[6] || 40; cam.position.set(DBGCAM[0], DBGCAM[1], DBGCAM[2]); cam.up.set(0, 1, 0); cam.lookAt(DBGCAM[3], DBGCAM[4], DBGCAM[5]); }   // ?dbgcam=x,y,z,tx,ty,tz,fov (layout checks only)
  cam.aspect = W / H; cam.updateProjectionMatrix();
  return { idx, shot, cam, r };
}
window.probe = (t) => { const { idx, shot, cam } = poseAt(t); return { shot: idx, faces: faceBoxes(shot.scene, cam), subjects: subjectBoxes(shot.scene, cam) }; };
window.renderAt = (t) => {
  const { idx, shot, cam, r } = poseAt(t);
  shot.scene.userData.sky.position.copy(cam.position);
  renderPass.scene = bokeh.scene = shot.scene;
  renderPass.camera = bokeh.camera = cam;
  const dof = r.dof || { focus: 3, aperture: 0, maxblur: 0 };
  bokeh.enabled = !LITE && dof.aperture > 0;
  bokeh.uniforms.focus.value = dof.focus;
  bokeh.uniforms.aperture.value = dof.aperture;
  bokeh.uniforms.maxblur.value = dof.maxblur ?? 0.012;
  bokeh.uniforms.nearClip.value = cam.near; bokeh.uniforms.farClip.value = cam.far;
  bloom.strength = (r.bloom ?? 0.35) * 0.6;
  bloom.threshold = r.bloomThreshold ?? 0.4;
  renderer.toneMappingExposure = r.exposure ?? 1.0;
  SCREEN_TONE.value = renderer.toneMappingExposure;   // phone and tablet screens show their own colours
  const g = r.grade || {};
  grade.uniforms.uVig.value = g.vig ?? 0.3;
  grade.uniforms.uTint.value.set(...(g.tint || [1, 1, 1]));
  grade.uniforms.uLift.value.set(...(g.lift || [0.012, 0.008, 0.0]));
  grade.uniforms.uSat.value = g.sat ?? 1;
  grade.uniforms.uGrain.value = g.grain ?? 0.022;
  grade.uniforms.uTime.value = t;
  composer.render();
  // captions + overlays + fades
  const c = CAPTIONS.filter(c => t >= c[0]).pop();
  capEl.classList.toggle('back', CAP_BACK.some(([a, b]) => t >= a && t < b));
  capEl.classList.toggle('low', CAP_LOWS.some(([a, b]) => t >= a && t < b));
  const endOn = !FORCE_HOOK && t >= OVERLAYS.end[0];   // the end card carries the last words: captions step aside
  setCaption(c && (c[2] == null || t < c[2]) && !endOn ? c[1] : '');
  hookEl.style.opacity = FORCE_HOOK ? 1 : opacityIn(t, OVERLAYS.hook, 0, 0.35);
  hookEl.style.transform = `translateY(${(1 - Math.min(1, t / 0.6)) * 6}px)`;
  const eo = opacityIn(t, OVERLAYS.end, 0.5, 0);
  endEl.style.opacity = FORCE_HOOK ? 0 : eo;
  endEl.style.transform = `translateY(${(1 - Math.min(1, Math.max(0, (t - OVERLAYS.end[0]) / 0.7))) * 14}px)`;
  let f = 0;
  for (const [a, b, c2, d] of FADES) if (t >= a && t < d) f = Math.max(f, t < b ? (t - a) / (b - a) : t < c2 ? 1 : (d - t) / (d - c2));
  fadeEl.style.opacity = f;
  hud.textContent = `t=${t.toFixed(2)} shot ${idx}`;
  return idx;
};

// interactive preview: ?t=12.3 for a still, otherwise realtime playback
if (qs.has('nocap')) capEl.style.display = 'none'; // cover stills
// the cover from the video's own page (render.mjs video): the hook on, no caption, no end card, then back
window.coverMode = (on) => { FORCE_HOOK = on; capEl.style.display = on ? 'none' : ''; capText = null; };
if (qs.has('nohook')) { hookEl.style.display = 'none'; endEl.style.display = 'none'; }
window.ready = Promise.all([document.fonts.ready, document.fonts.load('700 40px Cap'), document.fonts.load('italic 700 40px Cap'), document.fonts.load('800 40px Cap'), document.fonts.load('40px Book'),
  document.fonts.load('800 40px Baloo', 'അ'),
  ...[...document.querySelectorAll('#stage img')].map(im => im.decode().catch(() => null))]).then(() => { fitHook(); measureHook(); return true; });   // the end card's app icon
// the gold hook row stays one row inside the hook's width: a long row would wrap (pushing the hook down over the
// picture) or, as one long word, run past the safe area, so it shrinks until it fits
// the hook's rows as they stand (after fitHook): HOOK_BOTTOM (px of 1280) for the shots under it, and the box in 1080x1920
// px with the hook's time for make.py's hook_clear check (edit.json)
function measureHook() {
  const h = hookEl.querySelector('.head');
  if (!HOOK || !h) return;
  const r = h.getBoundingClientRect(), k = 1080 / W;
  window.HOOK_BOTTOM = r.bottom;
  Object.assign(window.STORY, { HOOK_BOX: [r.left, r.top, r.right, r.bottom].map(v => Math.round(v * k)), HOOK_T: OVERLAYS.hook });
}
function fitHook() {
  const b = hookEl.querySelector('b'), maxW = hookEl.clientWidth - 8;
  const over = () => b.getClientRects().length > 1 || b.getBoundingClientRect().width > maxW;
  for (let s = 88; b && s >= 48 && over(); s -= 4) b.style.fontSize = s + 'px';
}
if (qs.has('t')) window.ready.then(() => window.renderAt(parseFloat(qs.get('t'))));
else if (!qs.has('render')) {
  const audio = new Audio((qs.get('o') || '/o/') + 'mix.wav');
  let t0 = null;
  document.body.addEventListener('click', () => { audio.currentTime = 0; audio.play(); t0 = performance.now(); });
  const loop = () => { const t = t0 ? ((performance.now() - t0) / 1000) % DURATION : 0; window.renderAt(t); requestAnimationFrame(loop); };
  window.ready.then(loop);
}
