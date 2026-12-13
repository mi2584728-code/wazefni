const puppeteer = require('puppeteer');
const BASE = 'https://wazefni.onrender.com';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1500);
  await p.type('#email', 'admin@wazefni.app');
  await p.type('#password', 'E!TUzQ@08scNEAy*N%MZnA#b');
  await p.click('button[type=submit]'); await sleep(4000);
  console.log('LOGGED IN as:', await p.evaluate(() => (window.state && state.user) ? state.user.email : 'none'));

  await p.goto(BASE + '/admin/users', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  console.log('LIVE USERS count:', await p.$eval('#usersCount', e => e.textContent));
  await p.select('#statusFilter', 'blocked'); await sleep(1200);
  console.log('LIVE USERS blocked filter:', await p.$eval('#usersCount', e => e.textContent));
  await p.select('#statusFilter', ''); await sleep(800);
  await p.select('#userSort', 'apps'); await sleep(1200);
  console.log('LIVE USERS sort apps first row:', await p.$eval('#usersBody tr', tr => tr.textContent.replace(/\s+/g, ' ').slice(0, 60)));
  await p.screenshot({ path: '/downloads/live-adm-users.png' });

  // block + undo
  await p.select('#userSort', 'recent'); await sleep(1000);
  const btn = await p.$('[data-block]');
  if (btn) {
    await btn.click(); await sleep(1800);
    console.log('LIVE block toast:', await p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent.replace(/\s+/g, ' ').slice(0, 60) : 'none'; }));
    const undo = await p.evaluate(() => { const b = Array.from(document.querySelectorAll('.toast button, .toast a')).find(x => x.textContent.indexOf('تراجع') !== -1); if (b) { b.click(); return true; } return false; });
    await sleep(1800);
    console.log('LIVE undo clicked:', undo, '| count after:', await p.$eval('#usersCount', e => e.textContent));
  }

  await p.goto(BASE + '/admin/jobs', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  console.log('LIVE JOBS count:', await p.$eval('#jobsCount', e => e.textContent));
  await p.select('#jobStatus', 'draft'); await sleep(1000);
  console.log('LIVE JOBS draft filter:', await p.$eval('#jobsCount', e => e.textContent));
  await p.screenshot({ path: '/downloads/live-adm-jobs.png' });

  await p.goto(BASE + '/admin/audit', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  console.log('LIVE AUDIT count:', await p.$eval('#auditCount', e => e.textContent));
  console.log('LIVE AUDIT chips:', JSON.stringify(await p.$$eval('#auditBody .chip', r => Array.from(new Set(r.map(x => x.textContent))))));
  console.log('LIVE AUDIT day rows:', JSON.stringify(await p.$$eval('.day-row', r => r.map(x => x.textContent))));
  await p.screenshot({ path: '/downloads/live-adm-audit.png' });
  const opt = await p.$$eval('#auditAction option', o => o[1].value);
  await p.select('#auditAction', opt); await sleep(1000);
  console.log('LIVE AUDIT action filter', opt, '->', await p.$eval('#auditCount', e => e.textContent));

  // 390
  await p.setViewport({ width: 390, height: 900 });
  for (const [u, n] of [['/admin/users', 'live-adm-users-390'], ['/admin/jobs', 'live-adm-jobs-390'], ['/admin/audit', 'live-adm-audit-390']]) {
    await p.goto(BASE + u, { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
    const m = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth,
      off: Array.from(document.querySelectorAll('button,input,select,a.btn')).filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > 390.5); }).map(e => (e.id || e.className) + ':' + Math.round(e.getBoundingClientRect().right)) }));
    console.log(n, JSON.stringify(m));
    await p.screenshot({ path: '/downloads/' + n + '.png' });
  }

  // company page
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/companies', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2000);
  const link = await p.$$eval('a[href^="/companies/"]', a => a[0] && a[0].getAttribute('href'));
  await p.goto(BASE + link, { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2500);
  console.log('LIVE COMPANY', link);
  console.log('LIVE COMPANY bdi:', JSON.stringify(await p.$$eval('bdi', b => b.map(x => x.textContent))));
  console.log('LIVE COMPANY review CTAs:', JSON.stringify(await p.$$eval('#firstReview,#addReview', b => b.map(x => x.id))));
  await p.screenshot({ path: '/downloads/live-company-fix.png' });
  console.log('ERRORS:', JSON.stringify(errs.slice(0, 5)));
  await b.close();
})();
