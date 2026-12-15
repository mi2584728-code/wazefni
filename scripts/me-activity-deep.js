// me-activity-deep.js — /me/activity: عدادات الفلاتر، فلتر من السيرفر،
// «حمّل المزيد»، لينكات الطلبات، والأيقونات، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3653';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-act';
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
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const a = await window.__j('/api/me/activity');
    const d = a.d || {};
    return { total: d.total, grandTotal: d.grandTotal, shown: (d.activity || []).length, counts: d.counts, withAppId: (d.activity || []).filter(function (e) { return e.appId; }).length };
  });
  await p.goto(BASE + '/me/activity', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const chips = Array.from(document.querySelectorAll('[data-actfilter]')).map(function (c) { return c.textContent.trim(); });
    const t = document.body.innerText;
    return {
      chips: chips,
      items: document.querySelectorAll('[data-acttype]').length,
      appLinks: document.querySelectorAll('a[href^="/me/applications/"]').length,
      svgIcons: document.querySelectorAll('.timeline svg.icon').length,
      emoji: /[\u{1F300}-\u{1FAFF}]/u.test(document.querySelector('.timeline') ? document.querySelector('.timeline').innerText : ''),
      hasMore: !!document.getElementById('actMore'),
      countLine: (t.match(/بتعرض [^.]*\./) || [''])[0]
    };
  });
  await p.screenshot({ path: SHOTS + '/1-activity.png', fullPage: true });

  // فلتر «طلبات»: لازم اللي بيتعرض يساوي الرقم اللي على الشيب
  out.filter = await p.evaluate(async function () {
    const chip = document.querySelector('[data-actfilter="application"]');
    const chipText = chip.textContent.trim();
    chip.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    return {
      chipText: chipText,
      url: location.search,
      items: document.querySelectorAll('[data-acttype]').length,
      allApps: Array.from(document.querySelectorAll('[data-acttype]')).every(function (li) { return li.getAttribute('data-acttype') === 'application'; }),
      countLine: (document.body.innerText.match(/بتعرض [^.]*\./) || [''])[0],
      active: (document.querySelector('[data-actfilter][aria-pressed="true"]') || {}).getAttribute && document.querySelector('[data-actfilter][aria-pressed="true"]').getAttribute('data-actfilter')
    };
  });
  await p.screenshot({ path: SHOTS + '/2-activity-apps.png', fullPage: true });

  // «حمّل المزيد» (لو ظاهر)
  out.more = await p.evaluate(async function () {
    const b2 = document.getElementById('actMore');
    if (!b2) return { present: false };
    const before = document.querySelectorAll('[data-acttype]').length;
    b2.click();
    await new Promise(function (r) { setTimeout(r, 1800); });
    return { present: true, before: before, after: document.querySelectorAll('[data-acttype]').length, url: location.search };
  });

  // فشل التحميل
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (mode === 'fail' && req.url().indexOf('/api/me/activity') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/me/activity', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { items: document.querySelectorAll('[data-acttype]').length, retryGone: !document.querySelector('[data-retry]') }; });
  // «حمّل المزيد»: بنحقن 60 حدث عشان نشوف الزرار بيظهر وبيطلب limit أكبر
  mode = 'many';
  const reqs = [];
  p.on('request', function (req) { if (req.url().indexOf('/api/me/activity') !== -1) reqs.push(req.url()); });
  p.removeAllListeners('request');
  p.on('request', function (req) {
    const u = req.url();
    if (mode === 'many' && u.indexOf('/api/me/activity') !== -1) {
      const m = u.match(/limit=(\d+)/);
      const lim = m ? Number(m[1]) : 40;
      const off = (u.match(/offset=(\d+)/) || [null, 0])[1];
      const items = [];
      for (let i = 0; i < Math.min(lim, 60); i++) {
        items.push({ at: new Date(Date.now() - i * 3600000).toISOString(), type: 'application', appId: 'app-200', text: 'طلبك على "وظيفة ' + i + '" → تم التقديم' });
      }
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ activity: items, total: 60, grandTotal: 60, limit: lim, offset: Number(off), type: '', counts: { application: 60, notification: 0, account: 0 } }) });
    }
    req.continue();
  });
  await p.goto(BASE + '/me/activity', { waitUntil: 'networkidle2', timeout: 60000 });
  out.many = { present: false };
  await sleep(1200);
  out.many.present = await p.evaluate(function () { return { more: !!document.getElementById('actMore'), items: document.querySelectorAll('[data-acttype]').length, line: (document.body.innerText.match(/بتعرض [^.]*\./) || [''])[0] }; });
  if (out.many.present.more) {
    await p.evaluate(function () { document.getElementById('actMore').click(); });
    await sleep(1500);
    out.many.afterClick = await p.evaluate(function () { return { items: document.querySelectorAll('[data-acttype]').length, line: (document.body.innerText.match(/بتعرض [^.]*\./) || [''])[0], url: location.search }; });
  }
  mode = 'ok';
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
