// Guided tours: a whole-body fly-through, and per-region stops that frame, label and describe structures.
import * as THREE from '../vendor/three/three.module.js';
import { S, LAYERS, LAYER_OF, byName, shownMesh, activeLod, reducedMotion, $ } from './state.js';
import { camera, controls, moveCamera, cancelTween, frameDistance, onFrame } from './scene.js';
import { regionBox, setRegion } from './regions.js';
import { applyVisibility } from './visibility.js';
import { ensure } from './loader.js';
import { select } from './select.js';
import { setCut, applyCut } from './cut.js';
import { setPeel } from './panels.js';
import { definitionFor } from './notes.js';

// Stops name structures exactly as the manifest does. peel: 1 shows muscles, 2 organs and vessels, 3 bones only.
export const TOURS = {
  head: [['frontal bone', 3], ['mandible', 3], ['superficial part of left masseter', 1], ['eyeball', 2], ['left superior frontal gyrus', 2], ['cerebellum', 2], ['pituitary gland', 2]],
  neck: [['atlas', 3], ['axis', 3], ['seventh cervical vertebra', 3], ['hyoid bone', 3], ['left sternocleidomastoid', 1], ['left platysma', 1]],
  thorax: [['body of sternum', 3], ['left clavicle', 3], ['diaphragm', 1], ['wall of heart', 2], ['arch of aorta', 2], ['upper lobe of right lung', 2], ['trachea', 2], ['esophagus', 2]],
  abdomen: [['fifth lumbar vertebra', 3], ['left rectus abdominis', 1], ['liver', 2], ['stomach', 2], ['pancreas', 2], ['spleen', 2], ['left kidney', 2], ['colon', 2]],
  pelvis: [['left hip bone', 3], ['sacrum', 3], ['left gluteus maximus', 1], ['urinary bladder', 2], ['prostate', 2], ['rectum', 2]],
  'upper-limb': [['left scapula', 3], ['left humerus', 3], ['left radius', 3], ['acromial part of left deltoid', 1], ['long head of left biceps brachii', 1], ['left latissimus dorsi', 1]],
  'lower-limb': [['left femur', 3], ['left patella', 3], ['left tibia', 3], ['left calcaneus', 3], ['left rectus femoris', 1], ['medial head of left gastrocnemius', 1], ['left soleus', 1]],
};
let tour = null; // { cancel, kind }
const sleep = (ms) => new Promise(r => setTimeout(r, reducedMotion() ? Math.min(ms, 800) : ms));
const caption = (html) => { const c = $('caption'); c.hidden = !html; c.innerHTML = html || ''; };

