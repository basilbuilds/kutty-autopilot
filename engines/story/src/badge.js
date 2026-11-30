// an app picture (Fluent emoji, loaded by kutty.js) as a billboard sprite in a 3D shot: a question mark, a tick, a
// trophy, zzz over a sleeping prop
import * as THREE from 'three';
import { emoji } from './kutty.js';
import { makeCanvas, canvasTex } from './textures.js';
export function badge(name, size = 0.3) {
  const [c, g] = makeCanvas(256, 256);
  emoji(g, name, 128, 128, 240);
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: canvasTex(c), transparent: true, depthWrite: false, toneMapped: false }));
  sp.scale.setScalar(size); sp.renderOrder = 6; sp.userData.size = size;
  return sp;
}
