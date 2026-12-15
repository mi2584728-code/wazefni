// live-me-activity.js — كليك لايف على /me/activity
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-activity';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
const fs = require('fs');
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 950 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const login = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const a = await window.__j('/api/me/activity');
    return { s: r.s, total: a.d.total, counts: a.d.counts };
  });
  await p.goto(BASE + '/me/activity', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const view = await p.evaluate(function () {
    const m = document.querySelector('#main');
    const raw = Array.prototype.slice.call(m.querySelectorAll('[data-acttype="account"]')).map(function (li) { return li.innerText.replace(/\s+/g, ' ').split('15 ')[0].trim(); });
    return {
      chips: Array.prototype.slice.call(m.querySelectorAll('[data-actfilter]')).map(function (x) { return x.innerText.trim(); }),
      accountLines: raw.slice(0, 4),
      englishActionCodes: /(profile_update|demo_login|password_change|login\b)/.test(m.innerText),
      items: m.querySelectorAll('[data-acttype]').length
    };
  });
  // فلتر «حساب» بالكليك
  await p.evaluate(function () { document.querySelector('[data-actfilter="account"]').click(); });
  await sleep(400);
  const filtered = await p.evaluate(function () {
    const vis = Array.prototype.slice.call(document.querySelectorAll('[data-acttype]')).filter(function (li) { return !li.classList.contains('hidden'); });
    return { url: location.search, visible: vis.length, types: vis.map(function (li) { return li.getAttribute('data-acttype'); }) };
  });
  await p.screenshot({ path: SHOTS + '/1-activity.png' });
  console.log(JSON.stringify({ login: login, view: view, filtered: filtered }, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
