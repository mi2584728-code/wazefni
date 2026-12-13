// فحص الحالات والحدود: قرار صاحب العمل → حالة الباحث، وظيفة مقفولة، تقديم مكرر، بيانات الشركة
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(...a);
const mainText = p => p.evaluate(() => document.getElementById('main').innerText.replace(/\s+/g, ' '));
const toast = p => p.evaluate(() => { const t = document.querySelector('.toast'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : ''; });
async function login(p, email, pass) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1200);
  await p.type('#email', email); await p.type('#password', pass);
  await p.click('button[type=submit]'); await sleep(2600);
  return p.evaluate(() => location.pathname);
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const errs = [];
  const p = await b.newPage();
  p.on('pageerror', e => errs.push(e.message));
  await p.setViewport({ width: 1280, height: 1000 });

  // ---------- A) قرار صاحب العمل ----------
  await login(p, 'noura@madatech.example', 'demo1234');
  await p.goto(BASE + '/employer/applicants', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2600);
  log('A1 applicants page:', (await mainText(p)).slice(0, 120));
  log('A2 status controls:', JSON.stringify(await p.evaluate(() => Array.from(document.querySelectorAll('#main select, #main [data-status], #main [data-stage]')).slice(0, 8).map(e => ({ tag: e.tagName, id: e.id, name: e.getAttribute('name'), opts: e.options ? Array.from(e.options).map(o => o.value).slice(0, 6) : null, act: e.getAttribute('data-status') || e.getAttribute('data-stage') })))));
  const rowBtns = await p.evaluate(() => Array.from(document.querySelectorAll('#main button')).map(x => ({ id: x.id, cls: x.className.slice(0, 30), t: x.textContent.trim().slice(0, 22) })).slice(0, 20));
  log('A3 buttons:', JSON.stringify(rowBtns));

  // ---------- B) وظيفة مقفولة ----------
  const title = 'وظيفة مقفولة للفحص ' + Date.now();
  await p.goto(BASE + '/employer/jobs/new', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1800);
  await p.type('input[name=title]', title);
  await p.type('input[name=city]', 'القاهرة');
  const d = await p.$('textarea[name=description]'); if (d) await d.type('وصف وظيفة هتقفل.');
  await p.click('button[type=submit][data-mode=published]'); await sleep(3000);
  await p.goto(BASE + '/employer/jobs', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2400);
  const closeInfo = await p.evaluate(async t => {
    const r = await fetch('/api/employer/jobs', { headers: { 'X-CSRF-Token': (document.cookie.match(/csrf=([^;]+)/) || [])[1] || '' } });
    const dd = await r.json().catch(() => null);
    return { apiOk: !!dd, hasClose: !!document.querySelector('[data-close], [data-action=close], button') };
  }, title);
  log('B1 employer jobs page close controls:', JSON.stringify(closeInfo));
  log('B2 job row buttons:', JSON.stringify(await p.evaluate(() => Array.from(document.querySelectorAll('#main button, #main a.btn')).map(x => x.textContent.trim().slice(0, 18)).slice(0, 18))));

  // ---------- D) بيانات الشركة ----------
  await p.goto(BASE + '/employer/company', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2400);
  log('D1 company page:', (await mainText(p)).slice(0, 140));
  log('D2 company fields:', JSON.stringify(await p.evaluate(() => Array.from(document.querySelectorAll('#main input, #main textarea')).map(e => ({ n: e.name, v: (e.value || '').slice(0, 22) })).slice(0, 10))));
  await p.screenshot({ path: '/downloads/j-employer-company.png' });

  // ---------- C) تقديم مكرر على مستوى الـAPI ----------
  await login(p, 'sara@example.com', 'demo1234');
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2200);
  const dup = await p.evaluate(async () => {
    const tok = (document.cookie.match(/csrf=([^;]+)/) || [])[1] || '';
    const list = await (await fetch('/api/jobs?limit=50')).json();
    const mine = (list.jobs || []).find(j => j.myApplication);
    if (!mine) return { none: true };
    const r = await fetch('/api/jobs/' + mine.id + '/apply', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': tok }, body: JSON.stringify({ coverLetter: 'محاولة تانية' }) });
    return { status: r.status, body: (await r.text()).slice(0, 160) };
  });
  log('C1 double apply:', JSON.stringify(dup));

  log('ERRORS:', JSON.stringify(errs.slice(0, 4)));
  await b.close();
})();
