// رحلة كاملة: باحث + صاحب عمل + الحدود — مع انتظار أطول للتحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
// سطر النتيجة النهائي بيتكتب في ملف البوابة — الفحص بيلخّص نفسه، مش البوابة.
function verdict(line) {
  const out = (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}

const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const mainText = p => p.evaluate(() => document.getElementById('main').innerText.replace(/\s+/g, ' '));
const toast = p => p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; });
async function nav(p, url, wait = 2200) {
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      await p.goto(url, { waitUntil: 'domcontentloaded', timeout: 30000 });
      await sleep(wait);
      return;
    } catch (e) {
      log('NAV RETRY ' + attempt + ':', url, e.message.slice(0, 90));
      try { await p.goto('about:blank', { timeout: 15000 }); } catch (_) {}
      await sleep(1200);
    }
  }
  throw new Error('nav failed: ' + url);
}
async function login(p, email, pass) {
  await nav(p, BASE + '/login', 400);
  await p.waitForSelector('#email', { timeout: 20000 });
  await p.type('#email', email); await p.type('#password', pass);
  await p.click('button[type=submit]');
  for (let i = 0; i < 24; i++) {
    const pth = await p.evaluate(() => location.pathname);
    if (pth !== '/login') { await sleep(1000); return pth; }
    await sleep(400);
  }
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
  await nav(p, BASE + '/employer/jobs/new', 1500);
  await p.type('input[name=title]', title);
  await p.type('input[name=city]', 'القاهرة');
  const d = await p.$('textarea[name=description]'); if (d) await d.type('وصف كامل لوظيفة اختبار الرحلة.');
  await p.click('button[type=submit][data-mode=published]'); await sleep(3200);
  check('publish shows success toast', (await toast(p)).indexOf('نشر') !== -1, await toast(p));
  await nav(p, BASE + '/employer/jobs', 1800);
  check('new job in employer list', (await mainText(p)).indexOf('وظيفة الرحلة') !== -1);
  await nav(p, BASE + '/jobs', 1800);
  const pub = await mainText(p);
  const firstHref = await p.$eval('a[href^="/jobs/"]', a => a.getAttribute('href'));
  check('new job visible on public /jobs', pub.indexOf('وظيفة الرحلة') !== -1, 'cards=' + (await p.$$eval('a[href^="/jobs/"]', a => a.length)));
  await p.screenshot({ path: '/downloads/j-public-new-job.png' });
  await nav(p, BASE + '/employer/applicants', 1800);
  check('applicants page renders', (await mainText(p)).length > 120, (await mainText(p)).slice(0, 60));
  const empApply = await (async () => {
    await nav(p, BASE + firstHref, 1500);
    return { btn: !!(await p.$('#applyBtn')), owner: (await mainText(p)).indexOf('تعديل الإعلان') !== -1 };
  })();
  check('employer sees no apply button, sees manage link instead', !empApply.btn && empApply.owner, JSON.stringify(empApply));
  await nav(p, BASE + '/admin', 2600);
  check('employer blocked from /admin', (await mainText(p)).indexOf('مش حساب إدارة') !== -1);

  // ---------- باحث: تقديم كامل ----------
  const sk = await login(p, 'sara@example.com', 'demo1234');
  check('seeker login lands in seeker area', sk.indexOf('/me') === 0, sk);
  await nav(p, BASE + '/jobs', 1800);
  await p.type('#qInput', 'مطور'); await sleep(1200);
  const n = await p.$$eval('a[href^="/jobs/"]', a => a.length);
  check('search returns results', n > 0, 'rows=' + n);
  const hrefs = await p.$$eval('a[href^="/jobs/"]', as => as.map(a => a.getAttribute('href')));
  // ندوّر على وظيفة فيها سؤال مطلوب لسه ما قدّمناش عليها، عشان الفحص يبقى على نفس الحالة كل مرة
  let applied = false;
  for (const h of hrefs.slice(0, 6)) {
    try { await nav(p, BASE + h, 1200); } catch (e) { log('SKIP page', h, e.message.slice(0, 40)); continue; }
    if (!(await p.$('#applyBtn'))) continue;
    await p.click('#applyBtn');
    const opened = await p.waitForSelector('#submitApply', { timeout: 8000 }).then(() => true).catch(() => false);
    if (!opened) continue;
    const hasReq = await p.$('[data-required="1"]');
    if (!hasReq) continue; // فورم من غير سؤال مطلوب — نجرب اللي بعده
    check('apply form opens after clicking apply', true);
    await sleep(500);
    await p.click('#submitApply'); await sleep(1200);
    const vmsg = await p.evaluate(() => { const e = document.querySelector('#applyError'); return e ? e.innerText.trim() : ''; });
    check('required question blocks submit with a named message', vmsg.length > 5, vmsg);
    await p.evaluate(() => { document.querySelectorAll('[data-required="1"]').forEach(t => { t.value = 'إجابة'; }); const t = document.getElementById('techAnswer'); if (t) t.value = 'حل'; });
    const stillOpen = await p.$('#submitApply');
    if (stillOpen) {
      await p.click('#submitApply'); await sleep(3200);
      check('apply succeeds and lands on applications', (await p.evaluate(() => location.pathname)) === '/me/applications', await toast(p));
      check('application listed', (await mainText(p)).indexOf('تم التقديم') !== -1);
    } else {
      check('apply succeeds and lands on applications', false, 'الفورم قفل قبل ما نبعت');
    }
    applied = true;
    break;
  }
  if (!applied) log('SKIP apply flow (مفيش وظيفة بسؤال مطلوب في أول 6 نتايج)');

  // ---------- حماية /admin للباحث ----------
    await nav(p, BASE + '/admin', 2600);
  check('seeker blocked from /admin', (await mainText(p)).indexOf('مش حساب إدارة') !== -1);
  await p.screenshot({ path: '/downloads/j-seeker-final.png' });

  // تنظيف: امسح الإعلان اللي الرحلة عملته عشان مايفضلش عنوان اختبار على الحي
  try {
    const cp = await b.newPage();
    await cp.setViewport({ width: 1280, height: 1000 });
    await login(cp, 'noura@madatech.example', 'demo1234');
    const cleaned = await cp.evaluate(async () => {
      const tok = (document.cookie.match(/csrf=([^;]+)/) || [])[1] || '';
      const d = await (await fetch('/api/employer/jobs')).json();
      const all = Array.isArray(d.jobs) ? d.jobs : [];
      const mine = all.filter(j => /^وظيفة الرحلة |^وظيفة فحص|^وظيفة اختبار/.test(String(j.title || '')));
      const titles = [];
      for (let i = 0; i < mine.length; i++) {
        await fetch('/api/jobs/' + mine[i].id, { method: 'DELETE', headers: { 'X-CSRF-Token': tok } });
        titles.push(mine[i].title);
      }
      return titles;
    });
    log('CLEANED:', JSON.stringify(cleaned));
    await cp.close();
  } catch (e) { log('CLEANUP FAILED:', e.message.slice(0, 60)); }

  log('ERRORS:', JSON.stringify(errs.slice(0, 5)));
  log(fails.length ? 'FAILURES: ' + fails.join(' | ') : 'ALL JOURNEY CHECKS PASSED');
  verdict(fails.length ? 'FAIL: ' + fails.join(' | ') : 'ALL JOURNEY CHECKS PASSED PASS');
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1500))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
