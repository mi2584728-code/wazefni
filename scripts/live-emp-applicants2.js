// live-emp-applicants2.js — تصدير CSV + اللوحة + صيغة العدّاد على اللايف (بدون تعديل داتا)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-app2';
const DL = '/tmp/dl-live-app2';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  const c = await p.target().createCDPSession();
  await c.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  await p.evaluate(async function () { await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) }); });
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const out = {};
  out.render = await p.evaluate(function () { return { count: document.getElementById('appCount').innerText, rows: document.querySelectorAll('#appTable tbody tr').length }; });
  await p.evaluate(function () { document.getElementById('exportApplicants').click(); });
  await sleep(2200);
  out.export = { toast: await p.evaluate(function () { return window.__toast(); }), files: fs.readdirSync(DL), url: p.url() };
  const csv = out.export.files.filter(function (f) { return /\.csv$/i.test(f); })[0];
  if (csv) { const t = fs.readFileSync(DL + '/' + csv, 'utf8'); out.export.lines = t.split('\n').length; out.export.head = t.split('\n')[0].slice(0, 60); }
  // اللوحة + فلترة
  await p.evaluate(function () { document.getElementById('viewToggle').click(); });
  await sleep(600);
  out.board = await p.evaluate(function () { return { cards: document.querySelectorAll('#appBoard [data-card]').length, count: document.getElementById('appCount').innerText }; });
  await p.evaluate(function () {
    const sel = document.getElementById('statusFilter');
    const opt = Array.prototype.slice.call(sel.options).filter(function (o) { return o.value === 'interview'; })[0];
    sel.value = opt ? opt.value : '';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await sleep(600);
  out.boardFiltered = await p.evaluate(function () { return { cards: document.querySelectorAll('#appBoard [data-card]').length, count: document.getElementById('appCount').innerText }; });
  await p.screenshot({ path: SHOTS + '/1-board-filtered.png' });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
