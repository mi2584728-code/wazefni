// admin-analytics-deep.js — /admin/analytics: الشاشة الجديدة (كانت ٦٠ حرف فاضية)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3648';
const SHOTS = process.env.SHOTS || '/downloads/wz-adm-an';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1100 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  out.api = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'admin' }) });
    const a = await window.__j('/api/admin/analytics');
    const d = a.d || {};
    return { login: r.s, totals: d.totals, last30: d.last30, funnel: (d.funnel || []).map(function (f) { return f.stage + '=' + f.count; }), weeks: (d.weeks || []).map(function (w) { return w.label + '=' + w.count; }), tops: (d.topCompanies || []).map(function (c) { return c.name + '|' + c.jobs + '|' + c.applicants + '|' + c.hired; }) };
  });
  await p.goto(BASE + '/admin/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    return {
      len: t.replace(/\s+/g, ' ').trim().length,
      kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.label') || {}).textContent + '=' + (s.querySelector('.value') || {}).textContent; }),
      bars: Array.from(document.querySelectorAll('div[style*="height:"]')).filter(function (d) {
        return /background:\s*var\(--brand\)/.test(d.getAttribute('style') || '') && d.parentElement && d.parentElement.parentElement && d.parentElement.parentElement.style.height;
      }).map(function (d) { return Math.round(d.getBoundingClientRect().height); }),
      tables: Array.from(document.querySelectorAll('table')).map(function (tb) { return Array.from(tb.querySelectorAll('thead th')).map(function (th) { return th.textContent.trim(); }); }),
      rows: Array.from(document.querySelectorAll('table tbody tr')).map(function (tr) { return Array.from(tr.children).map(function (td) { return td.textContent.trim(); }).join(' | '); }),
      hasNav: !!document.querySelector('a[href="/admin/analytics"]'),
      english: /Failed|undefined|NaN|null/i.test(t),
      text: t.replace(/\s+/g, ' ').slice(0, 300)
    };
  });
  await p.screenshot({ path: SHOTS + '/1-admin-an.png', fullPage: true });

  // فشل التحميل + جرّب تاني
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (mode === 'fail' && req.url().indexOf('/api/admin/analytics') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/admin/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { stats: document.querySelectorAll('.stat').length, retryGone: !document.querySelector('[data-retry]') }; });

  // 390px: مفيش خروج عن الشاشة
  await p.setViewport({ width: 390, height: 900 });
  await p.goto(BASE + '/admin/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.mobile = await p.evaluate(function () {
    const w = document.documentElement.clientWidth;
    const bad = Array.from(document.querySelectorAll('#main *')).filter(function (el) {
      const r = el.getBoundingClientRect();
      return r.width > 0 && (r.right > w + 2 || r.left < -2);
    }).map(function (el) { return el.tagName + '.' + (el.className || '').toString().slice(0, 20); }).slice(0, 5);
    return { width: w, scrollW: document.documentElement.scrollWidth, outside: bad };
  });
  await p.screenshot({ path: SHOTS + '/2-admin-an-390.png', fullPage: false });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
