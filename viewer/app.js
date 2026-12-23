import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

// ---------- palette ----------
const SYSTEM_COLOR = {
  skeletal: 0xe6dcc3, cardiovascular: 0xb0413e, respiratory: 0xd99a94, alimentary: 0xa5634d,
  urinary: 0xc9a046, genital: 0xb07a9a, endocrine: 0xd4a24c, lymphoid: 0x7a3f5e,
  nervous: 0xe3c25a, sense: 0x6b8fb5, muscular: 0x9c4f48, integumentary: 0xe0b8a0,
};
const PART_COLOR = {
  FMA7274: 0xa33a3a, FMA7394: 0xd8c6ad, FMA7409: 0xd8c6ad, FMA7197: 0x7d3a2b,
  FMA7148: 0xd9a48c, FMA7131: 0xc7907e, FMA7196: 0x6d2d48, FMA71194: 0xd8b9c2, FMA71195: 0xd8b9c2,
};
const VEIN = /\b(vein|veins|vena|venous|sinus)\b/i, ARTERY = /\b(artery|arteries|aorta|arterial|trunk)\b/i;
function colorFor(id, name, system) {
  if (PART_COLOR[id]) return PART_COLOR[id];
  if (system === 'cardiovascular') { if (VEIN.test(name)) return 0x3f5f9e; if (ARTERY.test(name)) return 0xb83b3b; }
  if (system === 'sense') { if (/eyeball/.test(name)) return 0xf1ede4; if (/\bear\b/.test(name)) return 0xd8b39c; }
  return SYSTEM_COLOR[system] ?? 0x999999;
}
const LAYERS = ['skin', 'muscle', 'organ', 'bone'];           // outermost first: the peel order
const LAYER_LABEL = { skin: 'Skin and hair', muscle: 'Muscles', organ: 'Organs, vessels, nerves', bone: 'Bones and cartilage' };
const LAYER_OF = (sys) => sys === 'integumentary' ? 'skin' : sys === 'muscular' ? 'muscle' : sys === 'skeletal' ? 'bone' : 'organ';
const REGION_LABEL = { body: 'Whole body', head: 'Head', neck: 'Neck', thorax: 'Thorax', abdomen: 'Abdomen', pelvis: 'Pelvis', 'upper-limb': 'Upper limb', 'lower-limb': 'Lower limb' };

// ---------- renderer / scene ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 1, 2000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.minDistance = 5; controls.maxDistance = 600;
scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2c8, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(40, 60, 90); scene.add(key);
const fill = new THREE.DirectionalLight(0xdbe6f0, 0.6); fill.position.set(-60, 20, -40); scene.add(fill);
const root = new THREE.Group(); scene.add(root);
const loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder);

// ---------- state ----------
let manifest = null;
const parts = new Map();      // id -> { info, meshes: {hi, lo}, wrap, dir, bbox }
const loaded = new Set();     // "region|system|lod"
const loading = new Map();    // same key -> Promise
const systemState = {};       // system -> { visible, opacity }
const layerState = { skin: false, muscle: true, organ: true, bone: true };  // skin starts off: it hides everything else
let peel = 0;                 // 0..3: how many outer layers are peeled away (fractional = fading)
const layerFactor = (layer) => Math.min(1, Math.max(0, 1 - (peel - LAYERS.indexOf(layer))));
const wanted = (sys) => systemState[sys].visible && layerState[LAYER_OF(sys)] && layerFactor(LAYER_OF(sys)) > 0;
let focusRegion = 'all';
let focusOnly = false;
let detailMode = 'auto';
let selected = null, isolated = false;
let bodyBox = new THREE.Box3(), bodyCenter = new THREE.Vector3();
const status = (t) => { document.getElementById('status').textContent = t; };
const prefersLow = () => innerWidth < 900;  // phones and narrow windows get the low-detail set
// Auto: low detail everywhere, high detail for the focused region on wide screens.
// (Whole body at high detail is 5.4 M triangles; the manual "High" setting allows it.)
const activeLod = (region) => detailMode === 'lo' ? 'lo' : detailMode === 'hi' ? 'hi'
  : prefersLow() ? 'lo' : focusRegion === region ? 'hi' : 'lo';

