// Body-region chips, region boxes, framing and the URL hash.
import * as THREE from '../vendor/three/three.module.js';
import { S, REGION_LABEL, $ } from './state.js';
import { camera, controls, moveCamera, frameDistance } from './scene.js';
import { applyVisibility } from './visibility.js';
import { loadForView } from './loader.js';

export function regionBox(id) {
  if (id === 'all') return S.bodyBox.clone();
  const r = S.manifest.regions[id]; return new THREE.Box3(new THREE.Vector3(...r.bbox[0]), new THREE.Vector3(...r.bbox[1]));
}
export function flyToRegion(id, instant) {
  const box = regionBox(id); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  const pos = new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d);
  if (instant) { camera.position.copy(pos); controls.target.copy(c); controls.update(); } else moveCamera(pos, c);
}
export function viewFrom(dx, dz) {
  const box = regionBox(S.focusRegion); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  moveCamera(new THREE.Vector3(c.x + dx * d, c.y + d * 0.05, c.z + dz * d), c);
}
export function setRegion(id, silent) {
  S.focusRegion = id;
  document.querySelectorAll('.chip').forEach(c => { const on = c.dataset.region === id; c.classList.toggle('is-on', on); c.setAttribute('aria-pressed', on); });
  if (!silent) history.replaceState(null, '', id === 'all' ? location.pathname : '#' + id);
  applyVisibility();
}
export const validRegion = (h) => h && S.manifest.regions[h] && h !== 'body';
export function initRegions() {
  const nav = $('regions');
  const mk = (id, label) => {
    const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.region = id; b.textContent = label; b.setAttribute('aria-pressed', 'false');
    b.addEventListener('click', () => { setRegion(id); flyToRegion(id); loadForView(); }); return b;
  };
  nav.append(mk('all', 'Whole body'), ...Object.keys(S.manifest.regions).filter(r => r !== 'body').map(r => mk(r, REGION_LABEL[r] || r)));
  $('focusOnly').addEventListener('change', e => { S.focusOnly = e.target.checked; applyVisibility(); });
  $('detail').addEventListener('change', e => { S.detailMode = e.target.value; loadForView(); });
  addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (h === '' || validRegion(h)) { setRegion(h || 'all', true); flyToRegion(h || 'all'); loadForView(); } });
  $('front').addEventListener('click', () => viewFrom(0, 1));
  $('side').addEventListener('click', () => viewFrom(1, 0));
  $('back').addEventListener('click', () => viewFrom(0, -1));
  const h = location.hash.replace('#', '');
  setRegion(validRegion(h) ? h : 'all', true);
}
