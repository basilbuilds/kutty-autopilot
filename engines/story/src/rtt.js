// Render-to-texture helpers: a scene shown on a screen (the laptop call) and frozen snapshots of a scene
// (the screenshot itself) as 2D canvases for the phone screens.
import * as THREE from 'three';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

let R = null;
export function setRenderer(r) { R = r; }
export function getRenderer() { return R; }

function prep(scene, camera, w, h) {
  if (scene.userData.sky) scene.userData.sky.position.copy(camera.position);
  camera.aspect = w / h; camera.updateProjectionMatrix();
}

// a live screen: call .render(scene, camera) inside update(); show .texture on a MeshBasicMaterial
export function liveScreen(w = 1280, h = 800) {
  const rt = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
  return {
    texture: rt.texture, rt,
    render(scene, camera) {
      prep(scene, camera, w, h);
      const prev = R.getRenderTarget();
      R.setRenderTarget(rt); R.clear(); R.render(scene, camera); R.setRenderTarget(prev);
    },
  };
}

// a frozen, tone-mapped frame of a scene as a 2D canvas (sRGB), like a real screenshot
const out = new OutputPass();
export function snapshot(scene, camera, w, h, { exposure = 1 } = {}) {
  prep(scene, camera, w, h);
  const a = new THREE.WebGLRenderTarget(w, h, { samples: 4, type: THREE.HalfFloatType });
  const b = new THREE.WebGLRenderTarget(w, h, { type: THREE.UnsignedByteType });
  const prev = R.getRenderTarget();
  R.setRenderTarget(a); R.clear(); R.render(scene, camera);
  const pe = R.toneMappingExposure; R.toneMappingExposure = exposure;
  out.renderToScreen = false;
  out.render(R, b, a);
  R.toneMappingExposure = pe;
  R.setRenderTarget(prev);
  const px = new Uint8Array(w * h * 4);
  R.readRenderTargetPixels(b, 0, 0, w, h, px);
  a.dispose(); b.dispose();
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  const img = g.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const src = (h - 1 - y) * w * 4;
    img.data.set(px.subarray(src, src + w * 4), y * w * 4);
  }
  for (let i = 3; i < img.data.length; i += 4) img.data[i] = 255;
  g.putImageData(img, 0, 0);
  return c;
}
