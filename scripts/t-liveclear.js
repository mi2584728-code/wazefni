const puppeteer = require('puppeteer');
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto('https://wazefni.onrender.com/jobs', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(3200);
  const t0 = await p.$eval('#resultCount', e => e.textContent);
  await p.type('#qInput', 'مطور'); await sleep(1700);
  const t1 = await p.$eval('#resultCount', e => e.textContent);
  const city = await p.evaluate(() => { const s = document.getElementById('city'); return s && s.options[1] ? s.options[1].value : null; });
  if (city) { await p.select('#city', city); await sleep(1500); }
  const t1b = await p.$eval('#resultCount', e => e.textContent);
  await p.evaluate(() => { const b = Array.from(document.querySelectorAll('#main button')).find(x => x.textContent.trim() === 'مسح كل الفلاتر'); b.click(); });
  await sleep(2200);
  const t2 = await p.$eval('#resultCount', e => e.textContent);
  const url = await p.evaluate(() => location.pathname + location.search);
  console.log('LIVE clear:', t0, '→', t1, '→', t1b, '→', t2, '| url:', url);
  console.log(t2 === t0 && url === '/jobs' ? 'PASS' : 'FAIL');
  await p.screenshot({ path: '/downloads/live-clear-filters.png' });
  await b.close();
})();
