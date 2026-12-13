// ============================================================
// extract-ui-text.js — بيسجّل كل النصوص الظاهرة على كل الشاشات (بند ٤٠١)
// بيدخل بكل نوع حساب ويلف على الصفحات ويجمع النصوص والـ placeholder،
// ويكتبها في scripts/ui-strings.json عشان تترجم.
// الاستخدام: BASE=http://localhost:3000 node scripts/extract-ui-text.js
// ============================================================

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT = path.join(__dirname, 'ui-strings.json');
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

const PUBLIC_ROUTES = ['/', '/jobs', '/companies', '/about', '/login', '/register', '/privacy', '/terms', '/faq'];
const SEEKER_ROUTES = ['/me', '/me/profile', '/me/applications', '/me/saved', '/me/messages', '/me/interviews',
  '/me/notifications', '/me/settings', '/me/recommendations', '/me/offers', '/me/referrals', '/me/cv'];
const EMPLOYER_ROUTES = ['/employer', '/employer/jobs', '/employer/jobs/new', '/employer/candidates', '/employer/pipeline',
  '/employer/interviews', '/employer/messages', '/employer/company', '/employer/team', '/employer/analytics',
  '/employer/settings', '/employer/offers', '/employer/templates', '/employer/reports'];
const ADMIN_ROUTES = ['/admin', '/admin/users', '/admin/companies', '/admin/jobs', '/admin/moderation',
  '/admin/tickets', '/admin/audit', '/admin/reports', '/admin/salaries', '/admin/roles'];

function collect() {
  const out = [];
  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) {
      const t = (node.nodeValue || '').replace(/\s+/g, ' ').trim();
      if (t && /[\u0600-\u06FF]/.test(t)) out.push(t);
      return;
    }
    if (node.nodeType !== 1) return;
    const tag = node.tagName;
    if (tag === 'SCRIPT' || tag === 'STYLE') return;
    ['placeholder', 'title', 'aria-label', 'alt', 'value'].forEach(function (attr) {
      const v = node.getAttribute && node.getAttribute(attr);
      if (v && /[\u0600-\u06FF]/.test(v)) out.push(v.replace(/\s+/g, ' ').trim());
    });
    if (tag === 'OPTION' && node.textContent) {
      const t = node.textContent.replace(/\s+/g, ' ').trim();
      if (/[\u0600-\u06FF]/.test(t)) out.push(t);
    }
    Array.prototype.forEach.call(node.childNodes, walk);
  }
  walk(document.body);
  return out;
}

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });

  const all = new Set();
  async function visit(url) {
    try {
      await page.goto(BASE + url, { waitUntil: 'load', timeout: 40000 });
      await page.waitForFunction(function () {
        return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
      }, { timeout: 20000 }).catch(function () {});
      await sleep(700);
      const items = await page.evaluate(collect);
      items.forEach(function (t) { all.add(t); });
      // لو فيه تفاصيل قابلة للفتح، نفتح أول عنصر كمان
    } catch (e) { console.log('تخطي ' + url + ': ' + e.message); }
  }

  for (const r of PUBLIC_ROUTES) await visit(r);

  const roles = [
    { role: 'seeker', routes: SEEKER_ROUTES },
    { role: 'employer', routes: EMPLOYER_ROUTES },
    { role: 'admin', routes: ADMIN_ROUTES }
  ];
  for (const item of roles) {
    await page.goto(BASE + '/login', { waitUntil: 'load' });
    await page.waitForFunction(function () { return document.querySelector('[data-demo]'); }, { timeout: 15000 }).catch(function () {});
    await page.evaluate(function (role) {
      return fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '' },
        body: JSON.stringify({ role: role }),
        credentials: 'same-origin'
      });
    }, item.role);
    for (const r of item.routes) await visit(r);
  }

  // صفحات تفاصيل: أول وظيفة، أول شركة، أول متقدم
  const firstJob = await page.evaluate(async function () {
    const res = await fetch('/api/jobs?limit=1');
    const d = await res.json();
    return d.jobs && d.jobs[0] ? d.jobs[0].id : null;
  }).catch(function () { return null; });
  if (firstJob) await visit('/jobs/' + firstJob);

  const list = Array.from(all).sort();
  fs.writeFileSync(OUT, JSON.stringify(list, null, 1));
  console.log('عدد النصوص الظاهرة: ' + list.length + ' — اتكتبوا في ' + OUT);
  await browser.close();
}

main().catch(function (e) { console.error(e); process.exit(1); });
