// Anatomy atlas viewer: entry point. Modules live in js/; see README for the layout.
import { S, setStatus } from './js/state.js';
import { startLoop } from './js/scene.js';
import { loadManifest, loadForView } from './js/loader.js';
import { initRegions, flyToRegion } from './js/regions.js';
import { initPanels } from './js/panels.js';
import { initSearch } from './js/search.js';
import { initSelect } from './js/select.js';
import { initCut } from './js/cut.js';
import { initExplode } from './js/explode.js';
import { initTours, tourLabel } from './js/tours.js';
import { loadNotes, initNotes } from './js/notes.js';
import { parse as parseUrl, applyEarly, applyLate, initUrl } from './js/url.js';
import { renderer } from './js/scene.js';
import { groups as capGroups, capStats } from './js/cut.js';

async function init() {
  const [, notes] = await Promise.all([loadManifest(), loadNotes()]);
  initRegions(); initPanels(); initSearch(); initSelect(); initCut(); initExplode(); initTours(); initNotes();
  document.getElementById('tour').textContent = tourLabel();
  document.getElementById('regions').addEventListener('click', () => { document.getElementById('tour').textContent = tourLabel(); });
  const url = parseUrl(location.hash); applyEarly(url);
  flyToRegion(S.focusRegion, true);
  await loadForView();
  await applyLate(url);
  initUrl();
  if (!notes) setStatus(document.getElementById('status').textContent + ' · notes unavailable');
}
window.atlas = { S, renderer, capGroups, capStats };  // debugging handle used by tools/render-test.js
startLoop();
init().catch(err => { console.error(err); setStatus('Could not load the atlas: ' + err.message); });
