// live-emp-jobs.js — /employer/jobs على اللايف: العدّاد، التابات، الشيبس،
// والحالة الفاضية للفلتر. مفيش نشر ولا قفل ولا نسخ ولا حذف على اللايف.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-jobs';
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
  await p.evaluate(async function () { await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) }); });
  await p.goto(BASE + '/employer/jobs', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1400);
  const out = {};
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    return {
      counts: (document.querySelector('h1') && document.querySelector('h1').parentElement.querySelector('p').innerText) || '',
      tabs: Array.prototype.slice.call(document.querySelectorAll('#jobTabs button')).map(function (x) { return x.innerText.trim(); }),
      cards: document.querySelectorAll('#jobsTable .card').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#jobsTable .chip')).map(function (x) { return x.innerText.trim(); }),
      zeroChip: (t.match(/0 متقدم|0 مشاهدة/g) || []).length,
      objectObject: (t.match(/\[object Object\]/g) || []).length
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });
  await p.click('[data-f="draft"]');
  await sleep(500);
  out.draftTab = await p.evaluate(function () { return { cards: document.querySelectorAll('#jobsTable .card').length, active: (document.querySelector('#jobTabs button.active') || {}).innerText }; });
  await p.click('[data-f="closed"]');
  await sleep(500);
  out.closedTab = await p.evaluate(function () { return { cards: document.querySelectorAll('#jobsTable .card').length, empty: (document.querySelector('#jobsTable .empty') || {}).innerText || '' }; });
  await p.screenshot({ path: SHOTS + '/2-empty-tab.png', fullPage: false });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
