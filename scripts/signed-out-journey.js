// رحلة الزائر من أول ما يفتح وظيفة وهو مش داخل، لحد ما صاحب العمل يشوف طلبه.
// مفيش تسجيل جديد هنا: النسخة المنشورة بتقفل التسجيل، فالزائر بيدخل بحساب العرض.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.env.OUT || '/downloads';
const log = (...a) => console.log(...a);

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', (r) => { const u = r.url(); if (/\/api\//.test(u) && r.request().method() !== 'GET' && !/run-alerts|view|typing/.test(u)) net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 300)));
  const step = {};

  // 0) نختار وظيفة تبع صاحب العمل التجريبي ولسه الباحث ما قدّمش عليها
  const ctxProbe = await b.createBrowserContext();
  const probe = await ctxProbe.newPage();
  await probe.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(1500);
  const empProbeBtn = await probe.$('[data-demo="employer"]');
  await empProbeBtn.click();
  await sleep(3500);
  const empJobs = await probe.evaluate(async () => {
    const r = await fetch('/api/employer/jobs', { credentials: 'same-origin' });
    const d = await r.json();
    return (d.jobs || []).filter((j) => j.status === 'published').map((j) => j.id);
  });
  await ctxProbe.close();

  const ctxSeeker = await b.createBrowserContext();
  const seek = await ctxSeeker.newPage();
  await seek.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(1500);
  const seekBtn = await seek.$('[data-demo="seeker"]');
  await seekBtn.click();
  await sleep(3500);
  let freeJob = null;
  for (const id of empJobs) {
    const applied = await seek.evaluate(async (jid) => {
      const one = await fetch('/api/jobs/' + jid, { credentials: 'same-origin' }).then((x) => x.json()).catch(() => null);
      const job = one && (one.job || one);
      return !!(job && job.myApplication);
    }, id);
    if (!applied) { freeJob = id; break; }
  }
  await ctxSeeker.close();
  if (!freeJob) { log('مفيش وظيفة متاحة للتقديم عند صاحب العمل التجريبي'); await b.close(); process.exit(2); }
  const href = '/jobs/' + freeJob;

  // 1) زائر جديد على نفس الوظيفة
  await p.goto(BASE + href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => !!document.querySelector('#main a[href^="/login?next="], #applyBtn'), { timeout: 25000 }).catch(() => null);
  await sleep(900);
  const st = await p.evaluate(() => ({
    guestCta: !!document.querySelector('#main a[href^="/login?next="]'),
    applyBtn: !!document.getElementById('applyBtn'),
    ctaText: (document.querySelector('#main a[href^="/login?next="]') || {}).innerText || ''
  }));
  const cta = st.ctaText.trim();
  const jobId = (st.guestCta && !st.applyBtn) ? freeJob : null;
  step.job = href;
  if (!jobId) { log(JSON.stringify({ fail: 'الوظيفة ما ظهرتش كزائر', href, st })); await b.close(); process.exit(2); }
  log('وظيفة الرحلة: ' + jobId + ' | زرار الزائر: «' + cta + '»');
  step.guestCta = cta;
  await p.screenshot({ path: OUT + '/wz-journey-1-job.png' });

  // 2) دوس الزرار وهو مش داخل
  await p.click('#main a[href^="/login?next="]');
  await sleep(2500);
  step.afterCta = await p.evaluate(() => ({ url: location.pathname + location.search, demoButtons: document.querySelectorAll('[data-demo]').length, hasRegisterLink: !!document.querySelector('a[href="/register"]') }));
  log('بعد الدوس: ' + JSON.stringify(step.afterCta));
  await p.screenshot({ path: OUT + '/wz-journey-2-login.png' });

  // 3) دخول بحساب العرض (باحث) — والرحلة لازم ترجع للوظيفة نفسها
  const demoBtn = await p.$('[data-demo="seeker"]');
  if (!demoBtn) { log('مفيش زرار حساب العرض على صفحة الدخول'); await b.close(); process.exit(3); }
  await demoBtn.click();
  await sleep(4000);
  step.afterLogin = await p.evaluate(() => ({ url: location.pathname + location.search, applyBtn: !!document.getElementById('applyBtn'), toast: (document.querySelector('.toast') || {}).innerText || '' }));
  log('بعد الدخول: ' + JSON.stringify(step.afterLogin));
  await p.screenshot({ path: OUT + '/wz-journey-3-back.png' });

  // 4) التقديم من نفس الصفحة
  if (!step.afterLogin.applyBtn) { log(JSON.stringify({ fail: 'الرحلة ما رجعتش للوظيفة بزرار التقديم', step })); await b.close(); process.exit(4); }
  await p.click('#applyBtn');
  await sleep(1200);
  const modal = await p.evaluate(() => {
    const m = document.querySelector('.modal');
    if (!m) return null;
    return { title: (m.querySelector('h2,h3,.modal-title') || {}).innerText || '', text: m.innerText.slice(0, 200), hasFile: !!m.querySelector('input[type=file]') };
  });
  log('النافذة: ' + JSON.stringify(modal));
  step.modal = modal;
  const fileInput = await p.$('.modal input[type=file]');
  if (fileInput) { await fileInput.uploadFile('/downloads/cv-synthetic-omar.pdf'); await sleep(1500); }
  // أي سؤال مطلوب
  const reqs = await p.$$('.modal textarea[data-required]');
  for (const t of reqs) { await t.click(); await t.type('خبرة سنتين في نفس المجال، ومشروع قريب من الوصف.'); }
  await p.screenshot({ path: OUT + '/wz-journey-4-modal.png' });
  const submit = await p.$('.modal button[type=submit], .modal .btn-primary');
  await submit.click();
  await sleep(4500);
  step.afterSubmit = await p.evaluate(() => ({ modalOpen: !!document.querySelector('.modal'), toasts: [...document.querySelectorAll('.toast')].map((x) => x.innerText.trim()), url: location.pathname + location.search }));
  log('بعد الإرسال: ' + JSON.stringify(step.afterSubmit));
  await p.screenshot({ path: OUT + '/wz-journey-5-sent.png' });
  step.net = net.slice(-8);

  // 5) صاحب العمل: يدخل بحساب العرض ويشوف المتقدم
  const ctxEmp = await b.createBrowserContext();
  const p2 = await ctxEmp.newPage();
  await p2.setViewport({ width: 1280, height: 1000 });
  await p2.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(2000);
  const empBtn = await p2.$('[data-demo="employer"]');
  if (!empBtn) { log('مفيش زرار صاحب العمل'); await b.close(); process.exit(5); }
  await empBtn.click();
  await sleep(4000);
  await p2.goto(BASE + '/employer/applicants', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(3500);
  await p2.evaluate((jid) => {
    const a = [...document.querySelectorAll('a,button')].find((x) => (x.getAttribute('href') || '').includes('job=' + jid) || (x.getAttribute('data-job') || '') === jid);
    if (a) a.click();
  }, freeJob);
  await sleep(2500);
  const empView = await p2.evaluate(() => ({
    url: location.pathname + location.search,
    rows: [...document.querySelectorAll('#main a[href^="/employer/applicants/"]')].map((a) => a.innerText.replace(/\s+/g, ' ').trim().slice(0, 60)).slice(0, 8)
  }));
  log('قائمة المتقدمين بعد الفلتر: ' + JSON.stringify(empView).slice(0, 500));
  step.employer = empView;
  await p2.screenshot({ path: OUT + '/wz-journey-6-employer.png' });

  // نلاقي صف المتقدم باسم الباحث اللي قدّم دلوقتي
  const target = await p2.evaluate(() => {
    const els = [...document.querySelectorAll('#main *')];
    const hit = els.find((el) => !el.children.length && /أحمد سيد/.test(el.textContent || ''));
    if (!hit) return null;
    const rowEl = hit.closest('tr, .row, .card, li') || hit.parentElement;
    const link = (rowEl && rowEl.querySelector('a[href^="/employer/applicants/"]')) || hit.closest('a');
    return {
      name: hit.textContent.trim().slice(0, 40),
      href: link ? link.getAttribute('href') : null,
      rowText: (rowEl ? rowEl.innerText : '').replace(/\s+/g, ' ').slice(0, 160),
      cardHTML: (function () { const c = hit.closest('.card'); return c ? c.outerHTML.replace(/\s+/g, ' ').slice(0, 900) : ''; })()
    };
  });
  log('صف المتقدم الجديد: ' + JSON.stringify(target));
  step.applicantRow = target;
  if (target && target.href) {
    await p2.goto(BASE + target.href, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(3000);
    const appView = await p2.evaluate(() => ({
      url: location.pathname,
      name: (document.querySelector('#main h1, #main h2') || {}).innerText || '',
      cvLinks: [...document.querySelectorAll('#main a')].filter((a) => /cv|سيرة|resume/i.test((a.getAttribute('href') || '') + ' ' + a.innerText)).map((a) => a.getAttribute('href') + ' | ' + a.innerText.trim()).slice(0, 4),
      scoreLine: document.getElementById('main').innerText.split('\n').filter((x) => /٪/.test(x)).slice(0, 3)
    }));
    log('صفحة المتقدم: ' + JSON.stringify(appView));
    step.applicant = appView;
    await p2.screenshot({ path: OUT + '/wz-journey-7-applicant.png' });
  } else if (target) {
    // الصف نفسه هو اللي بيتفتح — من غير لينك
    const clicked = await p2.evaluate(() => {
      const els = [...document.querySelectorAll('#main *')];
      const hit = els.find((el) => !el.children.length && /أحمد سيد/.test(el.textContent || ''));
      if (!hit) return null;
      const rowEl = hit.closest('tr, .row, .card, li') || hit.parentElement;
      const btn = rowEl && rowEl.querySelector('button, [role=button]');
      (btn || rowEl || hit).click();
      return btn ? 'button' : 'row';
    });
    await sleep(2500);
    const appView = await p2.evaluate(() => ({
      url: location.pathname + location.search,
      modalOpen: !!document.querySelector('.modal'),
      cvLinks: [...document.querySelectorAll('#main a, .modal a')].filter((a) => /cv|سيرة|resume/i.test((a.getAttribute('href') || '') + ' ' + a.innerText)).map((a) => a.getAttribute('href') + ' | ' + a.innerText.trim()).slice(0, 4),
      head: (document.querySelector('.modal') || document.getElementById('main')).innerText.split('\n').filter(Boolean).slice(0, 8)
    }));
    log('بعد الدوس على صف المتقدم (' + clicked + '): ' + JSON.stringify(appView).slice(0, 500));
    step.applicant = appView;
    await p2.screenshot({ path: OUT + '/wz-journey-7-applicant.png' });
  } else {
    log('المتقدم الجديد مش ظاهر عند صاحب العمل');
  }
  log('STEP ' + JSON.stringify(step));
  await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
