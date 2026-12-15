// emp-report-deep.js — /employer/report: فلتر الفترة، جدول القمع، تصدير CSV
// (نجاح وفشل)، فشل التحميل، الحالة الفاضية، والطباعة
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3646';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-rep';
const DL = process.env.DL || '/tmp/wz-rep-dl';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1000 });
  const client = await p.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
  });
  await p.goto(BASE + '/employer/report', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    const tables = Array.from(document.querySelectorAll('table')).map(function (tb) {
      return {
        head: Array.from(tb.querySelectorAll('thead th')).map(function (th) { return th.textContent.trim(); }),
        row0: Array.from((tb.querySelector('tbody tr') || { children: [] }).children).map(function (td) { return td.textContent.trim(); })
      };
    });
    return {
      kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.label') || {}).textContent + '=' + (s.querySelector('.value') || {}).textContent; }),
      tables: tables,
      selectValue: (document.getElementById('repPeriod') || {}).value,
      noteHidden: (document.getElementById('repPeriodNote') || {}).hidden,
      note: (document.getElementById('repPeriodNote') || {}).textContent,
      exportTag: (document.getElementById('exportReport') || {}).tagName
    };
  });
  await p.screenshot({ path: SHOTS + '/1-report.png', fullPage: true });

  // فلتر الفترة: 30 يوم
  await p.select('#repPeriod', '30');
  await sleep(1500);
  out.period30 = await p.evaluate(function () {
    return {
      url: location.pathname + location.search,
      kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.label') || {}).textContent + '=' + (s.querySelector('.value') || {}).textContent; }),
      noteHidden: document.getElementById('repPeriodNote').hidden,
      note: document.getElementById('repPeriodNote').textContent,
      funnelRow0: Array.from(document.querySelector('table tbody tr').children).map(function (td) { return td.textContent.trim(); })
    };
  });
  // الـrefresh بيفضل على نفس الفترة
  await p.goto(BASE + '/employer/report?days=30', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.reload = await p.evaluate(function () {
    return { select: document.getElementById('repPeriod').value, noteHidden: document.getElementById('repPeriodNote').hidden, note: document.getElementById('repPeriodNote').textContent };
  });

  // تصدير CSV: نجاح
  await p.evaluate(function () { document.getElementById('exportReport').click(); });
  await sleep(2500);
  out.export = await p.evaluate(function () { return { toast: window.__toast(), disabled: document.getElementById('exportReport').disabled }; });
  out.export.files = fs.readdirSync(DL);
  if (out.export.files.length) {
    const f = DL + '/' + out.export.files[0];
    const buf = fs.readFileSync(f);
    out.export.bytes = buf.length;
    out.export.bom = buf.slice(0, 3).toString('hex');
    out.export.firstLine = buf.toString('utf8').split('\n')[0].trim();
  }

  // تصدير CSV: فشل (500) — الصفحة لازم تفضل زي ما هي ورسالة عربي
  let mode = 'csvfail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    const u = req.url();
    if (u.indexOf('/api/employer/report.csv') !== -1 && mode === 'csvfail') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (u.indexOf('/api/employer/stats') !== -1 && mode === 'loadfail') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (u.indexOf('/api/employer/stats') !== -1 && mode === 'empty') return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: 0, totals: { jobs: 0, published: 0, applicants: 0, interviews: 0, hired: 0, views: 0, avgScore: 0 }, funnel: [], byJob: [], weeks: [] }) });
    req.continue();
  });
  await p.evaluate(function () { document.getElementById('exportReport').click(); });
  await sleep(1800);
  out.exportFail = await p.evaluate(function () {
    return { toast: window.__toast(), disabled: document.getElementById('exportReport').disabled, stillReport: !!document.querySelector('table'), english: /Failed|boom|fetch/i.test(document.body.innerText) };
  });
  await p.screenshot({ path: SHOTS + '/2-report-exportfail.png', fullPage: false });

  // فشل تحميل الصفحة + جرّب تاني
  mode = 'loadfail';
  await p.goto(BASE + '/employer/report', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /Failed|boom|fetch/i.test(document.body.innerText) };
  });
  await p.screenshot({ path: SHOTS + '/3-report-loadfail.png', fullPage: false });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1800);
  out.loadFail.retryWorked = await p.evaluate(function () { return { tables: document.querySelectorAll('table').length, retryGone: !document.querySelector('[data-retry]') }; });

  // صاحب عمل لسه منشرش
  mode = 'empty';
  await p.goto(BASE + '/employer/report', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.empty = await p.evaluate(function () {
    return { cta: !!document.querySelector('a[href="/employer/jobs/new"]'), tables: document.querySelectorAll('table').length, stats: document.querySelectorAll('.stat').length };
  });
  await p.screenshot({ path: SHOTS + '/4-report-empty.png', fullPage: false });
  mode = 'ok';

  // الطباعة: الـnav لازم يختفي والجداول مش متقصوصة
  await p.goto(BASE + '/employer/report', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  await p.emulateMediaType('print');
  await sleep(400);
  out.print = await p.evaluate(function () {
    const nav = document.querySelector('.topbar');
    const wrap = document.querySelector('.table-wrap');
    return {
      navHidden: nav ? getComputedStyle(nav).display === 'none' : true,
      wrapOverflow: wrap ? getComputedStyle(wrap).overflowX : 'none',
      tableRight: Math.round(document.querySelector('table').getBoundingClientRect().right),
      bodyWidth: document.documentElement.clientWidth
    };
  });
  await p.screenshot({ path: SHOTS + '/5-report-print.png', fullPage: true });
  await p.emulateMediaType('screen');
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
