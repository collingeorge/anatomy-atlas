// The structure list and search: names, synonyms, folded spellings, keyboard navigation.
import { S, REGION_LABEL, colorFor, hex, $ } from './state.js';
import { choose } from './select.js';

// British and American spellings, ligatures and punctuation collapse to one form
export const norm = (s) => s.toLowerCase().replace(/œ|oe/g, 'e').replace(/æ|ae/g, 'e').replace(/disc\b/g, 'disk').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
export function initSearch() {
  const ul = $('partList'), search = $('search');
  const items = [...S.parts.values()].sort((a, b) => a.info.name.localeCompare(b.info.name));
  items.forEach(p => { p.key = norm(p.info.name); p.akaKeys = (p.info.aka || []).map(norm); });
  $('count').textContent = items.length;
  let shown = [], active = -1;
  const render = (q = '') => {
    const toks = norm(q).split(' ').filter(Boolean);
    shown = items.map(p => {
      if (!toks.length) return { p };
      if (toks.every(t => p.key.includes(t))) return { p };
      const via = p.akaKeys.findIndex(k => toks.every(t => k.includes(t)));
      return via >= 0 ? { p, via: p.info.aka[via] } : null;
    }).filter(Boolean).slice(0, 300);
    active = toks.length && shown.length ? 0 : -1;
    ul.replaceChildren(...shown.map(({ p, via }, i) => {
      const li = document.createElement('li'); li.dataset.id = p.info.id; li.id = 'opt-' + p.info.id; li.setAttribute('role', 'option'); li.setAttribute('aria-selected', String(i === active));
      const dot = document.createElement('span'); dot.className = 'dot'; dot.style.background = hex(colorFor(p.info.id, p.info.name, p.info.system));
      const tag = document.createElement('small'); tag.textContent = via ? `also: ${via}` : (REGION_LABEL[p.info.region] || p.info.region);
      li.append(dot, document.createTextNode(p.info.name + ' '), tag);
      if (S.selected && S.selected.userData.id === p.info.id) li.classList.add('is-sel');
      if (i === active) li.classList.add('is-active');
      li.addEventListener('click', () => choose(p));
      return li;
    }));
    $('count').textContent = toks.length ? `${shown.length} of ${items.length}` : items.length;
    search.setAttribute('aria-activedescendant', active >= 0 ? ul.children[active].id : '');
  };
  render();
  const setActive = (i) => { active = (i + shown.length) % shown.length; [...ul.children].forEach((li, k) => { li.classList.toggle('is-active', k === active); li.setAttribute('aria-selected', String(k === active)); }); ul.children[active]?.scrollIntoView({ block: 'nearest' }); search.setAttribute('aria-activedescendant', ul.children[active]?.id || ''); };
  search.addEventListener('input', () => { $('listBox').open = true; render(search.value); });
  search.addEventListener('keydown', e => {
    if (!shown.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(active + 1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(active - 1); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); choose(shown[active].p); }
    else if (e.key === 'Escape') { search.value = ''; render(); search.blur(); }
  });
  const typing = () => { const a = document.activeElement; return a && (a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || (a.tagName === 'INPUT' && /^(text|search|number|email|url)$/.test(a.type))); };
  addEventListener('keydown', e => { if (e.key === '/' && !typing()) { e.preventDefault(); $('listBox').open = true; search.focus(); search.select(); } });
}
