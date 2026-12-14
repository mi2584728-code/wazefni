// me-text-baseline.js — نص صفحات الباحث قبل/بعد الترحيل (للمقارنة)
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3180';
const OUT = process.env.OUT || '/tmp/me-before.json';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
const PAGES = ['/me/interviews', '/me/referrals', '/me/activity', '/me/applications', '/me/saved', '/me/notifications'];
(async function () {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(function () {
    const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
    return fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' });
  });
  await sleep(900);
  const out = {};
  for (const p of PAGES) {
    await page.goto(BASE + p, { waitUntil: 'networkidle2' });
    await sleep(600);
    out[p] = await page.evaluate(function () {
      const m = document.querySelector('#main');
      const t = m ? m.innerText.replace(/\s+/g, ' ').trim() : '';
      return { len: t.length, text: t.slice(0, 3000), keys: (t.match(/\b(me|emp|adm|common|job)\.[a-zA-Z.]+/g) || []), undef: (t.match(/undefined|NaN/g) || []).length };
    });
  }
  fs.writeFileSync(OUT, JSON.stringify(out, null, 1));
  console.log('saved', OUT, Object.keys(out).map(function (k) { return k + ':' + out[k].len; }).join(' '));
  await browser.close();
})().catch(function (e) { console.error('ERR', e.message); process.exit(1); });
