// me-activity-deep.js — تدقيق /me/activity: الفلاتر، العدادات، رسالة القسم الفاضي، أكشنات عربية، فشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3640';
const SHOTS = process.env.SHOTS || '/tmp/shots-act';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
  });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  out.setup = await page.evaluate(async function () {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'seeker' }) });
    // نشاط حقيقي: تقديم على وظيفة + تحديث الملف + إشعار
    const jobs = (await window.__j('/api/jobs?limit=5')).d.jobs || [];
    const applied = [];
    for (let i = 0; i < Math.min(2, jobs.length); i++) {
      const r = await window.__j('/api/jobs/' + jobs[i].id + '/apply', { method: 'POST', body: JSON.stringify({ coverLetter: 'تجربة نشاط' }) });
      applied.push({ job: jobs[i].title, s: r.s, msg: r.d.message });
    }
    const prof = await window.__j('/api/me/profile', { method: 'PATCH', body: JSON.stringify({ headline: 'مطور واجهات' }) });
    const act = (await window.__j('/api/me/activity')).d;
    return { applied: applied, profile: prof.s, total: act.total, counts: act.counts, shown: (act.activity || []).length, limit: act.limit };
  });

  await page.goto(BASE + '/me/activity', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.render = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return {
      chips: Array.prototype.slice.call(m.querySelectorAll('[data-actfilter]')).map(function (b) { return b.innerText.replace(/\s+/g, ' ').trim(); }),
      items: m.querySelectorAll('[data-acttype]').length,
      englishLeak: /[a-z_]{4,}/.test(m.innerText.replace(/[\u0600-\u06FF]/g, ' ')),
      leakSample: (m.innerText.match(/[a-z_]{4,}/g) || []).slice(0, 5),
      emptyMsg: (document.getElementById('actEmptyFilter') || {}).innerText || '',
      emptyHidden: document.getElementById('actEmptyFilter') ? document.getElementById('actEmptyFilter').classList.contains('hidden') : null,
      truncated: (m.innerText.match(/بنتعرض[^\n]*/) || [''])[0]
    };
  });
  await page.screenshot({ path: SHOTS + '/1-all.png' });

  // فلتر «حساب»
  await page.evaluate(function () { document.querySelector('[data-actfilter="account"]').click(); });
  await sleep(400);
  out.filterAccount = await page.evaluate(function () {
    const m = document.querySelector('#main');
    const visible = Array.prototype.slice.call(m.querySelectorAll('[data-acttype]')).filter(function (li) { return !li.classList.contains('hidden'); });
    return {
      url: location.search,
      visible: visible.length,
      types: visible.map(function (li) { return li.getAttribute('data-acttype'); }),
      emptyMsg: (document.getElementById('actEmptyFilter') || {}).innerText || '',
      emptyHidden: (document.getElementById('actEmptyFilter') || { classList: { contains: function () { return null; } } }).classList.contains('hidden'),
      text: visible.slice(0, 3).map(function (li) { return li.innerText.replace(/\s+/g, ' ').slice(0, 80); })
    };
  });
  await page.screenshot({ path: SHOTS + '/2-account.png' });

  // فلتر ليه صفر أحداث: «إشعارات» لو مفيش
  out.filterNotif = await page.evaluate(function () {
    document.querySelector('[data-actfilter="notification"]').click();
    const m = document.querySelector('#main');
    const visible = Array.prototype.slice.call(m.querySelectorAll('[data-acttype]')).filter(function (li) { return !li.classList.contains('hidden'); });
    const el = document.getElementById('actEmptyFilter');
    return { visible: visible.length, emptyMsg: el ? el.innerText : '', emptyHidden: el ? el.classList.contains('hidden') : null, url: location.search };
  });
  await page.screenshot({ path: SHOTS + '/3-notif.png' });

  // الفلتر بيفضل بعد التحديث
  await page.reload({ waitUntil: 'networkidle2' });
  await sleep(700);
  out.afterReload = await page.evaluate(function () {
    const m = document.querySelector('#main');
    const brand = m.querySelector('[data-actfilter].chip-brand');
    const visible = Array.prototype.slice.call(m.querySelectorAll('[data-acttype]')).filter(function (li) { return !li.classList.contains('hidden'); });
    return { url: location.search, activeChip: brand ? brand.innerText.trim() : '', visible: visible.length };
  });

  // فشل التحميل + «جرّب تاني»
  await page.setRequestInterception(true);
  let block = true;
  page.on('request', function (r) {
    if (block && /\/api\/me\/activity/.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.goto(BASE + '/me/activity', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.loadFail = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { retry: !!document.getElementById('actRetry'), text: m.innerText.replace(/\s+/g, ' ').slice(0, 80) };
  });
  block = false;
  await page.evaluate(function () { const b = document.getElementById('actRetry'); if (b) b.click(); });
  await sleep(1200);
  out.retryAfter = await page.evaluate(function () { return { items: document.querySelectorAll('[data-acttype]').length }; });

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
