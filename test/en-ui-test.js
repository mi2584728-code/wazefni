// ============================================================
// en-ui-test.js — اختبار الواجهة الإنجليزية على متصفح حقيقي (بند ٤٠١)
// التشغيل: BASE=https://... SHOTS=/downloads node test/en-ui-test.js
// ============================================================

const puppeteer = require('puppeteer');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '/tmp';
const PREFIX = process.env.PREFIX || 'en';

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
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
  const errors = [];
  page.on('console', function (m) { if (m.type() === 'error') errors.push(m.text()); });

  async function go(url) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 25000 }).catch(function () {});
    await sleep(900);
  }
  const countArabic = function () {
    let n = 0;
    const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = w.nextNode())) {
      const t = (node.nodeValue || '').trim();
      if (t && /[\u0600-\u06FF]/.test(t) && !/^(ع|العربية)$/.test(t)) n++;
    }
    return n;
  };

  await go('/');
  await page.click('#langBtn');
  await sleep(1000);
  const en = await page.evaluate(function () {
    return { dir: document.documentElement.dir, lang: document.documentElement.lang, text: document.body.innerText };
  });
  ok(en.dir === 'ltr' && en.lang === 'en', 'التبديل للإنجليزي بيقلب الاتجاه', en.dir + '/' + en.lang);
  ok(en.text.indexOf('Jobs') !== -1 && en.text.indexOf('Sign in') !== -1, 'القوائم الأساسية بالإنجليزي');
  ok(/Find a job|Search jobs|Browse/.test(en.text), 'عنوان الصفحة الرئيسية بالإنجليزي');
  const homeArabic = await page.evaluate(countArabic);
  ok(homeArabic <= 15, 'الصفحة الرئيسية شبه خالية من العربي في وضع الإنجليزي', String(homeArabic));
  await page.screenshot({ path: path.join(SHOTS, PREFIX + '-home.png') });

  await go('/jobs');
  const jobsText = await page.evaluate(function () { return document.body.innerText; });
  ok(jobsText.indexOf('Cairo') !== -1 || jobsText.indexOf('Remote') !== -1, 'المدن بالإنجليزي');
  await page.screenshot({ path: path.join(SHOTS, PREFIX + '-jobs.png') });

  await page.click('#langBtn');
  await sleep(900);
  const dirBack = await page.evaluate(function () { return document.documentElement.dir; });
  ok(dirBack === 'rtl', 'الرجوع للعربي بيرجّع الاتجاه', dirBack);
  await page.screenshot({ path: path.join(SHOTS, PREFIX + '-back-ar.png') });
  ok(errors.length === 0, 'مفيش أخطاء JavaScript في وضع الإنجليزي', errors.slice(0, 3).join(' | '));

  await browser.close();
  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
}

main().catch(function (e) { console.error('فشل الاختبار:', e); process.exitCode = 1; });
