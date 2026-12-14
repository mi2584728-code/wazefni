const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const DIR = '/tmp/dl';
fs.rmSync(DIR, { recursive: true, force: true });
fs.mkdirSync(DIR, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const client = await p.createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DIR });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  const role = process.env.ROLE || 'admin';
  console.log('login', await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role));
  await p.goto(BASE + (process.env.ROUTE || '/admin/users'), { waitUntil: 'domcontentloaded', timeout: 90000 });
  for (let i = 0; i < 50; i++) { const n = await p.evaluate(() => document.querySelectorAll('#main a.btn[href*="export"]').length); if (n) break; await sleep(400); }
  await sleep(800);
  const label = await p.evaluate(() => { const a = document.querySelector('#main a.btn[href*="export"]'); return a ? a.innerText.trim() + ' → ' + a.getAttribute('href') : null; });
  console.log('زر:', label);
  await p.screenshot({ path: process.env.SHOT || '/downloads/wz-live-export-admin.png' });
  await p.evaluate(() => document.querySelector('#main a.btn[href*="export"]').click());
  let f = null;
  for (let i = 0; i < 40; i++) { const list = fs.readdirSync(DIR).filter((x) => !x.endsWith('.crdownload')); if (list.length) { f = DIR + '/' + list[0]; break; } await sleep(300); }
  if (!f) { console.log('مفيش ملف نزل'); await b.close(); process.exit(1); }
  const txt = fs.readFileSync(f, 'utf8');
  console.log('الملف:', f.split('/').pop(), '·', txt.split('\n').length, 'سطر');
  console.log(txt.split('\n').slice(0, 4).join('\n'));
  await b.close();
})();
