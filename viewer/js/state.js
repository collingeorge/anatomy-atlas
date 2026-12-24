// Shared constants and mutable viewer state. Every module imports from here; nothing here imports a module.
import * as THREE from '../vendor/three/three.module.js';

export const SYSTEM_COLOR = {
  skeletal: 0xe6dcc3, cardiovascular: 0xb0413e, respiratory: 0xd99a94, alimentary: 0xa5634d,
  urinary: 0xc9a046, genital: 0xb07a9a, endocrine: 0xd4a24c, lymphoid: 0x7a3f5e,
  nervous: 0xe3c25a, sense: 0x6b8fb5, muscular: 0x9c4f48, integumentary: 0xe0b8a0,
};
const PART_COLOR = {
  FMA7274: 0xa33a3a, FMA7394: 0xd8c6ad, FMA7409: 0xd8c6ad, FMA7197: 0x7d3a2b,
  FMA7148: 0xd9a48c, FMA7131: 0xc7907e, FMA7196: 0x6d2d48, FMA71194: 0xd8b9c2, FMA71195: 0xd8b9c2,
};
const VEIN = /\b(vein|veins|vena|venous|sinus)\b/i, ARTERY = /\b(artery|arteries|aorta|arterial|trunk)\b/i;
export function colorFor(id, name, system) {
  if (PART_COLOR[id]) return PART_COLOR[id];
  if (system === 'cardiovascular') { if (VEIN.test(name)) return 0x3f5f9e; if (ARTERY.test(name)) return 0xb83b3b; }
  if (system === 'sense') { if (/eyeball/.test(name)) return 0xf1ede4; if (/\bear\b/.test(name)) return 0xd8b39c; }
  return SYSTEM_COLOR[system] ?? 0x999999;
}
export const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export const LAYERS = ['skin', 'muscle', 'organ', 'bone'];           // outermost first: the peel order
export const LAYER_LABEL = { skin: 'Skin and hair', muscle: 'Muscles', organ: 'Organs, vessels, nerves', bone: 'Bones and cartilage' };
export const LAYER_OF = (sys) => sys === 'integumentary' ? 'skin' : sys === 'muscular' ? 'muscle' : sys === 'skeletal' ? 'bone' : 'organ';
export const REGION_LABEL = { body: 'Whole body', head: 'Head', neck: 'Neck', thorax: 'Thorax', abdomen: 'Abdomen', pelvis: 'Pelvis', 'upper-limb': 'Upper limb', 'lower-limb': 'Lower limb' };
export const HIGHLIGHT = 0xd9a21b, HIGHLIGHT_2 = 0x3f7fb5;

export const prefersLow = () => innerWidth < 900;  // phones and narrow windows get the low-detail set
export const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

export const S = {
  manifest: null,
  parts: new Map(),          // id -> { info, meshes: {hi, lo}, wrap, dir, bbox, key, akaKeys }
  systemState: {},           // system -> { visible, opacity }
  layerState: { skin: false, muscle: true, organ: true, bone: true },  // skin starts off: it hides everything else
  peel: 0,                   // 0..3: how many outer layers are peeled away (fractional = fading)
  focusRegion: 'all',
  focusOnly: false,
  detailMode: 'auto',
  selected: null,            // the highlighted mesh
  compare: null,             // a second mesh held for comparison
  isolated: false,
  bodyBox: new THREE.Box3(),
  bodyCenter: new THREE.Vector3(),
};
export const layerFactor = (layer) => Math.min(1, Math.max(0, 1 - (S.peel - LAYERS.indexOf(layer))));
export const wanted = (sys) => S.systemState[sys].visible && S.layerState[LAYER_OF(sys)] && layerFactor(LAYER_OF(sys)) > 0;
// Auto: low detail everywhere, high detail for the focused region on wide screens.
// (Whole body at high detail is 5.4 M triangles; the manual "High" setting allows it.)
export const activeLod = (region) => S.detailMode === 'lo' ? 'lo' : S.detailMode === 'hi' ? 'hi'
  : prefersLow() ? 'lo' : S.focusRegion === region ? 'hi' : 'lo';
export const partOf = (mesh) => S.parts.get(mesh.userData.id);
export const shownMesh = (p) => p.meshes[activeLod(p.info.region)] || p.meshes.lo || p.meshes.hi;
export const byName = (name) => { for (const p of S.parts.values()) if (p.info.name === name) return p; return null; };
export const $ = (id) => document.getElementById(id);
export const setStatus = (t) => { $('status').textContent = t; };
