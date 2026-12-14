// مسار صاحب العمل بكليك: نشر وظيفة → تعديلها → تغيير مرحلة متقدم + ملاحظة.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3360';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
async function login(p, role) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
}
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.innerText.trim()));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', (r) => { const u = r.url(); if (/\/api\/jobs/.test(u) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 200)));
  await login(p, 'employer');
  // 1) نشر وظيفة
  await p.goto(BASE + '/employer/jobs/new', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => !!document.querySelector('#jobForm [name=title]'), { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(600);
  const title = 'مهندس دعم فني — اختبار ' + Date.now().toString().slice(-5);
  await p.type('#jobForm [name=title]', title);
  await p.type('#jobForm [name=city]', 'القاهرة');
  await p.type('#jobForm [name=description]', 'وصف وظيفة اختباري: دعم فني للمستخدمين وحل التذاكر.');
  await p.click('#jobForm button[data-mode=published]');
  await sleep(2500);
  log('بعد النشر: toasts=' + JSON.stringify(await toasts(p)) + ' url=' + new URL(p.url()).pathname);
  const listed = await p.evaluate((t) => document.body.innerText.indexOf(t) !== -1, title);
  log('الوظيفة ظهرت في القائمة: ' + listed);
  // 2) تعديل العنوان
  // رابط التعديل: /employer/jobs/:id/edit — بنجيبه من الـAPI بالعنوان
  const jobId = await p.evaluate(async (t) => {
    const d = await (await fetch('/api/employer/jobs', { credentials: 'same-origin' })).json();
    const j = (d.jobs || []).filter((x) => x.title === t)[0];
    return j ? j.id : null;
  }, title);
  const href = jobId ? '/employer/jobs/' + jobId + '/edit' : null;
  log('رابط التعديل: ' + href);
  if (href) {
    await p.goto(BASE + href, { waitUntil: 'domcontentloaded' });
    await p.waitForFunction(() => !!document.querySelector('#jobForm [name=title]'), { timeout: 20000, polling: 50 }).catch(() => {});
    await sleep(600);
    await p.evaluate(() => { const i = document.querySelector('#jobForm [name=title]'); i.value = ''; });
    await p.type('#jobForm [name=title]', title + ' (معدّل)');
    await p.click('#jobForm button[data-mode=published]');
    await sleep(2500);
    log('بعد التعديل: toasts=' + JSON.stringify(await toasts(p)) + ' url=' + new URL(p.url()).pathname);
  }
  // 3) تغيير مرحلة متقدم
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main select, #main [data-stage]').length > 0, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(800);
  const stageInfo = await p.evaluate(() => {
    const sels = [...document.querySelectorAll('#main select')].map((s) => ({ name: s.name || s.id || '', value: s.value, opts: [...s.options].map((o) => o.value) }));
    return sels.slice(0, 4);
  });
  log('عناصر المرحلة: ' + JSON.stringify(stageInfo).slice(0, 400));
  log('الشبكة: ' + JSON.stringify(net));
  await b.close();
})();
