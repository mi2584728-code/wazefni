// حفظ البحث على نسخة تجريبية: لو الحفظ فشل لازم يقول للمستخدم، ولو نجح يتحفظ فعلًا مرة واحدة.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-save-search';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  let block = true;
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (block && r.method() === 'POST' && r.url().indexOf('/api/saved-searches') !== -1) return r.abort();
    r.continue();
  });

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  await p.goto(base + '/jobs', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#saveSearchBtn', { visible: true, timeout: 10000 });
  const before = await p.evaluate(async () => {
    const d = await fetch('/api/saved-searches').then(r => r.json());
    return (d.searches || d.items || []).length;
  });
  await p.click('#saveSearchBtn');
  await p.waitForSelector('#ssSave', { visible: true, timeout: 8000 });
  await p.click('#ssSave');
  await sleep(1200);
  const failed = await p.evaluate(() => ({
    err: (document.querySelector('#ssErr') || {}).textContent || '',
    hidden: (document.querySelector('#ssErr') || {}).hidden,
    stillOpen: !!document.querySelector('#ssSave'),
    btnDisabled: (document.querySelector('#ssSave') || {}).disabled
  }));
  await p.screenshot({ path: path.join(shots, '1-save-failed.png') });
  out.push({ step: 'failure-is-shown', ok: !!failed.err && failed.hidden === false && failed.stillOpen && failed.btnDisabled === false, detail: JSON.stringify(failed).slice(0, 160) });

  block = false;
  await p.click('#ssSave');
  await sleep(1800);
  const saved = await p.evaluate(async () => {
    const d = await fetch('/api/saved-searches').then(r => r.json());
    const list = d.searches || d.items || [];
    return list.length;
  });
  out.push({ step: 'retry-saves-once', ok: saved === before + 1, detail: before + ' -> ' + saved });
  await p.screenshot({ path: path.join(shots, '2-save-ok.png') });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
