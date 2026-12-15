// admin-manage-deep.js — /admin/manage: تحميل محمي، أزرار بتتقفل، التذاكر كلها،
// ترافيك بأعمدة، تأكيد تعطيل المراجعة المسبقة، واسترجاع مكان التمرير
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3662';
const SHOTS = process.env.SHOTS || '/downloads/wz-adm-mp';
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
  await p.evaluate(async function () { await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'admin' }) }); });
  await p.goto(BASE + '/admin/manage', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      companies: document.querySelectorAll('table tbody tr').length,
      verifyBtns: document.querySelectorAll('[data-verify]').length,
      premodBtns: document.querySelectorAll('[data-premod]').length,
      delBtns: document.querySelectorAll('[data-delcompany]').length,
      replyBtns: document.querySelectorAll('[data-reply]').length,
      ticketBoxScroll: !!document.querySelector('div[style*="max-height:320px"]'),
      trafficBars: document.querySelectorAll('div[style*="height:6px"]').length,
      ticketsAllLine: (t.match(/بكل التذاكر \(\d+\)/) || [''])[0]
    };
  });
  await p.screenshot({ path: SHOTS + '/1-manage.png', fullPage: true });

  // دبل كليك على «تحقق»: لازم يتبعت طلب واحد بس
  let patchCount = 0;
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (req.method() === 'PATCH' && req.url().indexOf('/api/admin/companies/') !== -1) patchCount++;
    req.continue();
  });
  const before = await p.evaluate(function () {
    const b2 = document.querySelector('[data-verify]');
    const row = b2.closest('tr');
    return { label: b2.textContent.trim(), company: row.querySelector('strong').textContent.trim(), on: b2.getAttribute('data-on') };
  });
  await p.evaluate(function () {
    const b2 = document.querySelector('[data-verify]');
    b2.click(); b2.click(); b2.click();
  });
  await sleep(2000);
  out.verify = { before: before, patchCount: patchCount, after: await p.evaluate(function () {
    const b2 = document.querySelector('[data-verify]');
    return { label: b2 ? b2.textContent.trim() : '', toast: window.__toast() };
  }) };
  // رجّع الحالة زي ما كانت
  await p.evaluate(function () { const b2 = document.querySelector('[data-verify]'); if (b2) b2.click(); });
  await sleep(1800);
  out.verify.restored = await p.evaluate(function () { const b2 = document.querySelector('[data-verify]'); return b2 ? b2.getAttribute('data-on') : null; });
  await p.screenshot({ path: SHOTS + '/2-manage-verify.png', fullPage: false });

  // تعطيل المراجعة المسبقة: تأكيد أولاً
  out.premod = await p.evaluate(async function () {
    const btns = Array.from(document.querySelectorAll('[data-premod]'));
    const on = btns.filter(function (x) { return x.getAttribute('data-on') === '1'; })[0];
    if (!on) return { noneOn: true };
    on.click();
    await new Promise(function (r) { setTimeout(r, 700); });
    const dlg = document.querySelector('.modal, [role=dialog]');
    const text = dlg ? dlg.innerText.replace(/\s+/g, ' ').slice(0, 120) : '';
    const cancel = Array.from(document.querySelectorAll('.modal button, [role=dialog] button')).filter(function (x) { return /إلغاء|رجوع/.test(x.textContent); })[0];
    if (cancel) cancel.click();
    return { confirmShown: !!dlg, text: text };
  });

  // استرجاع مكان التمرير بعد إجراء
  out.scroll = await p.evaluate(async function () {
    window.scrollTo(0, 600);
    await new Promise(function (r) { setTimeout(r, 300); });
    const y0 = window.scrollY;
    const b2 = document.querySelector('[data-verify]');
    b2.click();
    await new Promise(function (r) { setTimeout(r, 2200); });
    const y1 = window.scrollY;
    const b3 = document.querySelector('[data-verify]');
    if (b3) b3.click();
    await new Promise(function (r) { setTimeout(r, 1800); });
    return { before: y0, after: y1 };
  });

  // تعطيل المراجعة المسبقة: نفتحها لشركة الأول، وبعدين نحاول نقفلها → لازم تأكيد
  out.premod2 = await p.evaluate(async function () {
    const b2 = document.querySelector('[data-premod][data-on="0"]');
    if (!b2) return { noOff: true };
    b2.click();
    await new Promise(function (r) { setTimeout(r, 1800); });
    const onBtn = document.querySelector('[data-premod][data-on="1"]');
    const wasOn = !!onBtn;
    if (!onBtn) return { turnedOn: false };
    onBtn.click();
    await new Promise(function (r) { setTimeout(r, 700); });
    const dlg = document.querySelector('.modal, [role=dialog]');
    const text = dlg ? dlg.innerText.replace(/\s+/g, ' ').slice(0, 140) : '';
    // إلغاء: لازم تفضل مفتوحة
    const cancel = Array.from(document.querySelectorAll('.modal button, [role=dialog] button')).filter(function (x) { return /إلغاء|رجوع/.test(x.textContent); })[0];
    if (cancel) cancel.click();
    await new Promise(function (r) { setTimeout(r, 800); });
    const stillOn = !!document.querySelector('[data-premod][data-on="1"]');
    // نرجّعها زي الأول
    const b3 = document.querySelector('[data-premod][data-on="1"]');
    if (b3) {
      b3.click();
      await new Promise(function (r) { setTimeout(r, 700); });
      const ok2 = Array.from(document.querySelectorAll('.modal button, [role=dialog] button')).filter(function (x) { return /^\s*إلغاء المراجعة|^\s*قفل|^\s*إيقاف/.test(x.textContent); })[0];
      const anyOk = ok2 || Array.from(document.querySelectorAll('.modal button')).filter(function (x) { return !/إلغاء|رجوع/.test(x.textContent); })[0];
      if (anyOk) anyOk.click();
      await new Promise(function (r) { setTimeout(r, 1600); });
    }
    return { turnedOn: wasOn, confirmShown: !!dlg, text: text, stillOnAfterCancel: stillOn, restoredOff: !document.querySelector('[data-premod][data-on="1"]') };
  });
  await p.screenshot({ path: SHOTS + '/3-manage-premod.png', fullPage: false });

  // تذاكر وترافيك محقونين: الصندوق بيمرر + سطر «بكل التذاكر» + أعمدة الترافيك
  let mode2 = 'inject';
  p.removeAllListeners('request');
  p.on('request', function (req) {
    const u = req.url();
    if (mode2 === 'inject' && u.indexOf('/api/admin/tickets') !== -1) {
      const tickets = [];
      for (let i = 0; i < 8; i++) tickets.push({ id: 'tk-' + i, subject: 'تذكرة ' + (i + 1), userName: 'مستخدم ' + (i + 1), status: i % 2 ? 'pending' : 'open' });
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ tickets: tickets, open: 8, reports: [] }) });
    }
    if (mode2 === 'inject' && u.indexOf('/api/admin/traffic') !== -1) {
      const days = [];
      for (let i = 0; i < 7; i++) days.push({ date: '2026-12-0' + (i + 1), views: 10 * (i + 1), visitors: i + 1 });
      return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ days: days }) });
    }
    req.continue();
  });
  await p.goto(BASE + '/admin/manage', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1400);
  out.injected = await p.evaluate(function () {
    const t = document.body.innerText.replace(/\s+/g, ' ');
    return {
      replyBtns: document.querySelectorAll('[data-reply]').length,
      ticketBoxScroll: !!document.querySelector('div[style*="max-height:320px"]'),
      ticketsAllLine: (t.match(/بكل التذاكر \(\d+\)/) || [''])[0],
      trafficBars: document.querySelectorAll('div[style*="height:6px"]').length
    };
  });
  await p.screenshot({ path: SHOTS + '/4-manage-tickets.png', fullPage: false });
  mode2 = 'ok';

  // فشل التحميل + جرّب تاني
  let mode = 'fail';
  p.removeAllListeners('request');
  p.on('request', function (req) {
    if (mode === 'fail' && req.url().indexOf('/api/admin/companies') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  await p.goto(BASE + '/admin/manage', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1800);
  out.loadFail.retryWorked = await p.evaluate(function () { return { tables: document.querySelectorAll('table').length, retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
