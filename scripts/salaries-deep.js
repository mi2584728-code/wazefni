// salaries-deep.js — تدقيق /salaries: الترتيب، الحاسبة، الفاليديشن، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3660';
const SHOTS = process.env.SHOTS || '/tmp/shots-sal';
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
  out.api = await page.evaluate(async function () {
    const r = await window.__j('/api/insights/salaries-by-city');
    return { s: r.s, cities: (r.d.cities || []).map(function (c) { return c.city + ':' + c.average + ':' + c.jobs; }), remote: r.d.remote };
  });

  await page.goto(BASE + '/salaries', { waitUntil: 'networkidle2' });
  await sleep(800);
  const readRows = function () {
    return Array.prototype.slice.call(document.querySelectorAll('#cityList a')).map(function (a) {
      return { city: (a.querySelector('strong') || {}).innerText, avg: a.getAttribute('data-avg'), jobs: a.getAttribute('data-jobs'), money: (a.querySelectorAll('strong')[1] || {}).innerText };
    });
  };
  out.initial = await page.evaluate(readRows);
  out.selectDefault = await page.evaluate(function () { return document.getElementById('citySort').value; });
  await page.screenshot({ path: SHOTS + '/1-list.png' });

  // ترتيب الأقل راتباً
  await page.select('#citySort', 'low');
  await sleep(500);
  out.sortedLow = await page.evaluate(readRows);
  out.urlLow = page.url();
  out.toastLow = await page.evaluate(function () { return window.__toast(); });

  // ترتيب الأكتر إعلانات
  await page.select('#citySort', 'jobs');
  await sleep(400);
  out.sortedJobs = await page.evaluate(readRows);

  // الترتيب بيفضل بعد التحديث
  await page.goto(BASE + '/salaries?sort=jobs', { waitUntil: 'networkidle2' });
  await sleep(700);
  out.afterReload = {
    select: await page.evaluate(function () { return document.getElementById('citySort').value; }),
    rows: await page.evaluate(readRows)
  };

  // الحاسبة: قيمة افتراضية
  await page.evaluate(function () { document.getElementById('estBtn').click(); });
  await sleep(1500);
  out.calcDefault = await page.evaluate(function () {
    const box = document.getElementById('estResult');
    return { text: box.innerText.replace(/\s+/g, ' ').slice(0, 220), hasStats: box.querySelectorAll('.stat').length };
  });
  await page.screenshot({ path: SHOTS + '/2-calc.png' });

  // سنين خبرة 999 → رسالة فاليديشن من غير طلب
  const before = await page.evaluate(function () { return document.getElementById('estResult').innerText; });
  await page.evaluate(function () { document.getElementById('estYears').value = '999'; document.getElementById('estBtn').click(); });
  await sleep(600);
  out.yearsInvalid = await page.evaluate(function () {
    return { text: document.getElementById('estResult').innerText.replace(/\s+/g, ' ').slice(0, 90), sameAsBefore: document.getElementById('estResult').innerText === arguments[0] };
  }, before);

  // سنين خبرة فاضية
  await page.evaluate(function () { document.getElementById('estYears').value = ''; document.getElementById('estBtn').click(); });
  await sleep(500);
  out.yearsEmpty = await page.evaluate(function () { return document.getElementById('estResult').innerText.replace(/\s+/g, ' ').slice(0, 90); });

  // قيمة شرعية بعد المرفوض
  await page.evaluate(function () { document.getElementById('estYears').value = '6'; document.getElementById('estBtn').click(); });
  await sleep(1500);
  out.yearsValid = await page.evaluate(function () {
    const box = document.getElementById('estResult');
    return { stats: box.querySelectorAll('.stat').length, text: box.innerText.replace(/\s+/g, ' ').slice(0, 200) };
  });
  await page.screenshot({ path: SHOTS + '/3-valid.png' });

  // فلتر مهارة مش موجودة
  await page.evaluate(function () { document.getElementById('estSkill').value = 'zzzz'; document.getElementById('estBtn').click(); });
  await sleep(1500);
  out.skillNone = await page.evaluate(function () { return document.getElementById('estResult').innerText.replace(/\s+/g, ' ').slice(0, 120); });

  // فشل تحميل الصفحة + «جرّب تاني»
  await page.setRequestInterception(true);
  let block = true;
  page.on('request', function (r) {
    if (block && /\/api\/insights\/salaries-by-city/.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.goto(BASE + '/salaries', { waitUntil: 'networkidle2' });
  await sleep(900);
  out.loadFail = await page.evaluate(function () {
    return { retry: !!document.getElementById('salRetry'), text: document.querySelector('#main').innerText.replace(/\s+/g, ' ').slice(0, 90) };
  });
  block = false;
  await page.evaluate(function () { document.getElementById('salRetry').click(); });
  await sleep(1400);
  out.retryAfter = await page.evaluate(function () { return { rows: document.querySelectorAll('#cityList a').length }; });
  await page.setRequestInterception(false);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
