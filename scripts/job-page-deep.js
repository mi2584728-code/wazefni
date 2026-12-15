// job-page-deep.js — /jobs/:id: الأسئلة (فشل الإرسال والتحميل)، الحفظ (دبل كليك)،
// الطباعة، والراتب الصافي الجديد
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3664';
const SHOTS = process.env.SHOTS || '/downloads/wz-job';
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
  const jobId = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const r = await window.__j('/api/jobs?limit=1');
    return ((r.d.jobs || [])[0] || {}).id;
  });
  out.jobId = jobId;
  await p.goto(BASE + '/jobs/' + jobId, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1400);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      net: (document.getElementById('netSalary') || {}).textContent,
      netBase: (document.getElementById('netSalaryBase') || {}).textContent,
      qaCards: document.querySelectorAll('#qaList .card').length,
      qaEmpty: !!document.querySelector('#qaList .empty'),
      noPrintRows: document.querySelectorAll('.no-print').length,
      applyBtn: !!document.getElementById('applyBtn'),
      savedLabel: (document.getElementById('saveBtn') || {}).textContent
    };
  });
  await p.screenshot({ path: SHOTS + '/1-job.png', fullPage: false });

  // الراتب الصافي لازم يطابق حساب المزايا
  out.net = await p.evaluate(async function () {
    const id = location.pathname.split('/').pop();
    const ben = (await window.__j('/api/jobs/' + id + '/benefits')).d;
    const job = (await window.__j('/api/jobs/' + id)).d.job;
    const avg = Math.round(((job.salaryMin || 0) + (job.salaryMax || 0)) / 2);
    return { avg: avg, apiNet: (ben.estimate || {}).net, shown: (document.getElementById('netSalary') || {}).textContent };
  });

  // فشل إرسال سؤال: رسالة عربية، والنص يفضل في المربع
  let mode = 'qafail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    const u = req.url();
    if (mode === 'qafail' && /\/api\/jobs\/[^/]+\/questions$/.test(u) && req.method() === 'POST') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'qaload' && /\/api\/jobs\/[^/]+\/questions$/.test(u) && req.method() === 'GET') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.evaluate(function () {
    const ta = document.querySelector('#qaForm textarea');
    ta.value = 'سؤال تجريبي عن الوظيفة';
    document.querySelector('#qaForm button[type=submit]').click();
  });
  await sleep(1500);
  out.qaSendFail = await p.evaluate(function () {
    return { toast: window.__toast(), text: document.querySelector('#qaForm textarea').value, btnDisabled: document.querySelector('#qaForm button[type=submit]').disabled };
  });
  await p.screenshot({ path: SHOTS + '/2-job-qafail.png', fullPage: false });

  // فشل تحميل الأسئلة + جرّب تاني
  mode = 'qaload';
  await p.goto(BASE + '/jobs/' + jobId, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1400);
  out.qaLoadFail = await p.evaluate(function () {
    const box = document.getElementById('qaList');
    return { text: box ? box.innerText.replace(/\s+/g, ' ').slice(0, 60) : '', retry: !!document.getElementById('qaRetry') };
  });
  mode = 'ok';
  await p.evaluate(function () { const r = document.getElementById('qaRetry'); if (r) r.click(); });
  await sleep(1500);
  out.qaLoadFail.retryWorked = await p.evaluate(function () { return { cards: document.querySelectorAll('#qaList .card').length, retryGone: !document.getElementById('qaRetry') }; });

  // الحفظ: دبل كليك → طلب واحد
  let saves = 0;
  p.removeAllListeners('request');
  p.on('request', function (req) {
    if (/\/api\/jobs\/[^/]+\/save$/.test(req.url())) saves++;
    req.continue();
  });
  await p.evaluate(function () { const b2 = document.getElementById('saveBtn'); b2.click(); b2.click(); b2.click(); });
  await sleep(2000);
  out.save = await p.evaluate(function () { return { label: document.getElementById('saveBtn').textContent.trim(), toast: window.__toast() }; });
  out.save.requests = saves;
  // نرجّع الحالة
  await p.evaluate(function () { document.getElementById('saveBtn').click(); });
  await sleep(1600);
  out.save.restored = await p.evaluate(function () { return document.getElementById('saveBtn').textContent.trim(); });

  // الطباعة: الأزرار مش في الورق
  await p.emulateMediaType('print');
  await sleep(300);
  out.print = await p.evaluate(function () {
    const row = document.querySelector('.no-print');
    return { rowHidden: row ? getComputedStyle(row).display === 'none' : true };
  });
  await p.screenshot({ path: SHOTS + '/3-job-print.png', fullPage: false });
  await p.emulateMediaType('screen');
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
