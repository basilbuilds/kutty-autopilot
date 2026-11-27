// phone-problem props: Amma's tablet (the same screen shader as the phone in props.js, a bigger body and canvas).
// Same conventions as props.js: metres, +y up, the screen faces local +z.
import * as THREE from 'three';
import { std, rbox, shadow, roundedRectShape, fitUV, callScreenMaterial } from './props.js';
import { makeCanvas, canvasTex } from './textures.js';

// tablet(): 0.172 x 0.24 m, a slim grey body in a soft case, screen canvas 800 x 1140 (portrait)
//   t.drawUI(fn(ctx, W, H)), t.setVideo(null), t.setGlitch({ bright }), t.screenCenter(), t.W / t.H / t.D, t.PX
export const TABLET_PX = [800, 1140];
export function tablet({ caseColor = 0x5a6474 } = {}) {
  const g = new THREE.Group();
  const W = 0.172, H = 0.24, D = 0.0075;
  const bodyG = new THREE.ExtrudeGeometry(roundedRectShape(W, H, 0.014), { depth: D, bevelEnabled: true, bevelThickness: 0.0016, bevelSize: 0.0016, bevelSegments: 3, curveSegments: 10 });
  bodyG.translate(0, 0, -D / 2);
  g.add(new THREE.Mesh(bodyG, std(caseColor, 0.5)));
  const glass = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(W - 0.002, H - 0.002, 0.013), 10), new THREE.MeshPhysicalMaterial({ color: 0x050507, roughness: 0.1, clearcoat: 1 }));
  glass.position.z = D / 2 + 0.0017; g.add(glass);
  const [uc, ug] = makeCanvas(...TABLET_PX);
  const uiTex = canvasTex(uc);
  const mat = callScreenMaterial(uiTex);
  const sw = W - 0.014, sh = sw * TABLET_PX[1] / TABLET_PX[0];
  const screen = new THREE.Mesh(fitUV(new THREE.ShapeGeometry(roundedRectShape(sw, sh, 0.006), 10)), mat);
  screen.position.z = D / 2 + 0.0021; g.add(screen);
  // the camera on the back
  g.add(rbox(0.014, 0.014, 0.002, std(0x222226, 0.3), 0.004, [-0.07, 0.1, -D / 2 - 0.002]));
  shadow(g); screen.castShadow = false;
  Object.assign(g, { screen, uiCanvas: uc, ui: ug, uiTex, mat, W: sw + 0.006, H: sh + 0.006, D, PX: TABLET_PX, bodyW: W, bodyH: H });
  g.setVideo = (tex) => { mat.uniforms.uVideo.value = tex; mat.uniforms.uHasVideo.value = tex ? 1 : 0; };
  g.drawUI = (fn) => { ug.clearRect(0, 0, ...TABLET_PX); fn(ug, ...TABLET_PX); uiTex.needsUpdate = true; };
  g.setGlitch = ({ pix = 0, glitch = 0, dim = 0, gray = 0, bright = 1.15, t = 0 } = {}) => {
    const u = mat.uniforms; u.uPix.value = pix; u.uGlitch.value = glitch; u.uDim.value = dim; u.uGray.value = gray; u.uBright.value = bright; u.uTime.value = t;
  };
  g.screenCenter = () => screen.getWorldPosition(new THREE.Vector3());
  return g;
}
