const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3637';
const SHOTS = process.env.SHOTS || '/downloads/wz-seed-saved';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const sj = await window.__j('/api/me/saved-jobs');
    return { total: (sj.d || {}).total, jobs: ((sj.d || {}).jobs || []).map(function (j) { return j.title + ' @ ' + (j.company && j.company.name); }) };
  });
  await p.goto(BASE + '/me/saved', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  const ui = await p.evaluate(function () {
    return {
      cards: document.querySelectorAll('#savedJobs .card').length,
      summary: (document.getElementById('savedSummary') || {}).textContent || '',
      header: (document.querySelectorAll('h2')[0] || {}).innerText || '',
      csvBtn: !!document.getElementById('savedCsv')
    };
  });
  await p.screenshot({ path: SHOTS + '/1-saved.png', fullPage: false });
  // شيل وظيفة + تراجع
  await p.evaluate(function () { document.querySelector('[data-unsave]').click(); });
  await sleep(900);
  const afterRemove = await p.evaluate(function () {
    const t = document.querySelector('#toasts .toast');
    return { cards: document.querySelectorAll('#savedJobs .card').length, toast: window.__toast(), hasUndo: !!(t && t.querySelector('.toast-action')) };
  });
  await p.evaluate(function () { const a = document.querySelector('#toasts .toast-action'); if (a) a.click(); });
  await sleep(1200);
  const afterUndo = await p.evaluate(function () { return { cards: document.querySelectorAll('#savedJobs .card').length, toast: window.__toast() }; });
  console.log(JSON.stringify({ api: api, ui: ui, afterRemove: afterRemove, afterUndo: afterUndo }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
