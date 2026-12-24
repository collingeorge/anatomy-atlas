// Exploded view: each part slides out from the centre of the focused region.
import * as THREE from '../vendor/three/three.module.js';
import { S, $ } from './state.js';
import { regionBox } from './regions.js';

export function applyExplode() {
  const k = $('explode').value / 100; const c = regionBox(S.focusRegion).getCenter(new THREE.Vector3());
  S.parts.forEach(p => {
    if (S.focusRegion !== 'all' && p.info.region !== S.focusRegion) { p.wrap.position.copy(p.dir).multiplyScalar(k); return; }
    const d = new THREE.Vector3(...p.info.center).sub(c); d.y *= 0.5; const L = d.length(); d.normalize().multiplyScalar(4 + L * 0.3);
    p.wrap.position.copy(d).multiplyScalar(k);
  });
}
export function initExplode() { $('explode').addEventListener('input', applyExplode); }
