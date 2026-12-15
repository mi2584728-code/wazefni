// live-embed.js — كليك لايف على /embed/:id (بدون إرسال طلب حقيقي: بنختبر الفاليديشن والتنقّل)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-embed';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 950 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
  });
  await p.goto(BASE + '/jobs', { waitUntil: 'networkidle2', timeout: 60000 });
  const job = await p.evaluate(async function () {
    const r = await window.__j('/api/jobs?limit=3');
    const j = (r.d.jobs || [])[0];
    return { id: j && j.id, title: j && j.title };
  });
  await p.goto(BASE + '/embed/' + job.id, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(800);
  const render = await p.evaluate(function () {
    const t = document.querySelector('.topbar');
    return {
      embedMode: document.body.classList.contains('embed-mode'),
      topbarHidden: t ? getComputedStyle(t).display === 'none' : null,
      title: (document.querySelector('#main h2') || {}).innerText
    };
  });
  // إيميل غلط (فاليديشن السيرفر) — مفيش داتا بتتعمل
  await p.evaluate(function () {
    const f = document.getElementById('embedForm');
    f.noValidate = true;
    f.querySelector('[name=name]').value = 'تجربة';
    f.querySelector('[name=email]').value = 'not-an-email';
    f.querySelector('button[type=submit]').click();
  });
  await sleep(1500);
  const badEmail = await p.evaluate(function () {
    const btn = document.querySelector('#embedForm button[type=submit]');
    return { msg: (document.getElementById('embedMsg') || {}).innerText || '', btnDisabled: btn.disabled, btnText: btn.innerText };
  });
  await p.screenshot({ path: SHOTS + '/1-embed.png' });
  // التنقّل لصفحة تانية: الهيدر لازم يرجع
  await p.evaluate(function () { document.querySelector('a[href="/jobs"]').click(); });
  await sleep(1500);
  const afterNav = await p.evaluate(function () {
    const t = document.querySelector('.topbar');
    return { url: location.pathname, embedMode: document.body.classList.contains('embed-mode'), topbarDisplay: t ? getComputedStyle(t).display : null };
  });
  await p.screenshot({ path: SHOTS + '/2-after-nav.png' });
  console.log(JSON.stringify({ job: job, render: render, badEmail: badEmail, afterNav: afterNav }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
