// emp-compare-deep.js — /employer/compare: سبب «الأفضل»، شيل متقدم + تراجع،
// نسخ اللينك بمودال، الطباعة، تحذير اختلاف الوظايف، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3656';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-cmp';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? { text: e.innerText.replace(/\s+/g, ' ').trim(), cls: e.className, action: !!e.querySelector('.toast-action') } : null; };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: function () { return Promise.reject(new Error('denied')); } }, configurable: true });
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  const ids = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const r = await window.__j('/api/employer/applicants');
    const list = (r.d.applicants || r.d.applications || []);
    const byJob = {};
    list.forEach(function (a) { (byJob[a.jobId] = byJob[a.jobId] || []).push(a.id); });
    const firstJob = Object.keys(byJob)[0];
    // الديمو مفيش فيه متقدمين على نفس الإعلان، فالمقارنة بتاخد أول ٣ متقدمين (كل واحد على إعلان)
    const same = (byJob[firstJob] || []).length > 1 ? (byJob[firstJob] || []).slice(0, 3) : list.slice(0, 3).map(function (a) { return a.id; });
    const otherJob = Object.keys(byJob).filter(function (k) { return k !== firstJob && byJob[k].length; })[0];
    return { all: list.length, same: same, other: otherJob ? byJob[otherJob][0] : null, jobs: Object.keys(byJob).length };
  });
  out.ids = ids;
  const sameIds = ids.same.slice(0, 3);
  await p.goto(BASE + '/employer/compare?ids=' + sameIds.join(','), { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      cols: document.querySelectorAll('table thead th').length - 1,
      bestBadge: document.querySelectorAll('.badge-ok').length,
      bestWhy: (t.match(/الأول في:[^.]*/) || [''])[0],
      forJob: (t.match(/على وظيفة: [^0-9]{0,40}/g) || []).slice(0, 2),
      multiJob: t.indexOf('بتقارن متقدمين على وظايف مختلفة') !== -1,
      rows: document.querySelectorAll('table tbody tr').length,
      hasNoPrint: document.querySelectorAll('.no-print').length
    };
  });
  await p.screenshot({ path: SHOTS + '/1-compare.png', fullPage: true });

  // شيل متقدم + تراجع
  out.drop = await p.evaluate(async function () {
    const btn = document.querySelector('[data-drop]');
    btn.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    const afterDrop = { cols: document.querySelectorAll('table thead th').length - 1, toast: window.__toast(), url: location.search };
    const act = document.querySelector('#toasts .toast-action');
    if (act) act.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    return { afterDrop: afterDrop, afterUndo: { cols: document.querySelectorAll('table thead th').length - 1, url: location.search, toast: window.__toast() } };
  });
  await p.screenshot({ path: SHOTS + '/2-compare-undo.png', fullPage: false });

  // نسخ اللينك والحافظة مرفوضة
  await p.evaluate(function () { document.getElementById('copyCompare').click(); });
  await sleep(900);
  out.copy = await p.evaluate(function () {
    const box = document.getElementById('cmpLinkBox');
    return { modal: !!box, value: box ? box.value : '', selected: box ? (box.selectionEnd - box.selectionStart > 10) : false };
  });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
  await sleep(300);

  // الطباعة
  await p.emulateMediaType('print');
  await sleep(300);
  out.print = await p.evaluate(function () {
    const row = document.querySelector('.no-print');
    const wrap = document.querySelector('.table-wrap');
    return {
      headerHidden: row ? getComputedStyle(row).display === 'none' : true,
      dropHidden: document.querySelector('[data-drop]') ? getComputedStyle(document.querySelector('[data-drop]')).display === 'none' : true,
      wrapOverflow: wrap ? getComputedStyle(wrap).overflowX : 'none'
    };
  });
  await p.screenshot({ path: SHOTS + '/3-compare-print.png', fullPage: true });
  await p.emulateMediaType('screen');

  // متقدمين من وظيفتين مختلفتين
  if (ids.other) {
    const mixed = [sameIds[0], ids.other];
    await p.goto(BASE + '/employer/compare?ids=' + mixed.join(','), { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(1200);
    out.mixed = await p.evaluate(function () { return { warn: document.body.innerText.indexOf('وظايف مختلفة') !== -1, cols: document.querySelectorAll('table thead th').length - 1 }; });
    await p.screenshot({ path: SHOTS + '/4-compare-mixed.png', fullPage: false });
  }

  // فشل التحميل
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (mode === 'fail' && req.url().indexOf('/api/employer/compare') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/employer/compare?ids=' + sameIds.join(','), { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { cols: document.querySelectorAll('table thead th').length - 1, retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
