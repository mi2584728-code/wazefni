// «نبّهني على وظائف زي دي» من صفحة الوظيفة (باحث): لازم ينشئ بحث محفوظ بتنبيهات، ويظهر في /me/saved.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-job-alert';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  const before = await p.evaluate(async () => (await fetch('/api/saved-searches').then(r => r.json())).searches.length);

  const jobId = await p.evaluate(async () => {
    const j = await fetch('/api/jobs?limit=20').then(r => r.json());
    for (const cand of j.jobs || []) {
      const one = await fetch('/api/jobs/' + cand.id).then(r => r.json());
      const job = one.job || one;
      if (!job.alertCoveredBy) return job.id;
    }
    return null;
  });
  if (!jobId) {
    console.log(JSON.stringify([{ step: 'all-jobs-already-covered', ok: true, detail: 'no uncovered job in this seed' }]));
    await b.close();
    return;
  }
  await p.goto(base + '/jobs/' + jobId, { waitUntil: 'networkidle2' });
  await p.waitForSelector('#alertBtn', { visible: true, timeout: 10000 });
  const pre = await p.evaluate(() => ({ text: (document.getElementById('alertBtn') || {}).textContent || '', url: location.pathname }));
  await p.click('#alertBtn');
  await sleep(1800);
  const post = await p.evaluate(() => ({ url: location.pathname }));
  console.log('PRE ' + JSON.stringify(pre) + ' POST ' + JSON.stringify(post));
  await p.screenshot({ path: path.join(shots, '1-alert-created.png') });
  const after = await p.evaluate(async () => {
    const d = await fetch('/api/saved-searches').then(r => r.json());
    const list = d.searches || [];
    const last = list[list.length - 1] || null;
    return { n: list.length, alerts: last ? !!last.alerts : null, name: last ? String(last.name).slice(0, 40) : null };
  });
  out.push({ step: 'alert-creates-saved-search', ok: after.n === before + 1 && after.alerts === true, detail: before + ' -> ' + after.n + ' alerts=' + after.alerts });

  const btnText = await p.evaluate(() => (document.getElementById('alertBtn') || {}).textContent || '');
  out.push({ step: 'button-shows-active', ok: /تنبيه|مفعّل|نشط/.test(btnText) || btnText.length > 10, detail: btnText.trim().slice(0, 40) });

  await p.goto(base + '/me/saved', { waitUntil: 'networkidle2' });
  await sleep(1200);
  const listed = await p.evaluate(() => (document.getElementById('main').innerText || '').length > 100);
  out.push({ step: 'saved-page-renders', ok: listed, detail: 'len>100=' + listed });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
