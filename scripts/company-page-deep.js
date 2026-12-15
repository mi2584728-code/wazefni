// company-page-deep.js — /companies/:id: تحميل محمي، متابعة بدبل كليك،
// نسخ اللينك بمودال فيه إغلاق، فشل التقييمات، والترتيب بيحتفظ باللغة
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3665';
const SHOTS = process.env.SHOTS || '/downloads/wz-co';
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
  const coId = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const r = await window.__j('/api/companies');
    return ((r.d.companies || [])[0] || {}).id;
  });
  out.coId = coId;
  await p.goto(BASE + '/companies/' + coId, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      followLabel: (document.getElementById('followBtn') || {}).textContent,
      jobs: document.querySelectorAll('.stack .card').length,
      reviewCards: document.querySelectorAll('[style*="border-top"]').length,
      hasCsv: !!document.getElementById('companyCsv'),
      revLinks: Array.from(document.querySelectorAll('a[href*="rev="]')).map(function (a) { return a.getAttribute('href'); })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-company.png', fullPage: false });

  // متابعة: دبل كليك → طلب واحد
  let follows = 0;
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (/\/api\/companies\/[^/]+\/follow$/.test(req.url())) follows++;
    req.continue();
  });
  const wasFollowing = await p.evaluate(function () { return (document.getElementById('followBtn') || {}).textContent || ''; });
  if (process.env.NO_WRITES) { out.follow = { skipped: true }; } else
  await p.evaluate(function () { const b2 = document.getElementById('followBtn'); b2.click(); b2.click(); b2.click(); });
  await sleep(2200);
  out.follow = await p.evaluate(function () { return { label: (document.getElementById('followBtn') || {}).textContent, toast: window.__toast() }; });
  if (out.follow && !out.follow.skipped) { out.follow.requests = follows; out.follow.was = wasFollowing; }
  // نرجّع الحالة زي ما كانت
  if (!process.env.NO_WRITES) await p.evaluate(function () { const b2 = document.getElementById('followBtn'); if (b2) b2.click(); });
  await sleep(2200);
  if (!process.env.NO_WRITES) out.follow.restored = await p.evaluate(function () { return (document.getElementById('followBtn') || {}).textContent; });

  // نسخ اللينك والحافظة مرفوضة → مودال فيه زرار إغلاق وقيمة محددة
  await p.evaluate(function () { document.getElementById('shareCompany').click(); });
  await sleep(900);
  out.copy = await p.evaluate(function () {
    const box = document.getElementById('coLinkBox');
    const dlg = document.querySelector('.modal, [role=dialog]');
    return {
      modal: !!box,
      value: box ? box.value : '',
      selected: box ? (box.selectionEnd - box.selectionStart > 10) : false,
      hasClose: !!(dlg && Array.from(dlg.querySelectorAll('button')).filter(function (x) { return /إغلاق|إلغاء/.test(x.textContent); }).length)
    };
  });
  await p.screenshot({ path: SHOTS + '/2-company-copy.png', fullPage: false });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });

  // الترتيب بيحتفظ باللغة
  await p.goto(BASE + '/companies/' + coId + '?lang=en', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.lang = await p.evaluate(function () {
    return { hrefs: Array.from(document.querySelectorAll('a[href*="rev="]')).map(function (a) { return a.getAttribute('href'); }) };
  });

  // فشل تحميل التقييمات: بيبان مش كأن مفيش تقييمات
  let mode = 'revfail';
  p.removeAllListeners('request');
  p.on('request', function (req) {
    if (mode === 'revfail' && req.url().indexOf('/reviews') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'loadfail' && /\/api\/companies\/[^/?]+$/.test(req.url())) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/companies/' + coId, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  out.revFail = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return { note: t.indexOf('ده مش معناه إن مفيش تقييمات') !== -1, english: /boom|Failed/i.test(t) };
  });
  await p.screenshot({ path: SHOTS + '/3-company-revfail.png', fullPage: false });

  // فشل تحميل الشركة
  mode = 'loadfail';
  await p.goto(BASE + '/companies/' + coId, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { hasJobs: !!document.getElementById('followBtn'), retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
