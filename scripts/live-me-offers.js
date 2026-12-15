// live-me-offers.js — تدقيق لايف لصفحة عروض العمل بعد 475e1ee
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOT = process.env.SHOT || '/downloads/wz-live-me-offers.png';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

(async function () {
  const out = {};
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  out.login = await page.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'heba@example.com', password: 'demo1234' }) });
    return { s: r.s, name: (r.d.user || {}).name };
  });
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  out.page = await page.evaluate(async function () {
    const m = document.querySelector('#main');
    const offers = (await window.__j('/api/offers')).d.offers || [];
    const mod = await import('/js/i18n-keys.js');
    return {
      sub: (m.querySelector('p.muted') || {}).innerText || '',
      empty: !!m.querySelector('.empty'),
      title: (m.querySelector('h1') || {}).innerText || '',
      remindersBtn: !!document.querySelector('#offerReminders'),
      offerCount: offers.length,
      plural3: mod.tPlural('me.of.subPending', 3),
      plural0: mod.tPlural('me.of.subPending', 0),
      reminders3: mod.tPlural('me.of.remindersMade', 3)
    };
  });
  // زرار تنبيهات العروض
  await page.evaluate(function () { document.querySelector('#offerReminders').click(); });
  await sleep(1500);
  out.reminders = await page.evaluate(function () { return { toast: window.__toast() }; });
  await page.screenshot({ path: SHOT });
  out.shot = SHOT;
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
