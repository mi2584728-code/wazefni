// live-messages.js — /messages على اللايف: القايمة والعدّاد، فتح محادثة،
// تمييز (مع إرجاع الحالة الأصلية)، ومحادثة مش موجودة. مفيش إرسال ولا تعليم مقروء.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-msg';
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
  const prep = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const t = await window.__j('/api/threads');
    const list = (t.d || {}).threads || [];
    return { n: list.length, first: list[0] ? { id: list[0].id, starred: !!list[0].starred, employer: (list[0].employer || {}).id } : null };
  });
  const out = { prep: prep };
  if (!prep.first) { console.log(JSON.stringify(out, null, 2)); await b.close(); return; }
  const tid = prep.first.id;

  await p.goto(BASE + '/messages', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  out.list = await p.evaluate(function () {
    const h1 = document.querySelector('h1');
    return {
      count: h1 && h1.parentElement.querySelector('p') ? h1.parentElement.querySelector('p').innerText.split('—')[0].trim() : '',
      chips: Array.prototype.slice.call(document.querySelectorAll('[data-mfilter]')).map(function (x) { return x.innerText.trim(); }),
      items: document.querySelectorAll('#threadList [data-thread]').length,
      markers: typeof window.__markers === 'object' ? Object.keys(window.__markers).length : null
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // تمييز ثم إرجاع الحالة الأصلية بالظبط
  const starBefore = await p.evaluate(function () { const s = document.querySelector('[data-star]'); return s ? s.getAttribute('data-on') : null; });
  await p.evaluate(function () { document.querySelector('[data-star]').click(); });
  await sleep(1400);
  out.star = await p.evaluate(function () {
    const s = document.querySelector('[data-star]');
    return {
      chips: Array.prototype.slice.call(document.querySelectorAll('[data-mfilter]')).map(function (x) { return x.innerText.trim(); }),
      on: s ? s.getAttribute('data-on') : null,
      toast: window.__toast()
    };
  });
  if (out.star.on !== starBefore) {
    await p.evaluate(function () { document.querySelector('[data-star]').click(); });
    await sleep(1200);
  }
  out.starRestored = await p.evaluate(function (before) {
    const s = document.querySelector('[data-star]');
    return { was: before, now: s ? s.getAttribute('data-on') : null };
  }, starBefore);

  await p.goto(BASE + '/messages/' + tid, { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  out.thread = await p.evaluate(function () {
    return {
      url: location.pathname,
      bubbles: document.querySelectorAll('#chatMessages .bubble').length,
      attBtns: document.querySelectorAll('[data-att]').length,
      composer: !!document.querySelector('#msgForm [name=body]'),
      sendDisabled: !!(document.querySelector('#msgForm button[type=submit]') || {}).disabled,
      blockedBanner: !!document.getElementById('blockedBanner')
    };
  });
  await p.screenshot({ path: SHOTS + '/2-thread.png', fullPage: false });

  await p.goto(BASE + '/messages/thr-nope', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1200);
  out.missing = await p.evaluate(function () {
    const panel = document.getElementById('chatPanel');
    return { text: panel ? panel.innerText.replace(/\s+/g, ' ').trim().slice(0, 90) : '', back: !!document.querySelector('#chatPanel a[href="/messages"]') };
  });
  await p.screenshot({ path: SHOTS + '/3-missing.png', fullPage: false });

  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
