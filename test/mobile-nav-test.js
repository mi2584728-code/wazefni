// ============================================================
// mobile-nav-test.js — منيو الموبايل: كل لينك بيتداس ويتنقل فعلاً (٣٩٠px)
// التشغيل: BASE=https://... node test/mobile-nav-test.js
// ============================================================

const puppeteer = require('puppeteer');
const fs = require('fs');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '/tmp';
const PREFIX = process.env.PREFIX || 'mob';
let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
  const errors = [];
  page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text().slice(0, 120)); });

  async function ready() {
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 20000 }).catch(function () {});
    await sleep(500);
  }
  async function goto(url) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
    await ready();
  }
  async function openMenu() {
    await page.evaluate(function () {
      const b = document.getElementById('menuBtn');
      if (b) b.click();
    });
    await sleep(350);
    return page.evaluate(function () {
      const m = document.getElementById('mobileMenu');
      return m ? Array.from(m.querySelectorAll('a')).map(function (a) {
        return { href: a.getAttribute('href'), label: a.innerText.trim() };
      }) : [];
    });
  }

  const roles = [
    { role: null, name: 'زائر' },
    { role: 'seeker', name: 'باحث' },
    { role: 'employer', name: 'صاحب عمل' },
    { role: 'admin', name: 'إدارة' }
  ];

  for (const r of roles) {
    await goto('/');
    if (r.role) {
      await page.evaluate(function (role) {
        const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
        return fetch('/api/auth/demo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' },
          body: JSON.stringify({ role: role }), credentials: 'same-origin'
        });
      }, r.role);
      await goto('/');
    }
    const links = await openMenu();
    ok(links.length >= 5, 'منيو ' + r.name + ' فيها لينكات (' + links.length + ')');
    await page.screenshot({ path: SHOTS + '/' + PREFIX + '-' + (r.role || 'guest') + '-menu.png' });
    ok((await page.evaluate(function () {
      const m = document.getElementById('mobileMenu');
      const btn = document.getElementById('menuBtn');
      const r1 = m ? m.getBoundingClientRect() : null;
      const r2 = btn ? btn.getBoundingClientRect() : null;
      return !!r1 && r1.height > 60 && !!r2 && r2.width > 10;
    })), 'المنيو بتفتح وزرار الهامبرجر ظاهر — ' + r.name);

    for (const link of links) {
      await goto('/');
      await openMenu();
      const clicked = await page.evaluate(function (href) {
        const m = document.getElementById('mobileMenu');
        const a = Array.prototype.slice.call(m.querySelectorAll('a')).filter(function (x) { return x.getAttribute('href') === href; })[0];
        if (!a) return false;
        a.click();
        return true;
      }, link.href);
      if (!clicked) { ok(false, 'لينك ' + link.label + ' موجود في المنيو'); continue; }
      await sleep(1100);
      let state = { url: '', main: 0 };
      try {
        state = await page.evaluate(function () {
          return { url: location.pathname, main: document.getElementById('main').innerText.trim().length };
        });
      } catch (e) {
        state = { url: page.url().replace(BASE, ''), main: 999 };
      }
      const expected = link.href.split('?')[0];
      const arrived = state.url === expected || (expected !== '/' && state.url.indexOf(expected) === 0);
      ok(arrived && state.main > 40 && !state.notFound, 'منيو ' + r.name + ': «' + link.label + '» بينقل لـ ' + expected, state.url + (state.notFound ? ' (صفحة غير موجودة!)' : ''));
    }
  }

  ok(errors.length === 0, 'مفيش أخطاء JavaScript على الموبايل', errors.slice(0, 2).join(' | '));
  await browser.close();
  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
}

main().catch(function (e) { console.error('فشل الاختبار:', e); process.exitCode = 1; });
