// emp-compare-deep.js — تدقيق /employer/compare: النسب، شيل متقدم، أكتر من 4، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3630';
const SHOTS = process.env.SHOTS || '/tmp/shots-cmp';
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

  out.setup = await page.evaluate(async function () {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const apps = (await window.__j('/api/employer/applicants')).d.applicants || [];
    const seen = {};
    const picks = [];
    apps.forEach(function (a) { if (!seen[a.userId]) { seen[a.userId] = 1; picks.push(a); } });
    return { count: picks.length, ids: picks.map(function (a) { return a.id; }), names: picks.map(function (a) { return a.name; }), years: picks.map(function (a) { return a.years; }) };
  });
  const ids = out.setup.ids;

  // ---------- 1) ثلاث متقدمين: النسب لازم تطابق أعلى درجة في كل معيار ----------
  await page.goto(BASE + '/employer/compare?ids=' + ids.slice(0, 3).join(','), { waitUntil: 'networkidle2' });
  await sleep(800);
  out.table = await page.evaluate(async function (list) {
    const rows = Array.prototype.slice.call(document.querySelectorAll('#main table tbody tr'));
    const api = (await window.__j('/api/employer/compare?ids=' + list.join(','))).d;
    const PART_MAX = { total: 100, skills: 50, years: 20, education: 10, location: 10, profile: 10 };
    const expect = {};
    ['total', 'skills', 'years', 'education', 'location', 'profile'].forEach(function (k) {
      expect[k] = api.candidates.map(function (c) {
        const raw = k === 'total' ? (c.match ? c.match.total : 0) : ((c.match && c.match.parts) ? (c.match.parts[k] || 0) : 0);
        return Math.round((raw / (PART_MAX[k] || 100)) * 100) + '%';
      });
    });
    const readRow = function (label) {
      const r = rows.filter(function (x) { return x.querySelector('td') && x.querySelector('td').innerText.trim() === label; })[0];
      return r ? Array.prototype.slice.call(r.querySelectorAll('td')).slice(1).map(function (t) { return t.innerText.trim(); }) : null;
    };
    return {
      labels: rows.map(function (r) { return (r.querySelector('td') || {}).innerText; }),
      scores: readRow('درجة التوافق'), skills: readRow('المهارات'), yearsMatch: readRow('مطابقة الخبرة'),
      locationMatch: readRow('مطابقة الموقع'), profile: readRow('اكتمال الملف'), stage: readRow('المرحلة'),
      expYears: readRow('سنين الخبرة'),
      expect: expect,
      note: (document.querySelector('#main p.small.muted.mt-2') || {}).innerText || '',
      dropBtns: document.querySelectorAll('[data-drop]').length,
      heads: Array.prototype.slice.call(document.querySelectorAll('#main thead th')).map(function (t) { return t.innerText.replace(/\s+/g, ' ').trim(); })
    };
  }, ids.slice(0, 3));
  await page.screenshot({ path: SHOTS + '/1-table.png' });

  // ---------- 2) شيل متقدم ----------
  const dropId = ids[2];
  await page.evaluate(function (id) { document.querySelector('[data-drop="' + id + '"]').click(); }, dropId);
  await sleep(900);
  out.afterDrop = await page.evaluate(function () {
    return {
      url: location.pathname + location.search,
      cols: document.querySelectorAll('#main thead th').length - 1,
      dropBtns: document.querySelectorAll('[data-drop]').length,
      hasDropped: !!document.querySelector('[data-drop="' + location.search + '"]')
    };
  });
  await page.screenshot({ path: SHOTS + '/2-dropped.png' });
  // شيل كمان واحد → أقل من اتنين
  const dropId2 = ids[0];
  await page.evaluate(function (id) { const b = document.querySelector('[data-drop="' + id + '"]'); if (b) b.click(); }, dropId2);
  await sleep(800);
  out.afterDropTwo = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { url: location.pathname + location.search, text: m.innerText.replace(/\s+/g, ' ').slice(0, 120) };
  });

  // ---------- 3) خمسة في اللينك: واحد بيتشال بلسان ----------
  out.five = { ids: ids.length };
  {
    const five = ids.slice(0, 3).concat(['app-0000000000000000', 'app-1111111111111111']);
    await page.goto(BASE + '/employer/compare?ids=' + five.join(','), { waitUntil: 'networkidle2' });
    await sleep(800);
    out.fiveView = await page.evaluate(function () {
      const m = document.querySelector('#main');
      return {
        cols: document.querySelectorAll('#main thead th').length - 1,
        notice: (m.innerText.match(/اتشال[^\n]*/) || [''])[0]
      };
    });
    await page.screenshot({ path: SHOTS + '/3-five.png' });
  }
  if (false) {
    await page.goto(BASE + '/employer/compare?ids=' + ids.slice(0, 5).join(','), { waitUntil: 'networkidle2' });
    await sleep(800);
    out.fiveView = await page.evaluate(function () {
      const m = document.querySelector('#main');
      return {
        cols: document.querySelectorAll('#main thead th').length - 1,
        notice: (m.innerText.match(/اتشال[^\n]*/) || [''])[0]
      };
    });
    await page.screenshot({ path: SHOTS + '/3-five.png' });
  }

  // ---------- 4) فشل التحميل: زرار «جرّب تاني» ----------
  await page.setRequestInterception(true);
  let block = true;
  page.on('request', function (r) {
    if (block && /\/api\/employer\/compare/.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.goto(BASE + '/employer/compare?ids=' + ids.slice(0, 2).join(','), { waitUntil: 'networkidle2' });
  await sleep(900);
  out.loadFail = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { retry: !!document.querySelector('#cmpRetry'), text: m.innerText.replace(/\s+/g, ' ').slice(0, 90) };
  });
  block = false;
  await page.evaluate(function () { const b = document.querySelector('#cmpRetry'); if (b) b.click(); });
  await sleep(1200);
  out.retryAfter = await page.evaluate(function () {
    return { table: !!document.querySelector('#main table'), cols: document.querySelectorAll('#main thead th').length - 1 };
  });
  await page.setRequestInterception(false);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
