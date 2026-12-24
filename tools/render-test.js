// Headless render test for the viewer. Serves the CDN modules from a local copy of the
// three@0.170.0 npm package so the test runs offline, loads the page, exercises region,
// system, cut, explode and selection controls, screenshots each state and fails on any
// console error or page error.
//
//   python3 -m http.server 8765 --directory viewer &
//   THREE_DIR=vendor/three node tools/render-test.js
const { chromium } = require('playwright');
let AxeBuilder = null; try { AxeBuilder = require('@axe-core/playwright').default; } catch { console.log('axe-core not installed: accessibility scan skipped (npm install @axe-core/playwright)'); }
async function axe(page, label, errs) {
  if (!AxeBuilder) return;
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'best-practice']).analyze();
  const bad = r.violations.filter(v => ['serious', 'critical'].includes(v.impact));
  console.log(`axe ${label}: ${r.violations.length} violations (${bad.length} serious or critical), ${r.passes.length} rules passed`);
  r.violations.forEach(v => console.log(`  - [${v.impact}] ${v.id}: ${v.help} (${v.nodes.length} nodes: ${v.nodes.slice(0, 3).map(n => n.target.join(' ')).join('; ')})`));
  if (bad.length) errs.push(`axe ${label}: ${bad.map(v => v.id).join(', ')}`);
}
const fs = require('fs'), path = require('path');
const V = process.env.THREE_DIR || 'vendor/three/';  // extracted npm package three@0.170.0
const BASE = process.env.VIEWER_URL || 'http://localhost:8765/index.html';
const OUT = process.env.SHOT_DIR || 'test-output';
fs.mkdirSync(OUT, { recursive: true });

