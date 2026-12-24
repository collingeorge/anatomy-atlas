// The whole view in the URL hash, so a link reproduces region, layers, peel, cut, explode, selection and camera.
import * as THREE from '../vendor/three/three.module.js';
import { S, LAYERS, $ } from './state.js';
import { camera, controls } from './scene.js';
import { setRegion, validRegion } from './regions.js';
import { setPeel } from './panels.js';
import { setCut, cutState } from './cut.js';
import { applyExplode } from './explode.js';
import { applyVisibility } from './visibility.js';
import { choose, armCompare } from './select.js';

const r1 = (v) => Math.round(v * 10) / 10;
export function serialize() {
  const q = [];
  if (S.focusRegion !== 'all') q.push('r=' + S.focusRegion);
  if (S.selected) q.push('s=' + S.selected.userData.id);
  if (S.compare) q.push('s2=' + S.compare.userData.id);
  if (S.isolated) q.push('i=1');
  const layers = LAYERS.filter(l => S.layerState[l]).map(l => l[0]).join('');
  if (layers !== 'mob' && layers !== 'ob') q.push('l=' + (layers || '-'));
  if (S.peel > 0) q.push('p=' + Math.round(S.peel * 100));
  const c = cutState(); if (c.axis !== 'none') q.push('c=' + c.axis + c.depth + (c.flip ? 'f' : '') + (c.caps ? '' : 'n'));
  if (+$('explode').value) q.push('x=' + $('explode').value);
  if (S.detailMode !== 'auto') q.push('d=' + S.detailMode);
  if (S.focusOnly) q.push('f=1');
  const hidden = S.manifest.systems.filter(s => !S.systemState[s].visible); if (hidden.length) q.push('h=' + hidden.join(','));
  q.push('v=' + [camera.position.x, camera.position.y, camera.position.z, controls.target.x, controls.target.y, controls.target.z].map(r1).join(','));
  return q.join('&');
}
export function parse(hash) {
  const h = (hash || '').replace(/^#/, ''); if (!h) return {};
  if (!h.includes('=')) return validRegion(h) ? { r: h } : {};
  const o = {}; for (const kv of h.split('&')) { const i = kv.indexOf('='); if (i > 0) o[kv.slice(0, i)] = decodeURIComponent(kv.slice(i + 1)); }
  return o;
}
// apply everything except selection and camera, which need the files
export function applyEarly(o) {
  if (o.r && validRegion(o.r)) setRegion(o.r, true);
  if (o.l !== undefined) { LAYERS.forEach(l => { S.layerState[l] = o.l.includes(l[0]); const cb = $('layer-' + l); if (cb) cb.checked = S.layerState[l]; }); }
  if (o.p) setPeel(Math.min(3, Math.max(0, +o.p / 100)));
  if (o.c) { const m = o.c.match(/^([xyz])(\d+)(f?)(n?)$/); if (m) { setCut(m[1], !!m[3], +m[2]); if (m[4]) { $('caps').checked = false; $('caps').dispatchEvent(new Event('change')); } } }
  if (o.x) { $('explode').value = Math.min(100, Math.max(0, +o.x)); applyExplode(); }
  if (o.d && ['auto', 'lo', 'hi'].includes(o.d)) { S.detailMode = o.d; $('detail').value = o.d; }
  if (o.f) { S.focusOnly = true; $('focusOnly').checked = true; }
  if (o.h) for (const s of o.h.split(',')) if (S.systemState[s]) { S.systemState[s].visible = false; const cb = $('sys-' + s); if (cb) cb.checked = false; }
  applyVisibility();
}
export async function applyLate(o) {
  if (o.s && S.parts.has(o.s)) { await choose(S.parts.get(o.s), false); }
  if (o.s2 && S.parts.has(o.s2) && S.selected) { armCompare(); await choose(S.parts.get(o.s2), false); }
  if (o.i && S.selected) { S.isolated = true; $('isolate').setAttribute('aria-pressed', 'true'); applyVisibility(); }
  if (o.v) { const v = o.v.split(',').map(Number); if (v.length === 6 && v.every(Number.isFinite)) { camera.position.set(v[0], v[1], v[2]); controls.target.set(v[3], v[4], v[5]); controls.update(); return true; } }
  return false;
}
let last = '';
export function initUrl() {
  // written on a slow tick rather than on every change: cheap, and never fights the camera during a tween
  setInterval(() => { if (document.hidden) return; const s = serialize(); if (s !== last) { last = s; history.replaceState(null, '', '#' + s); } }, 600);
  $('share').addEventListener('click', async () => {
    const url = location.origin + location.pathname + '#' + serialize();
    try { await navigator.clipboard.writeText(url); $('shareHint').textContent = 'Link copied'; } catch { $('shareHint').textContent = url; }
    $('shareHint').hidden = false; setTimeout(() => { $('shareHint').hidden = true; }, 4000);
  });
}
