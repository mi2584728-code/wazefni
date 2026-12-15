// live-applicant-modal.js — مودال المتقدم على اللايف: تقييم (بيرجع زي ما كان) + تأكيد الرفض (بيتلغى)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-modal';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  await p.evaluate(async function () { await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) }); });
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const out = {};
  const before = await p.evaluate(async function () {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps[0];
    return { id: a.id, name: a.applicant.name, rating: a.rating, starred: a.starred, status: a.status, notes: a.notes };
  });
  out.before = before;
  await p.evaluate(function (id) { document.querySelector('[data-open="' + id + '"]').click(); }, before.id);
  await sleep(800);
  out.modal = await p.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    return {
      open: !!box, undefinedLeak: /undefined/.test(txt),
      yearsChip: (txt.match(/سنوات خبرة|سنة خبرة|مفيش خبرة مكتوبة/) || [''])[0],
      emptyChips: Array.prototype.slice.call(document.querySelectorAll('[class*=modal] .chip')).filter(function (c) { return !c.innerText.trim(); }).length,
      stages: Array.prototype.slice.call(document.querySelectorAll('[data-stage]')).map(function (x) { return x.innerText; })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-modal.png' });
  // تقييم 5 ثم رجوع للقيمة الأصلية
  await p.evaluate(function () { document.querySelector('[data-star="5"]').click(); });
  await sleep(1400);
  out.rated = await p.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), rating: a && a.rating };
  }, before.id);
  out.restore = await p.evaluate(async function (args) {
    const r = await window.__j('/api/applications/' + args.id, { method: 'PATCH', body: JSON.stringify({ rating: args.rating }) });
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === args.id; })[0];
    return { s: r.s, now: a && a.rating, same: (a && a.rating) === args.rating };
  }, { id: before.id, rating: before.rating });
  // مودال الرفض: يتفتح ويتلغى
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2' });
  await sleep(800);
  await p.evaluate(function (id) { document.querySelector('[data-open="' + id + '"]').click(); }, before.id);
  await sleep(700);
  await p.evaluate(function () {
    const b2 = Array.prototype.slice.call(document.querySelectorAll('[data-stage]')).filter(function (x) { return x.getAttribute('data-stage') === 'rejected'; })[0];
    if (b2) b2.click();
  });
  await sleep(700);
  out.reject = await p.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    const cancel = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (x) { return x.innerText.trim() === 'إلغاء'; })[0];
    if (cancel) cancel.click();
    return { text: (txt.match(/رفض المتقدم[^إ]*/) || [''])[0].slice(0, 100), cancelled: !!cancel };
  });
  await sleep(600);
  out.afterCancel = await p.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { status: a && a.status, notes: a && a.notes, rating: a && a.rating };
  }, before.id);
  await p.screenshot({ path: SHOTS + '/2-reject.png' });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
