// Clipping planes with solid cut faces (stencil caps), one cap colour per system.
import * as THREE from '../vendor/three/three.module.js';
import { S, SYSTEM_COLOR, $ } from './state.js';
import { renderer, scene, camera, onAfterRender } from './scene.js';
import { regionBox } from './regions.js';

export const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
let cutAxis = 'none', cutFlip = false, capsOn = true;
export const cutIsOn = () => cutAxis !== 'none';

// stencil pass: back faces increment, front faces decrement; a pixel left non-zero is inside a closed surface
const stencilBase = { depthWrite: false, depthTest: false, colorWrite: false, stencilWrite: true, stencilFunc: THREE.AlwaysStencilFunc, clippingPlanes: [cutPlane] };
const backMat = new THREE.MeshBasicMaterial({ ...stencilBase, side: THREE.BackSide, stencilFail: THREE.IncrementWrapStencilOp, stencilZFail: THREE.IncrementWrapStencilOp, stencilZPass: THREE.IncrementWrapStencilOp });
const frontMat = new THREE.MeshBasicMaterial({ ...stencilBase, side: THREE.FrontSide, stencilFail: THREE.DecrementWrapStencilOp, stencilZFail: THREE.DecrementWrapStencilOp, stencilZPass: THREE.DecrementWrapStencilOp });
export const groups = new Map();   // system -> { stencil: Scene, cap: Mesh, capScene: Scene, members: [] }
function groupFor(system) {
  if (groups.has(system)) return groups.get(system);
  const col = new THREE.Color(SYSTEM_COLOR[system]).multiplyScalar(system === 'skeletal' ? 0.92 : 0.72);
  const capMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, stencilWrite: true, stencilRef: 0, stencilFunc: THREE.NotEqualStencilFunc, stencilFail: THREE.ReplaceStencilOp, stencilZFail: THREE.ReplaceStencilOp, stencilZPass: THREE.ReplaceStencilOp });
  const cap = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), capMat); cap.renderOrder = 1;
  const stencil = new THREE.Scene(), capScene = new THREE.Scene(); capScene.add(cap);
  capScene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2c8, 1.1));
  const g = { stencil, cap, capScene, members: [] }; groups.set(system, g); return g;
}
export function registerForCaps(mesh) {
  const g = groupFor(mesh.userData.system);
  const back = new THREE.Mesh(mesh.geometry, backMat), front = new THREE.Mesh(mesh.geometry, frontMat);
  for (const c of [back, front]) { c.matrixAutoUpdate = false; c.matrixWorldAutoUpdate = false; g.stencil.add(c); }
  g.members.push({ mesh, back, front });
}
export const capStats = { groups: 0, members: 0, last: 0 };
function renderCaps() {
  if (!cutIsOn() || !capsOn) return;
  capStats.last = performance.now(); capStats.groups = 0; capStats.members = 0;
  const n = cutPlane.normal, p = n.clone().multiplyScalar(-cutPlane.constant);
  for (const g of groups.values()) {
    let any = false;
    for (const m of g.members) {
      const on = m.mesh.visible && m.mesh.material.opacity > 0.9;
      m.back.visible = m.front.visible = on;
      if (on) { m.mesh.updateWorldMatrix(true, false); m.back.matrixWorld.copy(m.mesh.matrixWorld); m.front.matrixWorld.copy(m.mesh.matrixWorld); any = true; }
    }
    if (!any) continue;
    capStats.groups++; capStats.members += g.members.filter(m => m.back.visible).length;
    g.cap.position.copy(p); g.cap.lookAt(p.clone().add(n));
    renderer.clearStencil();
    renderer.render(g.stencil, camera);
    renderer.render(g.capScene, camera);
  }
  renderer.clearStencil();
}
export function applyCut() {
  const on = cutIsOn();
  if (on) {
    const box = regionBox(S.focusRegion);
    const n = new THREE.Vector3(cutAxis === 'x' ? 1 : 0, cutAxis === 'y' ? 1 : 0, cutAxis === 'z' ? 1 : 0); if (cutFlip) n.negate();
    const lo = box.min[cutAxis], hi = box.max[cutAxis], t = $('cut').value / 100;
    const pos = cutFlip ? hi - t * (hi - lo) : lo + t * (hi - lo);
    cutPlane.set(n, -pos * (cutFlip ? -1 : 1));
  }
  S.parts.forEach(p => { for (const m of Object.values(p.meshes)) m.material.clippingPlanes = on ? [cutPlane] : []; });
}
export const cutState = () => ({ axis: cutAxis, flip: cutFlip, depth: +$('cut').value, caps: capsOn });
export function setCut(axis, flip, depth) {
  cutAxis = axis; if (flip !== undefined) { cutFlip = flip; $('flip').checked = flip; } if (depth !== undefined) $('cut').value = depth;
  document.querySelectorAll('.seg__btn').forEach(x => { const on = x.dataset.axis === axis; x.classList.toggle('is-on', on); x.setAttribute('aria-checked', on); });
  applyCut();
}
export function initCut() {
  document.querySelectorAll('.seg__btn').forEach(b => b.addEventListener('click', () => setCut(b.dataset.axis)));
  $('cut').addEventListener('input', applyCut);
  $('flip').addEventListener('change', e => { cutFlip = e.target.checked; applyCut(); });
  $('caps').addEventListener('change', e => { capsOn = e.target.checked; });
  onAfterRender(renderCaps);
}
