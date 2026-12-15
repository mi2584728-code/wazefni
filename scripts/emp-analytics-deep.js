// emp-analytics-deep.js — /employer/analytics: القمع، KPIs، الأعمدة الأسبوعية،
// جدول أداء الإعلانات، فلتر الفترة، وحالة فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3641';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-an';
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
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const s = await window.__j('/api/employer/stats');
    const d = s.d || {};
    return {
      totals: d.totals, funnel: (d.funnel || []).map(function (f) { return f.stage + '=' + f.count; }),
      weeks: (d.weeks || []).map(function (w) { return w.label + '=' + w.count + (w.current ? '*' : ''); }),
      byJob: (d.byJob || []).map(function (j) { return j.title + '|' + j.status + '|v' + j.views + '|a' + j.applicants + '|s' + j.shortlisted + '|h' + j.hired; })
    };
  });
  await p.goto(BASE + '/employer/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    const kpis = Array.from(document.querySelectorAll('.stat')).map(function (s) {
      return (s.querySelector('.label') || {}).textContent + ' = ' + (s.querySelector('.value') || {}).textContent;
    });
    // أعمدة الأسابيع: الارتفاع الفعلي لكل عمود + الرقم اللي تحته
    const bars = Array.from(document.querySelectorAll('div[style*="height:"]')).filter(function (d) {
      return /background:\s*var\(--brand\)/.test(d.getAttribute('style') || '') && d.parentElement && d.parentElement.parentElement && d.parentElement.parentElement.style.height;
    }).map(function (d) { return Math.round(d.getBoundingClientRect().height); });
    const weekLabels = Array.from(document.querySelectorAll('div')).filter(function (d) {
      return /^[\d]{2}\/[\d]{2}$/.test((d.textContent || '').trim()) && d.children.length === 0;
    }).map(function (d) { return d.textContent.trim(); });
    const funnelRows = Array.from(document.querySelectorAll('.card')).map(function (c) {
      return (c.querySelector('h3') || {}).textContent || '';
    });
    return {
      kpis: kpis,
      funnel: funnelRows,
      bars: bars,
      weekLabels: weekLabels,
      zeroPercents: (t.match(/0%/g) || []).length,
      hasDaysFilter: !!document.querySelector('[data-days]'),
      tableRows: Array.from(document.querySelectorAll('table tbody tr')).map(function (tr) {
        return Array.from(tr.children).map(function (td) { return (td.textContent || '').trim(); }).join(' | ');
      }),
      zeroDayText: (t.match(/\d+ يوم(?! )/g) || []).slice(0, 3),
      text: t.replace(/\s+/g, ' ').slice(0, 400)
    };
  });
  await p.screenshot({ path: SHOTS + '/1-analytics.png', fullPage: false });

  // فلتر الفترة
  out.period = await p.evaluate(async function () {
    const btn = document.querySelector('[data-days="30"]');
    if (!btn) return { present: false };
    const before = { sub: (document.querySelector('.row-between p') || {}).textContent, kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.value') || {}).textContent; }) };
    btn.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    const act = document.querySelector('[data-days][aria-pressed="true"]');
    return {
      present: true, before: before,
      url: location.pathname + location.search,
      active: act && act.getAttribute('data-days'),
      sub: (document.querySelector('.row-between p') || {}).textContent,
      kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.label') || {}).textContent + '=' + (s.querySelector('.value') || {}).textContent; }),
      printHrefs: Array.from(document.querySelectorAll('a[href*="/employer/report"]')).map(function (a) { return a.getAttribute('href'); }),
      bars: Array.from(document.querySelectorAll('div[style*="height:"]')).filter(function (d) {
        return /background:\s*var\(--brand\)/.test(d.getAttribute('style') || '') && d.parentElement && d.parentElement.parentElement && d.parentElement.parentElement.style.height;
      }).map(function (d) { return Math.round(d.getBoundingClientRect().height); })
    };
  });
  await p.screenshot({ path: SHOTS + '/2-analytics-30d.png', fullPage: false });
  out.week7 = await p.evaluate(async function () {
    const b = document.querySelector('[data-days="7"]');
    if (!b) return { present: false };
    b.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    return { url: location.search, labels: Array.from(document.querySelectorAll('.stat .label')).map(function (x) { return x.textContent; }),
      values: Array.from(document.querySelectorAll('.stat .value')).map(function (x) { return x.textContent; }),
      printHrefs: Array.from(document.querySelectorAll('a[href*="/employer/report"]')).map(function (a) { return a.getAttribute('href'); }),
      sub: (document.querySelector('.row-between p') || {}).textContent };
  });
  // الـrefresh بيفضل على نفس الفترة
  await p.goto(BASE + '/employer/analytics?days=30', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.reload = await p.evaluate(function () {
    const act = document.querySelector('[data-days][aria-pressed="true"]');
    return { active: act && act.getAttribute('data-days'), kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.value') || {}).textContent; }) };
  });

  // فشل التحميل + زرار «جرّب تاني»
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (req.url().indexOf('/api/employer/stats') === -1) return req.continue();
    if (mode === 'fail') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'empty') return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: 0, totals: { jobs: 0, published: 0, applicants: 0, interviews: 0, hired: 0, views: 0, avgScore: 0 }, funnel: [], byJob: [], weeks: [] }) });
    req.continue();
  });
  await p.goto(BASE + '/employer/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ').trim();
    return { retry: !!document.querySelector('[data-retry]'), english: /Failed|boom|fetch|error/i.test(t), text: t.slice(0, 160) };
  });
  await p.screenshot({ path: SHOTS + '/3-analytics-fail.png', fullPage: false });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1800);
  out.loadFail.retryWorked = await p.evaluate(function () { return { stats: document.querySelectorAll('.stat').length, retryGone: !document.querySelector('[data-retry]') }; });
  // صاحب عمل لسه منشرش حاجة
  mode = 'empty';
  await p.goto(BASE + '/employer/analytics', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.empty = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return { cta: !!document.querySelector('a[href="/employer/jobs/new"]'), stats: document.querySelectorAll('.stat').length, text: t.slice(0, 200) };
  });
  await p.screenshot({ path: SHOTS + '/4-analytics-empty.png', fullPage: false });
  mode = 'ok';
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
