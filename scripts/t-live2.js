const puppeteer = require('puppeteer');
const BASE = 'https://wazefni.onrender.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1500);
  await p.type('#email', 'admin@wazefni.app');
  await p.type('#password', 'E!TUzQ@08scNEAy*N%MZnA#b');
  await p.click('button[type=submit]'); await sleep(4000);
  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  console.log('AUDIT chips:', JSON.stringify(await p.$$eval('#auditBody .chip', r => r.map(x => x.textContent))));
  console.log('AUDIT count:', await p.$eval('#auditCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/live-adm-audit2.png' });
  // CSV click
  const ok = await p.evaluate(() => { const b = document.getElementById('auditCsv'); if (!b) return false; b.click(); return true; });
  await sleep(1500);
  console.log('CSV clicked:', ok, '| toast:', await p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent.replace(/\s+/g, ' ').slice(0, 50) : 'none'; }));
  await b.close();
})();