// ---------- loading ----------
function fileKey(f) { return `${f.region}|${f.system}|${f.lod}`; }
function ensure(region, system, lod) {
  const f = manifest.files.find(x => x.region === region && x.system === system && x.lod === lod);
  if (!f) return Promise.resolve();
  const k = fileKey(f);
  if (loaded.has(k)) return Promise.resolve();
  if (loading.has(k)) return loading.get(k);
  const p = new Promise((res, rej) => loader.load(`models/${f.path}`, (g) => {
    const found = []; g.scene.traverse(o => { if (o.isMesh) found.push({ o, id: o.name || o.parent?.name }); });
    found.forEach(({ o, id }) => {
      const part = parts.get(id); if (!part) return;
      o.geometry.computeVertexNormals();
      o.material = new THREE.MeshStandardMaterial({ color: colorFor(id, part.info.name, system), roughness: 0.62, metalness: 0, emissiveIntensity: 0.55, side: THREE.DoubleSide, transparent: true, opacity: 1, clippingPlanes: [] });
      o.userData = { id, system, info: part.info, lod };
      part.meshes[lod] = o; part.wrap.add(o);
      if (!part.bbox) part.bbox = new THREE.Box3().setFromObject(o);
    });
    loaded.add(k); loading.delete(k); applyVisibility(); updateStatus(); res();
  }, undefined, (e) => { loading.delete(k); rej(e); }));
  loading.set(k, p); return p;
}
let loadGen = 0;
async function loadForView() {
  const gen = ++loadGen, regions = Object.keys(manifest.regions);
  const stage = (pred, lod) => Promise.all(regions.flatMap(r => manifest.systems.filter(s => wanted(s) && pred(s, r)).map(s => ensure(r, s, lod(r)))));
  // staged: bones appear first (1.6 MB), then organs, then muscles and skin, then the detail the view wants
  for (const layer of LAYERS.slice().reverse()) { await stage(s => LAYER_OF(s) === layer, () => 'lo'); if (gen !== loadGen) return; }
  await stage(() => true, activeLod);
  applyVisibility();
}
async function init() {
  manifest = await (await fetch('models/manifest.json')).json();
  manifest.systems.forEach(s => systemState[s] = { visible: true, opacity: 1 });
  if (prefersLow()) layerState.muscle = false;  // phones start with bones and organs; muscles are one tap away
  manifest.parts.forEach(p => {
    const wrap = new THREE.Group(); root.add(wrap);
    parts.set(p.id, { info: p, meshes: {}, wrap, dir: new THREE.Vector3(), bbox: null });
  });
  const R = Object.values(manifest.regions);
  bodyBox = new THREE.Box3(new THREE.Vector3(...R.reduce((a, r) => a.map((v, i) => Math.min(v, r.bbox[0][i])), [1e9, 1e9, 1e9])),
                           new THREE.Vector3(...R.reduce((a, r) => a.map((v, i) => Math.max(v, r.bbox[1][i])), [-1e9, -1e9, -1e9])));
  bodyBox.getCenter(bodyCenter);
  parts.forEach(p => {
    const c = new THREE.Vector3(...p.info.center); p.dir.copy(c).sub(bodyCenter); p.dir.y *= 0.35;
    const d = p.dir.length(); p.dir.normalize().multiplyScalar(6 + d * 0.25);
  });
  buildRegionChips(); buildLayersUI(); buildSystemsUI(); buildPartList();
  const h = location.hash.replace('#', '');
  setRegion(manifest.regions[h] && h !== 'body' ? h : 'all', true);
  await loadForView();
}
function updateStatus() {
  let tris = 0, n = 0;
  parts.forEach(p => { const m = p.meshes[activeLod(p.info.region)] || p.meshes.lo || p.meshes.hi; if (m && m.visible) { tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3; n++; } });
  status(`${n} of ${parts.size} structures · ${Math.round(tris).toLocaleString()} triangles · ${manifest.subjectHeightCm} cm subject`);
}

