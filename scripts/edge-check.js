// حالات حدّية: عنوان وظيفة طويل جدًا، بحث بصفر نتائج، تقديم بسيرة، إشعارات.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3310';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(p, role) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 40; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(300); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
  return csrf;
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844 });
  // 1) صاحب عمل: عنوان طويل جدًا
  await login(p, 'employer');
  const longTitle = 'مطور واجهات أمامية أول ' + 'ك'.repeat(120);
  const created = await p.evaluate(async (title) => {
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    const r = await fetch('/api/jobs', {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf },
      credentials: 'same-origin',
      body: JSON.stringify({ title: title, city: 'القاهرة', type: 'full', workMode: 'onsite', dept: 'هندسة', description: 'وصف ' + 'ط'.repeat(400), requirements: 'مهارات', salaryMin: 10000, salaryMax: 20000, status: 'published', skills: ['JavaScript', 'CSS'] })
    });
    const d = await r.json();
    return { status: r.status, id: d.job && d.job.id, titleLen: d.job && String(d.job.title).length, msg: d.message };
  }, longTitle);
  console.log('إنشاء وظيفة بعنوان ' + longTitle.length + ' حرف: ' + JSON.stringify(created));
  // 2) باحث: البحث بصفر نتائج + عرض عنوان طويل على ٣٩٠
  await login(p, 'seeker');
  await p.goto(BASE + '/jobs?q=' + encodeURIComponent('zzzqqqxxx'), { waitUntil: 'domcontentloaded' });
  let empty = '';
  for (let i = 0; i < 40; i++) { empty = await p.evaluate(() => (document.getElementById('main') || document.body).innerText); if (/مفيش|لا يوجد|نتيجة/.test(empty)) break; await sleep(400); }
  console.log('صفر نتائج: ' + JSON.stringify((empty.match(/[^\n]*(?:مفيش|لا يوجد)[^\n]*/g) || []).slice(0, 3)));
  const ov = await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  console.log('تمرير أفقي بصفحة صفر نتائج: ' + ov);
  // 3) عرض الوظيفة الطويلة على ٣٩٠
  if (created.id) {
    await p.goto(BASE + '/jobs/' + created.id, { waitUntil: 'domcontentloaded' });
    for (let i = 0; i < 40; i++) { const t = await p.evaluate(() => (document.getElementById('main') || document.body).innerText); if (/وصف|متطلبات/.test(t)) break; await sleep(400); }
    const j = await p.evaluate(() => {
      const h = document.querySelector('#main h1, #main h2');
      return { h1: h ? h.innerText.length : null, h1Overflow: h ? h.scrollWidth - h.clientWidth : null, pageOverflow: document.documentElement.scrollWidth - document.documentElement.clientWidth, titleTail: h ? h.innerText.slice(-12) : null };
    });
    console.log('صفحة الوظيفة الطويلة: ' + JSON.stringify(j));
    await p.screenshot({ path: '/downloads/wz-long-title-390.png' });
  }
  // 4) الإشعارات
  await p.goto(BASE + '/me/notifications', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('#main button').length); if (n) break; await sleep(400); }
  const notif = await p.evaluate(() => ({
    buttons: [...document.querySelectorAll('#main button')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()).slice(0, 8),
    items: document.querySelectorAll('#main .card, #main [data-notif]').length
  }));
  console.log('الإشعارات: ' + JSON.stringify(notif));
  await b.close();
})();
