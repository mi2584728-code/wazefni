// me-settings-deep.js — /me/settings: تحميل محمي، تفضيلات التنبيهات (فشل)،
// التحقق بخطوتين (كود ناقص/فشل/أكواد استعادة)، وإلغاء الحظر
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3672';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-st';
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
  await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
  });
  await p.goto(BASE + '/me/settings', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1600);
  out.ui = await p.evaluate(function () {
    return {
      prefs: document.querySelectorAll('[data-pref]').length,
      hideBoxes: document.querySelectorAll('[data-hide]').length,
      twoFaBox: (document.getElementById('twoFaBox') || {}).innerText ? document.getElementById('twoFaBox').innerText.replace(/\s+/g, ' ').slice(0, 80) : '',
      pushState: (document.getElementById('pushState') || {}).textContent
    };
  });
  await p.screenshot({ path: SHOTS + '/1-settings.png', fullPage: false });

  // تفضيلات التنبيهات: فشل الحفظ → رسالة عربية والصناديق ترجع للحالة المخزنة
  let mode = 'preffail';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    const u = req.url();
    if (mode === 'preffail' && u.indexOf('/api/me/notification-settings') !== -1 && req.method() === 'PATCH') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'twofa' && u.indexOf('/api/me/2fa') !== -1) return req.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ enabled: false }) });
    if (mode === 'loadfail' && (u.indexOf('/api/me/blocks') !== -1 || u.indexOf('/api/me/notification-settings') !== -1)) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  const before = await p.evaluate(function () {
    const c = document.querySelector('[data-pref]');
    return { checked: c.checked };
  });
  await p.evaluate(function () {
    const c = document.querySelector('[data-pref]');
    c.checked = !c.checked;
    document.getElementById('savePrefs').click();
  });
  await sleep(1800);
  out.prefFail = await p.evaluate(function () {
    const c = document.querySelector('[data-pref]');
    return { toast: window.__toast(), checked: c.checked, state: (document.getElementById('prefsState') || {}).textContent };
  });
  out.prefFail.before = before.checked;

  // 2FA: كود فاضي → رسالة، وبدون إرسال
  mode = 'ok';
  await p.goto(BASE + '/me/settings', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1600);
  out.twoFa = process.env.NO_WRITES ? { skipped: true } : await p.evaluate(async function () {
    const start = document.getElementById('twoFaStart');
    if (!start) return { alreadyOn: true, text: document.getElementById('twoFaBox').innerText.replace(/\s+/g, ' ').slice(0, 60) };
    start.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    const confirm = document.getElementById('twoFaConfirm');
    if (!confirm) return { noConfirm: true };
    confirm.click();
    await new Promise(function (r) { setTimeout(r, 800); });
    return { emptyCodeToast: window.__toast(), disabled: confirm.disabled };
  });
  await p.screenshot({ path: SHOTS + '/2-settings-2fa.png', fullPage: false });

  // إلغاء الحظر (لو فيه محظورين)
  out.unblock = await p.evaluate(function () {
    const b2 = document.querySelector('[data-unblock]');
    return { present: !!b2 };
  });

  // فشل التحميل + جرّب تاني
  mode = 'loadfail';
  await p.goto(BASE + '/me/settings', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1300);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1700);
  out.loadFail.retryWorked = await p.evaluate(function () { return { prefs: document.querySelectorAll('[data-pref]').length, retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
