// صفحات الإدارة الثلاث (الإعلانات/السجل/الإبلاغات): لو تحميل البيانات فشل لازم تظهر رسالة وزرار محاولة،
// مش صفحة فاضية.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-admin-load';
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
  let blockPath = '';
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (blockPath && r.method() === 'GET' && r.url().indexOf(blockPath) !== -1) return r.abort();
    r.continue();
  });

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'admin' }) });
  });

  const routes = [['/admin/jobs', '/api/admin/jobs'], ['/admin/audit', '/api/admin/audit'], ['/admin/reports', '/api/admin/reports']];
  for (const [route, apiPath] of routes) {
    blockPath = apiPath;
    await p.goto(base + route, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const fail = await p.evaluate(() => ({
      retry: !!document.getElementById('admLoadRetry'),
      text: (document.getElementById('main').innerText || '').slice(0, 60)
    }));
    await p.screenshot({ path: path.join(shots, '1' + route.replace(/\//g, '-') + '-failed.png') });
    out.push({ step: route + ' failure shown', ok: fail.retry, detail: fail.text.replace(/\n/g, ' ').slice(0, 60) });

    blockPath = '';
    if (fail.retry) {
      await p.click('#admLoadRetry');
      await sleep(1800);
      const ok = await p.evaluate(() => !!document.querySelector('#main table, #main .card'));
      out.push({ step: route + ' retry loads', ok: ok, detail: 'table/card=' + ok });
    }
  }

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
