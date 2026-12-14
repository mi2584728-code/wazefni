const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  console.log('csrf', csrf ? 'ok' : 'missing');
  const st = await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }).then((x) => x.status), csrf);
  console.log('login', st);
  if (st !== 200) { await b.close(); process.exit(1); }
  await p.goto(BASE + '/me/saved', { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('[data-toggle]').length); if (n) break; await sleep(400); }
  const before = await p.evaluate(() => { const b = document.querySelector('[data-toggle]'); return b ? b.innerText.trim() : null; });
  await p.evaluate(() => document.querySelector('[data-toggle]').click());
  let toast = null;
  for (let i = 0; i < 30; i++) { toast = await p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.innerText.trim() : null; }); if (toast) break; await sleep(300); }
  await sleep(600);
  const after = await p.evaluate(() => { const b = document.querySelector('[data-toggle]'); return b ? b.innerText.trim() : null; });
  console.log('BEFORE=' + before + ' | AFTER=' + after + ' | TOAST=' + toast);
  const shot = await p.screenshot({ path: '/downloads/wz-live-toggle-8959a21.png' });
  console.log('shot', shot.length);
  await b.close();
})();
