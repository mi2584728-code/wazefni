const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3261';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', async (r) => {
    if (/\/api\/saved-searches/.test(r.url()) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.url().replace(BASE, '') + ' -> ' + r.status());
  });
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERR:', m.text().slice(0, 200)); });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 20; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(200); }
  const st = await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }).then((x) => x.status), csrf);
  console.log('login', st);
  await p.goto(BASE + '/me/saved', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 30; i++) { const n = await p.evaluate(() => document.querySelectorAll('[data-toggle]').length); if (n) break; await sleep(200); }
  const before = await p.evaluate(() => {
    const btns = [...document.querySelectorAll('[data-toggle]')];
    return { count: btns.length, labels: btns.map((x) => x.innerText.trim()), chips: [...document.querySelectorAll('#searchList .chip')].map((c) => c.innerText.trim()) };
  });
  console.log('BEFORE', JSON.stringify(before));
  await p.evaluate(() => document.querySelector('[data-toggle]').click());
  await sleep(2500);
  const after = await p.evaluate(() => ({
    labels: [...document.querySelectorAll('[data-toggle]')].map((x) => x.innerText.trim()),
    toasts: [...document.querySelectorAll('.toast')].map((t) => t.innerText.trim()),
    chips: [...document.querySelectorAll('#searchList .chip')].map((c) => c.innerText.trim()),
  }));
  console.log('AFTER', JSON.stringify(after));
  console.log('NET', JSON.stringify(net));
  // interviews link
  await p.goto(BASE + '/me/interviews', { waitUntil: 'domcontentloaded' });
  await sleep(1800);
  const links = await p.evaluate(() => [...document.querySelectorAll('#main a')].map((a) => ({ t: a.innerText.trim(), href: (a.getAttribute('href') || '').slice(0, 60), target: a.getAttribute('target') })));
  console.log('LINKS', JSON.stringify(links.filter((l) => l.t)));
  await b.close();
})();
