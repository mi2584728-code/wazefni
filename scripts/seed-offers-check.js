// seed-offers-check.js — عروض العمل التجريبية: نورة عندها 3 عروض (مستني رد/مقبول/منتهي)،
// وأحمد عنده عرض مستني رد، والحالات متسقة مع مراحل الطلبات
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3635';
const SHOTS = process.env.SHOTS || '/downloads/wz-seed-offers';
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
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const emp = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const o = await window.__j('/api/offers');
    const apps = await window.__j('/api/employer/applicants');
    const map = {};
    (apps.d.applicants || []).forEach(function (a) { map[a.id] = a.status; });
    return (o.d.offers || []).map(function (x) { return { id: x.id, status: x.status, expired: x.expired, salary: x.salary, seeker: x.seekerName, job: x.job && x.job.title, appStatus: map[x.applicationId], signed: !!(x.signatures && x.signatures.seeker) }; });
  });
  await p.goto(BASE + '/employer/offers', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  const ui = await p.evaluate(function () {
    return {
      kpis: Array.prototype.slice.call(document.querySelectorAll('.stat')).map(function (s) { return s.querySelector('.label').innerText + '=' + s.querySelector('.value').innerText; }),
      rows: document.querySelectorAll('#offerRows tr').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#offerRows .chip')).map(function (x) { return x.innerText.trim(); }),
      names: Array.prototype.slice.call(document.querySelectorAll('#offerRows td:first-child')).map(function (x) { return x.innerText.trim(); })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-emp-offers.png', fullPage: false });
  // صفحة الباحث
  const seeker = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const o = await window.__j('/api/offers');
    return (o.d.offers || []).map(function (x) { return { id: x.id, status: x.status, expired: x.expired, salary: x.salary, job: x.job && x.job.title }; });
  });
  await p.goto(BASE + '/me/offers', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  const seekerUi = await p.evaluate(function () {
    return { cards: document.querySelectorAll('.card').length, text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 200) };
  });
  await p.screenshot({ path: SHOTS + '/2-seeker-offers.png', fullPage: false });
  console.log(JSON.stringify({ emp: emp, ui: ui, seeker: seeker, seekerUi: seekerUi }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
