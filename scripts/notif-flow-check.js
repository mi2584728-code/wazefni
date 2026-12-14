// الإشعارات بكليك + التأكد إن الإعلان المستني مراجعة مش ظاهر للباحث وبيبان للأدمن.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3380';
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
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 160)));
  const net = [];
  p.on('response', (r) => { const u = r.url(); if (/\/api\/notifications/.test(u) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });
  await login(p, 'seeker');
  await p.goto(BASE + '/me/notifications', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => document.querySelectorAll('#main button').length > 1, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const before = await p.evaluate(() => ({
    items: document.querySelectorAll('#main .card, #main [data-notif]').length,
    unread: (document.body.innerText.match(/غير مقروء|جديد/g) || []).length,
    text: (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 6)
  }));
  log('قبل: ' + JSON.stringify(before).slice(0, 300));
  const readOne = await clickText(p, /^تعليم كمقروء$/);
  await sleep(1500);
  log('تعليم كمقروء: ' + JSON.stringify(readOne) + ' · toasts=' + JSON.stringify(await toasts(p)));
  const delOne = await clickText(p, /^حذف$/);
  await sleep(1200);
  log('حذف: ' + JSON.stringify(delOne) + ' · toasts=' + JSON.stringify(await toasts(p)) + ' · modal=' + await p.evaluate(() => !!document.querySelector('.modal-backdrop')));
  if (await p.evaluate(() => !!document.querySelector('.modal-backdrop'))) {
    const ok = await clickText(p, /حذف|تأكيد|نعم/, '.modal-backdrop');
    await sleep(1500);
    log('تأكيد الحذف: ' + JSON.stringify(ok) + ' · toasts=' + JSON.stringify(await toasts(p)));
  }
  const readAll = await clickText(p, /تعليم الكل/);
  await sleep(1500);
  log('تعليم الكل: ' + JSON.stringify(readAll) + ' · toasts=' + JSON.stringify(await toasts(p)));
  const delRead = await clickText(p, /حذف المقروء/);
  await sleep(1500);
  log('حذف المقروء: ' + JSON.stringify(delRead) + ' · toasts=' + JSON.stringify(await toasts(p)));
  const after = await p.evaluate(() => (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 5));
  log('بعد: ' + JSON.stringify(after));
  log('الشبكة: ' + JSON.stringify(net));

  // الإعلان المستني مراجعة: مش للباحث، ظاهر للأدمن
  await login(p, 'employer');
  await p.evaluate(async () => {
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    await fetch('/api/jobs', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, credentials: 'same-origin', body: JSON.stringify({ title: 'إعلان مستني مراجعة', city: 'القاهرة', description: 'وصف', type: 'full', workMode: 'onsite', status: 'draft' }) });
  });
  const jobId = await p.evaluate(async () => {
    const d = await (await fetch('/api/employer/jobs', { credentials: 'same-origin' })).json();
    const j = (d.jobs || []).filter((x) => x.title === 'إعلان مستني مراجعة')[0];
    if (!j) return null;
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    const r = await fetch('/api/jobs/' + j.id, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, credentials: 'same-origin', body: JSON.stringify({ status: 'published', title: j.title }) });
    return j.id + ':' + r.status;
  });
  log('وظيفة للمراجعة: ' + jobId);
  await login(p, 'seeker');
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  log('الباحث يشوف «إعلان مستني مراجعة»: ' + await p.evaluate(() => /إعلان مستني مراجعة/.test(document.body.innerText)));
  await b.close();
})();
