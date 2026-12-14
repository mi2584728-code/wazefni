const puppeteer = require('puppeteer');
const BASE = process.env.BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 300)));
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }), csrf);
  await p.goto(BASE + '/jobs/job-105', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { const n = await p.evaluate(() => !!document.getElementById('applyBtn')); if (n) break; await sleep(400); }
  await sleep(1200);
  // كليك حقيقي بالماوس
  await p.click('#applyBtn');
  for (let i = 0; i < 10; i++) { const n = await p.evaluate(() => document.querySelectorAll('.modal-backdrop').length); console.log('t+' + (i * 200) + 'ms modals=' + n); if (n) break; await sleep(200); }
  const st = await p.evaluate(() => ({ modals: document.querySelectorAll('.modal-backdrop').length, text: (document.querySelector('.modal-backdrop') || {}).innerText ? document.querySelector('.modal-backdrop').innerText.slice(0, 80) : null }));
  console.log('النتيجة: ' + JSON.stringify(st));
  await b.close();
})();
