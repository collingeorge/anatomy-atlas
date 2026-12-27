// Sourced notes: MeSH definitions (verified) and atlas teaching notes (keyed by review status) for the selected structure.
import { S, $ } from './state.js';

let DATA = null;
export async function loadNotes() {
  try { DATA = await (await fetch('models/notes.json')).json(); } catch (e) { console.warn('notes unavailable', e); DATA = null; }
  return DATA;
}
export function noteFor(partId) {
  if (!DATA) return null; const id = DATA.byPart[partId]; return id ? DATA.entries[id] : null;
}
export function definitionFor(partId) { const n = noteFor(partId); return n && n.mesh && (n.mesh.rel === 'same' || n.mesh.rel === 'entry') ? n.mesh.scope : null; }
const REL = { same: 'MeSH descriptor', entry: 'MeSH descriptor (this structure is one of its entry terms)', group: 'MeSH group descriptor', broader: 'Broader MeSH heading' };
const meshLink = (m) => `<a href="https://meshb.nlm.nih.gov/record/ui?ui=${m.ui}" rel="external">${m.heading}</a> <span class="mono">${m.ui}</span>`;
const checkedBy = (r) => r.basis === 'open'
  ? `Checked with AI assistance against open sources on ${r.date}: ${r.sources.map((s) => `<a href="${DATA.openSources[s].url}" rel="external">${DATA.openSources[s].short}</a>`).join('; ')}.`
  : `Checked against ${DATA.ref.short}, pp. ${r.pages}, on ${r.date}.`;
export function renderNotes(p) {
  const box = $('notes'); if (!box) return;
  if (!p) { box.hidden = true; box.innerHTML = ''; return; }
  const n = noteFor(p.id);
  if (!n) {
    box.hidden = false;
    box.innerHTML = `<p class="note__none">No note yet for this structure. Name, systems and measurements are from the source data. <a href="sources.html">Sources</a></p>`;
    return;
  }
  let h = '';
  if (n.mesh) {
    h += `<section class="note"><h3><span class="key key--f" title="Checked against the record itself">F</span> Definition</h3><p>${n.mesh.scope}</p><p class="note__src">${REL[n.mesh.rel]}: ${meshLink(n.mesh)}${n.mesh.rel !== 'same' ? ' (covers this structure within a wider heading)' : ''}</p></section>`;
    for (const x of n.meshExtra || []) h += `<section class="note"><p>${x.scope}</p><p class="note__src">MeSH descriptor: ${meshLink(x)}</p></section>`;
  }
  const title = n.parts.length > 1 ? ` · ${n.label}` : '';
  if (n.key === 'F') h += `<section class="note"><h3><span class="key key--f" title="Checked against the sources named below">F</span> Note${title}</h3><p>${n.note}</p><p class="note__src">${checkedBy(n.review)} <a href="sources.html">Sources and key</a></p></section>`;
  else if (n.key === 'W') h += `<section class="note"><p class="note__none">The teaching note for this structure was withdrawn after review; the definition above stands. <a href="sources.html">Sources and key</a></p></section>`;
  else h += `<section class="note"><h3><span class="key key--u" title="Unverified: not yet checked against a reference text">U</span> Note${title}</h3><p>${n.note}</p><p class="note__src">Atlas text, unverified. To be checked against ${DATA.ref.short}. <a href="sources.html">Sources and key</a></p></section>`;
  box.hidden = false; box.innerHTML = h;
}
export function initNotes() {
  document.addEventListener('atlas:select', (e) => renderNotes(e.detail));
}
