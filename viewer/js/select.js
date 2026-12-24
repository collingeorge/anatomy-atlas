// Picking, hover, selection, the pinned labels, the info panel, isolation and compare.
import * as THREE from '../vendor/three/three.module.js';
import { S, REGION_LABEL, LAYER_OF, HIGHLIGHT, HIGHLIGHT_2, activeLod, shownMesh, $ } from './state.js';
import { canvas, camera, controls, moveCamera, onAfterRender } from './scene.js';
import { applyVisibility } from './visibility.js';
import { cutPlane, cutIsOn } from './cut.js';
import { ensure } from './loader.js';

const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
const labels = { selected: null, compare: null };
let downAt = null, compareArming = false;

function visibleMeshes() { const out = []; S.parts.forEach(p => { for (const m of Object.values(p.meshes)) if (m.visible && m.material.opacity > 0.05) out.push(m); }); return out; }
export function pickAt(cx, cy) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((cx - r.left) / r.width) * 2 - 1, -((cy - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObjects(visibleMeshes(), false)) {
    if (!cutIsOn() || cutPlane.distanceToPoint(h.point) >= 0) return h.object;
  }
  return null;
}
export function flyTo(mesh) {
  const b = new THREE.Box3().setFromObject(mesh); const c = b.getCenter(new THREE.Vector3()); const size = b.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(Math.max(10, size * 1.6))), c, 1100);
}
export async function choose(p, fly = true) {
  S.layerState[LAYER_OF(p.info.system)] = true; $('layer-' + LAYER_OF(p.info.system)).checked = true;
  S.systemState[p.info.system].visible = true; $('sys-' + p.info.system).checked = true;
  await ensure(p.info.region, p.info.system, activeLod(p.info.region)); applyVisibility();
  const m = shownMesh(p); if (m) { select(m); if (fly) flyTo(m); }
}
const fmt = (p) => `${p.extentCm[0]} × ${p.extentCm[1]} × ${p.extentCm[2]} cm`;
function label(which, mesh) {
  if (!mesh) { labels[which]?.remove(); labels[which] = null; return; }
  if (!labels[which]) { const el = document.createElement('div'); el.className = 'label' + (which === 'compare' ? ' label--compare' : ''); $('labels').append(el); labels[which] = el; }
  labels[which].textContent = mesh.userData.info.name; labels[which].dataset.id = mesh.userData.id;
}
export function select(mesh) {
  if (compareArming && mesh && mesh !== S.selected) { setCompare(mesh); endCompareArming(); return; }
  if (S.selected) S.selected.material.emissive.setHex(0);
  S.selected = mesh;
  if (!mesh) { setCompare(null, true); endCompareArming(); if (S.isolated) { S.isolated = false; applyVisibility(); } }
  document.querySelectorAll('#partList li').forEach(li => li.classList.toggle('is-sel', !!mesh && li.dataset.id === mesh.userData.id));
  const facts = $('infoFacts'), btns = $('infoBtns');
  if (!mesh) {
    $('infoName').textContent = 'Nothing selected';
    $('infoSys').textContent = 'Click any part of the model. Hover to preview its name.';
    facts.hidden = true; btns.hidden = true; label('selected', null); $('compareBox').hidden = true; document.dispatchEvent(new CustomEvent('atlas:select', { detail: null })); return;
  }
  mesh.material.emissive.setHex(HIGHLIGHT);
  const p = mesh.userData.info;
  $('infoName').textContent = p.name;
  $('infoSys').textContent = p.systems.join(', ') + (p.systems.length > 1 ? ' systems' : ' system');
  const [x, y, z] = p.extentCm;
  $('freg').textContent = REGION_LABEL[p.region] || p.region;
  $('fx').textContent = `${x} cm`; $('fz').textContent = `${y} cm`; $('fy').textContent = `${z} cm`;
  $('fid').textContent = p.id.replace('nsn', '');
  $('faka').textContent = p.aka && p.aka.length ? p.aka.join(', ') : '–';
  $('ffaces').textContent = `${p.faces[mesh.userData.lod].toLocaleString()} triangles (${mesh.userData.lod === 'hi' ? 'high' : 'low'} detail, from ${p.srcFaces.toLocaleString()})`;
  facts.hidden = false; btns.hidden = false;
  label('selected', mesh);
  document.dispatchEvent(new CustomEvent('atlas:select', { detail: p }));
  if (S.compare) renderCompare();
  if (S.isolated) applyVisibility();
}
function setCompare(mesh, quiet) {
  if (S.compare) S.compare.material.emissive.setHex(0);
  S.compare = mesh;
  if (mesh) mesh.material.emissive.setHex(HIGHLIGHT_2);
  label('compare', mesh);
  $('compare').textContent = mesh ? 'Compare: change' : 'Compare with…'; $('compare').setAttribute('aria-pressed', !!mesh);
  if (mesh) { S.isolated = true; $('isolate').setAttribute('aria-pressed', 'true'); renderCompare(); }
  else if (!quiet) { $('compareBox').hidden = true; }
  applyVisibility();
}
function renderCompare() {
  const a = S.selected?.userData.info, b = S.compare?.userData.info; if (!a || !b) return;
  $('cmpA').textContent = a.name; $('cmpB').textContent = b.name;
  $('cmpSizeA').textContent = fmt(a); $('cmpSizeB').textContent = fmt(b);
  $('cmpSysA').textContent = a.system; $('cmpSysB').textContent = b.system;
  $('cmpRegA').textContent = REGION_LABEL[a.region]; $('cmpRegB').textContent = REGION_LABEL[b.region];
  $('compareBox').hidden = false;
  // frame both
  const box = new THREE.Box3().setFromObject(S.selected).union(new THREE.Box3().setFromObject(S.compare));
  const c = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(Math.max(12, size * 1.4))), c, 1100);
}
function updateLabels() {
  const r = canvas.getBoundingClientRect();
  for (const [which, el] of Object.entries(labels)) {
    const mesh = which === 'selected' ? S.selected : S.compare; if (!el || !mesh) continue;
    const b = new THREE.Box3().setFromObject(mesh); const top = b.getCenter(new THREE.Vector3()); top.y = b.max.y; top.project(camera);
    el.style.left = ((top.x + 1) / 2 * r.width) + 'px'; el.style.top = ((1 - top.y) / 2 * r.height) + 'px';
    el.style.display = (top.z < 1 && mesh.visible) ? '' : 'none';
  }
}
export function describeCentre() {  // keyboard pick: what is under the crosshair?
  const r = canvas.getBoundingClientRect(); return pickAt(r.left + r.width / 2, r.top + r.height / 2);
}
export function initSelect() {
  const hoverEl = $('hover');
  canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
  canvas.addEventListener('pointerup', e => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return; const m = pickAt(e.clientX, e.clientY); if (m) select(m); else if (!S.isolated && !compareArming) select(null); });
  canvas.addEventListener('pointermove', e => {
    if (matchMedia('(hover: none)').matches) return;
    const m = pickAt(e.clientX, e.clientY); const r = canvas.getBoundingClientRect();
    if (m) { hoverEl.hidden = false; hoverEl.textContent = m.userData.info.name; hoverEl.style.left = (e.clientX - r.left) + 'px'; hoverEl.style.top = (e.clientY - r.top) + 'px'; canvas.style.cursor = 'pointer'; }
    else { hoverEl.hidden = true; canvas.style.cursor = ''; }
  });
  canvas.addEventListener('pointerleave', () => { hoverEl.hidden = true; });
  $('clear').addEventListener('click', () => { S.isolated = false; $('isolate').setAttribute('aria-pressed', 'false'); compareArming = false; select(null); applyVisibility(); });
  $('isolate').addEventListener('click', () => { S.isolated = !S.isolated; $('isolate').setAttribute('aria-pressed', S.isolated); applyVisibility(); });
  $('focus').addEventListener('click', () => { if (S.selected) flyTo(S.selected); });
  $('compare').addEventListener('click', () => {
    if (!S.selected) return;
    compareArming = !compareArming; $('compareHint').hidden = !compareArming;
    if (compareArming) { $('compareHint').textContent = 'Now click, or choose from the list, the structure to compare with ' + S.selected.userData.info.name + '.'; }
  });
  $('compareClear').addEventListener('click', () => { setCompare(null); S.isolated = false; $('isolate').setAttribute('aria-pressed', 'false'); applyVisibility(); });
  onAfterRender(updateLabels);
}
export const isCompareArming = () => compareArming;
export const armCompare = () => { compareArming = true; };
export const endCompareArming = () => { compareArming = false; $('compareHint').hidden = true; };
