// نسبة العربي في نصوص الواجهة الثابتة فقط (مش محتوى الشركات/الوظائف)
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const AR = /[\u0600-\u06FF]/g;
function ratio(t) {
  const s = String(t || '').replace(/\s+/g, '');
  const ar = (s.match(AR) || []).length;
  const la = (s.match(/[A-Za-z]/g) || []).length;
  return (ar + la) ? Math.round((ar / (ar + la)) * 100) : 0;
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const out = [];
  // صفحات كلها واجهة: الدخول والتسجيل
  for (const url of ['/login', '/register']) {
    await p.goto(BASE + url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2200);
    const t = await p.evaluate(() => document.getElementById('main').innerText);
    out.push({ page: url, staticOnly: true, arabic: ratio(t) });
  }
  // عناصر واجهة محددة في صفحات فيها بيانات
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2600);
  const chrome = await p.evaluate(() => {
    const pick = sel => Array.from(document.querySelectorAll(sel)).map(e => e.innerText || e.textContent || '').join(' ');
    return {
      header: pick('.topbar'),
      filters: pick('aside'),
      toolbar: pick('.list-toolbar'),
      headings: pick('h1, h2, h3')
    };
  });
  out.push({ page: '/jobs', part: 'header', arabic: ratio(chrome.header) });
  out.push({ page: '/jobs', part: 'filters', arabic: ratio(chrome.filters) });
  out.push({ page: '/jobs', part: 'toolbar', arabic: ratio(chrome.toolbar) });
  out.push({ page: '/jobs', part: 'headings', arabic: ratio(chrome.headings) });
  const avg = Math.round(out.filter(o => o.page === '/jobs').reduce((a, o) => a + o.arabic, 0) / 4);
  console.log(JSON.stringify(out, null, 1));
  console.log('STATIC UI ARABIC (chrome average on /jobs):', avg + '%');
  console.log('LOGIN PAGE:', out[0].arabic + '% | REGISTER:', out[1].arabic + '%');
  await b.close();
})();
