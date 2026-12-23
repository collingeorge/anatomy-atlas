import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// ---------- palette (per system, with vessel overrides) ----------
const SYSTEM_COLOR = {
  skeletal: 0xe6dcc3, cardiovascular: 0xb0413e, respiratory: 0xd99a94,
  digestive: 0xa5634d, muscular: 0x9c4f48, lymphatic: 0x7a3f5e,
};
const PART_COLOR = {
  FMA7274: 0xa33a3a,                       // wall of heart
  FMA4720: 0x3f5f9e, FMA10951: 0x3f5f9e,   // SVC, IVC
  FMA66643: 0x4a6cae, FMA4706: 0x4a6cae, FMA4707: 0x4a6cae, // pulmonary vein, coronary sinus, great cardiac vein
  FMA7394: 0xd8c6ad, FMA7409: 0xd8c6ad,    // trachea, bronchus
  FMA7197: 0x7d3a2b,                       // liver
  FMA7148: 0xd9a48c, FMA7131: 0xc7907e,    // stomach, esophagus
  FMA7196: 0x6d2d48,                       // spleen
  FMA71194: 0xd8b9c2, FMA71195: 0xd8b9c2,  // thymus
};
const SYSTEMS = ['skeletal', 'cardiovascular', 'respiratory', 'digestive', 'muscular', 'lymphatic'];

