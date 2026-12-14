// مقارنة المتقدمين + أزرار المقابلات (باحث وصاحب عمل) بكليك حقيقي.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3400';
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
    const b = [...document.querySelectorAll(s + ' button, ' + s + ' a.btn')].find((x) => r.test(x.innerText) && !x.disabled);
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
  p.on('response', (r) => { const u = r.url(); if (/\/api\//.test(u) && r.request().method() !== 'GET' && !/run-alerts|view/.test(u)) net.push(r.request().method() + ' ' + r.status() + ' ' + u.replace(BASE, '')); });

  // 1) مقارنة المتقدمين
  await login(p, 'employer');
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => document.querySelectorAll('#main tbody input[type=checkbox]').length > 1, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(800);
  await p.evaluate(() => { [...document.querySelectorAll('#main tbody input[type=checkbox]')].slice(0, 2).forEach((c) => c.click()); });
  await sleep(400);
  const cmp = await clickText(p, /قارن/);
  await sleep(2500);
  const cmpPage = await p.evaluate(() => ({
    url: location.pathname + location.search,
    h1: (document.querySelector('#main h1, #main h2') || {}).innerText || null,
    names: [...document.querySelectorAll('#main .card strong, #main td strong')].map((x) => x.innerText.trim()).slice(0, 6),
    rows: document.querySelectorAll('#main tbody tr').length
  }));
  log('المقارنة: ' + JSON.stringify(cmp) + ' → ' + JSON.stringify(cmpPage).slice(0, 300));

  // 2) مقابلات الباحث
  await login(p, 'seeker');
  await p.goto(BASE + '/me/interviews', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main button').length > 2, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const ivBtns = await p.evaluate(() => [...document.querySelectorAll('#main button')].map((x) => x.innerText.trim()).filter(Boolean).slice(0, 10));
  log('أزرار مقابلاتي: ' + JSON.stringify(ivBtns));
  const rs = await clickText(p, /إعادة جدولة|تغيير الميعاد/);
  await sleep(1200);
  const modal = await p.evaluate(() => (document.querySelector('.modal-backdrop') || {}).innerText ? document.querySelector('.modal-backdrop').innerText.replace(/\s+/g, ' ').slice(0, 140) : null);
  log('نافذة إعادة الجدولة: ' + JSON.stringify(rs) + ' → ' + JSON.stringify(modal));

  // 3) مقابلات صاحب العمل
  await login(p, 'employer');
  await p.goto(BASE + '/employer/interviews', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main button').length > 2, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const eBtns = await p.evaluate(() => [...document.querySelectorAll('#main button')].map((x) => x.innerText.trim()).filter(Boolean).slice(0, 12));
  log('أزرار مقابلات صاحب العمل: ' + JSON.stringify(eBtns));
  log('الشبكة: ' + JSON.stringify(net));
  await b.close();
})();
