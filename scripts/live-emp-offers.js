// live-emp-offers.js — /employer/offers على اللايف: العدّادات، الفلاتر (بما فيها
// «منتهي»)، والجدول. مفيش تمديد ولا إلغاء ولا إرسال عرض على اللايف.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-offers';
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
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 90000 });
  const out = {};
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const o = await window.__j('/api/offers');
    const list = (o.d || {}).offers || [];
    return { n: list.length, statuses: list.map(function (x) { return x.status + (x.expired ? '/expired' : ''); }) };
  });
  await p.goto(BASE + '/employer/offers', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1300);
  out.ui = await p.evaluate(function () {
    return {
      kpis: Array.prototype.slice.call(document.querySelectorAll('.stat')).map(function (s) { return s.querySelector('.label').innerText + '=' + s.querySelector('.value').innerText; }),
      rows: document.querySelectorAll('#offerRows tr').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#offerRows .chip')).map(function (x) { return x.innerText.trim(); }),
      filters: Array.prototype.slice.call(document.querySelectorAll('#offerFilter option')).map(function (o) { return o.value; })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });
  for (const f of ['sent', 'accepted', 'declined', 'cancelled', 'expired']) {
    await p.select('#offerFilter', f);
    await sleep(350);
    out['filter_' + f] = await p.evaluate(function () { return { rows: document.querySelectorAll('#offerRows tr').length, text: (document.querySelector('#offerRows') || {}).innerText.replace(/\s+/g, ' ').slice(0, 60) }; });
  }
  await p.select('#offerFilter', 'all');
  await sleep(300);
  await p.screenshot({ path: SHOTS + '/2-all.png', fullPage: false });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
