// public-profile-deep.js — تدقيق /p/:id: لينك غلط، الروابط، أقسام مخفية، مقيّد، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3670';
const SHOTS = process.env.SHOTS || '/tmp/shots-pf';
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

  // 1) لينك ملف مش موجود (زائر مش مسجل)
  await page.goto(BASE + '/p/usr-does-not-exist', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.notFound = await page.evaluate(function () {
    return { text: document.querySelector('#main').innerText.replace(/\s+/g, ' ').slice(0, 140), jobs: !!document.querySelector('a[href="/jobs"]') };
  });
  await page.screenshot({ path: SHOTS + '/1-notfound.png' });

  // 2) ملف حقيقي كزائر: لازم يظهر الروابط
  out.anon = await page.evaluate(async function () {
    const r = await window.__j('/api/p/usr-seeker-1');
    return { s: r.s, links: (r.d.profile || {}).links, contact: (r.d.profile || {}).contact };
  });
  await page.goto(BASE + '/p/usr-seeker-1', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.anonView = await page.evaluate(function () {
    const m = document.querySelector('#main');
    const linkEls = Array.prototype.slice.call(m.querySelectorAll('a[target="_blank"]')).map(function (a) { return a.innerText + ' → ' + a.getAttribute('href'); });
    return {
      name: (m.querySelector('h1') || {}).innerText,
      chips: Array.prototype.slice.call(m.querySelectorAll('.chip')).map(function (c) { return c.innerText; }).slice(0, 6),
      linkEls: linkEls,
      hasLinksCard: /روابط/.test(m.innerText),
      contactShown: /@/.test(m.innerText),
      restrictedNote: /مقيّد/.test(m.innerText)
    };
  });
  await page.screenshot({ path: SHOTS + '/2-anon.png' });

  // 3) صاحب الملف نفسه: أقسام مخفية
  await page.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
  });
  await page.goto(BASE + '/p/usr-seeker-1', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.ownerView = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { hiddenNote: (m.innerText.match(/أقسام مخفية[^\n]*/) || [''])[0], contactShown: /@/.test(m.innerText) };
  });

  // 3ب) أقسام مخفية: نضيفها مؤقتًا من الـAPI ونرجّعها زي ما كانت
  out.hiddenSections = await page.evaluate(async function () {
    const before = await window.__j('/api/me/profile');
    const orig = (before.d.user || before.d.profile || {}).hiddenSections || [];
    const r = await window.__j('/api/me/profile', { method: 'PATCH', body: JSON.stringify({ hiddenSections: orig.concat(['skills', 'links']) }) });
    return { orig: orig, s: r.s, msg: r.d.message };
  });
  await page.goto(BASE + '/p/usr-seeker-1', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.hiddenNote = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { note: (m.innerText.match(/أقسام مخفية[^\n]*/) || [''])[0], skillsCard: /المهارات/.test(m.innerText), linksCard: /روابط/.test(m.innerText) };
  });
  await page.screenshot({ path: SHOTS + '/4-hidden.png' });
  out.hiddenRestore = await page.evaluate(async function (orig) {
    const r = await window.__j('/api/me/profile', { method: 'PATCH', body: JSON.stringify({ hiddenSections: orig }) });
    const after = await window.__j('/api/me/profile');
    const now = (after.d.user || after.d.profile || {}).hiddenSections || [];
    return { s: r.s, now: now, same: JSON.stringify(now) === JSON.stringify(orig) };
  }, out.hiddenSections.orig);

  // 4) صاحب عمل مقيّد (hiddenFrom) — نظبطها من الـAPI
  out.restricted = await page.evaluate(async function () {
    // نسجّل خروج ونعدّل ملف أحمد من حسابه: hiddenFrom فيه صاحب العمل التجريبي
    const emp = await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const empId = (emp.d.user || {}).id;
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const before = await window.__j('/api/me/profile');
    const beforeHiddenFrom = (before.d.user || before.d.profile || {}).hiddenFrom || [];
    const patch = await window.__j('/api/me/profile', { method: 'PATCH', body: JSON.stringify({ hiddenFrom: beforeHiddenFrom.concat([empId]) }) });
    return { empId: empId, patchStatus: patch.s, beforeHiddenFrom: beforeHiddenFrom, msg: patch.d.message };
  });
  // نشوف الملف كصاحب العمل
  await page.evaluate(async function () {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
  });
  await page.goto(BASE + '/p/usr-seeker-1', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.restrictedView = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { note: (m.innerText.match(/مقيّد[^\n]*/) || [''])[0], hasBio: /نبذة/.test(m.innerText), hasExp: /الخبرة/.test(m.innerText) };
  });
  await page.screenshot({ path: SHOTS + '/3-restricted.png' });
  // نرجّع القيمة الأصلية بالظبط
  out.restore = await page.evaluate(async function (orig) {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const r = await window.__j('/api/me/profile', { method: 'PATCH', body: JSON.stringify({ hiddenFrom: orig }) });
    const after = await window.__j('/api/me/profile');
    const now = (after.d.user || after.d.profile || {}).hiddenFrom || [];
    return { s: r.s, now: now, same: JSON.stringify(now) === JSON.stringify(orig) };
  }, out.restricted.beforeHiddenFrom);

  // 5) فشل تحميل الملف + «جرّب تاني»
  await page.setRequestInterception(true);
  let block = true;
  page.on('request', function (r) {
    if (block && /\/api\/p\//.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.goto(BASE + '/p/usr-seeker-2', { waitUntil: 'networkidle2' });
  await sleep(900);
  out.loadFail = await page.evaluate(function () {
    return { retry: !!document.getElementById('pfRetry'), text: document.querySelector('#main').innerText.replace(/\s+/g, ' ').slice(0, 90) };
  });
  block = false;
  await page.evaluate(function () { document.getElementById('pfRetry').click(); });
  await sleep(1400);
  out.retryAfter = await page.evaluate(function () { return { name: (document.querySelector('#main h1') || {}).innerText }; });
  await page.setRequestInterception(false);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
