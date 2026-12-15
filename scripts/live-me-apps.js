// live-me-apps.js — /me/applications على اللايف: العدّادات، الحالة الفاضية للفلتر،
// وتصدير CSV. مفيش سحب طلب ولا تقييم على اللايف.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-apps';
const DL = '/tmp/dl-live-apps';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  const c = await p.target().createCDPSession();
  await c.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 90000 });
  const out = {};
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const list = await window.__j('/api/me/applications');
    const apps = (list.d || {}).applications || [];
    return { total: apps.length, withdrawn: apps.filter(function (a) { return a.status === 'withdrawn'; }).length, counts: (list.d || {}).counts };
  });
  await p.goto(BASE + '/me/applications', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1400);
  out.ui = await p.evaluate(function () {
    return {
      header: (document.querySelector('h1').parentElement.querySelector('p').innerText || '').split('—')[0].trim(),
      allChip: (document.querySelector('#stageFilter [data-stage=""]') || {}).innerText,
      cards: document.querySelectorAll('#appList .card').length,
      csvBtn: !!document.getElementById('apCsv'),
      chips: Array.prototype.slice.call(document.querySelectorAll('#stageFilter [data-stage]')).map(function (x) { return x.innerText.trim(); })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });
  // فلتر مرحلة فاضية
  const st = await p.evaluate(function () {
    const chips = Array.prototype.slice.call(document.querySelectorAll('#stageFilter [data-stage]'));
    const empty = chips.filter(function (x) { return /\(0\)/.test(x.innerText) && x.getAttribute('data-stage'); })[0];
    if (empty) { empty.click(); return empty.getAttribute('data-stage'); }
    return null;
  });
  await sleep(600);
  out.emptyStage = await p.evaluate(function (st) {
    return { stage: st, text: (document.querySelector('#appList .empty') || {}).innerText || '', clearBtn: !!document.getElementById('apClearStage') };
  }, st);
  await p.screenshot({ path: SHOTS + '/2-empty-stage.png', fullPage: false });
  await p.evaluate(function () { const b = document.getElementById('apClearStage'); if (b) b.click(); });
  await sleep(500);
  await p.click('#apCsv');
  await sleep(2200);
  out.csv = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
  const cf = fs.readdirSync(DL).filter(function (f) { return /\.csv$/.test(f); })[0];
  if (cf) { const buf = fs.readFileSync(DL + '/' + cf); out.csv.bytes = buf.length; out.csv.head = buf.slice(0, 3).toString('hex'); }
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