// ---------- visibility ----------
function applyVisibility() {
  parts.forEach(p => {
    const want = activeLod(p.info.region);
    const show = p.meshes[want] || p.meshes[want === 'hi' ? 'lo' : 'hi'];
    const sys = systemState[p.info.system];
    const inRegion = focusRegion === 'all' || !focusOnly || p.info.region === focusRegion || p.info.region === 'body';
    const layer = LAYER_OF(p.info.system), fade = layerFactor(layer);
    const isSel = selected && (p.meshes.hi === selected || p.meshes.lo === selected);
    const vis = isolated ? !!isSel : (sys.visible && inRegion && layerState[layer] && fade > 0);
    const op = isolated ? 1 : sys.opacity * fade;
    for (const m of Object.values(p.meshes)) {
      m.visible = vis && m === show;
      m.material.opacity = op; m.material.depthWrite = op > 0.55;
    }
    if (selected && (p.meshes.hi === selected || p.meshes.lo === selected) && show !== selected) { selected.material.emissive.setHex(0); selected = show; show.material.emissive.setHex(0xd9a21b); /* gold highlight */; }
  });
  updateStatus();
}

// ---------- regions ----------
function buildRegionChips() {
  const nav = document.getElementById('regions');
  const mk = (id, label) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.region = id; b.textContent = label; b.addEventListener('click', () => { setRegion(id); flyToRegion(id); loadForView(); }); return b; };
  nav.append(mk('all', 'Whole body'), ...Object.keys(manifest.regions).filter(r => r !== 'body').map(r => mk(r, REGION_LABEL[r] || r)));
}
function setRegion(id, silent) {
  focusRegion = id;
  document.querySelectorAll('.chip').forEach(c => c.classList.toggle('is-on', c.dataset.region === id));
  if (!silent) history.replaceState(null, '', id === 'all' ? location.pathname : '#' + id);
  applyVisibility();
}
function regionBox(id) {
  if (id === 'all') return bodyBox.clone();
  const r = manifest.regions[id]; return new THREE.Box3(new THREE.Vector3(...r.bbox[0]), new THREE.Vector3(...r.bbox[1]));
}
function frameDistance(box) { const s = box.getSize(new THREE.Vector3()); const h = Math.max(s.y, s.x / camera.aspect, s.z) * 1.15; return h / 2 / Math.tan(camera.fov * Math.PI / 360) + s.z / 2; }
function flyToRegion(id, instant) {
  const box = regionBox(id); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  const pos = new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d);
  if (instant) { camera.position.copy(pos); controls.target.copy(c); controls.update(); } else moveCamera(pos, c);
}
document.getElementById('focusOnly').addEventListener('change', e => { focusOnly = e.target.checked; applyVisibility(); });
document.getElementById('detail').addEventListener('change', e => { detailMode = e.target.value; loadForView(); });
addEventListener('hashchange', () => { const h = location.hash.replace('#', ''); if (manifest && (h === '' || manifest.regions[h])) { setRegion(h || 'all', true); flyToRegion(h || 'all'); loadForView(); } });

