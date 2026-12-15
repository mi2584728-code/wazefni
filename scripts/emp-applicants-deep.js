// emp-applicants-deep.js — تدقيق /employer/applicants: التحميل، الفلتر الفاضي، التحديد المخفي، النقل الجماعي
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3690';
const SHOTS = process.env.SHOTS || '/tmp/shots-app';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1400, height: 1000 });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  out.login = await page.evaluate(async function () {
    const r = await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const a = await window.__j('/api/employer/applicants');
    return { s: r.s, total: (a.d.applicants || []).length };
  });

  await page.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2' });
  await sleep(900);
  out.render = await page.evaluate(function () {
    return {
      rows: document.querySelectorAll('#appTable tbody tr').length,
      count: (document.getElementById('appCount') || {}).innerText,
      bulkHidden: document.getElementById('bulkBar').classList.contains('hidden')
    };
  });
  await page.screenshot({ path: SHOTS + '/1-list.png' });

  // تحديد صفّين → شريط التحديد
  out.select = await page.evaluate(function () {
    const cbs = Array.prototype.slice.call(document.querySelectorAll('[data-sel]'));
    cbs[0].click(); cbs[1].click();
    return { checked: cbs.filter(function (c) { return c.checked; }).length };
  });
  await sleep(300);
  out.bulkBar = await page.evaluate(function () {
    return {
      hidden: document.getElementById('bulkBar').classList.contains('hidden'),
      count: (document.getElementById('selCount') || {}).innerText,
      hiddenNote: (document.getElementById('selHidden') || {}).innerText,
      hiddenNoteHidden: document.getElementById('selHidden').classList.contains('hidden')
    };
  });

  // فلتر يخفي واحد منهم → لازم يقول إن فيه محدد مش ظاهر
  out.filter = await page.evaluate(async function () {
    const first = document.querySelector('[data-sel]');
    return { firstId: first ? first.getAttribute('data-sel') : null };
  });
  const statuses = await page.evaluate(function () {
    const rows = Array.prototype.slice.call(document.querySelectorAll('#appTable tbody tr'));
    return rows.map(function (r) { return { id: (r.querySelector('[data-sel]') || {}).getAttribute ? r.querySelector('[data-sel]').getAttribute('data-sel') : null, stage: (r.querySelector('td:nth-child(6)') || {}).innerText }; });
  });
  out.rows = statuses;
  // نفلتر على مرحلة مختلفة عن أول صف محدّد
  const otherStage = (statuses[0] && statuses.find(function (r) { return r.stage && r.stage !== statuses[0].stage; })) || null;
  if (otherStage) {
    await page.select('#statusFilter', await page.evaluate(function (label) {
      const opts = Array.prototype.slice.call(document.querySelectorAll('#statusFilter option'));
      const o = opts.filter(function (x) { return x.textContent.trim() === label; })[0];
      return o ? o.value : '';
    }, otherStage.stage));
    await sleep(500);
    out.hiddenSelection = await page.evaluate(function () {
      return {
        note: (document.getElementById('selHidden') || {}).innerText,
        hiddenNoteHidden: document.getElementById('selHidden').classList.contains('hidden'),
        rows: document.querySelectorAll('#appTable tbody tr').length
      };
    });
    await page.screenshot({ path: SHOTS + '/2-hidden-sel.png' });
  }

  // فلتر فاضي تمامًا → رسالة مختلفة + زرار مسح الفلاتر
  await page.evaluate(function () {
    const q = document.getElementById('applicantSearch');
    q.value = 'zzzzzz-not-there';
    q.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await sleep(500);
  out.emptyFiltered = await page.evaluate(function () {
    const box = document.getElementById('appTable');
    return { text: box.innerText.replace(/\s+/g, ' ').slice(0, 90), clear: !!document.getElementById('appClearFilters') };
  });
  await page.evaluate(function () { document.getElementById('appClearFilters').click(); });
  await sleep(500);
  out.afterClear = await page.evaluate(function () {
    return { rows: document.querySelectorAll('#appTable tbody tr').length, searchVal: document.getElementById('applicantSearch').value };
  });

  // النقل الجماعي: مفيش اختيار → رسالة، ومع اختيار → تأكيد ثم نجاح
  out.bulkNoSel = await page.evaluate(async function () {
    // نلغي التحديد
    Array.prototype.slice.call(document.querySelectorAll('[data-sel]')).forEach(function (c) { if (c.checked) c.click(); });
    document.getElementById('bulkStage').value = 'interview';
    document.getElementById('bulkApply').click();
    return { toast: window.__toast() };
  });
  // تحديد صف ونقله مع تأكيد
  const target = await page.evaluate(function () {
    const cb = document.querySelector('[data-sel]');
    cb.click();
    document.getElementById('bulkStage').value = 'interview';
    return { id: cb.getAttribute('data-sel') };
  });
  await sleep(300);
  await page.evaluate(function () { document.getElementById('bulkApply').click(); });
  await sleep(600);
  out.bulkConfirm = await page.evaluate(function () {
    const box = document.querySelector('[class*=modal]');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    const ok = Array.prototype.slice.call(document.querySelectorAll('button')).filter(function (b) { return b.innerText.trim() === 'انقل'; })[0];
    if (ok) ok.click();
    return { modalText: txt.slice(0, 140), found: !!ok };
  });
  await sleep(1600);
  out.bulkDone = await page.evaluate(async function (id) {
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const a = apps.filter(function (x) { return x.id === id; })[0];
    return { toast: window.__toast(), status: a && a.status };
  }, target.id);
  await page.screenshot({ path: SHOTS + '/3-after-bulk.png' });

  // فشل التحميل + جرّب تاني
  await page.setRequestInterception(true);
  let block = true;
  page.on('request', function (r) {
    if (block && /\/api\/employer\/applicants/.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.goto(BASE + '/employer/applicants', { waitUntil: 'networkidle2' });
  await sleep(900);
  out.loadFail = await page.evaluate(function () {
    return { retry: !!document.getElementById('appRetry'), text: document.querySelector('#main').innerText.replace(/\s+/g, ' ').slice(0, 80) };
  });
  block = false;
  await page.evaluate(function () { document.getElementById('appRetry').click(); });
  await sleep(1500);
  out.retryAfter = await page.evaluate(function () { return { rows: document.querySelectorAll('#appTable tbody tr').length }; });
  await page.setRequestInterception(false);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
