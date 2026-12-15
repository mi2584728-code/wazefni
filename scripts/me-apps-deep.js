// me-apps-deep.js — /me/applications: عدّاد «الكل» مقابل المعروض، الحالة الفاضية
// للفلتر، تصدير CSV، تقييم التجربة، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3629';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-apps';
const DL = '/tmp/dl-apps';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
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
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = {};
  out.api = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const list = await window.__j('/api/me/applications');
    const apps = (list.d || {}).applications || [];
    const first = apps.filter(function (a) { return ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'rejected'].indexOf(a.status) !== -1; })[0];
    const res = { total: apps.length, counts: (list.d || {}).counts, withdrawn: apps.filter(function (a) { return a.status === 'withdrawn'; }).length, id: first ? first.id : null };
    if (first) {
      res.rate0 = await window.__j('/api/applications/' + first.id + '/rate', { method: 'POST', body: JSON.stringify({ rating: 0 }) });
      res.rate9 = await window.__j('/api/applications/' + first.id + '/rate', { method: 'POST', body: JSON.stringify({ rating: 9 }) });
      res.rateTxt = await window.__j('/api/applications/' + first.id + '/rate', { method: 'POST', body: JSON.stringify({ rating: 'abc' }) });
      res.rate4 = await window.__j('/api/applications/' + first.id + '/rate', { method: 'POST', body: JSON.stringify({ rating: 4 }) });
    }
    return res;
  });

  await p.goto(BASE + '/me/applications', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.ui = await p.evaluate(function () {
    const allChip = document.querySelector('#stageFilter [data-stage=""]');
    return {
      header: (document.querySelector('h1') && document.querySelector('h1').parentElement.querySelector('p').innerText) || '',
      allChip: allChip ? allChip.innerText.trim() : '',
      cards: document.querySelectorAll('#appList .card').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#stageFilter [data-stage]')).map(function (x) { return x.innerText.trim(); })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // فلتر مرحلة فاضية
  const emptyStage = await p.evaluate(function () {
    const chips = Array.prototype.slice.call(document.querySelectorAll('#stageFilter [data-stage]'));
    const empty = chips.filter(function (x) { return /\(0\)/.test(x.innerText) && x.getAttribute('data-stage'); })[0];
    if (empty) { empty.click(); return empty.getAttribute('data-stage'); }
    return null;
  });
  await sleep(500);
  out.emptyStage = await p.evaluate(function (st) {
    return { stage: st, text: (document.querySelector('#appList .empty') || {}).innerText || '', clearBtn: !!document.getElementById('apClearStage') };
  }, emptyStage);
  await p.screenshot({ path: SHOTS + '/2-empty-stage.png', fullPage: false });
  await p.evaluate(function () { const b = document.getElementById('apClearStage'); if (b) b.click(); });
  await sleep(400);

  // تصدير CSV
  await p.click('#apCsv');
  await sleep(1800);
  out.csv = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
  const cf = fs.readdirSync(DL).filter(function (f) { return /\.csv$/.test(f); })[0];
  if (cf) { const buf = fs.readFileSync(DL + '/' + cf); out.csv.bytes = buf.length; out.csv.head = buf.slice(0, 3).toString('hex'); }

  const flags = { block: false, blockRate: false, blockList: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.block && /me\/applications\/export/.test(r.url())) return r.abort();
    if (flags.blockRate && /\/rate$/.test(r.url())) return r.abort();
    if (flags.blockList && /\/api\/me\/applications$/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  await p.click('#apCsv');
  await sleep(1400);
  out.csvFail = await p.evaluate(function () { return { url: location.pathname, toast: window.__toast() }; });
  flags.block = false;

  // تقييم التجربة: فشل ثم نجاح
  await p.evaluate(function () { document.querySelector('[data-view]').click(); });
  await sleep(700);
  out.modal = await p.evaluate(function () { return { open: !!document.getElementById('expStars'), stars: document.querySelectorAll('[data-exp]').length }; });
  flags.blockRate = true;
  await p.evaluate(function () { document.querySelector('[data-exp="4"]').click(); });
  await sleep(1200);
  out.rateFail = await p.evaluate(function () { return { toast: window.__toast(), done: (document.getElementById('expDone') || {}).textContent || '' }; });
  flags.blockRate = false;
  await p.evaluate(function () { document.querySelector('[data-exp="4"]').click(); });
  await sleep(1200);
  out.rateOk = await p.evaluate(function () { return { toast: window.__toast(), done: (document.getElementById('expDone') || {}).textContent || '' }; });
  await p.screenshot({ path: SHOTS + '/3-rating.png', fullPage: false });
  await p.evaluate(function () { const b = document.querySelector('[data-close]'); if (b) b.click(); });
  await sleep(400);

  // سحب طلب مع الحفاظ على الفلتر
  await p.evaluate(function () {
    const chips = Array.prototype.slice.call(document.querySelectorAll('#stageFilter [data-stage]'));
    const c = chips.filter(function (x) { return x.getAttribute('data-stage') === 'applied'; })[0];
    if (c) c.click();
  });
  await sleep(500);
  const before = await p.evaluate(function () { return document.querySelectorAll('#appList .card').length; });
  const withdrawn = await p.evaluate(async function () {
    const btn = document.querySelector('[data-withdraw]');
    if (!btn) return null;
    const id = btn.getAttribute('data-withdraw');
    btn.click();
    return id;
  });
  await sleep(600);
  await p.evaluate(function () { const y = document.querySelector('[data-yes]'); if (y) y.click(); });
  await sleep(1800);
  out.withdraw = { before: before, id: withdrawn, toast: await p.evaluate(function () { return window.__toast(); }), activeStage: await p.evaluate(function () { return (document.querySelector('#stageFilter .chip-brand') || {}).innerText || ''; }), cards: await p.evaluate(function () { return document.querySelectorAll('#appList .card').length; }) };

  // فشل تحميل الصفحة
  flags.blockList = true;
  await p.goto(BASE + '/me/applications?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(400);
  out.loadFail = await p.evaluate(function () { return { retry: !!document.getElementById('apRetry'), text: (document.body.innerText || '').slice(0, 60) }; });
  flags.blockList = false;
  out.errors = errs.slice(0, 4);

  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
