const puppeteer = require('puppeteer');
const PAGES = [
  ['seeker', '/me/applications'], ['seeker', '/me/offers'], ['seeker', '/me/interviews'],
  ['seeker', '/messages'], ['employer', '/employer/applicants'], ['employer', '/employer/offers'],
  ['employer', '/employer/interviews'], ['employer', '/employer/jobs'],
  ['admin', '/admin/users'], ['admin', '/admin/jobs'], ['admin', '/admin/manage']
];
(async () => {
  const b = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const bad = [];
  let cur = null;
  p.on('response', (r) => {
    if (r.url().includes('/api/') && r.status() >= 400) bad.push({ page: cur, status: r.status(), what: r.url().replace('http://localhost:3000','') });
  });
  async function login(role) {
    await p.goto('http://localhost:3000/login', { waitUntil: 'load' }); await new Promise(r=>setTimeout(r,600));
    await p.evaluate((r) => fetch('/api/auth/demo', { method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||''}, body: JSON.stringify({role:r}), credentials:'same-origin' }), role);
    await new Promise(r=>setTimeout(r,500));
  }
  let role = null;
  for (const [r, url] of PAGES) {
    if (r !== role) { await login(r); role = r; }
    cur = url;
    await p.goto('http://localhost:3000' + url, { waitUntil: 'load' }); await new Promise(x=>setTimeout(x,1800));
    const btns = await p.evaluate(() => Array.from(document.querySelectorAll('#main button')).map((b,i)=>({i, t:(b.innerText||'').trim()})).filter(x=>x.t).slice(0,5));
    for (const btn of btns) {
      await p.evaluate((i) => { const bs = Array.from(document.querySelectorAll('#main button')).filter(b=>(b.innerText||'').trim()); if (bs[i]) bs[i].click(); }, btn.i);
      await new Promise(x=>setTimeout(x,800));
      const state = await p.evaluate(() => ({ modal: !!document.querySelector('.modal'), toast: (document.querySelector('.toast')||{}).innerText || '', err: document.body.innerText.includes('حصل خطأ') }));
      if (state.err || /خطأ/.test(state.toast)) bad.push({ page: url, status: 'ui', what: 'زر: ' + btn.t + ' | ' + (state.toast||'خطأ في الصفحة') });
      if (state.modal) {
        const mb = await p.evaluate(() => Array.from(document.querySelectorAll('.modal button')).map(x=>(x.innerText||'').trim()).filter(Boolean).slice(0,4));
        for (const label of mb) {
          if (/حذف|إلغاء$|رفض/.test(label)) continue;
          await p.evaluate((l) => { const b = Array.from(document.querySelectorAll('.modal button')).find(x=>(x.innerText||'').trim()===l); if (b) b.click(); }, label);
          await new Promise(x=>setTimeout(x,600));
          if (!(await p.evaluate(()=>!!document.querySelector('.modal')))) break;
        }
        await p.keyboard.press('Escape').catch(()=>{});
        await new Promise(x=>setTimeout(x,250));
      }
      const here = await p.evaluate(()=>location.pathname);
      if (here !== url) { await p.goto('http://localhost:3000' + url, { waitUntil:'load' }).catch(()=>{}); await new Promise(x=>setTimeout(x,500)); }
    }
    process.stdout.write('. ' + url + '\n');
  }
  console.log('مشاكل:', bad.length);
  const seen = new Set();
  bad.forEach(x => { const k = x.page + x.what; if (!seen.has(k)) { seen.add(k); console.log(' -', x.page, '|', x.status, '|', x.what); } });
  await b.close();
})();
