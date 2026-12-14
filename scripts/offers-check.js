// offers-check.js — تدقيق صفحة عروض العمل للباحث: عرض حقيقي ثم كل زرار
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3178';
const SHOTS = process.env.SHOTS || '/tmp/shots';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

(async function () {
  const out = {};
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });

  out.setup = await page.evaluate(async function () {
    const csrf = function () { return (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''; };
    const j = function (u, o) {
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf() } }, o || {}))
        .then(function (r) { return r.json().then(function (d) { return { s: r.status, d: d }; }); });
    };
    const sk = await j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'seeker' }) });
    const seekerId = (sk.d.user || {}).id;
    const em = await j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const apps = (await j('/api/employer/applicants?sort=score')).d.applicants || [];
    const mine = apps.filter(function (a) { return a.userId === seekerId; })[0];
    if (!mine) return { error: 'no application for demo seeker', seekerId: seekerId, sample: apps.slice(0, 3) };
    const sent = await j('/api/applications/' + mine.id + '/offer', { method: 'POST', body: JSON.stringify({ salary: 20000, probationMonths: 3, benefits: 'تأمين طبي' }) });
    return { seekerId: seekerId, appId: mine.id, appName: mine.name, offerStatus: sent.s, offer: sent.d.offer ? sent.d.offer.id : sent.d.message };
  });

  await page.evaluate(function () { const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''; return fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }); });
  await sleep(300);
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
  await sleep(700);
  out.render = await page.evaluate(function () {
    const m = document.querySelector('#main');
    const t = m.innerText.replace(/\s+/g, ' ');
    return {
      text: t.slice(0, 400),
      missingKeys: (t.match(/me\.of\.[A-Za-z]+/g) || []),
      undef: (t.match(/undefined|NaN/g) || []).length,
      buttons: [...new Set([...m.querySelectorAll('button')].map(function (b) { return b.innerText.trim(); }).filter(Boolean))]
    };
  });
  await page.screenshot({ path: SHOTS + '/me-offers.png' });

  // خطاب العرض
  await page.evaluate(function () { document.querySelector('[data-letter]').click(); });
  await sleep(1200);
  out.letter = await page.evaluate(function () {
    const d = [...document.querySelectorAll('.modal,[role=dialog]')].filter(function (e) { return e.offsetParent; })[0];
    return d ? { title: (d.querySelector('h3') || {}).innerText || null, text: d.innerText.replace(/\s+/g, ' ').slice(0, 260), keys: (d.innerText.match(/me\.of\.[A-Za-z]+/g) || []) } : null;
  });
  await page.screenshot({ path: SHOTS + '/offer-letter.png' });
  await page.evaluate(function () { const b = [...document.querySelectorAll('.modal button,[role=dialog] button')].find(function (x) { return x.innerText.trim() === 'إغلاق'; }); if (b) b.click(); });
  await sleep(400);

  // توقيع إلكتروني
  await page.evaluate(function () { document.querySelector('[data-sign]').click(); });
  await sleep(500);
  out.signModal = await page.evaluate(function () {
    const d = [...document.querySelectorAll('.modal,[role=dialog]')].filter(function (e) { return e.offsetParent; })[0];
    return d ? { title: (d.querySelector('h3') || {}).innerText || null, text: d.innerText.replace(/\s+/g, ' ').slice(0, 200), hasName: !!d.querySelector('#signName'), name: (d.querySelector('#signName') || {}).value } : null;
  });
  await page.evaluate(function () { document.querySelector('#signAgree').click(); document.querySelector('#doSign').click(); });
  await sleep(1500);
  out.signToast = await page.evaluate(function () { const t = document.querySelector('.toast'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; });
  await page.screenshot({ path: SHOTS + '/offer-signed.png' });

  // تنبيهات العروض
  await page.evaluate(function () { document.querySelector('#offerReminders').click(); });
  await sleep(1200);
  out.reminderToast = await page.evaluate(function () { const t = document.querySelector('.toast'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; });

  // قبول العرض
  const hasAccept = await page.evaluate(function () { return !!document.querySelector('[data-accept]'); });
  out.hasAccept = hasAccept;
  if (hasAccept) {
    await page.evaluate(function () { document.querySelector('[data-accept]').click(); });
    await sleep(600);
    out.acceptConfirm = await page.evaluate(function () {
      const d = [...document.querySelectorAll('.modal,[role=dialog]')].filter(function (e) { return e.offsetParent; })[0];
      return d ? d.innerText.replace(/\s+/g, ' ').slice(0, 160) : null;
    });
    await page.evaluate(function () {
      const d = [...document.querySelectorAll('.modal,[role=dialog]')].filter(function (e) { return e.offsetParent; })[0];
      const b = [...d.querySelectorAll('button')].find(function (x) { return x.innerText.trim() === 'قبول'; });
      if (b) b.click();
    });
    await sleep(1800);
    out.acceptToast = await page.evaluate(function () { const t = document.querySelector('.toast'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; });
    out.afterAccept = await page.evaluate(function () { const m = document.querySelector('#main'); return m.innerText.replace(/\s+/g, ' ').slice(0, 200); });
  }

  await browser.close();
  console.log(JSON.stringify(out, null, 1));
})().catch(function (e) { console.error('ERR', e.message); process.exit(1); });
