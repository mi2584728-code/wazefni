// live-emp-interviews.js — /employer/interviews على اللايف: العرض، الفلتر،
// تصدير CSV، ملف التقويم. مفيش تقييم ولا إلغاء ولا إعادة جدولة على اللايف.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-iv';
const DL = '/tmp/dl-live-iv';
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
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const list = await window.__j('/api/interviews');
    const ivs = (list.d || {}).interviews || [];
    return { n: ivs.length, notesType: ivs[0] ? typeof ivs[0].notes : null, firstId: ivs[0] ? ivs[0].id : null, hasPrivateKey: ivs[0] ? ('privateNotes' in ivs[0]) : null };
  });
  await p.goto(BASE + '/employer/interviews', { waitUntil: 'networkidle2', timeout: 90000 });
  await sleep(1400);
  out.ui = await p.evaluate(function () {
    const t = document.body.innerText;
    return {
      kpis: Array.prototype.slice.call(document.querySelectorAll('.stat .value')).map(function (x) { return x.innerText.trim(); }),
      cards: document.querySelectorAll('[data-ivjob]').length,
      objectObject: (t.match(/\[object Object\]/g) || []).length,
      icsButtons: document.querySelectorAll('[data-ics]').length,
      count: (document.getElementById('ivCount') || {}).textContent || ''
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });
  await p.type('#ivSearch', 'zzzz');
  await sleep(500);
  out.filter = await p.evaluate(function () {
    return { notice: (document.getElementById('ivNoResults') || {}).style.display, text: (document.getElementById('ivNoResults') || {}).innerText || '', count: (document.getElementById('ivCount') || {}).textContent || '' };
  });
  await p.evaluate(function () { const s = document.getElementById('ivSearch'); s.value = ''; s.dispatchEvent(new Event('input')); });
  await sleep(400);
  await p.click('#ivExport');
  await sleep(2000);
  out.csv = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
  const cf = fs.readdirSync(DL).filter(function (f) { return /\.csv$/.test(f); })[0];
  if (cf) { const buf = fs.readFileSync(DL + '/' + cf); out.csv.bytes = buf.length; out.csv.head = buf.slice(0, 3).toString('hex'); }
  if (out.ui.icsButtons) {
    await p.evaluate(function () { document.querySelector('[data-ics]').click(); });
    await sleep(1800);
    out.ics = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
    const icf = fs.readdirSync(DL).filter(function (f) { return /\.ics$/.test(f); })[0];
    if (icf) { const t = fs.readFileSync(DL + '/' + icf, 'utf8'); out.ics.bytes = t.length; out.ics.hasBegin = t.indexOf('BEGIN:VCALENDAR') !== -1; }
  }
  await p.evaluate(function () { const b = document.querySelector('[data-feedback]'); if (b) b.click(); });
  await sleep(700);
  out.feedbackModal = await p.evaluate(function () {
    const sel = document.querySelector('#fbScore');
    return { open: !!sel, score: sel ? sel.value : null, note: (document.querySelector('#fbNote') || {}).value };
  });
  await p.evaluate(function () { const b = document.querySelector('[data-close]'); if (b) b.click(); });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
