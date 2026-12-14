// لوحة الجرس: الدوس على إشعار لازم يعلّمها مقروءة وينقل لصفحتها.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3393';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 160)));
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  const st = await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }).then((x) => x.status), csrf);
  if (st !== 200) throw new Error('login ' + st);
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded' });
  await sleep(1800);
  await p.click('#notifBtn');
  await sleep(1200);
  const before = p.url();
  const ib = await p.evaluate(() => {
    const a = [...document.querySelectorAll('[data-notif]')].find((x) => /\/me\/applications\//.test(x.getAttribute('href') || ''));
    if (!a) return null;
    a.scrollIntoView({ block: 'center' });
    const r = a.getBoundingClientRect();
    return { x: Math.round(r.left + r.width / 2), y: Math.round(r.top + r.height / 2), href: a.getAttribute('href') };
  });
  console.log('العنصر: ' + JSON.stringify(ib));
  if (!ib) { await b.close(); process.exit(1); }
  await p.mouse.click(ib.x, ib.y);
  await sleep(2500);
  console.log('قبل: ' + before + ' → بعد: ' + p.url());
  const read = await p.evaluate(async () => {
    const d = await (await fetch('/api/notifications', { credentials: 'same-origin' })).json();
    const n = (d.notifications || []).filter((x) => /^app-/.test(x.link || ''))[0];
    return n ? { read: n.read, link: n.link } : null;
  });
  console.log('حالة الإشعار: ' + JSON.stringify(read));
  const ok = p.url().indexOf('/me/applications/') !== -1 && read && read.read;
  console.log(ok ? 'PASS: اللوحة بتنقل وبتعلّم مقروء' : 'FAIL');
  await b.close();
  if (!ok) process.exit(1);
})();
