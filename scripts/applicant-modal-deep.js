// applicant-modal-deep.js — تدقيق مودال المتقدم: النجمة، التمييز، الملاحظات، النقل، الرفض، الرسائل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3700';
const SHOTS = process.env.SHOTS || '/tmp/shots-modal';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await page.evaluate(async function () { await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) }); });
  await page.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2' });
  await sleep(800);

  // افتح مودال أول متقدم
  out.open = await page.evaluate(function () {
    document.querySelector('[data-open]').click();
    return { id: document.querySelector('[data-open]').getAttribute('data-open') };
  });
  await sleep(700);
  out.modal = await page.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    return {
      open: !!box,
      hasStars: document.querySelectorAll('[data-star]').length,
      stages: Array.prototype.slice.call(document.querySelectorAll('[data-stage]')).map(function (b) { return b.innerText; }),
      yearsChip: (txt.match(/سنوات خبرة|سنة خبرة|مفيش خبرة مكتوبة/) || [''])[0],
      undefinedLeak: /undefined/.test(txt),
      emptyChips: Array.prototype.slice.call(document.querySelectorAll('[class*=modal] .chip')).filter(function (c) { return !c.innerText.trim(); }).length
    };
  });
  await page.screenshot({ path: SHOTS + '/1-modal.png' });

  // نجمة
  await page.evaluate(function () { document.querySelector('[data-star="4"]').click(); });
  await sleep(1200);
  out.rating = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), rating: a && a.rating };
  }, out.open.id);

  // تمييز
  await page.evaluate(function () { document.querySelector('[data-open]').click(); });
  await sleep(600);
  await page.evaluate(function () { document.querySelector('[data-starflag]').click(); });
  await sleep(1200);
  out.star = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), starred: a && a.starred };
  }, out.open.id);

  // ملاحظات + فشل الحفظ
  await page.evaluate(function () { document.querySelector('[data-open]').click(); });
  await sleep(600);
  const flags = { patchBlock: false };
  await page.setRequestInterception(true);
  page.on('request', function (r) {
    if (flags.patchBlock && r.method() === 'PATCH' && /\/api\/applications\//.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.patchBlock = true;
  await page.evaluate(function () {
    document.querySelector('#notes').value = 'ملاحظة مهمة';
    document.querySelector('#saveNotes').click();
  });
  await sleep(1200);
  out.notesFail = await page.evaluate(function () {
    return { toast: window.__toast(), btnDisabled: document.getElementById('saveNotes').disabled, stillOpen: !!document.getElementById('notes') };
  });
  flags.patchBlock = false;
  await page.evaluate(function () { document.querySelector('#saveNotes').click(); });
  await sleep(1200);
  out.notesOk = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), notes: a && a.notes };
  }, out.open.id);
  await page.screenshot({ path: SHOTS + '/2-notes.png' });

  // رفض: لازم تأكيد
  await page.evaluate(function () { document.querySelector('[data-open]').click(); });
  await sleep(700);
  await page.evaluate(function () {
    const b = Array.prototype.slice.call(document.querySelectorAll('[data-stage]')).filter(function (x) { return x.getAttribute('data-stage') === 'rejected'; })[0];
    if (b) b.click();
  });
  await sleep(700);
  out.rejectConfirm = await page.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    const cancel = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (x) { return x.innerText.trim() === 'إلغاء'; })[0];
    if (cancel) cancel.click();
    return { text: (txt.match(/رفض المتقدم[^إ]*/) || [''])[0].slice(0, 110), cancelled: !!cancel };
  });
  await sleep(500);
  out.rejectAfterCancel = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { status: a && a.status };
  }, out.open.id);

  // نقل شرعي (لمرحلة تالية)
  await page.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const b = Array.prototype.slice.call(box.querySelectorAll('[data-stage]')).filter(function (x) { return x.getAttribute('data-stage') !== 'rejected'; })[0];
    if (b) b.click();
  });
  await sleep(1400);
  out.move = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), status: a && a.status };
  }, out.open.id);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
