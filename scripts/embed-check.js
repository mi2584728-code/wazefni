// التقديم المضمّن: بدون هيدر/فوتر + الفورم بيبعت فعلاً.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3397';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 420, height: 800 });
  const net = [];
  p.on('response', (r) => { if (/\/api\/public/.test(r.url()) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 160)));
  await p.goto(BASE + '/embed/job-100', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => !!document.querySelector('#embedForm'), { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(600);
  const chrome = await p.evaluate(() => {
    const vis = (sel) => { const el = document.querySelector(sel); if (!el) return 'missing'; return getComputedStyle(el).display === 'none' ? 'hidden' : 'visible'; };
    return { topbar: vis('.topbar'), tabbar: vis('.tabbar'), footer: vis('.footer'), title: (document.querySelector('#main h2') || {}).innerText || null };
  });
  console.log('الكروم: ' + JSON.stringify(chrome));
  await p.type('#embedForm [name=name]', 'سارة إبراهيم');
  await p.type('#embedForm [name=email]', 'sara.embed@example.com');
  await p.type('#embedForm [name=phone]', '01000000000');
  await p.click('#embedForm button[type=submit]');
  await sleep(2500);
  const out = await p.evaluate(() => ({ msg: (document.querySelector('#embedMsg') || {}).innerText || null }));
  console.log('بعد الإرسال: ' + JSON.stringify(out));
  console.log('الشبكة: ' + JSON.stringify(net));
  await p.screenshot({ path: '/downloads/wz-embed-form.png' });
  await b.close();
  const ok = chrome.topbar === 'hidden' && chrome.tabbar === 'hidden' && net.some((x) => /201|200/.test(x));
  console.log(ok ? 'PASS' : 'FAIL');
  if (!ok) process.exit(1);
})();
