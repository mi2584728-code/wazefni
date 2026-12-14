// مسار الأدمن بكليك كامل: تفعيل المراجعة لشركة → صاحب العمل ينشر → الأدمن يوافق/يرفض → رد تذكرة → سجل التدقيق.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3371';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const toasts = (p) => p.evaluate(() => [...document.querySelectorAll('.toast')].map((t) => t.innerText.trim()));
async function login(p, role) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
}
async function clickText(p, re, scope) {
  const found = await p.evaluate((s, src) => {
    const r = new RegExp(src);
    const b = [...document.querySelectorAll(s + ' button')].find((x) => r.test(x.innerText) && !x.disabled);
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const rc = b.getBoundingClientRect();
    return { x: Math.round(rc.left + rc.width / 2), y: Math.round(rc.top + rc.height / 2), text: b.innerText.trim() };
  }, scope || '#main', re.source);
  if (!found) return null;
  await p.mouse.click(found.x, found.y);
  return found.text;
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', (r) => { const u = r.url(); if (/\/api\/(admin|jobs|tickets)/.test(u) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 200)));
  // 1) الأدمن يفعّل المراجعة على شركة
  await login(p, 'admin');
  await p.goto(BASE + '/admin/manage', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => document.querySelectorAll('#main button').length > 3, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(800);
  const t1 = await clickText(p, /تفعيل المراجعة/);
  await sleep(1800);
  log('تفعيل المراجعة: ' + JSON.stringify(t1) + ' · toasts=' + JSON.stringify(await toasts(p)));
  // 2) صاحب العمل ينشر وظيفة (لازم تروح للمراجعة)
  await login(p, 'employer');
  await p.goto(BASE + '/employer/jobs/new', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => !!document.querySelector('#jobForm [name=title]'), { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(600);
  const title = 'وظيفة للمراجعة ' + Date.now().toString().slice(-5);
  await p.type('#jobForm [name=title]', title);
  await p.type('#jobForm [name=city]', 'القاهرة');
  await p.type('#jobForm [name=description]', 'وصف وظيفة اختباري للمراجعة.');
  await p.click('#jobForm button[data-mode=published]');
  await sleep(2500);
  log('نشر صاحب العمل: toasts=' + JSON.stringify(await toasts(p)));
  await p.goto(BASE + '/employer/jobs', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main .chip').length > 2, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(700);
  const chip = await p.evaluate((t) => {
    const card = [...document.querySelectorAll('#main .card, #main .job-card')].find((c) => c.innerText.indexOf(t) !== -1);
    return card ? [...card.querySelectorAll('.chip')].map((x) => x.innerText.trim()).slice(0, 3) : null;
  }, title);
  log('شريحة حالة الإعلان اللي مستني مراجعة: ' + JSON.stringify(chip));
  const rawStatus = await p.evaluate(() => /pending_review/.test(document.body.innerText));
  log('قيمة إنجليزية خام في الصفحة: ' + rawStatus);
  const status = await p.evaluate(async (t) => {
    const d = await (await fetch('/api/employer/jobs', { credentials: 'same-origin' })).json();
    const j = (d.jobs || []).filter((x) => x.title === t)[0];
    return j ? j.status : null;
  }, title);
  log('حالة الوظيفة بعد النشر: ' + status);
  // 3) الأدمن يوافق عليها
  await login(p, 'admin');
  await p.goto(BASE + '/admin/manage', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /موافقة/.test(document.body.innerText) || document.querySelectorAll('#main button').length > 3, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const approveBtn = await clickText(p, /^موافقة$/);
  await sleep(2000);
  log('موافقة الأدمن: ' + JSON.stringify(approveBtn) + ' · toasts=' + JSON.stringify(await toasts(p)));
  // 4) تذكرة من باحث ثم رد الأدمن
  await login(p, 'seeker');
  const tkt = await p.evaluate(async () => {
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    const r = await fetch('/api/tickets', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, credentials: 'same-origin', body: JSON.stringify({ subject: 'تذكرة اختبار', body: 'مش لاقي وظيفة مناسبة في الإسكندرية.' }) });
    const d = await r.json();
    return { status: r.status, id: d.ticket && d.ticket.id };
  });
  log('تذكرة: ' + JSON.stringify(tkt));
  await login(p, 'admin');
  await p.goto(BASE + '/admin/manage', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => /تذاكر/.test(document.body.innerText), { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const reply = await clickText(p, /^رد$/);
  await sleep(1000);
  if (reply) {
    await p.evaluate(() => { const t = document.querySelector('.modal-backdrop textarea'); if (t) { t.value = 'شكرًا لتواصلك، بنضيف وظائف الإسكندرية كل أسبوع.'; t.dispatchEvent(new Event('input', { bubbles: true })); } });
    const send = await clickText(p, /إرسال|أرسل/, '.modal-backdrop');
    await sleep(2000);
    log('رد التذكرة: ' + JSON.stringify(send) + ' · toasts=' + JSON.stringify(await toasts(p)));
  } else log('مفيش زرار «رد»');
  // 5) سجل التدقيق
  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main tbody tr').length > 1, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(800);
  const audit = await p.evaluate(() => [...document.querySelectorAll('#main tbody tr')].slice(0, 6).map((tr) => tr.innerText.replace(/\s+/g, ' ').slice(0, 80)));
  log('التدقيق: ' + JSON.stringify(audit));
  log('الشبكة: ' + JSON.stringify(net));
  await b.close();
})();
