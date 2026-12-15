// me-saved-deep.js — /me/saved: تصدير البحثات، فشل الإجراءات، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3636';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-saved';
const DL = '/tmp/dl-saved';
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
    const sj = await window.__j('/api/me/saved-jobs');
    const ss = await window.__j('/saved-searches');
    return { jobs: ((sj.d || {}).jobs || []).length, searches: ((ss.d || {}).searches || []).length };
  });
  await p.goto(BASE + '/me/saved', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.ui = await p.evaluate(function () {
    return {
      savedCards: document.querySelectorAll('#savedJobs .card').length,
      searchRows: document.querySelectorAll('[data-search-row]').length,
      searchCsvBtn: !!document.getElementById('searchCsv'),
      savedCsvBtn: !!document.getElementById('savedCsv')
    };
  });
  await p.screenshot({ path: SHOTS + '/1-saved.png', fullPage: false });

  const flags = { blockCsv: false, blockRun: false, blockList: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.blockCsv && /saved-searches\/export/.test(r.url())) return r.abort();
    if (flags.blockRun && /\/saved-searches\/[^/]+\/run$/.test(r.url())) return r.abort();
    if (flags.blockList && /\/api\/me\/saved-jobs$/.test(r.url())) return r.abort();
    return r.continue();
  });

  // تصدير البحثات
  if (out.ui.searchCsvBtn) {
    await p.click('#searchCsv');
    await sleep(1600);
    out.csv = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
    const cf = fs.readdirSync(DL).filter(function (f) { return /\.csv$/.test(f); })[0];
    if (cf) { const buf = fs.readFileSync(DL + '/' + cf); out.csv.bytes = buf.length; out.csv.head = buf.slice(0, 3).toString('hex'); }
    flags.blockCsv = true;
    await p.click('#searchCsv');
    await sleep(1400);
    out.csvFail = await p.evaluate(function () { return { url: location.pathname, toast: window.__toast() }; });
    flags.blockCsv = false;
  }

  // تشغيل بحث محفوظ مع فشل
  if (out.ui.searchRows) {
    flags.blockRun = true;
    await p.evaluate(function () { document.querySelector('[data-run]').click(); });
    await sleep(1400);
    out.runFail = await p.evaluate(function () {
      return { toast: window.__toast(), disabled: document.querySelector('[data-run]').disabled, modal: !!document.querySelector('[data-close]') };
    });
    flags.blockRun = false;
    await p.evaluate(function () { document.querySelector('[data-run]').click(); });
    await sleep(1600);
    out.runOk = await p.evaluate(function () { return { modal: !!document.querySelector('[data-close]'), text: (document.body.innerText || '').replace(/\s+/g, ' ').slice(0, 0) }; });
    await p.evaluate(function () { const c = document.querySelector('[data-close]'); if (c) c.click(); });
    await sleep(300);
  }

  // فشل تحميل الصفحة
  flags.blockList = true;
  await p.goto(BASE + '/me/saved?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(500);
  out.loadFail = await p.evaluate(function () { return { retry: !!document.getElementById('svRetry'), text: (document.body.innerText || '').slice(0, 60) }; });
  flags.blockList = false;
  out.errors = errs.slice(0, 4);
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