// ---------- renderer / scene ----------
const canvas = document.getElementById('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.localClippingEnabled = true;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, 1, 1, 1000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08;
controls.minDistance = 8; controls.maxDistance = 260;

scene.add(new THREE.HemisphereLight(0xffffff, 0xb9c2c8, 1.1));
const key = new THREE.DirectionalLight(0xffffff, 1.6); key.position.set(40, 60, 90); scene.add(key);
const fill = new THREE.DirectionalLight(0xdbe6f0, 0.6); fill.position.set(-60, 20, -40); scene.add(fill);

const root = new THREE.Group(); scene.add(root);
const cutPlane = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
const parts = new Map();   // id -> { mesh, system, base: Vector3, dir: Vector3, info }
const systemGroups = {};   // system -> { visible, opacity }
let manifest = { parts: [] };
let bbox = new THREE.Box3();
let center = new THREE.Vector3();
let selected = null;
let isolated = false;

const status = (t) => { document.getElementById('status').textContent = t; };

// ---------- loading ----------
async function load() {
  manifest = await (await fetch('models/manifest.json')).json();
  const byId = Object.fromEntries(manifest.parts.map(p => [p.id, p]));
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(SYSTEMS.map(sys => new Promise((res, rej) => {
    loader.load(`models/${sys}.glb`, (g) => {
      const found = [];
      g.scene.traverse(o => { if (o.isMesh) found.push({ o, id: o.name || o.parent?.name }); });
      found.forEach(({ o, id }) => {
        const info = byId[id] || { id, name: id, system: sys, extentCm: [0, 0, 0] };
        o.geometry.computeVertexNormals();
        o.material = new THREE.MeshStandardMaterial({
          color: PART_COLOR[id] ?? SYSTEM_COLOR[sys], roughness: 0.62, metalness: 0.0,
          side: THREE.DoubleSide, transparent: true, opacity: 1, clippingPlanes: [],
        });
        o.userData = { id, system: sys, info };
        o.matrixAutoUpdate = true;
        const wrap = new THREE.Group(); wrap.add(o); root.add(wrap);
        parts.set(id, { mesh: o, wrap, system: sys, info, base: new THREE.Vector3(), dir: new THREE.Vector3(), bbox: new THREE.Box3().setFromObject(o) });
      });
      done++; status(`Loaded ${done} of ${SYSTEMS.length} systems`); res();
    }, undefined, rej);
  })));
  bbox = new THREE.Box3();
  parts.forEach(p => bbox.union(p.bbox));
  bbox.getCenter(center);
  parts.forEach(p => {
    const c = p.bbox.getCenter(new THREE.Vector3());
    p.dir.copy(c).sub(center); p.dir.y *= 0.35; // peel outward more than up/down
    const d = p.dir.length(); p.dir.normalize().multiplyScalar(6 + d * 0.25);
  });
  SYSTEMS.forEach(s => systemGroups[s] = { visible: true, opacity: 1 });
  buildSystemsUI(); buildPartList();
  status(`${parts.size} structures · ${manifest.parts.reduce((a, p) => a + p.faces, 0).toLocaleString()} triangles`);
  viewFront(true);
}

// ---------- UI: systems ----------
function buildSystemsUI() {
  const ul = document.getElementById('systems');
  SYSTEMS.forEach(sys => {
    const n = [...parts.values()].filter(p => p.system === sys).length;
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = '#' + SYSTEM_COLOR[sys].toString(16).padStart(6, '0');
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.id = 'sys-' + sys;
    cb.addEventListener('change', () => { systemGroups[sys].visible = cb.checked; applyVisibility(); });
    lab.append(cb, document.createTextNode(`${sys} (${n})`));
    const op = document.createElement('input'); op.type = 'range'; op.min = 0; op.max = 100; op.value = 100; op.id = 'op-' + sys; op.title = 'Opacity';
    op.addEventListener('input', () => { systemGroups[sys].opacity = op.value / 100; applyVisibility(); });
    li.append(sw, lab, op); ul.append(li);
  });
}
function applyVisibility() {
  parts.forEach(p => {
    const g = systemGroups[p.system];
    const vis = isolated ? (selected && p.mesh === selected) : g.visible;
    p.mesh.visible = vis;
    p.mesh.material.opacity = g.opacity;
    p.mesh.material.depthWrite = g.opacity > 0.55;
  });
}

// ---------- UI: part list ----------
function buildPartList() {
  const ul = document.getElementById('partList');
  const items = [...parts.values()].sort((a, b) => a.info.name.localeCompare(b.info.name));
  document.getElementById('count').textContent = items.length;
  const render = (q = '') => {
    ul.replaceChildren(...items.filter(p => p.info.name.toLowerCase().includes(q)).map(p => {
      const li = document.createElement('li'); li.dataset.id = p.info.id;
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = '#' + (PART_COLOR[p.info.id] ?? SYSTEM_COLOR[p.system]).toString(16).padStart(6, '0');
      li.append(dot, document.createTextNode(p.info.name));
      if (selected === p.mesh) li.classList.add('is-sel');
      li.addEventListener('click', () => select(p.mesh));
      return li;
    }));
  };
  render();
  document.getElementById('search').addEventListener('input', e => render(e.target.value.toLowerCase()));
}

// ---------- selection, hover, labels ----------
const ray = new THREE.Raycaster();
const ndc = new THREE.Vector2();
const labelsEl = document.getElementById('labels');
const hoverEl = document.getElementById('hover');
let labelEl = null;
let downAt = null;

function pick(ev) {
  const r = canvas.getBoundingClientRect();
  ndc.set(((ev.clientX - r.left) / r.width) * 2 - 1, -((ev.clientY - r.top) / r.height) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const vis = [...parts.values()].filter(p => p.mesh.visible && p.mesh.material.opacity > 0.05).map(p => p.mesh);
  const hits = ray.intersectObjects(vis, false);
  // honour the cut plane: skip points on the removed side
  for (const h of hits) {
    if (!h.object.material.clippingPlanes.length || cutPlane.distanceToPoint(h.point) >= 0) return h.object;
  }
  return null;
}
canvas.addEventListener('pointerdown', e => { downAt = [e.clientX, e.clientY]; });
canvas.addEventListener('pointerup', e => {
  if (!downAt || Math.hypot(e.clientX - downAt[0], e.clientY - downAt[1]) > 4) return;
  const m = pick(e); if (m) select(m); else if (!isolated) select(null);
});
canvas.addEventListener('pointermove', e => {
  if (matchMedia('(hover: none)').matches) return;
  const m = pick(e);
  if (m) { hoverEl.hidden = false; hoverEl.textContent = m.userData.info.name; hoverEl.style.left = (e.clientX - canvas.getBoundingClientRect().left) + 'px'; hoverEl.style.top = (e.clientY - canvas.getBoundingClientRect().top) + 'px'; canvas.style.cursor = 'pointer'; }
  else { hoverEl.hidden = true; canvas.style.cursor = ''; }
});
canvas.addEventListener('pointerleave', () => { hoverEl.hidden = true; });

function select(mesh) {
  if (selected) selected.material.emissive.setHex(0x000000);
  selected = mesh;
  if (isolated && !mesh) { isolated = false; applyVisibility(); }
  const info = document.getElementById('info');
  const facts = document.getElementById('infoFacts'), btns = document.getElementById('infoBtns');
  document.querySelectorAll('#partList li').forEach(li => li.classList.toggle('is-sel', !!mesh && li.dataset.id === mesh.userData.id));
  if (!mesh) {
    document.getElementById('infoName').textContent = 'Nothing selected';
    document.getElementById('infoSys').textContent = 'Click any part of the model. Hover to preview its name.';
    facts.hidden = true; btns.hidden = true; labelEl?.remove(); labelEl = null; return;
  }
  mesh.material.emissive.setHex(0x6a4f1a);
  const p = mesh.userData.info;
  document.getElementById('infoName').textContent = p.name;
  document.getElementById('infoSys').textContent = `${p.system} system`;
  const [x, y, z] = p.extentCm;  // source axes: x left–right, y front–back, z head–foot
  document.getElementById('fx').textContent = `${x} cm`;
  document.getElementById('fz').textContent = `${y} cm`;
  document.getElementById('fy').textContent = `${z} cm`;
  document.getElementById('fid').textContent = p.id.replace('nsn', '');
  document.getElementById('ffaces').textContent = `${p.faces.toLocaleString()} triangles (from ${p.srcFaces.toLocaleString()})`;
  facts.hidden = false; btns.hidden = false;
  if (!labelEl) { labelEl = document.createElement('div'); labelEl.className = 'label'; labelsEl.append(labelEl); }
  labelEl.textContent = p.name;
  if (isolated) applyVisibility();
}
function updateLabel() {
  if (!labelEl || !selected) return;
  const p = parts.get(selected.userData.id);
  const top = new THREE.Vector3(); p.mesh.getWorldPosition(top);
  const b = new THREE.Box3().setFromObject(p.mesh); b.getCenter(top); top.y = b.max.y;
  top.project(camera);
  const r = canvas.getBoundingClientRect();
  labelEl.style.left = ((top.x + 1) / 2 * r.width) + 'px';
  labelEl.style.top = ((1 - top.y) / 2 * r.height) + 'px';
  labelEl.style.display = (top.z < 1 && selected.visible) ? '' : 'none';
}
document.getElementById('clear').addEventListener('click', () => { isolated = false; select(null); applyVisibility(); });
document.getElementById('isolate').addEventListener('click', () => { isolated = !isolated; applyVisibility(); });
document.getElementById('focus').addEventListener('click', () => { if (selected) flyTo(selected); });

// ---------- cutaway ----------
let cutAxis = 'none', cutFlip = false;
const cutInput = document.getElementById('cut');
document.querySelectorAll('.seg__btn').forEach(b => b.addEventListener('click', () => {
  document.querySelectorAll('.seg__btn').forEach(x => x.classList.toggle('is-on', x === b));
  cutAxis = b.dataset.axis; applyCut();
}));
cutInput.addEventListener('input', applyCut);
document.getElementById('flip').addEventListener('change', e => { cutFlip = e.target.checked; applyCut(); });
function applyCut() {
  const on = cutAxis !== 'none';
  if (on) {
    const n = new THREE.Vector3(cutAxis === 'x' ? 1 : 0, cutAxis === 'y' ? 1 : 0, cutAxis === 'z' ? 1 : 0);
    if (cutFlip) n.negate();
    const lo = bbox.min[cutAxis], hi = bbox.max[cutAxis];
    const t = cutInput.value / 100;
    const pos = cutFlip ? hi - t * (hi - lo) : lo + t * (hi - lo);
    cutPlane.set(n, -pos * (cutFlip ? -1 : 1));
  }
  parts.forEach(p => { p.mesh.material.clippingPlanes = on ? [cutPlane] : []; p.mesh.material.needsUpdate = false; });
}

// ---------- explode ----------
const explodeInput = document.getElementById('explode');
explodeInput.addEventListener('input', applyExplode);
function applyExplode() {
  const k = explodeInput.value / 100;
  parts.forEach(p => p.wrap.position.copy(p.dir).multiplyScalar(k));
}

// ---------- camera moves and tour ----------
let tween = null;   // { fromP, toP, fromT, toT, t0, dur }
function moveCamera(pos, target, dur = 900) {
  tween = { fromP: camera.position.clone(), toP: pos.clone(), fromT: controls.target.clone(), toT: target.clone(), t0: performance.now(), dur };
}
function viewFront(instant) {
  const d = 95;
  if (instant) { camera.position.set(0, center.y + 4, center.z + d); controls.target.copy(center); controls.update(); return; }
  moveCamera(new THREE.Vector3(0, center.y + 4, center.z + d), center);
}
document.getElementById('front').addEventListener('click', () => viewFront());
document.getElementById('side').addEventListener('click', () => moveCamera(new THREE.Vector3(center.x + 95, center.y + 4, center.z), center));
document.getElementById('back').addEventListener('click', () => moveCamera(new THREE.Vector3(0, center.y + 4, center.z - 95), center));
document.getElementById('reset').addEventListener('click', () => {
  stopTour(); explodeInput.value = 0; applyExplode();
  document.querySelector('.seg__btn[data-axis="none"]').click();
  SYSTEMS.forEach(s => { systemGroups[s] = { visible: true, opacity: 1 }; document.getElementById('sys-' + s).checked = true; document.getElementById('op-' + s).value = 100; });
  isolated = false; select(null); applyVisibility(); viewFront();
});
function flyTo(mesh) {
  const b = new THREE.Box3().setFromObject(mesh); const c = b.getCenter(new THREE.Vector3());
  const size = b.getSize(new THREE.Vector3()).length();
  const dir = camera.position.clone().sub(controls.target).normalize();
  moveCamera(c.clone().add(dir.multiplyScalar(Math.max(12, size * 1.6))), c, 1100);
}

let tour = null;
const tourBtn = document.getElementById('tour');
tourBtn.addEventListener('click', () => tour ? stopTour() : startTour());
controls.addEventListener('start', () => { tween = null; if (tour) stopTour(); });
function startTour() {
  const h = parts.get('FMA7274'); const heart = h ? h.bbox.getCenter(new THREE.Vector3()) : center.clone();
  const c = center;
  const path = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, c.y + 4, c.z + 95),
    new THREE.Vector3(70, c.y + 30, c.z + 60),
    new THREE.Vector3(90, c.y + 10, c.z - 20),
    new THREE.Vector3(20, c.y + 45, c.z - 80),
    new THREE.Vector3(-80, c.y + 15, c.z - 30),
    new THREE.Vector3(-60, c.y - 20, c.z + 55),
    new THREE.Vector3(0, c.y + 2, c.z + 60),
    heart.clone().add(new THREE.Vector3(0, 0, 24)),   // dive toward the heart through a coronal cut
  ], false, 'centripetal', 0.5);
  tour = { path, t0: performance.now(), dur: 26000, heart };
  tourBtn.textContent = 'Stop'; tourBtn.classList.add('is-on');
  document.querySelector('.seg__btn[data-axis="none"]').click();
}
function stopTour() { tour = null; tourBtn.textContent = 'Fly-through'; tourBtn.classList.remove('is-on'); }
function tickTour(now) {
  const u = Math.min(1, (now - tour.t0) / tour.dur);
  const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
  camera.position.copy(tour.path.getPointAt(e));
  controls.target.lerpVectors(center, tour.heart, Math.max(0, (u - 0.7) / 0.3));
  if (u > 0.72) {  // open a coronal cut as we approach
    const k = Math.min(1, (u - 0.72) / 0.22);
    if (cutAxis !== 'z') { document.querySelector('.seg__btn[data-axis="z"]').click(); document.getElementById('flip').checked = true; cutFlip = true; }
    cutInput.value = Math.round(k * 45); applyCut();
  }
  if (u >= 1) stopTour();
}

// ---------- loop ----------
function resize() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
    renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix();
  }
}
function frame(now) {
  resize();
  if (tween) {
    const u = Math.min(1, (now - tween.t0) / tween.dur), e = 1 - Math.pow(1 - u, 3);
    camera.position.lerpVectors(tween.fromP, tween.toP, e);
    controls.target.lerpVectors(tween.fromT, tween.toT, e);
    if (u >= 1) tween = null;
  }
  if (tour) tickTour(now);
  controls.update();
  renderer.render(scene, camera);
  updateLabel();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
load().catch(err => { console.error(err); status('Could not load the meshes: ' + err.message); });
