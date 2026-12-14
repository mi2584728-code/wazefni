// مسارين عامين مااتجربوش: البحث المشترك /s/:token والتقديم المضمّن /embed/:id
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3395';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const errs = [];
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + String(e).slice(0, 120)));
  p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 120)); });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }), csrf);
  // رابط مشاركة بحث محفوظ
  const share = await p.evaluate(async () => {
    const csrf2 = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    const s = await (await fetch('/api/saved-searches', { credentials: 'same-origin' })).json();
    const id = (s.searches || [])[0] && s.searches[0].id;
    if (!id) return { error: 'مفيش بحث محفوظ' };
    const r = await fetch('/api/saved-searches/' + id + '/share', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf2 }, credentials: 'same-origin', body: JSON.stringify({}) });
    const d = await r.json();
    return { status: r.status, token: d.token || (d.share && d.share.token) || null, raw: JSON.stringify(d).slice(0, 120) };
  });
  console.log('مشاركة: ' + JSON.stringify(share));
  if (share.token) {
    await p.goto(BASE + '/s/' + share.token, { waitUntil: 'domcontentloaded' });
    await sleep(2000);
    const page = await p.evaluate(() => ({ h1: (document.querySelector('#main h1') || {}).innerText || null, cards: document.querySelectorAll('#main .job-card, #main .card').length, tail: (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 5) }));
    console.log('صفحة البحث المشترك: ' + JSON.stringify(page).slice(0, 400));
    await p.screenshot({ path: '/downloads/wz-shared-search.png' });
  }
  // التقديم المضمّن
  await p.goto(BASE + '/embed/job-100', { waitUntil: 'domcontentloaded' });
  await sleep(2000);
  const emb = await p.evaluate(() => ({
    title: document.title,
    hasHeader: !!document.querySelector('header, .app-header'),
    text: (document.body.innerText || '').split('\n').filter(Boolean).slice(0, 6),
    buttons: [...document.querySelectorAll('button, a.btn')].map((x) => x.innerText.trim()).filter(Boolean).slice(0, 5)
  }));
  console.log('التقديم المضمّن: ' + JSON.stringify(emb).slice(0, 500));
  await p.screenshot({ path: '/downloads/wz-embed.png' });
  console.log('أخطاء: ' + JSON.stringify([...new Set(errs)].slice(0, 5)));
  await b.close();
})();
