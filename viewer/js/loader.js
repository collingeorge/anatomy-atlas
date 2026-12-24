// Manifest, part registry and glTF files on demand, staged by layer and detail.
import * as THREE from '../vendor/three/three.module.js';
import { GLTFLoader } from '../vendor/three/GLTFLoader.js';
import { MeshoptDecoder } from '../vendor/three/meshopt_decoder.module.js';
import { S, LAYERS, LAYER_OF, colorFor, wanted, activeLod, prefersLow } from './state.js';
import { root } from './scene.js';
import { applyVisibility } from './visibility.js';
import { registerForCaps } from './cut.js';

const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);
const loaded = new Set(), loading = new Map();   // "region|system|lod"

export function ensure(region, system, lod) {
  const f = S.manifest.files.find(x => x.region === region && x.system === system && x.lod === lod);
  if (!f) return Promise.resolve();
  const k = `${f.region}|${f.system}|${f.lod}`;
  if (loaded.has(k)) return Promise.resolve();
  if (loading.has(k)) return loading.get(k);
  const p = new Promise((res, rej) => loader.load(`models/${f.path}`, (g) => {
    const found = []; g.scene.traverse(o => { if (o.isMesh) found.push({ o, id: o.name || o.parent?.name }); });
    found.forEach(({ o, id }) => {
      const part = S.parts.get(id); if (!part) return;
      o.geometry.computeVertexNormals();
      const skin = system === 'integumentary';
      o.material = new THREE.MeshStandardMaterial({
        color: colorFor(id, part.info.name, system), roughness: 0.62, metalness: 0, emissiveIntensity: 0.55,
        side: THREE.DoubleSide, transparent: true, opacity: 1, clippingPlanes: [],
        // the skin is drawn a little nearer the eye so decimated muscles do not poke through it
        polygonOffset: skin, polygonOffsetFactor: skin ? -2 : 0, polygonOffsetUnits: skin ? -40 : 0,
      });
      o.userData = { id, system, info: part.info, lod };
      part.meshes[lod] = o; part.wrap.add(o);
      if (!part.bbox) part.bbox = new THREE.Box3().setFromObject(o);
      registerForCaps(o);
    });
    loaded.add(k); loading.delete(k); applyVisibility(); res();
  }, undefined, (e) => { loading.delete(k); rej(e); }));
  loading.set(k, p); return p;
}

let loadGen = 0;
export async function loadForView() {
  const gen = ++loadGen, regions = Object.keys(S.manifest.regions);
  const stage = (pred, lod) => Promise.all(regions.flatMap(r => S.manifest.systems.filter(s => wanted(s) && pred(s, r)).map(s => ensure(r, s, lod(r)))));
  // staged: bones appear first (1.6 MB), then organs, then muscles and skin, then the detail the view wants
  for (const layer of LAYERS.slice().reverse()) { await stage(s => LAYER_OF(s) === layer, () => 'lo'); if (gen !== loadGen) return; }
  await stage(() => true, activeLod);
  applyVisibility();
}

export async function loadManifest() {
  S.manifest = await (await fetch('models/manifest.json')).json();
  S.manifest.systems.forEach(s => S.systemState[s] = { visible: true, opacity: 1 });
  if (prefersLow()) S.layerState.muscle = false;  // phones start with bones and organs; muscles are one tap away
  S.manifest.parts.forEach(p => {
    const wrap = new THREE.Group(); root.add(wrap);
    S.parts.set(p.id, { info: p, meshes: {}, wrap, dir: new THREE.Vector3(), bbox: null });
  });
  const R = Object.values(S.manifest.regions);
  S.bodyBox = new THREE.Box3(new THREE.Vector3(...R.reduce((a, r) => a.map((v, i) => Math.min(v, r.bbox[0][i])), [1e9, 1e9, 1e9])),
                             new THREE.Vector3(...R.reduce((a, r) => a.map((v, i) => Math.max(v, r.bbox[1][i])), [-1e9, -1e9, -1e9])));
  S.bodyBox.getCenter(S.bodyCenter);
  S.parts.forEach(p => {
    const c = new THREE.Vector3(...p.info.center); p.dir.copy(c).sub(S.bodyCenter); p.dir.y *= 0.35;
    const d = p.dir.length(); p.dir.normalize().multiplyScalar(6 + d * 0.25);
  });
}
