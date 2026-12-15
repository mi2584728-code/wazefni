// me-referrals-deep.js — /me/referrals: كود ولينك، نسخ صادق (فشل الحافظة)،
// واتساب، سطر النقاط، جدول الإحالات، تنبيه التسجيل المقفول، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3660';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-ref';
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
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? { text: e.innerText.replace(/\s+/g, ' ').trim(), cls: e.className } : null; };
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: function () { return Promise.reject(new Error('denied')); } }, configurable: true });
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const r = await window.__j('/api/me/referrals');
    const d = r.d || {};
    return { code: d.code, link: d.link, invited: d.invited, joined: d.joined, points: d.points, per: d.pointsPerJoin, regOpen: d.registrationOpen, n: (d.referrals || []).length };
  });
  // إحالة واحدة محلية عشان نشوف الجدول والحالة (مش على اللايف)
  out.track = process.env.NO_TRACK ? { skipped: true } : await p.evaluate(async function () {
    const code = (await window.__j('/api/me/referrals')).d.code;
    const r = await window.__j('/api/referrals/track', { method: 'POST', body: JSON.stringify({ code: code, email: 'friend@example.com' }) });
    return { s: r.s, ok: (r.d || {}).ok };
  });
  await p.goto(BASE + '/me/referrals', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      linkValue: (document.getElementById('refLink') || {}).value,
      codeValue: (document.getElementById('refCode') || {}).value,
      closedNote: t.indexOf('التسجيل مقفول في النسخة التجريبية') !== -1,
      rule: (t.match(/كل صديق يسجل بكودك[^.]*\./) || [''])[0],
      pointsLine: (t.match(/رصيدك [^.]*\./) || [''])[0],
      tableRows: document.querySelectorAll('table tbody tr').length,
      tableHead: Array.from(document.querySelectorAll('table thead th')).map(function (x) { return x.textContent.trim(); }),
      waHref: (document.getElementById('shareWa') || {}).getAttribute && document.getElementById('shareWa').getAttribute('href').slice(0, 40)
    };
  });
  await p.screenshot({ path: SHOTS + '/1-referrals.png', fullPage: true });

  // نسخ الكود والحافظة مرفوضة → مودال (مش توست نجاح كذاب)
  await p.evaluate(function () { document.getElementById('copyCode').click(); });
  await sleep(800);
  out.copyCode = await p.evaluate(function () {
    const box = document.getElementById('refBox');
    return { modal: !!box, value: box ? box.value : '', toast: window.__toast() };
  });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
  await sleep(300);

  // نسخ اللينك كذلك
  await p.evaluate(function () { document.getElementById('copyLink').click(); });
  await sleep(800);
  out.copyLink = await p.evaluate(function () {
    const box = document.getElementById('refBox');
    return { modal: !!box, value: box ? box.value : '', toast: window.__toast() };
  });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });

  // فشل التحميل
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (mode === 'fail' && req.url().indexOf('/api/me/referrals') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/me/referrals', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1500);
  out.loadFail.retryWorked = await p.evaluate(function () { return { hasCode: !!document.getElementById('refCode'), retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
