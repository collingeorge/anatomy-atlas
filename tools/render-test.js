// Headless render test for the viewer. Serves the CDN modules from a local copy of the
// three@0.170.0 npm package so the test runs offline, loads the page, exercises region,
// system, cut, explode and selection controls, screenshots each state and fails on any
// console error or page error.
//
//   python3 -m http.server 8765 --directory viewer &
//   THREE_DIR=vendor/three node tools/render-test.js
const { chromium } = require('playwright');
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

(async () => {
  const b = await chromium.launch(); const errs = [];
  const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 300)); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await routeCdn(p);
  await p.goto(BASE); await settled(p); await p.waitForTimeout(2500);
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

  const dk = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1, colorScheme: 'dark' });
  const d = await dk.newPage(); d.on('pageerror', e => errs.push('dark pageerror: ' + e.message)); await routeCdn(d);
  await d.goto(BASE + '#thorax'); await settled(d); await d.waitForTimeout(2500);
  await d.mouse.click(700, 420); await d.waitForTimeout(500);
  console.log('dark thorax click:', (await d.textContent('#infoName')).trim());
  await d.screenshot({ path: `${OUT}/12-dark.png` });

  const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const q = await m.newPage(); q.on('pageerror', e => errs.push('phone pageerror: ' + e.message)); await routeCdn(q);
  await q.goto(BASE); await settled(q); await q.waitForTimeout(2500);
  console.log('phone:', (await q.textContent('#status')).trim(), '| scrollWidth', await q.evaluate(() => document.documentElement.scrollWidth));
  await q.screenshot({ path: `${OUT}/07-phone.png` });
  await b.close();
  console.log('errors:', errs.length ? JSON.stringify(errs, null, 1) : 'none');
  process.exit(errs.length ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
