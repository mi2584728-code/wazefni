// live-emp-applicants.js — كليك لايف على /employer/applicants بدون أي تعديل داتا (التأكيد بيتفتح وبيتلغى)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-app';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const login = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    return { s: r.s, name: (r.d.user || {}).name };
  });
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const render = await p.evaluate(function () {
    return { rows: document.querySelectorAll('#appTable tbody tr').length, count: (document.getElementById('appCount') || {}).innerText };
  });
  // تحديد صفّين
  await p.evaluate(function () {
    const cbs = Array.prototype.slice.call(document.querySelectorAll('[data-sel]'));
    cbs[0].click(); cbs[1].click();
  });
  await sleep(300);
  const bulkBar = await p.evaluate(function () {
    return { hidden: document.getElementById('bulkBar').classList.contains('hidden'), count: (document.getElementById('selCount') || {}).innerText };
  });
  // فلترة على مرحلة تخفي واحد منهم
  const stageFilter = await p.evaluate(function () {
    const rows = Array.prototype.slice.call(document.querySelectorAll('#appTable tbody tr'));
    const firstStage = rows[0] ? rows[0].querySelector('td:nth-child(6)').innerText.trim() : '';
    const other = rows.filter(function (r) { return r.querySelector('td:nth-child(6)').innerText.trim() !== firstStage; })[0];
    const label = other ? other.querySelector('td:nth-child(6)').innerText.trim() : '';
    const opt = Array.prototype.slice.call(document.querySelectorAll('#statusFilter option')).filter(function (o) { return o.textContent.trim() === label; })[0];
    const sel = document.getElementById('statusFilter');
    sel.value = opt ? opt.value : '';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    return { label: label, value: opt ? opt.value : '' };
  });
  await sleep(600);
  const hiddenSel = await p.evaluate(function () {
    return { note: (document.getElementById('selHidden') || {}).innerText, hidden: document.getElementById('selHidden').classList.contains('hidden'), rows: document.querySelectorAll('#appTable tbody tr').length };
  });
  await p.screenshot({ path: SHOTS + '/1-hidden-sel.png' });
  // فلتر فاضي
  await p.evaluate(function () {
    const q = document.getElementById('applicantSearch');
    q.value = 'zzzzzz';
    q.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(500);
  const emptyFiltered = await p.evaluate(function () {
    return { text: document.getElementById('appTable').innerText.replace(/\s+/g, ' ').slice(0, 80), clear: !!document.getElementById('appClearFilters') };
  });
  await p.evaluate(function () { document.getElementById('appClearFilters').click(); });
  await sleep(500);
  // مودال التأكيد (وبعدها إلغاء — مفيش تعديل)
  await p.evaluate(function () {
    document.getElementById('bulkStage').value = 'interview';
    document.getElementById('bulkApply').click();
  });
  await sleep(600);
  const confirmModal = await p.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    const cancel = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (x) { return x.innerText.trim() === 'إلغاء'; })[0];
    if (cancel) cancel.click();
    return { text: txt.slice(0, 130), cancelled: !!cancel };
  });
  await sleep(500);
  const afterCancel = await p.evaluate(function () { return { toast: window.__toast(), rows: document.querySelectorAll('#appTable tbody tr').length }; });
  await p.screenshot({ path: SHOTS + '/2-confirm.png' });
  console.log(JSON.stringify({ login: login, render: render, bulkBar: bulkBar, stageFilter: stageFilter, hiddenSel: hiddenSel, emptyFiltered: emptyFiltered, confirmModal: confirmModal, afterCancel: afterCancel }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
