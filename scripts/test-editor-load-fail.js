// صفحة تعديل الإعلان: لو تحميل الإعلان فشل لازم تظهر رسالة وزرار «جرّب تاني» بدل صفحة فاضية.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-editor-fail';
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
    if (block && r.method() === 'GET' && /\/api\/jobs\/job-\d+$/.test(r.url())) return r.abort();
    r.continue();
  });

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }) });
  });
  const jobId = await p.evaluate(async () => {
    const d = await fetch('/api/employer/jobs').then(r => r.json());
    return (d.jobs || [])[0] ? d.jobs[0].id : null;
  });
  await p.goto(base + '/employer/jobs/' + jobId + '/edit', { waitUntil: 'networkidle2' });
  await sleep(1200);
  const failState = await p.evaluate(() => ({
    h2: (document.querySelector('#main h2') || {}).textContent || '',
    retry: !!document.getElementById('edRetry'),
    len: document.getElementById('main').innerHTML.length
  }));
  await p.screenshot({ path: path.join(shots, '1-editor-load-failed.png') });
  out.push({ step: 'load-failure-shown', ok: failState.retry && failState.len > 50, detail: JSON.stringify(failState).slice(0, 140) });

  block = false;
  await p.click('#edRetry');
  await sleep(1500);
  const okState = await p.evaluate(() => ({
    hasForm: !!document.getElementById('jobForm'),
    h1: (document.querySelector('#main h1') || {}).textContent || ''
  }));
  await p.screenshot({ path: path.join(shots, '2-editor-loaded.png') });
  out.push({ step: 'retry-loads-editor', ok: okState.hasForm, detail: JSON.stringify(okState).slice(0, 120) });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