function saveState() {
  return { peel: S.peel, layers: { ...S.layerState }, selected: S.selected, isolated: S.isolated, focusOnly: S.focusOnly, pos: camera.position.clone(), target: controls.target.clone() };
}
function restoreState(st) {
  Object.assign(S.layerState, st.layers); LAYERS.forEach(l => $('layer-' + l).checked = st.layers[l]);
  setPeel(st.peel); S.isolated = st.isolated; S.focusOnly = st.focusOnly; $('focusOnly').checked = st.focusOnly;
  setCut('none'); applyVisibility();
}
export function stopTour() {
  if (!tour) return; tour.cancel = true; tour = null;
  $('tour').textContent = tourLabel(); $('tour').classList.remove('is-on'); $('tour').setAttribute('aria-pressed', 'false'); caption(null);
}
export const tourLabel = () => S.focusRegion === 'all' ? 'Fly-through' : 'Tour this region';
export async function startTour() {
  stopTour();
  if (S.focusRegion === 'all') return flyThrough();
  const stops = TOURS[S.focusRegion]; if (!stops) return;
  const t = { cancel: false }; tour = t;
  $('tour').textContent = 'Stop tour'; $('tour').classList.add('is-on'); $('tour').setAttribute('aria-pressed', 'true');
  const saved = saveState();
  S.focusOnly = true; $('focusOnly').checked = true; S.isolated = false; select(null);
  const box = regionBox(S.focusRegion); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  caption(`<strong>${$('regions').querySelector('.chip.is-on')?.textContent}</strong> · ${stops.length} stops · click or press Escape to stop`);
  moveCamera(new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d), c, 1400); await sleep(1800); if (t.cancel) return;
  const angles = [[0.35, 0.15], [-0.45, 0.1], [0.9, 0.25], [-0.9, 0.05], [0.2, -0.2], [-0.3, 0.35]];
  for (let i = 0; i < stops.length && !t.cancel; i++) {
    const [name, peelTo] = stops[i]; const p = byName(name); if (!p) continue;
    S.layerState[LAYER_OF(p.info.system)] = true; $('layer-' + LAYER_OF(p.info.system)).checked = true;
    S.systemState[p.info.system].visible = true; $('sys-' + p.info.system).checked = true;
    setPeel(peelTo - (peelTo === 3 ? 0 : 0.0)); await ensure(p.info.region, p.info.system, activeLod(p.info.region)); if (t.cancel) return;
    const m = shownMesh(p); if (!m) continue;
    applyVisibility(); select(m);
    const b = new THREE.Box3().setFromObject(m); const mc = b.getCenter(new THREE.Vector3()); const size = Math.max(10, b.getSize(new THREE.Vector3()).length() * 1.7);
    const [az, el] = angles[i % angles.length];
    const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
    moveCamera(mc.clone().add(dir.multiplyScalar(size)), mc, 2000);
    const info = p.info;
    const def = definitionFor(info.id);
    caption(`<span class="caption__n">${i + 1} / ${stops.length}</span> <strong>${info.name}</strong> · ${info.systems.join(', ')} · ${info.extentCm[0]} × ${info.extentCm[1]} × ${info.extentCm[2]} cm${info.aka?.length ? ' · also ' + info.aka.slice(0, 2).join(', ') : ''}${def ? `<br><span class="caption__def">${def} <span class="caption__key">MeSH</span></span>` : ''}`);
    await sleep(4600);
  }
  if (t.cancel) return;
  caption(`<strong>End of tour.</strong> Click any structure to keep exploring.`); await sleep(2500);
  if (t.cancel) return;
  restoreState(saved); select(null); moveCamera(new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d), c, 1400);
  tour = null; $('tour').textContent = tourLabel(); $('tour').classList.remove('is-on'); $('tour').setAttribute('aria-pressed', 'false'); caption(null);
}
// the whole-body fly-through from 0.1: a 26 s orbit that opens a coronal cut
let fly = null;
function flyThrough() {
  const box = regionBox('all'); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d), new THREE.Vector3(c.x + d * 0.75, c.y + d * 0.3, c.z + d * 0.6),
    new THREE.Vector3(c.x + d, c.y + d * 0.1, c.z - d * 0.2), new THREE.Vector3(c.x + d * 0.2, c.y + d * 0.45, c.z - d * 0.85),
    new THREE.Vector3(c.x - d * 0.85, c.y + d * 0.15, c.z - d * 0.3), new THREE.Vector3(c.x - d * 0.6, c.y - d * 0.2, c.z + d * 0.6),
    new THREE.Vector3(c.x, c.y, c.z + d * 0.6), new THREE.Vector3(c.x, c.y, c.z + d * 0.25),
  ], false, 'centripetal', 0.5);
  fly = { path, t0: performance.now(), dur: reducedMotion() ? 8000 : 26000, c }; tour = { cancel: false, fly: true };
  $('tour').textContent = 'Stop'; $('tour').classList.add('is-on'); $('tour').setAttribute('aria-pressed', 'true'); setCut('none');
  caption('<strong>Whole body</strong> · fly-through · click or press Escape to stop');
}
onFrame((now) => {
  if (!fly) return;
  if (!tour || tour.cancel) { fly = null; return; }
  const u = Math.min(1, (now - fly.t0) / fly.dur); const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  camera.position.copy(fly.path.getPointAt(e)); controls.target.copy(fly.c);
  if (u > 0.72) { const k = Math.min(1, (u - 0.72) / 0.22); setCut('z', true, Math.round(k * 45)); }
  if (u >= 1) { fly = null; stopTour(); }
});
export function initTours() {
  $('tour').addEventListener('click', () => tour ? stopTour() : startTour());
  controls.addEventListener('start', () => { cancelTween(); if (tour) stopTour(); });
  addEventListener('keydown', e => { if (e.key === 'Escape' && tour) stopTour(); });
}
