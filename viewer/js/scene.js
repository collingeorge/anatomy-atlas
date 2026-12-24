// Renderer, camera, lights, camera tweens and the frame loop.
import * as THREE from '../vendor/three/three.module.js';
import { OrbitControls } from '../vendor/three/OrbitControls.js';
import { reducedMotion } from './state.js';

export const canvas = document.getElementById('view');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, stencil: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.autoClear = false;
export const scene = new THREE.Scene();
export const camera = new THREE.PerspectiveCamera(38, 1, 1, 2000);
export const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 5; controls.maxDistance = 600;
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2c8, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(40, 60, 90); scene.add(key);
const fill = new THREE.DirectionalLight(0xdbe6f0, 0.6); fill.position.set(-60, 20, -40); scene.add(fill);
export const root = new THREE.Group(); scene.add(root);

let tween = null;
export function moveCamera(pos, target, dur = 900) {
  if (reducedMotion() || dur <= 0) { camera.position.copy(pos); controls.target.copy(target); controls.update(); tween = null; return; }
  tween = { fromP: camera.position.clone(), toP: pos.clone(), fromT: controls.target.clone(), toT: target.clone(), t0: performance.now(), dur };
}
export const cancelTween = () => { tween = null; };
export function frameDistance(box) {
  const s = box.getSize(new THREE.Vector3()); const h = Math.max(s.y, s.x / camera.aspect, s.z) * 1.15;
  return h / 2 / Math.tan(camera.fov * Math.PI / 360) + s.z / 2;
}
// keyboard camera: arrows orbit, + and - zoom (the canvas is focusable)
export function orbitBy(dAz, dPol, zoom = 1) {
  const off = camera.position.clone().sub(controls.target); const sph = new THREE.Spherical().setFromVector3(off);
  sph.theta += dAz; sph.phi = Math.min(Math.PI - 0.05, Math.max(0.05, sph.phi + dPol)); sph.radius = Math.min(controls.maxDistance, Math.max(controls.minDistance, sph.radius * zoom));
  camera.position.copy(controls.target).add(off.setFromSpherical(sph)); controls.update();
}

const tickers = [], afterRender = [];
export const onFrame = (fn) => tickers.push(fn);          // runs before the render
export const onAfterRender = (fn) => afterRender.push(fn); // runs after the main render (caps, labels)
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
function frame(now) {
  resize();
  if (tween) { const u = Math.min(1, (now - tween.t0) / tween.dur), e = 1 - Math.pow(1 - u, 3); camera.position.lerpVectors(tween.fromP, tween.toP, e); controls.target.lerpVectors(tween.fromT, tween.toT, e); if (u >= 1) tween = null; }
  for (const t of tickers) t(now);
  controls.update();
  renderer.clear(); renderer.render(scene, camera);
  for (const a of afterRender) a();
  requestAnimationFrame(frame);
}
export const startLoop = () => requestAnimationFrame(frame);
