// رحلة كاملة: باحث + صاحب عمل + الحدود — مع انتظار أطول للتحميل
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const mainText = p => p.evaluate(() => document.getElementById('main').innerText.replace(/\s+/g, ' '));
const toast = p => p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; });
async function login(p, email, pass) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1200);
  await p.type('#email', email); await p.type('#password', pass);
  await p.click('button[type=submit]'); await sleep(2600);
  return p.evaluate(() => location.pathname);
}
const fails = [];
function check(name, ok, detail) { log((ok ? 'PASS ' : 'FAIL ') + name + (detail ? ' — ' + detail : '')); if (!ok) fails.push(name); }

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const errs = [];
  const p = await b.newPage();
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.setViewport({ width: 1280, height: 1000 });

  // ---------- صاحب عمل: نشر وظيفة ----------
  const emp = await login(p, 'noura@madatech.example', 'demo1234');
  check('employer login lands in employer area', emp.indexOf('/employer') === 0, emp);
  const title = 'وظيفة الرحلة ' + Date.now();
  await p.goto(BASE + '/employer/jobs/new', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2000);
  await p.type('input[name=title]', title);
  await p.type('input[name=city]', 'القاهرة');
  const d = await p.$('textarea[name=description]'); if (d) await d.type('وصف كامل لوظيفة اختبار الرحلة.');
  await p.click('button[type=submit][data-mode=published]'); await sleep(3200);
  check('publish shows success toast', (await toast(p)).indexOf('نشر') !== -1, await toast(p));
  await p.goto(BASE + '/employer/jobs', { waitUntil: 'domcontentloaded' }); await sleep(2600);
  check('new job in employer list', (await mainText(p)).indexOf('وظيفة الرحلة') !== -1);
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded' }); await sleep(3200);
  const pub = await mainText(p);
  check('new job visible on public /jobs', pub.indexOf('وظيفة الرحلة') !== -1, 'cards=' + (await p.$$eval('a[href^="/jobs/"]', a => a.length)));
  await p.screenshot({ path: '/downloads/j-public-new-job.png' });
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'domcontentloaded' }); await sleep(2600);
  check('applicants page renders', (await mainText(p)).length > 120, (await mainText(p)).slice(0, 60));
  const empApply = await (async () => {
    await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded' }); await sleep(2200);
    const h = await p.$eval('a[href^="/jobs/"]', a => a.getAttribute('href'));
    await p.goto(BASE + h, { waitUntil: 'domcontentloaded' }); await sleep(2000);
    return { btn: !!(await p.$('#applyBtn')), owner: (await mainText(p)).indexOf('تعديل الإعلان') !== -1 };
  })();
  check('employer sees no apply button, sees manage link instead', !empApply.btn && empApply.owner, JSON.stringify(empApply));
  try {
    await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 20000 }); await sleep(1800);
    check('employer blocked from /admin', (await mainText(p)).indexOf('مش حساب إدارة') !== -1);
  } catch (e) { check('employer /admin navigation', false, e.message.slice(0, 40)); }

  // ---------- باحث: تقديم كامل ----------
  const sk = await login(p, 'sara@example.com', 'demo1234');
  check('seeker login lands in seeker area', sk.indexOf('/me') === 0, sk);
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded' }); await sleep(2600);
  await p.type('#qInput', 'مطور'); await sleep(1400);
  const n = await p.$$eval('a[href^="/jobs/"]', a => a.length);
  check('search returns results', n > 0, 'rows=' + n);
  const href = await p.$eval('a[href^="/jobs/"]', a => a.getAttribute('href'));
  await p.goto(BASE + href, { waitUntil: 'domcontentloaded' }); await sleep(2400);
  if (await p.$('#applyBtn')) {
    await p.click('#applyBtn'); await sleep(1500);
    await p.click('#submitApply'); await sleep(1000);
    const vmsg = await p.evaluate(() => { const e = document.querySelector('#applyError'); return e ? e.innerText.trim() : ''; });
    check('required question blocks submit with a named message', vmsg.length > 5, vmsg);
    await p.evaluate(() => { document.querySelectorAll('[data-required="1"]').forEach(t => { t.value = 'إجابة'; }); const t = document.getElementById('techAnswer'); if (t) t.value = 'حل'; });
    await p.click('#submitApply'); await sleep(3200);
    check('apply succeeds and lands on applications', (await p.evaluate(() => location.pathname)) === '/me/applications', await toast(p));
    check('application listed', (await mainText(p)).indexOf('تم التقديم') !== -1);
  } else {
    log('SKIP apply (already applied to this job)');
  }
  try {
    await p.goto(BASE + '/admin', { waitUntil: 'domcontentloaded', timeout: 20000 }); await sleep(1800);
    check('seeker blocked from /admin', (await mainText(p)).indexOf('مش حساب إدارة') !== -1);
  } catch (e) { check('seeker /admin navigation', false, e.message.slice(0, 40)); }
  await p.screenshot({ path: '/downloads/j-seeker-final.png' });

  // تنظيف: امسح الإعلان اللي الرحلة عملته عشان مايفضلش عنوان اختبار على الحي
  try {
    await login(p, 'noura@madatech.example');
    const cleaned = await p.evaluate(async t => {
      const tok = (document.cookie.match(/csrf=([^;]+)/) || [])[1] || '';
      const d = await (await fetch('/api/employer/jobs')).json();
      const mine = (d.jobs || []).filter(j => j.title === t || /^وظيفة الرحلة |^وظيفة فحص/.test(j.title));
      for (const j of mine) {
        await fetch('/api/jobs/' + j.id, { method: 'DELETE', headers: { 'X-CSRF-Token': tok } });
      }
      return mine.map(j => j.title);
    }, title);
    log('CLEANED:', JSON.stringify(cleaned));
  } catch (e) { log('CLEANUP FAILED:', e.message.slice(0, 60)); }

  log('ERRORS:', JSON.stringify(errs.slice(0, 5)));
  log(fails.length ? 'FAILURES: ' + fails.join(' | ') : 'ALL JOURNEY CHECKS PASSED');
  await b.close();
})();
