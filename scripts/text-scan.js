// مسح نصّي: بيدور على علامات عطل في النص الظاهر — undefined/null/NaN/[object Object]،
// مفاتيح ترجمة ظاهرة (زي me.sv.title)، شرطات/أقواس مكررة، ومسافات غريبة.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ROUTES = {
  seeker: ['/', '/jobs', '/companies', '/salaries', '/me/applications', '/me/saved', '/me/interviews', '/me/offers', '/me/messages', '/me/notifications', '/me/profile', '/me/settings', '/me/activity'],
  employer: ['/employer', '/employer/jobs', '/employer/applicants', '/employer/interviews', '/employer/offers', '/employer/company', '/employer/team', '/employer/report', '/employer/messages'],
  admin: ['/admin', '/admin/users', '/admin/manage', '/admin/audit', '/admin/jobs', '/admin/reports']
};
const PATTERNS = [
  { name: 'undefined', re: /undefined/ },
  { name: 'null', re: /\bnull\b/ },
  { name: 'NaN', re: /NaN/ },
  { name: 'object', re: /\[object Object\]/ },
  { name: 'مفتاح ترجمة', re: /\b[a-z]{2,10}(\.[a-zA-Z]{2,12}){2,}\b/ },
  { name: 'علامة استفهام مكررة', re: /\?\?/ },
  // «...» علامة قطع/تحميل مشروعة — بنمسك بس نقطتين في نص عادي
  { name: 'نقطة مكررة', re: /(?<!\.)\.\.(?!\.)/ },
  { name: 'شرطة مكررة', re: /--/ },
  { name: 'قوسين فاضيين', re: /\(\s*\)/ },
  // مسافة قبل علامة: اتشالت — النص المقطوع في الكروت بيعملها كذب
  { name: 'علامة ترقيم مكررة', re: /[،,]{2,}/ }
];
async function login(p, role) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
}
(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await browser.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const problems = [];
  let checked = 0;
  for (const role of Object.keys(ROUTES)) {
    await login(p, role);
    for (const route of ROUTES[role]) {
      await p.goto(BASE + route, { waitUntil: 'domcontentloaded', timeout: 90000 });
      let txt = '';
      for (let i = 0; i < 30; i++) { txt = await p.evaluate(() => (document.getElementById('main') || document.body).innerText); if (txt && txt.length > 80) break; await sleep(400); }
      checked++;
      const lines = txt.split('\n').map((x) => x.trim()).filter(Boolean);
      for (const pat of PATTERNS) {
        for (const line of lines) {
          if (!pat.re.test(line)) continue;
          // استثناءات معروفة: أسماء نطاقات وإيميلات وأرقام إصدارات
          if (/example\.com|\.app\b|wazefni\.onrender\.com|@/.test(line)) continue;
          problems.push(role + ' ' + route + ' [' + pat.name + '] «' + line.slice(0, 70) + '»');
        }
      }
    }
  }
  await browser.close();
  if (problems.length) {
    console.log('صفحات مفحوصة: ' + checked + ' — ملاحظات: ' + problems.length);
    [...new Set(problems)].slice(0, 40).forEach((x) => console.log('  ✗ ' + x));
    process.exit(1);
  }
  console.log('مسح النص: ' + checked + ' صفحة نضيفة — مفيش undefined/null/NaN/مفاتيح ظاهرة.');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
