// ============================================================
// check-en.js — فحص الواجهة الإنجليزية (بند ٤٠١)
// بيدخل على الصفحات بالإنجليزي وبيعدّ النصوص العربية الباقية.
// الاستخدام: BASE=http://localhost:3000 node scripts/check-en.js
// ============================================================

const puppeteer = require('puppeteer');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '/tmp';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

const ROUTES = [
  ['home', '/'], ['jobs', '/jobs'], ['login', '/login'], ['register', '/register'],
  ['about', '/about'], ['faq', '/faq'], ['privacy', '/privacy'], ['terms', '/terms'], ['salaries', '/salaries'],
  ['companies', '/companies'], ['me-applications', '/me/applications'], ['me-profile', '/me/profile'],
  ['me-settings', '/me/settings'], ['me-saved', '/me/saved'], ['me-interviews', '/me/interviews'],
  ['messages', '/messages'], ['employer', '/employer'], ['employer-jobs', '/employer/jobs'],
  ['employer-applicants', '/employer/applicants'], ['employer-company', '/employer/company'],
  ['admin', '/admin'], ['admin-users', '/admin/users']
];

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(function () {
    window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true;
    try { localStorage.setItem('wz_lang', 'en'); } catch (e) {}
  });
  let total = 0;
  const report = [];

  async function go(url) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 40000 });
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 20000 }).catch(function () {});
    await sleep(700);
  }

  async function loginAs(role) {
    await go('/login');
    await page.evaluate(function (r) {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      return fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' },
        body: JSON.stringify({ role: r }), credentials: 'same-origin'
      });
    }, role);
    await sleep(200);
  }

  async function check(name, url) {
    await go(url);
    const res = await page.evaluate(function () {
      const leftovers = [];
      function walk(node) {
        if (node.nodeType === 3) {
          const t = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
          if (t && /[\u0600-\u06FF]/.test(t)) leftovers.push(t);
          return;
        }
        if (node.nodeType !== 1) return;
        if (/^(SCRIPT|STYLE)$/.test(node.nodeName)) return;
        ['placeholder', 'title', 'aria-label'].forEach(function (a) {
          const v = node.getAttribute && node.getAttribute(a);
          if (v && /[\u0600-\u06FF]/.test(v)) leftovers.push(a + ': ' + v);
        });
        Array.prototype.forEach.call(node.childNodes, walk);
      }
      walk(document.body);
      return { dir: document.documentElement.dir, leftovers: leftovers };
    });
    total += res.leftovers.length;
    report.push({ name: name, url: url, dir: res.dir, count: res.leftovers.length, all: res.leftovers });
    await page.screenshot({ path: SHOTS + '/en-' + name + '.png', fullPage: false });
    console.log((res.leftovers.length === 0 ? '✓' : '•') + ' ' + name + ' (' + res.dir + ') — عربي باقي: ' + res.leftovers.length +
      (res.count ? ' | ' + res.leftovers.slice(0, 4).join(' // ') : ''));
  }

  for (const r of ROUTES.slice(0, 10)) await check(r[0], r[1]);
  await loginAs('seeker');
  for (const r of ROUTES.slice(10, 16)) await check(r[0], r[1]);
  await loginAs('employer');
  for (const r of ROUTES.slice(16, 20)) await check(r[0], r[1]);
  await loginAs('admin');
  for (const r of ROUTES.slice(20)) await check(r[0], r[1]);

  console.log('\nإجمالي النصوص العربية الباقية: ' + total);
  require('fs').writeFileSync('/tmp/en-report.json', JSON.stringify(report, null, 1));
  await browser.close();
}

main().catch(function (e) { console.error(e); process.exit(1); });
