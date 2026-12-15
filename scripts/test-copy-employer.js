// تدفقات إعلانات صاحب العمل على نسخة تجريبية: قفل/نشر، نسخ، حذف — والتحقق بقراءة القائمة من الـAPI بعد كل خطوة.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-testcopy-employer';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const results = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const go = async route => {
    await p.goto(base + route, { waitUntil: 'networkidle2', timeout: 15000 });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
  };
  const shot = async name => { await p.screenshot({ path: path.join(shots, name + '.png') }); };
  const list = () => p.evaluate(async () => {
    const j = await fetch('/api/employer/jobs').then(r => r.json());
    return { total: j.jobs.length, jobs: j.jobs.map(x => ({ id: x.id, status: x.status })) };
  });

  await go('/login');
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    const r = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }) });
    if (!r.ok) throw new Error('demo login failed');
  });
  await go('/employer/jobs');
  const before = await list();
  results.push({ flow: 'employer-jobs-listed', ok: before.total > 0, detail: before.total + ' jobs' });

  // قفل أو نشر أول إعلان (لو محتاج تأكيد بنأكّد جوه المودال)
  const target = await p.evaluate(() => {
    const b = document.querySelector('[data-status]');
    return b ? { id: b.getAttribute('data-status'), to: b.getAttribute('data-to') } : null;
  });
  if (target) {
    await p.click(`[data-status="${target.id}"]`);
    await sleep(700);
    const yes = await p.$('[data-yes]');
    if (yes) { await yes.click(); }
    await sleep(1200);
    await go('/employer/jobs');
    const after = await list();
    const job = after.jobs.find(x => x.id === target.id);
    await shot('1-job-status');
    results.push({ flow: 'employer-job-close-or-publish', ok: !!job && job.status === target.to, detail: `${target.id}: ${target.to} -> ${job && job.status}` });
  } else {
    results.push({ flow: 'employer-job-close-or-publish', ok: false, detail: 'no status button' });
  }

  // نسخ إعلان: العدد لازم يزيد واحد
  const dupId = await p.evaluate(() => { const b = document.querySelector('[data-dup]'); return b ? b.getAttribute('data-dup') : null; });
  const beforeDup = (await list()).total;
  if (dupId) {
    await p.click(`[data-dup="${dupId}"]`);
    await sleep(1500);
    const afterDup = (await list()).total;
    await shot('2-job-duplicate');
    results.push({ flow: 'employer-job-duplicate', ok: afterDup === beforeDup + 1, detail: `${beforeDup} -> ${afterDup}` });
  } else {
    results.push({ flow: 'employer-job-duplicate', ok: false, detail: 'no duplicate button' });
  }

  // حذف إعلان: العدد لازم يقل واحد
  await go('/employer/jobs');
  const delId = await p.evaluate(() => { const b = document.querySelector('[data-del]'); return b ? b.getAttribute('data-del') : null; });
  const beforeDel = (await list()).total;
  if (delId) {
    await p.click(`[data-del="${delId}"]`);
    await sleep(700);
    const yes = await p.$('[data-yes]');
    if (yes) { await yes.click(); }
    await sleep(1500);
    await go('/employer/jobs');
    const afterDel = (await list()).total;
    await shot('3-job-delete');
    results.push({ flow: 'employer-job-delete', ok: afterDel === beforeDel - 1, detail: `${beforeDel} -> ${afterDel}` });
  } else {
    results.push({ flow: 'employer-job-delete', ok: false, detail: 'no delete button' });
  }

  results.push({ flow: 'no-page-errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') });
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(results, null, 1));
  console.log(JSON.stringify(results, null, 1));
  await browser.close();
})();
