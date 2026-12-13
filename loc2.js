const puppeteer = require('puppeteer');
const BASE = 'http://localhost:3111';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SSE = true; });
  const errs = []; p.on('pageerror', e => errs.push(String(e).slice(0,120)));
  p.on('console', m => { if (m.type() === 'error') errs.push('C:' + m.text().slice(0,120)); });
  await p.setViewport({ width: 1280, height: 950 });
  await p.goto(BASE + '/login', { waitUntil: 'load' }); await sleep(1200);
  await p.evaluate(() => fetch('/api/auth/demo', { method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||''}, body: JSON.stringify({role:'seeker'}), credentials:'same-origin'}));
  await sleep(1000);

  // applications list: filename dir
  await p.goto(BASE + '/me/applications', { waitUntil: 'load' }); await sleep(1800);
  console.log('APPS LIST | ملفات ltr:', await p.evaluate(() => document.querySelectorAll('.filename[dir="ltr"]').length), '| تسريب:', await p.evaluate(() => /job-page|bulk\b/.test(document.querySelector('#main').innerText)));

  // find an uncovered job via API
  const uncovered = await p.evaluate(async () => {
    const d = await fetch('/api/jobs?limit=20').then(r=>r.json());
    for (const j of d.jobs) {
      const det = await fetch('/api/jobs/' + j.id).then(r=>r.json());
      if (det.job && !det.job.alertCoveredBy) return j.id;
    }
    return null;
  });
  console.log('JOB مش مغطّى:', uncovered);
  if (uncovered) {
    await p.goto(BASE + '/jobs/' + uncovered, { waitUntil: 'load' }); await sleep(1800);
    console.log('  الزر قبل:', await p.evaluate(() => document.getElementById('alertBtn').innerText));
    await p.evaluate(() => document.getElementById('alertBtn').click()); await sleep(1800);
    console.log('  الزر بعد:', await p.evaluate(() => document.getElementById('alertBtn').innerText));
    console.log('  توست:', await p.evaluate(() => (document.querySelector('.toast')||{}).innerText || 'لا يوجد'));
    await p.screenshot({ path: '/downloads/loc-job-alert-desk.png' });
  }

  // mobile 390 checks
  await p.setViewport({ width: 390, height: 844 });
  for (const path of ['/me/saved', '/jobs/' + (uncovered || 'job-129')]) {
    await p.goto(BASE + path, { waitUntil: 'load' }); await sleep(2000);
    const m = await p.evaluate(() => {
      const vw = window.innerWidth;
      const bs = Array.from(document.querySelectorAll('#main button, #main a.btn')).filter(x=>x.getBoundingClientRect().width>0);
      const outside = bs.filter(x => { const r = x.getBoundingClientRect(); return r.left < -0.5 || r.right > vw + 0.5; }).map(x=>x.innerText.trim());
      return { n: bs.length, outside, hscroll: document.documentElement.scrollWidth > vw + 1 };
    });
    console.log('390', path, '| أزرار:', m.n, '| برّه:', JSON.stringify(m.outside), '| سكرول:', m.hscroll);
    await p.screenshot({ path: '/downloads/loc' + path.replace(/\//g,'-') + '-390.png', fullPage: true });
  }
  console.log('ERRORS:', errs.slice(0,4));
  await b.close();
})();
