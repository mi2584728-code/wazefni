// emp-jobs-deep.js — /employer/jobs: الإعلان المجدول، أزرار النشر/القفل/النسخ/الحذف
// مع الفشل، عدّاد السحب مع القفل، الحفاظ على التاب، والحالة الفاضية للفلتر
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3617';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-jobs';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push('PAGEERROR: ' + e.message); });
  p.on('console', function (m) { if (m.type() === 'error') errs.push('CONSOLE: ' + m.text().slice(0, 200)); });
  await p.setViewport({ width: 1400, height: 1000 });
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
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const list = await window.__j('/api/employer/jobs');
    const jobs = (list.d || {}).jobs || [];
    const base = jobs[0] || {};
    // إعلان مجدول + إعلان مسودة للتجربة
    const payload = {
      title: 'إعلان مجدول للتجربة', dept: base.dept || 'تقنية', city: base.city || 'الإسكندرية',
      workMode: base.workMode || 'onsite', type: base.type || 'full', seniority: base.seniority || 'mid',
      education: base.education || 'bachelor', summary: 'ملخص تجربة', description: 'وصف تجربة للاختبار',
      salaryMin: 10000, salaryMax: 20000, skills: ['javascript'], status: 'scheduled',
      publishAt: new Date(Date.now() + 3 * 86400000).toISOString()
    };
    const made = await window.__j('/api/jobs', { method: 'POST', body: JSON.stringify(payload) });
    const draft = await window.__j('/api/jobs', { method: 'POST', body: JSON.stringify(Object.assign({}, payload, { title: 'مسودة للتجربة', status: 'draft', publishAt: null })) });
    return { counts: (list.d || {}).counts, n: jobs.length, made: made.s, madeStatus: made.d && made.d.job ? made.d.job.status : null, draft: draft.s };
  });

  await p.goto(BASE + '/employer/jobs', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  out.ui = await p.evaluate(function () {
    return {
      counts: (document.querySelector('h1') && document.querySelector('h1').parentElement.querySelector('p').innerText) || '',
      tabs: Array.prototype.slice.call(document.querySelectorAll('#jobTabs button')).map(function (x) { return x.innerText.trim(); }),
      cards: document.querySelectorAll('#jobsTable .card').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#jobsTable .chip')).map(function (x) { return x.innerText.trim(); })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // تاب المجدولة
  const hasScheduled = await p.evaluate(function () { return !!document.querySelector('[data-f="scheduled"]'); });
  if (hasScheduled) {
    await p.click('[data-f="scheduled"]');
    await sleep(400);
    out.scheduledTab = await p.evaluate(function () {
      return { cards: document.querySelectorAll('#jobsTable .card').length, chips: Array.prototype.slice.call(document.querySelectorAll('#jobsTable .chip')).map(function (x) { return x.innerText.trim(); }) };
    });
  }

  // الحفاظ على التاب: نروح «مسودات» ونعمل نشر للمسودة
  await p.click('[data-f="draft"]');
  await sleep(400);
  out.draftTab = await p.evaluate(function () { return { cards: document.querySelectorAll('#jobsTable .card').length }; });
  await p.evaluate(function () {
    const cards = Array.prototype.slice.call(document.querySelectorAll('#jobsTable .card'));
    const target = cards.filter(function (c) { return c.innerText.indexOf('مسودة للتجربة') !== -1; })[0];
    if (target) target.querySelector('[data-status]').click();
  });
  await sleep(1800);
  out.afterPublish = await p.evaluate(function () {
    return {
      toast: window.__toast(),
      activeTab: (document.querySelector('#jobTabs button.active') || {}).innerText || '',
      cards: document.querySelectorAll('#jobsTable .card').length,
      empty: (document.querySelector('#jobsTable .empty') || {}).innerText || ''
    };
  });
  await p.screenshot({ path: SHOTS + '/2-after-publish.png', fullPage: false });

  // القفل: بياخد معاه طلبات مسحوبة
  await p.click('[data-f="published"]');
  await sleep(400);
  const pubBefore = await p.evaluate(function () { return document.querySelectorAll('#jobsTable .card').length; });
  await p.evaluate(function () {
    const cards = Array.prototype.slice.call(document.querySelectorAll('#jobsTable .card'));
    const target = cards.filter(function (c) { return c.querySelector('[data-to="closed"]'); })[0];
    if (target) target.querySelector('[data-to="closed"]').click();
  });
  await sleep(700);
  await p.evaluate(function () { const b = document.querySelector('[data-yes]'); if (b) b.click(); });
  await sleep(1800);
  out.close = await p.evaluate(function () {
    return { toast: window.__toast(), activeTab: (document.querySelector('#jobTabs button.active') || {}).innerText || '', cards: document.querySelectorAll('#jobsTable .card').length };
  });
  out.close.before = pubBefore;

  // القفل لما يكون فيه طلبات مسحوبة: التوست بيقول العدد
  out.withdraw = await p.evaluate(async function () {
    const apps = await window.__j('/api/employer/applicants');
    const rows = (apps.d || {}).applicants || [];
    const target = rows.filter(function (a) { return ['applied', 'screening', 'shortlisted'].indexOf(a.status) !== -1; })[0];
    if (!target) return null;
    const list = await window.__j('/api/employer/jobs');
    const jobs = (list.d || {}).jobs || [];
    const job = jobs.filter(function (j) { return j.id === target.jobId; })[0];
    return job ? { id: job.id, status: job.status, applicantStatus: target.status } : null;
  });
  if (out.withdraw) {
    await p.click('[data-f="all"]');
    await sleep(400);
    await p.evaluate(function (id) {
      const cards = Array.prototype.slice.call(document.querySelectorAll('#jobsTable .card'));
      const t = cards.filter(function (c) { return c.innerHTML.indexOf(id) !== -1; })[0];
      if (t) t.querySelector('[data-to="closed"]').click();
    }, out.withdraw.id);
    await sleep(700);
    await p.evaluate(function () { const b = document.querySelector('[data-yes]'); if (b) b.click(); });
    await sleep(1800);
    out.withdraw.toast = await p.evaluate(function () { return window.__toast(); });
  }

  // فشل إجراء: حجب طلب النسخ → توست عربي والزرار يرجع شغال
  const flags = { block: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.block && /\/duplicate$/.test(r.url())) return r.abort();
    if (flags.blockList && /\/api\/employer\/jobs$/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  await p.evaluate(function () { document.querySelector('[data-dup]').click(); });
  await sleep(1500);
  out.dupFail = await p.evaluate(function () {
    return { toast: window.__toast(), disabled: document.querySelector('[data-dup]') ? document.querySelector('[data-dup]').disabled : null };
  });
  flags.block = false;
  await p.evaluate(function () { document.querySelector('[data-dup]').click(); });
  await sleep(1800);
  out.dupOk = await p.evaluate(function () { return { toast: window.__toast(), cards: document.querySelectorAll('#jobsTable .card').length }; });

  // فشل تحميل الصفحة
  flags.blockList = true;
  await p.goto(BASE + '/employer/jobs?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(400);
  out.loadFail = await p.evaluate(function () { return { retry: !!document.getElementById('jobsRetry'), text: (document.body.innerText || '').slice(0, 70) }; });
  flags.blockList = false;

  out.errors = errs.slice(0, 6);
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
