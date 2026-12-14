// مقابلات: «المزيد» → طلب تغيير الميعاد، تأكيد الحضور، وإجراءات صاحب العمل.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3401';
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
async function clickSel(p, sel) {
  const box = await p.evaluate((s) => { const b = document.querySelector(s); if (!b) return null; b.scrollIntoView({ block: 'center' }); const r = b.getBoundingClientRect(); if (r.width === 0) return { hidden: true }; return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2) }; }, sel);
  if (!box) return null;
  if (box.hidden) return 'hidden';
  await p.mouse.click(box.x, box.y);
  return 'clicked';
}
async function clickText(p, re, scope) {
  const found = await p.evaluate((s, src) => {
    const r = new RegExp(src);
    const b = [...document.querySelectorAll(s + ' button, ' + s + ' a.btn')].find((x) => r.test(x.innerText) && !x.disabled && x.getBoundingClientRect().width > 0);
    if (!b) return null;
    b.scrollIntoView({ block: 'center' });
    const rc = b.getBoundingClientRect();
    return { x: Math.round(rc.left + rc.width / 2), y: Math.round(rc.top + rc.height / 2), text: b.innerText.trim().slice(0, 30) };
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
  p.on('response', (r) => { const u = r.url(); if (/\/api\/interviews/.test(u) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });

  await login(p, 'seeker');
  await p.goto(BASE + '/me/interviews', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => !!document.querySelector('[data-moreiv]'), { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const more = await clickSel(p, '[data-moreiv]');
  await sleep(700);
  const panelVisible = await p.evaluate(() => { const el = document.querySelector('[data-moreiv-panel]'); return el ? el.getBoundingClientRect().height > 0 : null; });
  log('«المزيد»: ' + more + ' · اللوحة ظاهرة: ' + panelVisible);
  const changeBtn = await clickText(p, /طلب تغيير الميعاد/);
  await sleep(900);
  const modal = await p.evaluate(() => (document.querySelector('.modal-backdrop') || {}).innerText ? document.querySelector('.modal-backdrop').innerText.replace(/\s+/g, ' ').slice(0, 120) : null);
  log('نافذة التغيير: ' + JSON.stringify(changeBtn) + ' → ' + JSON.stringify(modal));
  if (modal) {
    await p.evaluate(() => { const t = document.querySelector('#chReason'); if (t) { t.value = 'عندي ظرف طارئ في نفس اليوم'; t.dispatchEvent(new Event('input', { bubbles: true })); } });
    await clickSel(p, '#sendChange');
    await sleep(2000);
    log('إرسال الطلب: toasts=' + JSON.stringify(await toasts(p)));
  }
  // تأكيد الحضور
  await p.goto(BASE + '/me/interviews', { waitUntil: 'domcontentloaded' });
  await sleep(1500);
  const confirm = await clickText(p, /تأكيد الحضور/);
  await sleep(2000);
  log('تأكيد الحضور: ' + JSON.stringify(confirm) + ' · toasts=' + JSON.stringify(await toasts(p)));
  // صاحب العمل
  await login(p, 'employer');
  await p.goto(BASE + '/employer/interviews', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main button').length > 2, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const rate = await clickText(p, /تقييم/);
  await sleep(1200);
  const rateModal = await p.evaluate(() => (document.querySelector('.modal-backdrop') || {}).innerText ? document.querySelector('.modal-backdrop').innerText.replace(/\s+/g, ' ').slice(0, 120) : null);
  log('تقييم صاحب العمل: ' + JSON.stringify(rate) + ' → ' + JSON.stringify(rateModal));
  log('الشبكة: ' + JSON.stringify(net));
  await b.close();
})();
