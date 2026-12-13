// ============================================================
// roles-test.js — أزرار الأدوار في صفحة الدخول (دخول فعلي لكل دور)
// التشغيل: BASE=https://... SHOTS=/downloads node test/roles-test.js
// ============================================================

const puppeteer = require('puppeteer');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '/tmp';
const PREFIX = process.env.PREFIX || 'roles';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}

const ROLES = [
  { role: 'seeker', label: 'باحث عن عمل', expect: '/me/applications', marker: 'طلباتي' },
  { role: 'employer', label: 'صاحب عمل', expect: '/employer', marker: 'لوحة التحكم' },
  { role: 'admin', label: 'إدارة', expect: '/admin', marker: 'لوحة الإدارة' }
];

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 430, height: 900, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
  const errors = [];
  page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });

  async function go(url) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 25000 }).catch(function () {});
    await sleep(800);
  }

  await go('/login');
  const buttons = await page.evaluate(function () {
    return Array.from(document.querySelectorAll('[data-demo]')).map(function (b) {
      return { role: b.getAttribute('data-demo'), text: b.innerText.replace(/\s+/g, ' ').trim() };
    });
  });
  ok(buttons.length === 3, 'صفحة الدخول فيها ٣ أزرار أدوار', String(buttons.length));
  ok(buttons.every(function (b) { return b.text.length > 25; }), 'كل زرار معاه سطر صلاحيات', JSON.stringify(buttons.map(function (b) { return b.text.slice(0, 20); })));
  await page.screenshot({ path: SHOTS + '/' + PREFIX + '-login.png' });

  for (const item of ROLES) {
    await go('/login');
    await page.evaluate(function (r) {
      const b = document.querySelector('[data-demo="' + r + '"]');
      if (b) b.click();
    }, item.role);
    await sleep(2200);
    const state = await page.evaluate(function () {
      return { url: location.pathname, text: document.body.innerText.slice(0, 3000) };
    });
    ok(state.url.indexOf(item.expect) === 0, 'زرار «' + item.label + '» بيدخّل على ' + item.expect, state.url);
    ok(state.text.indexOf(item.marker) !== -1, 'شاشة «' + item.label + '» ظاهرة', state.text.slice(0, 60));
    const me = await page.evaluate(function () {
      return fetch('/api/auth/me').then(function (r) { return r.json(); });
    });
    ok(me && me.user && me.user.role === item.role, 'الجلسة فعلاً بدور ' + item.role, me && me.user && me.user.role);
    await page.screenshot({ path: SHOTS + '/' + PREFIX + '-' + item.role + '.png' });
  }

  // الإدارة: البيانات الشخصية مقنّعة في اللوحة
  await go('/admin/users');
  await page.waitForFunction(function () { return /\*{3}[^\s]*@/.test(document.body.innerText); }, { timeout: 15000 }).catch(function () {});
  await sleep(600);
  const adminText = await page.evaluate(function () { return document.body.innerText; });
  ok(/\*{3}[^\s]*@/.test(adminText), 'لوحة الإدارة بتعرض إيميلات مقنّعة', adminText.slice(0, 80));
  await page.screenshot({ path: SHOTS + '/' + PREFIX + '-admin-users.png' });

  ok(errors.length === 0, 'مفيش أخطاء JavaScript', errors.slice(0, 2).join(' | '));

  await browser.close();
  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
}

main().catch(function (e) { console.error('فشل الاختبار:', e); process.exitCode = 1; });
