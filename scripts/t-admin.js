const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  await p.type('#email', 'admin@wazefni.app');
  await p.type('#password', 'demo1234');
  await p.click('button[type=submit]');
  await sleep(2500);

  // /admin/users
  await p.goto(BASE + '/admin/users', { waitUntil: 'networkidle2' });
  await sleep(1200);
  console.log('USERS count-line:', await p.$eval('#usersCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-users-1280.png' });
  await p.select('#statusFilter', 'blocked'); await sleep(700);
  console.log('USERS after blocked filter:', await p.$eval('#usersCount', e => e.textContent));
  await p.select('#statusFilter', ''); await sleep(500);
  await p.select('#userSort', 'apps'); await sleep(700);
  console.log('USERS after sort apps:', await p.$eval('#usersCount', e => e.textContent));
  await p.type('#userSearch', 'admin'); await sleep(1200);
  console.log('USERS after search admin rows:', await p.$$eval('#usersBody tr', r => r.length));
  await p.screenshot({ path: '/downloads/adm-users-filter.png' });

  // /admin/jobs
  await p.goto(BASE + '/admin/jobs', { waitUntil: 'networkidle2' });
  await sleep(1200);
  console.log('JOBS count-line:', await p.$eval('#jobsCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-jobs-1280.png' });
  await p.select('#jobStatus', 'draft'); await sleep(700);
  console.log('JOBS after draft filter:', await p.$eval('#jobsCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-jobs-draft.png' });

  // /admin/audit
  await p.goto(BASE + '/admin/audit', { waitUntil: 'networkidle2' });
  await sleep(1200);
  console.log('AUDIT count-line:', await p.$eval('#auditCount', e => e.textContent));
  console.log('AUDIT day rows:', await p.$$eval('.day-row', r => r.map(x => x.textContent)));
  console.log('AUDIT chips:', await p.$$eval('#auditBody .chip', r => Array.from(new Set(r.map(x => x.textContent)))));
  await p.screenshot({ path: '/downloads/adm-audit-1280.png' });
  await p.type('#auditQ', 'admin'); await sleep(800);
  console.log('AUDIT after search:', await p.$eval('#auditCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/adm-audit-search.png' });

  // 390
  await p.setViewport({ width: 390, height: 900 });
  for (const [url, name] of [['/admin/users','adm-users-390'],['/admin/jobs','adm-jobs-390'],['/admin/audit','adm-audit-390']]) {
    await p.goto(BASE + url, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth,
      off: Array.from(document.querySelectorAll('button,input,select,a.btn')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > 390.5); }).map(e => (e.id || e.className) + ':' + Math.round(e.getBoundingClientRect().right)) }));
    console.log(name, JSON.stringify(m));
    await p.screenshot({ path: '/downloads/' + name + '.png' });
  }

  // company page bidi
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/companies', { waitUntil: 'networkidle2' }); await sleep(800);
  const link = await p.$$eval('a[href^="/companies/"]', a => a[0] && a[0].getAttribute('href'));
  await p.goto(BASE + link, { waitUntil: 'networkidle2' }); await sleep(1200);
  console.log('COMPANY link:', link);
  console.log('COMPANY subtitle:', await p.evaluate(() => { const el = document.querySelector('h1')?.parentElement; return el ? el.textContent.slice(0,120) : ''; }));
  console.log('COMPANY bdi:', await p.$$eval('bdi', b => b.map(x => x.textContent)));
  console.log('COMPANY review CTAs:', await p.$$eval('#firstReview,#addReview', b => b.map(x => x.id)));
  await p.screenshot({ path: '/downloads/adm-company-fix.png', fullPage: false });
  console.log('ERRORS:', JSON.stringify(errs.slice(0, 8)));
  await b.close();
})();