// ---------- layers UI ----------
function buildLayersUI() {
  const ul = document.getElementById('layers');
  LAYERS.forEach(layer => {
    const n = manifest.parts.filter(p => LAYER_OF(p.system) === layer).length;
    const li = document.createElement('li'); const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = layerState[layer]; cb.id = 'layer-' + layer;
    cb.addEventListener('change', () => { layerState[layer] = cb.checked; applyVisibility(); if (cb.checked) loadForView(); });
    lab.append(cb, document.createTextNode(`${LAYER_LABEL[layer]} (${n})`)); li.append(lab); ul.append(li);
  });
  const peelIn = document.getElementById('peel');
  peelIn.addEventListener('input', () => { peel = peelIn.value / 100 * 3; document.getElementById('peelLabel').textContent = peelText(); applyVisibility(); });
  document.getElementById('peelLabel').textContent = peelText();
}
function peelText() { const k = Math.floor(peel + 1e-6); return k >= 3 ? 'Bones only' : peel <= 0 ? 'Nothing peeled' : `Peeling ${LAYER_LABEL[LAYERS[Math.min(k, 2)]].toLowerCase()}`; }

// ---------- systems UI ----------
function buildSystemsUI() {
  const ul = document.getElementById('systems');
  manifest.systems.forEach(sys => {
    const n = manifest.parts.filter(p => p.system === sys).length;
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = '#' + SYSTEM_COLOR[sys].toString(16).padStart(6, '0');
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.id = 'sys-' + sys;
    cb.addEventListener('change', () => { systemState[sys].visible = cb.checked; applyVisibility(); if (cb.checked) loadForView(); });
    lab.append(cb, document.createTextNode(`${sys} (${n})`));
    const op = document.createElement('input'); op.type = 'range'; op.min = 0; op.max = 100; op.value = 100; op.id = 'op-' + sys; op.title = 'Opacity';
    op.addEventListener('input', () => { systemState[sys].opacity = op.value / 100; applyVisibility(); });
    li.append(sw, lab, op); ul.append(li);
  });
}

// ---------- part list ----------
// British and American spellings, ligatures and punctuation collapse to one form
const norm = (s) => s.toLowerCase().replace(/œ|oe/g, 'e').replace(/æ|ae/g, 'e').replace(/disc\b/g, 'disk').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
async function choose(p) {
  layerState[LAYER_OF(p.info.system)] = true; document.getElementById('layer-' + LAYER_OF(p.info.system)).checked = true;
  systemState[p.info.system].visible = true; document.getElementById('sys-' + p.info.system).checked = true;
  await ensure(p.info.region, p.info.system, activeLod(p.info.region)); applyVisibility();
  const m = p.meshes[activeLod(p.info.region)] || p.meshes.lo || p.meshes.hi; if (m) { select(m); flyTo(m); }
}
function buildPartList() {
  const ul = document.getElementById('partList'), search = document.getElementById('search');
  const items = [...parts.values()].sort((a, b) => a.info.name.localeCompare(b.info.name));
  items.forEach(p => { p.key = norm(p.info.name); p.akaKeys = (p.info.aka || []).map(norm); });
  document.getElementById('count').textContent = items.length;
  let shown = [], active = -1;
  const render = (q = '') => {
    const toks = norm(q).split(' ').filter(Boolean);
    shown = items.map(p => {
      if (!toks.length) return { p };
      const inName = toks.every(t => p.key.includes(t)); if (inName) return { p };
      const via = p.akaKeys.findIndex(k => toks.every(t => k.includes(t)));
      return via >= 0 ? { p, via: p.info.aka[via] } : null;
    }).filter(Boolean).slice(0, 300);
    active = toks.length && shown.length ? 0 : -1;
    ul.replaceChildren(...shown.map(({ p, via }, i) => {
      const li = document.createElement('li'); li.dataset.id = p.info.id; li.id = 'opt-' + p.info.id; li.setAttribute('role', 'option');
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = '#' + colorFor(p.info.id, p.info.name, p.info.system).toString(16).padStart(6, '0');
      const tag = document.createElement('small'); tag.textContent = via ? `also: ${via}` : (REGION_LABEL[p.info.region] || p.info.region);
      li.append(dot, document.createTextNode(p.info.name + ' '), tag);
      if (selected && selected.userData.id === p.info.id) li.classList.add('is-sel');
      if (i === active) li.classList.add('is-active');
      li.addEventListener('click', () => choose(p));
      return li;
    }));
    document.getElementById('count').textContent = toks.length ? `${shown.length} of ${items.length}` : items.length;
  };
  render();
  const setActive = (i) => { active = (i + shown.length) % shown.length; ul.querySelectorAll('li').forEach((li, k) => li.classList.toggle('is-active', k === active)); ul.children[active]?.scrollIntoView({ block: 'nearest' }); search.setAttribute('aria-activedescendant', ul.children[active]?.id || ''); };
  search.addEventListener('input', () => { document.getElementById('listBox').open = true; render(search.value); });
  search.addEventListener('keydown', e => {
    if (!shown.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(shown[active].p); }
    else if (e.key === 'Escape') { search.value = ''; render(); search.blur(); }
  });
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && /^(text|search|number|email|url)$/.test(a.type))); };
  addEventListener('keydown', e => { if (e.key === '/' && !typing()) { e.preventDefault(); document.getElementById('listBox').open = true; search.focus(); search.select(); } });
}

