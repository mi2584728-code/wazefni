// me-app-detail-deep.js — /me/applications/:id: كارت المقابلة، كارت العرض،
// سحب الطلب (فشل + نجاح)، نسخ اللينك لما الحافظة مرفوضة، فشل التحميل، والطباعة
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3647';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-appd';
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
    // الحافظة مرفوضة دايمًا في الاختبار ده
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: function () { return Promise.reject(new Error('denied')); } }, configurable: true });
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  const ids = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const r = await window.__j('/api/applications');
    const list = (r.d.applications || []);
    const offers = await window.__j('/api/offers');
    const ivs = await window.__j('/api/interviews');
    return {
      apps: list.map(function (a) { return { id: a.id, status: a.status }; }),
      offerApp: ((offers.d.offers || [])[0] || {}).applicationId || null,
      ivApp: ((ivs.d.interviews || [])[0] || {}).applicationId || null
    };
  });
  out.ids = ids;
  // الطلب اللي عليه عرض (عشان كارت العرض) أو أول طلب
  const target = ids.offerApp || (ids.apps[0] || {}).id;
  out.target = target;
  await p.goto(BASE + '/me/applications/' + target, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    return {
      kpis: Array.from(document.querySelectorAll('.stat')).map(function (s) { return (s.querySelector('.label') || {}).textContent + '=' + (s.querySelector('.value') || {}).textContent; }),
      hasOfferCard: t.indexOf('عرض العمل على الوظيفة دي') !== -1,
      hasIvCard: t.indexOf('مقابلتك على الوظيفة دي') !== -1,
      withdrawBtn: !!document.getElementById('withdrawApp'),
      noPrintRows: document.querySelectorAll('.no-print').length,
      cards: document.querySelectorAll('.card').length
    };
  });
  await p.screenshot({ path: SHOTS + '/1-app.png', fullPage: true });

  // نسخ اللينك والحافظة مرفوضة → مودال فيه اللينك
  await p.evaluate(function () { document.getElementById('copyAppLink').click(); });
  await sleep(900);
  out.copy = await p.evaluate(function () {
    const box = document.getElementById('appLinkBox');
    return { modal: !!box, value: box ? box.value : '', selected: box ? (box.selectionEnd - box.selectionStart > 10) : false };
  });
  await p.screenshot({ path: SHOTS + '/2-copylink.png', fullPage: false });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
  await sleep(300);

  // الطباعة: أزرار الهيدر مش تطلع
  await p.emulateMediaType('print');
  await sleep(300);
  out.print = await p.evaluate(function () {
    const row = document.querySelector('.no-print');
    return { headerHidden: row ? getComputedStyle(row).display === 'none' : true, navHidden: getComputedStyle(document.querySelector('.topbar')).display === 'none' };
  });
  await p.emulateMediaType('screen');

  // فشل التحميل (500 إنجليزي) → رسالة عربي + جرّب تاني
  let mode = 'fail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (mode === 'fail' && /\/api\/applications\/[^/?]+$/.test(req.url())) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'wf' && req.url().indexOf('/withdraw') !== -1) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"Server exploded"}' });
    req.continue();
  });
  await p.goto(BASE + '/me/applications/' + target, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  await p.screenshot({ path: SHOTS + '/3-app-loadfail.png', fullPage: false });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1500);
  out.loadFail.retryWorked = await p.evaluate(function () { return { cards: document.querySelectorAll('.card').length, retryGone: !document.querySelector('[data-retry]') }; });

  // سحب الطلب: فشل → توست أحمر والزرار يرجع شغال
  const wd = await p.$('#withdrawApp');
  out.withdraw = { present: !!wd };
  if (wd) {
    mode = 'wf';
    await p.evaluate(function () { document.getElementById('withdrawApp').click(); });
    await sleep(700);
    // تأكيد المودال
    const okBtn = await p.evaluate(function () {
      const btns = Array.from(document.querySelectorAll('.modal button, [role=dialog] button'));
      const b2 = btns.filter(function (x) { return /سحب|تأكيد|موافق/.test(x.textContent); })[0];
      if (b2) { b2.click(); return b2.textContent.trim(); }
      return null;
    });
    out.withdraw.okLabel = okBtn;
    await sleep(1500);
    out.withdraw.fail = await p.evaluate(function () { return { toast: window.__toast(), disabled: document.getElementById('withdrawApp').disabled }; });
    await p.screenshot({ path: SHOTS + '/4-withdraw-fail.png', fullPage: false });
    // نجاح — مش بيتنفذ على اللايف (بيسحب طلب حقيقي)
    if (process.env.NO_REAL_WITHDRAW) { out.withdraw.successSkipped = true; mode = 'ok'; console.log(JSON.stringify(out, null, 1)); await b.close(); return; }
    mode = 'ok';
    await p.evaluate(function () { document.getElementById('withdrawApp').click(); });
    await sleep(700);
    await p.evaluate(function () {
      const btns = Array.from(document.querySelectorAll('.modal button, [role=dialog] button'));
      const b2 = btns.filter(function (x) { return /سحب|تأكيد|موافق/.test(x.textContent); })[0];
      if (b2) b2.click();
    });
    await sleep(2000);
    out.withdraw.success = await p.evaluate(function () {
      const t = document.body.innerText;
      return { toast: window.__toast(), withdrawn: t.indexOf('اتسحب') !== -1 || !document.getElementById('withdrawApp'), kpi: (document.querySelector('.stat .value') || {}).textContent };
    });
    await p.screenshot({ path: SHOTS + '/5-withdrawn.png', fullPage: false });
  }
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