function routeCdn(page) {
  return page.route('https://cdn.jsdelivr.net/**', r => {
    const u = new URL(r.request().url()); const f = path.join(V, u.pathname.replace(/^\/npm\/three@0\.170\.0\//, ''));
    if (fs.existsSync(f)) r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(f) });
    else r.fulfill({ status: 404, body: 'not found: ' + f });
  });
}
const settled = (p) => p.waitForFunction(() => /structures/.test(document.getElementById('status').textContent), null, { timeout: 120000 });
// wait until the structure count has stopped changing (files arrive in stages), at most 90 s
async function stable(p) {
  let last = '', same = 0;
  for (let i = 0; i < 90 && same < 3; i++) { await p.waitForTimeout(1000); const t = await p.textContent('#status'); same = t === last ? same + 1 : 0; last = t; }
}

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await routeCdn(p);
  await p.goto(BASE); await settled(p); await stable(p);
  const status = async () => (await p.textContent('#status')).trim();
  console.log('whole body:', await status());
  await p.screenshot({ path: `${OUT}/01-body.png` });

  await p.click('.chip[data-region="thorax"]'); await p.waitForTimeout(2500);
  console.log('thorax:', await status());
  await p.screenshot({ path: `${OUT}/02-thorax.png` });

  await p.check('#focusOnly'); await p.click('.seg__btn[data-axis="z"]'); await p.check('#flip'); await p.fill('#cut', '45'); await p.dispatchEvent('#cut', 'input'); await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/03-thorax-cut.png` });

  await p.click('.seg__btn[data-axis="none"]'); await p.click('.chip[data-region="abdomen"]'); await p.waitForTimeout(2500);
  await p.fill('#explode', '60'); await p.dispatchEvent('#explode', 'input'); await p.click('#side'); await p.waitForTimeout(1200);
  await p.screenshot({ path: `${OUT}/04-abdomen-explode.png` });

  await p.click('#reset'); await p.waitForTimeout(2000);
  await p.click('.chip[data-region="head"]'); await p.waitForTimeout(2500);
  await p.mouse.click(700, 440); await p.waitForTimeout(600);
  console.log('head click selected:', (await p.textContent('#infoName')).trim(), '|', (await p.textContent('#infoFacts')).replace(/\s+/g, ' ').trim());
  await p.screenshot({ path: `${OUT}/05-head-select.png` });

  await p.click('#reset'); await p.waitForTimeout(1500);
  for (const s of ['skeletal']) await p.uncheck('#sys-' + s);
  await p.waitForTimeout(800); await p.screenshot({ path: `${OUT}/06-viscera.png` });
  console.log('viscera only:', await status());

  await p.selectOption('#detail', 'lo'); await p.waitForTimeout(2000); console.log('low detail:', await status());

  // 0.3: layers, peel, synonym search
  await p.click('#reset'); await p.waitForTimeout(1500); await p.selectOption('#detail', 'lo'); await p.waitForTimeout(1500);
  await p.check('#layer-skin'); await p.waitForTimeout(3000); console.log('with skin:', await status());
  await p.screenshot({ path: `${OUT}/08-skin.png` });
  await p.fill('#peel', '45'); await p.dispatchEvent('#peel', 'input'); await p.waitForTimeout(600);
  console.log('peel 45:', (await p.textContent('#peelLabel')).trim(), '|', await status());
  await p.screenshot({ path: `${OUT}/09-peel-skin.png` });
  await p.fill('#peel', '67'); await p.dispatchEvent('#peel', 'input'); await p.waitForTimeout(600);
  await p.screenshot({ path: `${OUT}/10-muscles.png` });
  await p.fill('#peel', '100'); await p.dispatchEvent('#peel', 'input'); await p.waitForTimeout(600);
  console.log('peel 100:', (await p.textContent('#peelLabel')).trim(), '|', await status());
  await p.fill('#peel', '0'); await p.dispatchEvent('#peel', 'input'); await p.uncheck('#layer-skin');
  await p.keyboard.press('/'); await p.keyboard.type('kneecap'); await p.waitForTimeout(300);
  console.log('search kneecap:', (await p.textContent('#count')).trim(), '|', (await p.textContent('#partList li')).replace(/\s+/g, ' ').trim());
  await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  console.log('enter selected:', (await p.textContent('#infoName')).trim(), '| aka:', (await p.textContent('#faka')).trim());
  await p.fill('#search', 'oesophagus'); await p.waitForTimeout(300); console.log('search oesophagus:', (await p.textContent('#count')).trim());
  await p.fill('#search', 'biceps'); await p.waitForTimeout(300); console.log('search biceps:', (await p.textContent('#count')).trim());
  await p.screenshot({ path: `${OUT}/11-search.png` });

  // 0.4: cut caps, region tour, compare, keyboard on the model, accessibility scan
  await p.click('#reset'); await p.waitForTimeout(1500);
  await p.click('.chip[data-region="thorax"]'); await p.waitForTimeout(3000);
  await p.check('#focusOnly'); await p.click('.seg__btn[data-axis="z"]'); await p.check('#flip'); await p.fill('#cut', '45'); await p.dispatchEvent('#cut', 'input'); await p.waitForTimeout(800);
  await p.screenshot({ path: `${OUT}/13-caps.png` });
  await p.uncheck('#caps'); await p.waitForTimeout(300); await p.screenshot({ path: `${OUT}/13b-nocaps.png` }); await p.check('#caps');
  await p.click('.seg__btn[data-axis="none"]'); await p.uncheck('#focusOnly');
  console.log('tour button:', (await p.textContent('#tour')).trim());
  await p.click('#tour'); await p.waitForTimeout(7500);
  console.log('tour caption:', (await p.textContent('#caption')).replace(/\s+/g, ' ').trim(), '| selected:', (await p.textContent('#infoName')).trim());
  await p.screenshot({ path: `${OUT}/14-tour.png` });
  await p.keyboard.press('Escape'); await p.waitForTimeout(400);
  console.log('after escape:', (await p.textContent('#tour')).trim(), '| caption hidden:', await p.getAttribute('#caption', 'hidden') !== null);
  await p.click('#reset'); await p.waitForTimeout(1500); await p.click('.chip[data-region="abdomen"]'); await p.waitForTimeout(2500);
  await p.keyboard.press('/'); await p.keyboard.type('left kidney'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(1300);
  await p.click('#compare'); console.log('compare hint:', (await p.textContent('#compareHint')).trim().slice(0, 60));
  await p.fill('#search', 'right kidney'); await p.waitForTimeout(200); await p.focus('#search'); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  console.log('compare box hidden:', await p.getAttribute('#compareBox', 'hidden') !== null, '|', (await p.textContent('#cmpA')).trim(), 'vs', (await p.textContent('#cmpB')).trim(), '|', (await p.textContent('#cmpSizeA')).trim(), '/', (await p.textContent('#cmpSizeB')).trim(), '|', await status());
  await p.screenshot({ path: `${OUT}/15-compare.png` });
  await p.click('#compareClear'); await p.waitForTimeout(300); console.log('after end comparison:', await status());
  await p.click('#reset'); await p.waitForTimeout(1500);
  await p.focus('#view'); for (let i = 0; i < 4; i++) await p.keyboard.press('ArrowLeft'); await p.keyboard.press('+'); await p.keyboard.press('Enter'); await p.waitForTimeout(400);
  console.log('keyboard pick at centre:', (await p.textContent('#infoName')).trim());
  await p.keyboard.press('Backspace'); await p.waitForTimeout(200);
  await p.keyboard.press('Tab'); console.log('tab from canvas lands on:', await p.evaluate(() => document.activeElement.id || document.activeElement.className));
  // 0.5: notes, share link, URL round trip, sources page
  await p.keyboard.press('/'); await p.keyboard.type('kneecap'); await p.waitForTimeout(200); await p.keyboard.press('Enter'); await p.waitForTimeout(1500);
  const noteTxt = (await p.textContent('#notes')).replace(/\s+/g, ' ');
  console.log('notes for patella:', /flat, triangular bone/.test(noteTxt) ? 'MeSH definition present' : 'MISSING DEFINITION', '|', /largest sesamoid/.test(noteTxt) ? 'atlas note present' : 'MISSING NOTE', '|', (await p.$$('#notes .key--f')).length, 'F', (await p.$$('#notes .key--u')).length, 'U');
  if (!/flat, triangular bone/.test(noteTxt) || !/largest sesamoid/.test(noteTxt)) errs.push('notes missing for patella');
  await p.screenshot({ path: `${OUT}/16-notes.png` });
  await p.click('.chip[data-region="thorax"]'); await p.waitForTimeout(2500);
  await p.check('#focusOnly'); await p.click('.seg__btn[data-axis="z"]'); await p.fill('#cut', '40'); await p.dispatchEvent('#cut', 'input'); await p.fill('#explode', '20'); await p.dispatchEvent('#explode', 'input');
  await p.fill('#search', 'arch of aorta'); await p.waitForTimeout(200); await p.focus('#search'); await p.keyboard.press('Enter'); await p.waitForTimeout(2500);
  const hash = await p.evaluate(() => location.hash); console.log('url state:', hash.slice(0, 120));
  await p.goto(BASE + hash); await settled(p); await stable(p); await p.waitForTimeout(800);
  console.log('after reload:', (await p.textContent('#infoName')).trim(), '| region', await p.evaluate(() => document.querySelector('.chip.is-on').textContent), '| cut', await p.evaluate(() => document.querySelector('.seg__btn.is-on').dataset.axis + ' ' + document.getElementById('cut').value), '| explode', await p.inputValue('#explode'), '| focusOnly', await p.isChecked('#focusOnly'), '| hash same:', (await p.evaluate(() => location.hash)) === hash);
  if ((await p.textContent('#infoName')).trim() !== 'arch of aorta') errs.push('url state did not restore selection');
  await p.screenshot({ path: `${OUT}/17-url-restored.png` });
  await p.click('#share'); await p.waitForTimeout(300); console.log('share:', (await p.textContent('#shareHint')).slice(0, 40));
  await p.click('#reset'); await p.waitForTimeout(1200);
  await axe(p, 'light', errs);
  const sp = await ctx.newPage(); await sp.goto(BASE.replace('index.html', 'sources.html')); await sp.waitForTimeout(500);
  console.log('sources page:', await sp.title(), '| rows', (await sp.$$('.srcs tbody tr')).length, '| F badges', (await sp.$$('.key--f')).length);
  await sp.screenshot({ path: `${OUT}/18-sources.png`, fullPage: false });
  await axe(sp, 'sources', errs); await sp.close();

  const dk = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const d = await dk.newPage(); d.on('pageerror', e => errs.push('dark pageerror: ' + e.message)); await routeCdn(d);
  await d.goto(BASE + '#thorax'); await settled(d); await d.waitForTimeout(2500);
  await d.mouse.click(700, 420); await d.waitForTimeout(500);
  console.log('dark thorax click:', (await d.textContent('#infoName')).trim());
  await d.screenshot({ path: `${OUT}/12-dark.png` });
  await axe(d, 'dark', errs);

  const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const q = await m.newPage(); q.on('pageerror', e => errs.push('phone pageerror: ' + e.message)); await routeCdn(q);
  await q.goto(BASE); await settled(q); await stable(q);
  console.log('phone:', (await q.textContent('#status')).trim(), '| scrollWidth', await q.evaluate(() => document.documentElement.scrollWidth));
  await q.screenshot({ path: `${OUT}/07-phone.png` });
  await axe(q, 'phone', errs);
  await b.close();
  console.log('errors:', errs.length ? JSON.stringify(errs, null, 1) : 'none');
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