// ---------- selection, hover, labels ----------
const ray = new THREE.Raycaster(); const ndc = new THREE.Vector2();
const labelsEl = document.getElementById('labels'), hoverEl = document.getElementById('hover');
let labelEl = null, downAt = null;
function visibleMeshes() { const out = []; parts.forEach(p => { for (const m of Object.values(p.meshes)) if (m.visible && m.material.opacity > 0.05) out.push(m); }); return out; }
function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  for (const h of ray.intersectObjects(visibleMeshes(), false)) {
    if (!h.object.material.clippingPlanes.length || cutPlane.distanceToPoint(h.point) >= 0) return h.object;
  }
  return null;
}
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => { if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return; const m = pick(e); if (m) select(m); else if (!isolated) select(null); });
canvas.addEventListener('pointermove', e => {
  if (matchMedia('(hover: none)').matches) return;
  const m = pick(e); const r = canvas.getBoundingClientRect();
  if (m) { hoverEl.hidden = false; hoverEl.textContent = m.userData.info.name; hoverEl.style.left = (e.clientX - r.left) + 'px'; hoverEl.style.top = (e.clientY - r.top) + 'px'; canvas.style.cursor = 'pointer'; }
  else { hoverEl.hidden = true; canvas.style.cursor = ''; }
});
canvas.addEventListener('pointerleave', () => { hoverEl.hidden = true; });
function select(mesh) {
  if (selected) selected.material.emissive.setHex(0);
  selected = mesh;
  if (isolated && !mesh) { isolated = false; applyVisibility(); }
  const facts = document.getElementById('infoFacts'), btns = document.getElementById('infoBtns');
  document.querySelectorAll('#partList li').forEach(li => li.classList.toggle('is-sel', !!mesh && li.dataset.id === mesh.userData.id));
  if (!mesh) {
    document.getElementById('infoName').textContent = 'Nothing selected';
    document.getElementById('infoSys').textContent = 'Click any part of the model. Hover to preview its name.';
    facts.hidden = true; btns.hidden = true; labelEl?.remove(); labelEl = null; return;
  }
  mesh.material.emissive.setHex(0xd9a21b); /* gold highlight */;
  const p = mesh.userData.info;
  document.getElementById('infoName').textContent = p.name;
  document.getElementById('infoSys').textContent = p.systems.join(', ') + (p.systems.length > 1 ? ' systems' : ' system');
  const [x, y, z] = p.extentCm;
  document.getElementById('freg').textContent = REGION_LABEL[p.region] || p.region;
  document.getElementById('fx').textContent = `${x} cm`; document.getElementById('fz').textContent = `${y} cm`; document.getElementById('fy').textContent = `${z} cm`;
  document.getElementById('fid').textContent = p.id.replace('nsn', '');
  document.getElementById('faka').textContent = p.aka && p.aka.length ? p.aka.join(', ') : '–';
  document.getElementById('ffaces').textContent = `${p.faces[mesh.userData.lod].toLocaleString()} triangles (${mesh.userData.lod === 'hi' ? 'high' : 'low'} detail, from ${p.srcFaces.toLocaleString()})`;
  facts.hidden = false; btns.hidden = false;
  if (!labelEl) { labelEl = document.createElement('div'); labelEl.className = 'label'; labelsEl.append(labelEl); }
  labelEl.textContent = p.name;
  if (isolated) applyVisibility();
}
function updateLabel() {
  if (!labelEl || !selected) return;
  const b = new THREE.Box3().setFromObject(selected); const top = b.getCenter(new THREE.Vector3()); top.y = b.max.y; top.project(camera);
  const r = canvas.getBoundingClientRect();
  labelEl.style.left = ((top.x + 1) / 2 * r.width) + 'px'; labelEl.style.top = ((1 - top.y) / 2 * r.height) + 'px';
  labelEl.style.display = (top.z < 1 && selected.visible) ? '' : 'none';
}
document.getElementById('clear').addEventListener('click', () => { isolated = false; select(null); applyVisibility(); });
document.getElementById('isolate').addEventListener('click', () => { isolated = !isolated; applyVisibility(); });
document.getElementById('focus').addEventListener('click', () => { if (selected) flyTo(selected); });

