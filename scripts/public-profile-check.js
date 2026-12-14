// الملف العام /p/:id — بيفتح من غير تسجيل دخول، ومابيسرّبش بيانات اتصال مخفية.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3403';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 160)));
  // نجيب معرّف باحث من إعلان/طلبات عبر حساب صاحب عمل
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'employer' }), credentials: 'same-origin' }), csrf);
  const ids = await p.evaluate(async () => {
    const d = await (await fetch('/api/employer/applicants', { credentials: 'same-origin' })).json();
    return (d.applicants || []).slice(0, 3).map((a) => ({ id: a.userId, name: a.applicant && a.applicant.name }));
  });
  log('مرشحين: ' + JSON.stringify(ids));
  // اخرج من الحساب وافتح الملف العام كزائر
  const p2 = await b.newPage();
  p2.on('pageerror', (e) => log('PAGEERROR2: ' + String(e).slice(0, 160)));
  for (const u of ids.slice(0, 2)) {
    await p2.goto(BASE + '/p/' + u.id, { waitUntil: 'domcontentloaded', timeout: 90000 });
    await sleep(1800);
    const info = await p2.evaluate(() => {
      const txt = (document.getElementById('main') || document.body).innerText;
      return {
        h1: (document.querySelector('#main h1') || {}).innerText || null,
        lines: txt.split('\n').filter(Boolean).slice(0, 8),
        hasEmail: /@/.test(txt),
        hasPhone: /(\+?20|01)\d{8,}/.test(txt),
        buttons: [...document.querySelectorAll('#main button, #main a.btn')].map((x) => x.innerText.trim()).slice(0, 6)
      };
    });
    log('ملف ' + u.name + ': ' + JSON.stringify(info).slice(0, 420));
  }
  await p2.screenshot({ path: '/downloads/wz-public-profile.png' });
  await b.close();
})();
