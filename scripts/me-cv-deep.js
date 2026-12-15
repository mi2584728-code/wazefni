// me-cv-deep.js — تدقيق /me/cv: الترتيب (نجاح/فشل)، تنزيل Word، التصدير HTML، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3710';
const SHOTS = process.env.SHOTS || '/tmp/shots-cv';
const DL = '/tmp/dl-cv';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const out = {};
  global.__out = out;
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
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  out.login = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const prof = await window.__j('/api/me/profile');
    return { s: r.s, sections: (prof.d.user || {}).cvSections };
  });
  await p.goto(BASE + '/me/cv', { waitUntil: 'networkidle2' });
  await sleep(900);
  out.render = await p.evaluate(function () {
    return {
      paper: !!document.getElementById('cvPaper'),
      orderRows: document.querySelectorAll('[data-sec]').length,
      headings: Array.prototype.slice.call(document.querySelectorAll('#cvPaper h2')).map(function (h) { return h.innerText; }),
      docxBtn: !!document.getElementById('docxBtn'),
      tpl: document.querySelector('.cv-paper').className
    };
  });
  await p.screenshot({ path: SHOTS + '/1-cv.png' });

  // ترتيب: نجاح
  const firstBefore = await p.evaluate(function () { return document.querySelector('[data-sec]').getAttribute('data-sec'); });
  await p.evaluate(function () { document.querySelector('[data-down="0"]').click(); });
  await sleep(1500);
  out.orderOk = await p.evaluate(async function () {
    const prof = await window.__j('/api/me/profile');
    return { toast: window.__toast(), server: (prof.d.user || {}).cvSections, firstRow: document.querySelector('[data-sec]').getAttribute('data-sec') };
  });
  out.firstBefore = firstBefore;

  // ترتيب: فشل → الشاشة ترجع
  await p.setRequestInterception(true);
  const flags = { block: false };
  p.on('request', function (r) {
    if (flags.block && r.method() === 'PATCH' && /\/api\/me\/profile/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  const beforeFail = await p.evaluate(function () { return Array.prototype.slice.call(document.querySelectorAll('[data-sec]')).map(function (x) { return x.getAttribute('data-sec'); }); });
  await p.evaluate(function () { document.querySelector('[data-up="1"]').click(); });
  await sleep(1500);
  out.orderFail = await p.evaluate(async function (prev) {
    const now = Array.prototype.slice.call(document.querySelectorAll('[data-sec]')).map(function (x) { return x.getAttribute('data-sec'); });
    const prof = await window.__j('/api/me/profile');
    return { toast: window.__toast(), reverted: JSON.stringify(now) === JSON.stringify(prev), now: now, server: (prof.d.user || {}).cvSections };
  }, beforeFail);
  flags.block = false;

  // تنزيل Word
  await p.evaluate(function () { document.getElementById('docxBtn').click(); });
  await sleep(2200);
  out.docx = { toast: await p.evaluate(function () { return window.__toast(); }), files: fs.readdirSync(DL), url: p.url() };
  const dx = out.docx.files.filter(function (f) { return /\.docx$/i.test(f); })[0];
  if (dx) out.docx.size = fs.statSync(DL + '/' + dx).size;

  // تصدير HTML
  await p.evaluate(function () { document.getElementById('downloadHtml').click(); });
  await sleep(1500);
  out.html = { toast: await p.evaluate(function () { return window.__toast(); }), files: fs.readdirSync(DL) };

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
