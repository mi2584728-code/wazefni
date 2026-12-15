// emp-company-deep.js — /employer/company: رفع الصور (حد 6 وملفات غلط)،
// تأكيد شيل الشعار/الصورة، نسخ السر والمفتاح، وحفظ الـwebhook
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3624';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-company';
const PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
for (let i = 1; i <= 8; i++) fs.writeFileSync('/tmp/co-p' + i + '.png', Buffer.from(PNG, 'base64'));
fs.writeFileSync('/tmp/co-bad.txt', 'not an image');
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const ctx = b.defaultBrowserContext();
  await ctx.overridePermissions(BASE, ['clipboard-read', 'clipboard-write', 'clipboard-sanitized-write']);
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
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = {};
  const png = 'data:image/png;base64,' + PNG;
  out.api = await p.evaluate(async function (png) {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const seven = [];
    for (let i = 1; i <= 7; i++) seven.push({ name: 'p' + i + '.png', type: 'image/png', data: png });
    const many = await window.__j('/api/employer/company/photos', { method: 'POST', body: JSON.stringify({ photos: seven }) });
    const bad = await window.__j('/api/employer/company/photos', { method: 'POST', body: JSON.stringify({ photos: [{ name: 'bad.txt', type: 'text/plain', data: 'data:text/plain;base64,' + btoa('nope') }] }) });
    // شعار للتجربة (عشان زرار «شيل الشعار» يظهر)
    await window.__j('/api/employer/company/logo', { method: 'POST', body: JSON.stringify({ logo: { name: 'logo.png', type: 'image/png', data: png } }) });
    return {
      manyStatus: many.s, photos: (many.d || {}).photos ? many.d.photos.length : null, skipped: (many.d || {}).skipped,
      badStatus: bad.s, badSkipped: (bad.d || {}).skipped, badPhotos: (bad.d || {}).photos ? bad.d.photos.length : null
    };
  }, png);

  await p.goto(BASE + '/employer/company', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.ui = await p.evaluate(function () {
    return {
      form: !!document.getElementById('companyForm'),
      photos: document.querySelectorAll('[data-delphoto]').length,
      copyBtns: document.querySelectorAll('[data-copyfield]').length,
      hasSecret: !!document.getElementById('webhookSecret'),
      hasKey: !!document.getElementById('apiKey'),
      removeLogo: !!document.getElementById('removeLogo')
    };
  });
  await p.screenshot({ path: SHOTS + '/1-company.png', fullPage: false });

  // نسخ السر (لازم التركيز على الصفحة وإلا Chromium بيرفض الكتابة في الكليبورد)
  await p.bringToFront();
  out.clipDiag = await p.evaluate(async function () {
    try { await navigator.clipboard.writeText('diag'); return { ok: true, type: typeof navigator.clipboard }; }
    catch (e) { return { ok: false, err: String(e && e.message), type: typeof navigator.clipboard }; }
  });
  // مفيش سر في السيد → نولّد واحد الأول، وبعدها نجرّب النسخ
  await p.click('#rotateSecret');
  await sleep(1400);
  await p.click('[data-copyfield="webhookSecret"]');
  await sleep(600);
  out.copy = await p.evaluate(async function () {
    let clip = '';
    try { clip = await navigator.clipboard.readText(); } catch (e) { clip = 'ERR'; }
    return { toast: window.__toast(), clipLen: clip.length, clipIsSecret: /^[a-f0-9]{32}$/.test(clip) };
  });

  // رفع صورة + ملف مش صورة
  const pi = await p.$('#photosInput');
  await pi.uploadFile('/tmp/co-p1.png', '/tmp/co-bad.txt');
  await sleep(1800);
  out.uploadMixed = await p.evaluate(function () { return { toast: window.__toast(), photos: document.querySelectorAll('[data-delphoto]').length }; });

  // شيل صورة: إلغاء ثم تأكيد
  await p.evaluate(function () { document.querySelector('[data-delphoto]').click(); });
  await sleep(600);
  const dialog = await p.evaluate(function () { return !!document.querySelector('[data-yes]'); });
  await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
  await sleep(500);
  const afterCancel = await p.evaluate(function () { return document.querySelectorAll('[data-delphoto]').length; });
  await p.evaluate(function () { document.querySelector('[data-delphoto]').click(); });
  await sleep(600);
  await p.evaluate(function () { const y = document.querySelector('[data-yes]'); if (y) y.click(); });
  await sleep(1600);
  out.delPhoto = { dialog: dialog, afterCancel: afterCancel, afterConfirm: await p.evaluate(function () { return document.querySelectorAll('[data-delphoto]').length; }), toast: await p.evaluate(function () { return window.__toast(); }) };

  // webhook: رابط غلط
  await p.evaluate(function () { document.getElementById('webhookUrl').value = 'http://insecure.example'; });
  await p.click('#saveWebhook');
  await sleep(1200);
  out.webhookBad = await p.evaluate(function () { return window.__toast(); });
  await p.evaluate(function () { document.getElementById('webhookUrl').value = 'https://example.com/hooks/wzefni'; });
  await p.click('#saveWebhook');
  await sleep(1200);
  out.webhookOk = await p.evaluate(function () { return window.__toast(); });

  // شيل الشعار: إلغاء ثم تأكيد
  await p.reload({ waitUntil: 'networkidle2' });
  await sleep(1000);
  const logoBtn = await p.evaluate(function () { return !!document.getElementById('removeLogo'); });
  let logoCancel = null;
  if (logoBtn) {
    await p.click('#removeLogo');
    await sleep(600);
    await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
    await sleep(500);
    logoCancel = await p.evaluate(function () { return !!document.getElementById('removeLogo'); });
    await p.click('#removeLogo');
    await sleep(600);
    await p.evaluate(function () { const y = document.querySelector('[data-yes]'); if (y) y.click(); });
    await sleep(1600);
  }
  out.logo = { present: logoBtn, stillAfterCancel: logoCancel, goneAfterConfirm: await p.evaluate(function () { return !document.getElementById('removeLogo'); }), toast: await p.evaluate(function () { return window.__toast(); }) };
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