// ---------- cutaway ----------
const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
let cutAxis = 'none', cutFlip = false;
const cutInput = document.getElementById('cut');
document.querySelectorAll('.seg__btn').forEach(b => b.addEventListener('click', () => { document.querySelectorAll('.seg__btn').forEach(x => x.classList.toggle('is-on', x === b)); cutAxis = b.dataset.axis; applyCut(); }));
cutInput.addEventListener('input', applyCut);
document.getElementById('flip').addEventListener('change', e => { cutFlip = e.target.checked; applyCut(); });
function applyCut() {
  const on = cutAxis !== 'none';
  if (on) {
    const box = regionBox(focusRegion);
    const n = new THREE.Vector3(cutAxis === 'x' ? 1 : 0, cutAxis === 'y' ? 1 : 0, cutAxis === 'z' ? 1 : 0); if (cutFlip) n.negate();
    const lo = box.min[cutAxis], hi = box.max[cutAxis], t = cutInput.value / 100;
    const pos = cutFlip ? hi - t * (hi - lo) : lo + t * (hi - lo);
    cutPlane.set(n, -pos * (cutFlip ? -1 : 1));
  }
  parts.forEach(p => { for (const m of Object.values(p.meshes)) m.material.clippingPlanes = on ? [cutPlane] : []; });
}

// ---------- explode ----------
const explodeInput = document.getElementById('explode');
explodeInput.addEventListener('input', applyExplode);
function applyExplode() {
  const k = explodeInput.value / 100; const c = regionBox(focusRegion).getCenter(new THREE.Vector3());
  parts.forEach(p => {
    if (focusRegion !== 'all' && p.info.region !== focusRegion) { p.wrap.position.copy(p.dir).multiplyScalar(k); return; }
    const d = new THREE.Vector3(...p.info.center).sub(c); d.y *= 0.5; const L = d.length(); d.normalize().multiplyScalar(4 + L * 0.3);
    p.wrap.position.copy(d).multiplyScalar(k);
  });
}

