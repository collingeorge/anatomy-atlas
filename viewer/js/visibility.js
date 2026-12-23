// Which mesh of each part is shown, at what opacity: systems, layers, peel, region focus, isolation.
import { S, LAYER_OF, layerFactor, activeLod, HIGHLIGHT, HIGHLIGHT_2, setStatus } from './state.js';

export function applyVisibility() {
  const kept = new Set([S.selected, S.compare].filter(Boolean));
  S.parts.forEach(p => {
    const want = activeLod(p.info.region);
    const show = p.meshes[want] || p.meshes[want === 'hi' ? 'lo' : 'hi'];
    const sys = S.systemState[p.info.system];
    const inRegion = S.focusRegion === 'all' || !S.focusOnly || p.info.region === S.focusRegion || p.info.region === 'body';
    const layer = LAYER_OF(p.info.system), fade = layerFactor(layer);
    const held = Object.values(p.meshes).find(m => kept.has(m));
    const vis = S.isolated ? !!held : (sys.visible && inRegion && S.layerState[layer] && fade > 0);
    const op = S.isolated ? 1 : sys.opacity * fade;
    for (const m of Object.values(p.meshes)) { m.visible = vis && m === show; m.material.opacity = op; m.material.depthWrite = op > 0.55; }
    // keep the highlight on whichever detail level is on screen
    if (held && show !== held) {
      const which = held === S.selected ? 'selected' : 'compare';
      held.material.emissive.setHex(0); S[which] = show; show.material.emissive.setHex(which === 'selected' ? HIGHLIGHT : HIGHLIGHT_2);
    }
  });
  updateStatus();
}
export function updateStatus() {
  let tris = 0, n = 0;
  S.parts.forEach(p => { for (const m of Object.values(p.meshes)) if (m.visible) { tris += m.geometry.index ? m.geometry.index.count / 3 : m.geometry.attributes.position.count / 3; n++; } });
  setStatus(`${n} of ${S.parts.size} structures · ${Math.round(tris).toLocaleString()} triangles · ${S.manifest.subjectHeightCm} cm subject`);
}
