// /me/saved على نسخة تجريبية: إزالة وظيفة محفوظة، التحقق بعد إعادة التحميل، ثم التراجع من التوست.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-saved-undo';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const go = async route => {
    await p.goto(base + route, { waitUntil: 'networkidle2', timeout: 15000 });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
  };
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  const saved = () => p.evaluate(async () => {
    const d = await fetch('/api/me/saved-jobs').then(r => r.json());
    const list = d.jobs || d.saved || d.items || [];
    return list.map(j => j.id || j.jobId || j.job && j.job.id).filter(Boolean);
  });

  await go('/me/saved');
  const before = await saved();
  out.push({ step: 'saved-list-loaded', ok: before.length > 0, detail: before.length + ' jobs' });
  if (!before.length) {
    fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
    console.log(JSON.stringify(out, null, 1));
    await browser.close();
    return;
  }
  const target = before[0];
  await p.click('[data-unsave="' + target + '"]');
  await sleep(1200);
  await go('/me/saved');
  const afterRemove = await saved();
  await p.screenshot({ path: path.join(shots, '1-after-remove.png') });
  out.push({ step: 'unsave-persists', ok: afterRemove.indexOf(target) === -1, detail: target + ' gone=' + (afterRemove.indexOf(target) === -1) });

  // التراجع من التوست: لازم يرجّع الوظيفة للمحفوظات
  await go('/me/saved');
  const second = (await saved())[0];
  await p.click('[data-unsave="' + second + '"]');
  await sleep(900);
  const undoClicked = await p.evaluate(() => {
    const box = document.getElementById('toasts');
    const btn = box && box.querySelector('button');
    if (btn) { btn.click(); return btn.textContent.trim(); }
    return null;
  });
  await sleep(1200);
  await go('/me/saved');
  const afterUndo = await saved();
  await p.screenshot({ path: path.join(shots, '2-after-undo.png') });
  out.push({ step: 'undo-restores', ok: undoClicked !== null && afterUndo.indexOf(second) !== -1, detail: 'btn=' + undoClicked + ' restored=' + (afterUndo.indexOf(second) !== -1) });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
