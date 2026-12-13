const puppeteer = require('puppeteer');
const BASE = 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await sleep(900);
  await p.type('#email', 'admin@wazefni.app');
  await p.type('#password', 'demo1234');
  await p.click('button[type=submit]'); await sleep(2500);
  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded' }); await sleep(1500);
  console.log('ROWS:', JSON.stringify(await p.$$eval('#auditBody tr', trs => trs.slice(0, 3).map(tr => Array.from(tr.children).map(td => td.textContent)))));
  await p.evaluate(() => { const el = document.getElementById('auditQ'); el.value = 'إدارة'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await sleep(600);
  console.log('SEARCH إدارة:', await p.$eval('#auditCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-audit-search.png' });
  await b.close();
})();
