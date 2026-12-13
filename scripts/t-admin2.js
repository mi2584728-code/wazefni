const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await sleep(900);
  await p.type('#email', 'admin@wazefni.app');
  await p.type('#password', 'demo1234');
  await p.click('button[type=submit]');
  await sleep(2500);

  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded' }); await sleep(1500);
  await p.type('#auditQ', 'إدارة'); await sleep(800);
  console.log('AUDIT search:', await p.$eval('#auditCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-audit-search.png' });
  const opt = await p.$$eval('#auditAction option', o => o[1].value);
  await p.select('#auditAction', opt); await sleep(700);
  console.log('AUDIT after action filter:', await p.$eval('#auditCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-audit-filter.png' });

  await p.setViewport({ width: 390, height: 900 });
  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded' }); await sleep(1500);
  const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth,
    off: Array.from(document.querySelectorAll('button,input,select')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > 390.5); }).map(e => (e.id || e.className) + ':' + Math.round(e.getBoundingClientRect().right)) }));
  console.log('AUDIT 390', JSON.stringify(m));
  await p.screenshot({ path: '/downloads/adm-audit-390.png' });

  // company page fixes
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/companies', { waitUntil: 'domcontentloaded' }); await sleep(1500);
  const link = await p.$$eval('a[href^="/companies/"]', a => a[0] && a[0].getAttribute('href'));
  await p.goto(BASE + link, { waitUntil: 'domcontentloaded' }); await sleep(1800);
  console.log('COMPANY', link);
  console.log('COMPANY bdi:', JSON.stringify(await p.$$eval('bdi', b => b.map(x => x.textContent))));
  console.log('COMPANY review CTAs:', JSON.stringify(await p.$$eval('#firstReview,#addReview', b => b.map(x => x.id))));
  await p.screenshot({ path: '/downloads/adm-company-fix.png' });
  await b.close();
})();
