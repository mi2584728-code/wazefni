// emp-team-deep.js — /employer/team: زمن الوصول للتعيين (تفصيل كل تعيين)،
// إضافة عضو (فشل + نجاح)، شيل عضو، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3639';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-team';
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
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = {};
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const t = await window.__j('/api/employer/team');
    const h = await window.__j('/api/employer/time-to-hire');
    return { members: ((t.d || {}).members || []).length, avg: (h.d || {}).averageDays, hired: (h.d || {}).hiredCount, rows: ((h.d || {}).rows || []).length, byStage: ((h.d || {}).byStage || []).filter(function (s) { return s.avgDays !== null; }).map(function (s) { return s.stage + '=' + s.avgDays; }) };
  });
  await p.goto(BASE + '/employer/team', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    return {
      members: document.querySelectorAll('table tbody tr').length,
      hasAvg: t.indexOf('متوسط الأيام') !== -1,
      hiredLine: (t.match(/اللي اتوظفوا: \d+/) || [''])[0],
      rowsTable: document.querySelectorAll('table').length,
      daysText: (t.match(/[\d.]+ يوم \(متوسط\)/g) || []).slice(0, 3),
      truncated: (t.match(/\d يوم(?! )/g) || []).slice(0, 3)
    };
  });
  await p.screenshot({ path: SHOTS + '/1-team.png', fullPage: false });

  // إضافة عضو: إيميل غلط → رسالة، وبعدين إيميل مش موجود → رسالة من السيرفر، والزرار يرجع شغال
  await p.click('#addMember');
  await sleep(600);
  await p.evaluate(function () { document.getElementById('memberEmail').value = 'not-an-email'; });
  await p.evaluate(function () { document.querySelector('#doAdd').click(); });
  await sleep(1200);
  out.addBad = await p.evaluate(function () { return { toast: window.__toast(), disabled: document.querySelector('#doAdd').disabled }; });
  await p.evaluate(function () { document.getElementById('memberEmail').value = 'ghost@nowhere.example'; });
  await p.evaluate(function () { document.querySelector('#doAdd').click(); });
  await sleep(1200);
  out.addGhost = await p.evaluate(function () { return { toast: window.__toast(), disabled: document.querySelector('#doAdd').disabled }; });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
  await sleep(300);

  // فشل التحميل
  const flags = { blockList: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.blockList && /\/api\/employer\/team$/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.blockList = true;
  await p.goto(BASE + '/employer/team?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(500);
  out.loadFail = await p.evaluate(function () { return { retry: !!document.getElementById('tmRetry'), text: (document.body.innerText || '').slice(0, 60) }; });
  flags.blockList = false;
  out.errors = errs.slice(0, 4);
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
