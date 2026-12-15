// live-emp-company.js — /employer/company على اللايف: العرض، أزرار النسخ،
// والتأكيد قبل شيل الصور. مفيش رفع ولا حذف ولا تدوير أسرار على اللايف.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-co';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 90000 });
  await p.evaluate(async function () { await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) }); });
  await p.goto(BASE + '/employer/company', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1400);
  const out = {};
  out.ui = await p.evaluate(function () {
    return {
      form: !!document.getElementById('companyForm'),
      copyBtns: document.querySelectorAll('[data-copyfield]').length,
      hasSecret: !!document.getElementById('webhookSecret'),
      hasKey: !!document.getElementById('apiKey'),
      photos: document.querySelectorAll('[data-delphoto]').length,
      removeLogo: !!document.getElementById('removeLogo'),
      webhookLast: (function () { const i = document.getElementById('webhookUrl'); const h = i && i.parentElement.nextElementSibling; return h ? h.innerText.replace(/\s+/g, ' ').slice(0, 60) : ''; })()
    };
  });
  await p.screenshot({ path: SHOTS + '/1-company.png', fullPage: false });
  // زرار النسخ موجود وشغال؟ (مفتاح API غالبًا لسه مش متولّد → رسالة فشل واضحة)
  await p.click('[data-copyfield="apiKey"]');
  await sleep(600);
  out.copyToast = await p.evaluate(function () { return window.__toast(); });
  // تأكيد حذف صورة: لو فيه صور، نفتح التأكيد ونلغي
  if (out.ui.photos) {
    await p.evaluate(function () { document.querySelector('[data-delphoto]').click(); });
    await sleep(600);
    out.photoDialog = await p.evaluate(function () { return !!document.querySelector('[data-yes]'); });
    await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
    await sleep(400);
    out.photosAfterCancel = await p.evaluate(function () { return document.querySelectorAll('[data-delphoto]').length; });
  }
  // صورة لكارت التكاملات (أزرار النسخ)
  await p.evaluate(function () {
    const el = document.getElementById('webhookSecret');
    if (el) el.scrollIntoView({ block: 'center' });
  });
  await sleep(500);
  await p.screenshot({ path: SHOTS + '/2-integrations.png', fullPage: false });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
