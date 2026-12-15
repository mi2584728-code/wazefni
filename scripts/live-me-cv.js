// live-me-cv.js — /me/cv على اللايف: عرض، قالب، ترتيب (بحجب الطلب فمافيش حفظ)، تنزيل Word
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const SHOTS = process.env.SHOTS || '/downloads/wz-live-cv';
const DL = '/tmp/dl-live-cv';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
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
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const before = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const prof = await window.__j('/api/me/profile');
    return { sections: (prof.d.user || {}).cvSections };
  });
  await p.goto(BASE + '/me/cv', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  const out = { before: before };
  out.render = await p.evaluate(function () {
    return {
      paper: !!document.getElementById('cvPaper'),
      headings: Array.prototype.slice.call(document.querySelectorAll('#cvPaper h2')).map(function (h) { return h.innerText; }),
      orderRows: Array.prototype.slice.call(document.querySelectorAll('[data-sec]')).map(function (x) { return x.getAttribute('data-sec'); }),
      tpl: document.querySelector('.cv-paper').className,
      docxBtn: !!document.getElementById('docxBtn')
    };
  });
  // تغيير القالب
  await p.evaluate(function () { document.querySelector('[name=tpl][value="2"]').click(); });
  await sleep(400);
  out.template = await p.evaluate(function () { return { cls: document.querySelector('.cv-paper').className, stored: localStorage.getItem('wz-cv-template') }; });
  await p.evaluate(function () { document.querySelector('[name=tpl][value="1"]').click(); });
  await sleep(300);
  // ترتيب مع حجب الطلب: مفيش حفظ + الشاشة ترجع
  const flags = { block: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.block && r.method() === 'PATCH' && /\/api\/me\/profile/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  const prevOrder = await p.evaluate(function () { return Array.prototype.slice.call(document.querySelectorAll('[data-sec]')).map(function (x) { return x.getAttribute('data-sec'); }); });
  await p.evaluate(function () { document.querySelector('[data-down="0"]').click(); });
  await sleep(1500);
  out.orderFail = await p.evaluate(async function (prev) {
    const now = Array.prototype.slice.call(document.querySelectorAll('[data-sec]')).map(function (x) { return x.getAttribute('data-sec'); });
    const prof = await window.__j('/api/me/profile');
    return { toast: window.__toast(), reverted: JSON.stringify(now) === JSON.stringify(prev), server: (prof.d.user || {}).cvSections };
  }, prevOrder);
  flags.block = false;
  // تنزيل Word
  fs.readdirSync(DL).forEach(function (f) { fs.unlinkSync(DL + '/' + f); });
  await p.evaluate(function () { document.getElementById('docxBtn').click(); });
  await sleep(2500);
  out.docx = { toast: await p.evaluate(function () { return window.__toast(); }), files: fs.readdirSync(DL), url: p.url() };
  const f0 = out.docx.files[0];
  if (f0) {
    const buf = fs.readFileSync(DL + '/' + f0);
    out.docx.bytes = buf.length;
    out.docx.head = buf.slice(0, 2).toString();
  }
  await p.screenshot({ path: SHOTS + '/1-cv.png' });
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
