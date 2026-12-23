// Left-panel controls: layers and peel, systems, reset, and keyboard handling for the canvas.
import { S, LAYERS, LAYER_LABEL, LAYER_OF, SYSTEM_COLOR, hex, prefersLow, $ } from './state.js';
import { canvas, orbitBy } from './scene.js';
import { applyVisibility } from './visibility.js';
import { loadForView } from './loader.js';
import { setRegion, flyToRegion } from './regions.js';
import { select, describeCentre } from './select.js';
import { setCut } from './cut.js';
import { applyExplode } from './explode.js';

const peelText = () => { const k = Math.floor(S.peel + 1e-6); return k >= 3 ? 'Bones only' : S.peel <= 0 ? 'Nothing peeled' : `Peeling ${LAYER_LABEL[LAYERS[Math.min(k, 2)]].toLowerCase()}`; };
export function setPeel(v) { S.peel = v; $('peel').value = Math.round(v / 3 * 100); $('peelLabel').textContent = peelText(); $('peel').setAttribute('aria-valuetext', peelText()); applyVisibility(); }

export function initPanels() {
  const ul = $('layers');
  LAYERS.forEach(layer => {
    const n = S.manifest.parts.filter(p => LAYER_OF(p.system) === layer).length;
    const li = document.createElement('li'); const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = S.layerState[layer]; cb.id = 'layer-' + layer;
    cb.addEventListener('change', () => { S.layerState[layer] = cb.checked; applyVisibility(); if (cb.checked) loadForView(); });
    lab.append(cb, document.createTextNode(`${LAYER_LABEL[layer]} (${n})`)); li.append(lab); ul.append(li);
  });
  $('peel').addEventListener('input', () => setPeel($('peel').value / 100 * 3));
  setPeel(0);

  const sl = $('systems');
  S.manifest.systems.forEach(sys => {
    const n = S.manifest.parts.filter(p => p.system === sys).length;
    const li = document.createElement('li');
    const sw = document.createElement('span'); sw.className = 'swatch'; sw.style.background = hex(SYSTEM_COLOR[sys]); sw.setAttribute('aria-hidden', 'true');
    const lab = document.createElement('label');
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = true; cb.id = 'sys-' + sys;
    cb.addEventListener('change', () => { S.systemState[sys].visible = cb.checked; applyVisibility(); if (cb.checked) loadForView(); });
    lab.append(cb, document.createTextNode(`${sys} (${n})`));
    const op = document.createElement('input'); op.type = 'range'; op.min = 0; op.max = 100; op.value = 100; op.id = 'op-' + sys; op.setAttribute('aria-label', `${sys} opacity`);
    op.addEventListener('input', () => { S.systemState[sys].opacity = op.value / 100; applyVisibility(); });
    li.append(sw, lab, op); sl.append(li);
  });

  $('reset').addEventListener('click', () => {
    $('explode').value = 0; applyExplode(); setCut('none', false);
    S.manifest.systems.forEach(s => { S.systemState[s] = { visible: true, opacity: 1 }; $('sys-' + s).checked = true; $('op-' + s).value = 100; });
    Object.assign(S.layerState, { skin: false, muscle: !prefersLow(), organ: true, bone: true }); LAYERS.forEach(l => $('layer-' + l).checked = S.layerState[l]);
    setPeel(0); S.isolated = false; $('isolate').setAttribute('aria-pressed', 'false'); select(null); $('focusOnly').checked = false; S.focusOnly = false;
    setRegion('all'); flyToRegion('all'); loadForView();
  });

  // keyboard on the model: arrows orbit, + and - zoom, Enter selects what is under the centre, Backspace clears
  canvas.addEventListener('keydown', e => {
    const k = e.key; const step = e.shiftKey ? 0.3 : 0.1;
    if (k === 'ArrowLeft') orbitBy(step, 0); else if (k === 'ArrowRight') orbitBy(-step, 0);
    else if (k === 'ArrowUp') orbitBy(0, -step); else if (k === 'ArrowDown') orbitBy(0, step);
    else if (k === '+' || k === '=') orbitBy(0, 0, 0.85); else if (k === '-' || k === '_') orbitBy(0, 0, 1.18);
    else if (k === 'Enter' || k === ' ') { const m = describeCentre(); if (m) select(m); }
    else if (k === 'Backspace' || k === 'Delete') select(null);
    else return;
    e.preventDefault();
  });
}
