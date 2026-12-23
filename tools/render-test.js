const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const V = process.env.THREE_DIR || 'vendor/three/';  // extracted npm package three@0.170.0, served in place of the CDN
(async () => {
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1400, height: 900 }, deviceScaleFactor: 1 });
  const p = await ctx.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text().slice(0, 200)); });
  p.on('pageerror', e => errs.push('pageerror: ' + e.message));
  await p.route('https://cdn.jsdelivr.net/**', r => {
    const u = new URL(r.request().url()); const rel = u.pathname.replace(/^\/npm\/three@0\.170\.0\//, '');
    const f = path.join(V, rel);
    if (fs.existsSync(f)) r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(f) }); else r.fulfill({ status: 404, body: 'nf ' + f });
  });
  await p.goto('http://localhost:8765/index.html');
  await p.waitForFunction(() => /structures/.test(document.getElementById('status').textContent), null, { timeout: 90000 });
  await p.waitForTimeout(1500);
  await p.screenshot({ path: 'shot-front.png' });
  // click the heart: project its approximate screen position via a click near centre
  await p.mouse.click(700, 440); await p.waitForTimeout(600);
  await p.screenshot({ path: 'shot-select.png' });
  console.log('selected:', await p.textContent('#infoName'), '|', await p.textContent('#infoFacts'));
  // coronal cut from the front
  await p.click('.seg__btn[data-axis="z"]'); await p.check('#flip'); await p.fill('#cut', '45'); await p.dispatchEvent('#cut', 'input'); await p.waitForTimeout(600);
  await p.screenshot({ path: 'shot-cut.png' });
  // explode
  await p.click('.seg__btn[data-axis="none"]'); await p.fill('#explode', '70'); await p.dispatchEvent('#explode', 'input'); await p.click('#side'); await p.waitForTimeout(1200);
  await p.screenshot({ path: 'shot-explode.png' });
  // isolate lungs: uncheck others
  await p.click('#reset'); await p.waitForTimeout(1000);
  for (const s of ['skeletal','digestive','muscular','lymphatic']) await p.uncheck('#sys-' + s);
  await p.fill('#op-cardiovascular', '35'); await p.dispatchEvent('#op-cardiovascular', 'input'); await p.waitForTimeout(600);
  await p.screenshot({ path: 'shot-lungs.png' });
  console.log('errors:', JSON.stringify(errs.slice(0, 8)));
  // phone
  const m = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true });
  const q = await m.newPage(); await q.route('https://cdn.jsdelivr.net/**', r => { const u = new URL(r.request().url()); const f = path.join(V, u.pathname.replace(/^\/npm\/three@0\.170\.0\//, '')); r.fulfill({ status: 200, contentType: 'application/javascript', body: fs.readFileSync(f) }); });
  await q.goto('http://localhost:8765/index.html'); await q.waitForFunction(() => /structures/.test(document.getElementById('status').textContent), null, { timeout: 90000 }); await q.waitForTimeout(800);
  await q.screenshot({ path: 'shot-phone.png', fullPage: false });
  console.log('phone scrollWidth', await q.evaluate(() => document.documentElement.scrollWidth));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