// ---------- camera moves and tour ----------
let tween = null;
function moveCamera(pos, target, dur = 900) { tween = { fromP: camera.position.clone(), toP: pos.clone(), fromT: controls.target.clone(), toT: target.clone(), t0: performance.now(), dur }; }
function viewFrom(dx, dz) { const box = regionBox(focusRegion); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box); moveCamera(new THREE.Vector3(c.x + dx * d, c.y + d * 0.05, c.z + dz * d), c); }
document.getElementById('front').addEventListener('click', () => viewFrom(0, 1));
document.getElementById('side').addEventListener('click', () => viewFrom(1, 0));
document.getElementById('back').addEventListener('click', () => viewFrom(0, -1));
document.getElementById('reset').addEventListener('click', () => {
  stopTour(); explodeInput.value = 0; applyExplode(); document.querySelector('.seg__btn[data-axis="none"]').click(); document.getElementById('flip').checked = false; cutFlip = false;
  manifest.systems.forEach(s => { systemState[s] = { visible: true, opacity: 1 }; document.getElementById('sys-' + s).checked = true; document.getElementById('op-' + s).value = 100; });
  Object.assign(layerState, { skin: false, muscle: !prefersLow(), organ: true, bone: true }); LAYERS.forEach(l => document.getElementById('layer-' + l).checked = layerState[l]);
  peel = 0; document.getElementById('peel').value = 0; document.getElementById('peelLabel').textContent = peelText();
  isolated = false; select(null); document.getElementById('focusOnly').checked = false; focusOnly = false; setRegion('all'); flyToRegion('all'); loadForView();
});
function flyTo(mesh) {
  const b = new THREE.Box3().setFromObject(mesh); const c = b.getCenter(new THREE.Vector3()); const size = b.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(Math.max(10, size * 1.6))), c, 1100);
}
let tour = null; const tourBtn = document.getElementById('tour');
tourBtn.addEventListener('click', () => tour ? stopTour() : startTour());
controls.addEventListener('start', () => { tween = null; if (tour) stopTour(); });
function startTour() {
  const box = regionBox(focusRegion); const c = box.getCenter(new THREE.Vector3()); const d = frameDistance(box);
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(c.x, c.y + d * 0.05, c.z + d), new THREE.Vector3(c.x + d * 0.75, c.y + d * 0.3, c.z + d * 0.6),
    new THREE.Vector3(c.x + d, c.y + d * 0.1, c.z - d * 0.2), new THREE.Vector3(c.x + d * 0.2, c.y + d * 0.45, c.z - d * 0.85),
    new THREE.Vector3(c.x - d * 0.85, c.y + d * 0.15, c.z - d * 0.3), new THREE.Vector3(c.x - d * 0.6, c.y - d * 0.2, c.z + d * 0.6),
    new THREE.Vector3(c.x, c.y, c.z + d * 0.6), new THREE.Vector3(c.x, c.y, c.z + d * 0.25),
  ], false, 'centripetal', 0.5);
  tour = { path, t0: performance.now(), dur: 26000, c };
  tourBtn.textContent = 'Stop'; tourBtn.classList.add('is-on'); document.querySelector('.seg__btn[data-axis="none"]').click();
}
function stopTour() { tour = null; tourBtn.textContent = 'Fly-through'; tourBtn.classList.remove('is-on'); }
function tickTour(now) {
  const u = Math.min(1, (now - tour.t0) / tour.dur); const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  camera.position.copy(tour.path.getPointAt(e)); controls.target.copy(tour.c);
  if (u > 0.72) { const k = Math.min(1, (u - 0.72) / 0.22); if (cutAxis !== 'z') { document.querySelector('.seg__btn[data-axis="z"]').click(); document.getElementById('flip').checked = true; cutFlip = true; } cutInput.value = Math.round(k * 45); applyCut(); }
  if (u >= 1) stopTour();
}

// ---------- loop ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight, pr = renderer.getPixelRatio();
  if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(h * pr)) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
}
function frame(now) {
  resize();
  if (tween) { const u = Math.min(1, (now - tween.t0) / tween.dur), e = 1 - Math.pow(1 - u, 3); camera.position.lerpVectors(tween.fromP, tween.toP, e); controls.target.lerpVectors(tween.fromT, tween.toT, e); if (u >= 1) tween = null; }
  if (tour) tickTour(now);
  controls.update(); renderer.render(scene, camera); updateLabel();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
init().then(() => flyToRegion(focusRegion, true)).catch(err => { console.error(err); status('Could not load the atlas: ' + err.message); });
