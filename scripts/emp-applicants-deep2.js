// emp-applicants-deep2.js — /employer/applicants: الفلاتر في الرابط، الفحص الأعمى،
// الرجوع مرحلة، ونقل مجموعة (دبل كليك) وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3671';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-app2';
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
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
  });
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1400);
  out.ui = await p.evaluate(function () {
    return { rows: document.querySelectorAll('#appTable tbody tr').length, count: (document.getElementById('appCount') || {}).textContent, url: location.search };
  });
  await p.screenshot({ path: SHOTS + '/1-apps.png', fullPage: false });

  // فلتر الحالة + بحث → الرابط يتحدث
  out.filter = await p.evaluate(async function () {
    const sel = document.getElementById('statusFilter');
    const opt = Array.from(sel.options).filter(function (o) { return o.value; })[0];
    sel.value = opt.value;
    sel.dispatchEvent(new Event('change'));
    await new Promise(function (r) { setTimeout(r, 600); });
    const q = document.getElementById('applicantSearch');
    q.value = 'أ';
    q.dispatchEvent(new Event('input'));
    await new Promise(function (r) { setTimeout(r, 600); });
    return { status: opt.value, url: location.search, rows: document.querySelectorAll('#appTable tbody tr').length, count: (document.getElementById('appCount') || {}).textContent };
  });
  // refresh: الفلاتر تفضل
  await p.reload({ waitUntil: 'networkidle2' });
  await sleep(1400);
  out.reload = await p.evaluate(function () {
    return {
      url: location.search,
      status: (document.getElementById('statusFilter') || {}).value,
      q: (document.getElementById('applicantSearch') || {}).value,
      rows: document.querySelectorAll('#appTable tbody tr').length
    };
  });
  await p.screenshot({ path: SHOTS + '/2-apps-filtered.png', fullPage: false });

  // الفحص الأعمى: دبل كليك → طلب واحد
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  let blindPosts = 0;
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (req.method() === 'POST' && req.url().indexOf('/employer/blind-screening') !== -1) blindPosts++;
    if (mode === 'loadfail' && req.url().indexOf('/api/employer/jobs') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'blindfail' && req.method() === 'POST' && req.url().indexOf('/employer/blind-screening') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  var mode = 'ok';
  if (process.env.NO_WRITES) {
    out.blind = { skipped: true };
  } else {
    await p.evaluate(function () { const b2 = document.getElementById('blindToggle'); b2.click(); b2.click(); b2.click(); });
    await sleep(2200);
    out.blind = await p.evaluate(function () { return { toast: window.__toast(), label: (document.getElementById('blindToggle') || {}).textContent }; });
    out.blind.posts = blindPosts;
    // نرجّع الحالة
    await p.evaluate(function () { document.getElementById('blindToggle').click(); });
    await sleep(2000);
    out.blind.restored = await p.evaluate(function () { return (document.getElementById('blindToggle') || {}).textContent; });
  }

  // الفحص الأعمى بفشل: رسالة عربية والزرار يرجع شغال
  if (!process.env.NO_WRITES) {
    mode = 'blindfail';
    await p.evaluate(function () { document.getElementById('blindToggle').click(); });
    await sleep(1600);
    out.blindFail = await p.evaluate(function () { return { toast: window.__toast(), disabled: (document.getElementById('blindToggle') || {}).disabled }; });
    mode = 'ok';
  }

  // فشل التحميل
  mode = 'loadfail';
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { table: !!document.getElementById('appTable'), retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
