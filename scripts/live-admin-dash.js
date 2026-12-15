// live-admin-dash.js — كليك لايف على /admin (بدون إعادة زرع: ده بيمسح الداتا)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-admin';
const DL = process.env.DL || '/tmp/dl-live-admin';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const client = await p.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  // حساب الأدمن على اللايف بيدخل من زرار «إدارة» (demo) مش بكلمة السر
  const login = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'admin' }) });
    return { s: r.s, role: (r.d.user || {}).role, name: (r.d.user || {}).name };
  });
  await p.goto(BASE + '/admin', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const view = await p.evaluate(function () {
    const m = document.querySelector('#main');
    return {
      kpis: Array.prototype.slice.call(m.querySelectorAll('.kpis .stat')).map(function (s) {
        return (s.querySelector('.label') || {}).innerText + ': ' + (s.querySelector('.value') || {}).innerText;
      }),
      cards: Array.prototype.slice.call(m.querySelectorAll('.card')).map(function (c) { return c.innerText.replace(/\s+/g, ' ').slice(0, 80); }),
      englishCodes: /(full|part|contract|internship)\b/.test(m.innerText),
      seededLine: (m.querySelector('p.muted') || {}).innerText || ''
    };
  });
  await p.evaluate(function () { document.getElementById('exportUsersBtn').click(); });
  await sleep(2000);
  const exp = { toast: await p.evaluate(function () { return window.__toast(); }), files: fs.readdirSync(DL) };
  const csv = exp.files.filter(function (f) { return /\.csv$/i.test(f); })[0];
  if (csv) { const t = fs.readFileSync(DL + '/' + csv, 'utf8'); exp.lines = t.split('\n').length; exp.head = t.split('\n')[0].slice(0, 60); }
  await p.screenshot({ path: SHOTS + '/1-admin.png' });
  console.log(JSON.stringify({ login: login, view: view, export: exp }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
