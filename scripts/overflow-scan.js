// كشف التمرير الأفقي: بيفتح الصفحات على عرض ٣٩٠ ويطلّع أي عنصر محتواه أعرض من نفسه
// أو أي عنصر بيعدّي حدود الشاشة — زي رابط طويل في فقاعة رسالة.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/,/jobs,/companies,/salaries,/messages,/me/applications,/me/saved,/me/profile,/me/settings').split(',');
const ROLE = process.env.ROLE || 'seeker';
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await browser.newPage();
  await p.setViewport({ width: 390, height: 844 });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, ROLE);
  if (st !== 200) { console.log('الدخول فشل ' + st); process.exit(1); }
  const problems = [];
  for (const route of ROUTES) {
    await p.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
    for (let i = 0; i < 30; i++) { const t = await p.evaluate(() => (document.getElementById('main') || document.body).innerText.length); if (t > 80) break; await sleep(400); }
    const found = await p.evaluate(() => {
      const out = [];
      const vw = document.documentElement.clientWidth;
      document.querySelectorAll('#main *').forEach((el) => {
        if (!el.clientWidth) return;
        // حقول الإدخال بتتمرّر جوّاها بشكل طبيعي لما القيمة تطول — مش عيب تخطيط
        if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
        const style = getComputedStyle(el);
        if (style.overflowX === 'auto' || style.overflowX === 'scroll' || style.overflow === 'hidden') return;
        const diff = el.scrollWidth - el.clientWidth;
        const rect = el.getBoundingClientRect();
        const outside = rect.right > vw + 2 || rect.left < -2;
        if (diff > 2 || outside) {
          out.push({ tag: el.tagName, cls: (el.className || '').toString().slice(0, 40), diff, outside, text: (el.innerText || '').replace(/\s+/g, ' ').slice(0, 40) });
        }
      });
      return { pageOverflow: document.documentElement.scrollWidth - vw, items: out.slice(0, 6) };
    });
    if (found.pageOverflow > 2 || found.items.length) {
      problems.push({ route, ...found });
    }
    console.log(route + ': pageOverflow=' + found.pageOverflow + ' عناصر=' + found.items.length);
  }
  await browser.close();
  if (problems.length) {
    console.log('\nمشاكل تمرير أفقي: ' + problems.length + ' صفحة');
    problems.forEach((x) => {
      console.log('  ✗ ' + x.route + ' (تمرير الصفحة ' + x.pageOverflow + ')');
      x.items.forEach((i) => console.log('     - ' + i.tag + '.' + i.cls + ' فرق=' + i.diff + (i.outside ? ' بره الشاشة' : '') + ' «' + i.text + '»'));
    });
    process.exit(1);
  }
  console.log('\nمفيش تمرير أفقي على أي صفحة من اللي اتفحصت.');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
