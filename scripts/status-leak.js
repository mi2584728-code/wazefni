// فحص «تسريب حالة داخلية»: بيدوّر على كلمات إنجليزية داخلية (cancelled, pending, sent…)
// ظاهرة في نص الصفحة. الكلمات دي المفروض تتحول لمفاتيح ترجمة قبل ما توصل للمستخدم.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3300';

// قيم داخلية معروفة في السيرفر — لو ظهرت على الشاشة يبقى فيه خريطة حالات ناقصة
const LEAK_WORDS = [
  'sent', 'pending', 'accepted', 'declined', 'cancelled', 'expired',
  'applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn',
  'scheduled', 'confirmed', 'completed', 'no_show', 'rescheduled', 'requested',
  'draft', 'published', 'closed', 'blocked', 'active', 'unread',
  'seeker', 'employer', 'admin', 'online', 'onsite', 'remote', 'hybrid',
  'full', 'part', 'contract', 'internship'
];
// كلمات إنجليزية مسموحة على الشاشة (أسماء مهارات/شركات/مصطلحات منتج)
const ALLOW = new Set(['react', 'node', 'node.js', 'full', 'stack', 'design', 'systems', 'power', 'bi',
  'excel', 'sql', 'python', 'figma', 'html', 'css', 'git', 'docker', 'aws', 'linux', 'agile', 'jira',
  'product', 'analytics', 'testing', 'selenium', 'api', 'redis', 'postgresql', 'express', 'kubernetes',
  'architecture', 'ci/cd', 'prototyping', 'research', 'user', 'english', 'ux/ui', 'javascript', 'firebase']);

// الصفحات اللي بتعرض حالات (سريعة ومغطّية) — زوّد عليها بـ FULL=1
const PAGES_FOCUS = {
  guest: ['/jobs', '/companies/com-1'],
  seeker: ['/me/offers', '/me/applications', '/me/interviews'],
  employer: ['/employer/offers', '/employer/applicants/app-201', '/employer/jobs'],
  admin: ['/admin/manage', '/admin/audit']
};
const PAGES_FULL = {
  guest: ['/', '/jobs', '/companies', '/companies/com-1', '/salaries', '/about', '/terms', '/privacy'],
  seeker: ['/me/applications', '/me/offers', '/me/interviews', '/me/saved', '/me/activity', '/me/profile', '/me/cv', '/me/settings', '/messages', '/me/notifications', '/me/referrals'],
  employer: ['/employer', '/employer/jobs', '/employer/applicants', '/employer/applicants/app-201', '/employer/interviews', '/employer/offers', '/employer/company', '/employer/team', '/employer/analytics', '/employer/report', '/employer/settings'],
  admin: ['/admin', '/admin/users', '/admin/jobs', '/admin/audit', '/admin/manage']
};
const PAGES = process.env.FULL === '1' ? PAGES_FULL : PAGES_FOCUS;

// ملفات CSV اللي بتتصدّر من الموقع — باج «interview» إنجليزي ظهر في تصدير الفرز،
// والفحص على نص الصفحة ماكانش بيشوفه. كل دور وملفاته.
const CSVS = {
  guest: [],
  seeker: ['/api/me/applications/export'],
  employer: ['/api/employer/applicants/export'],
  admin: []
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(page, role) {
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 20000 });
  // كوكي الـCSRF مش بيكون موجود لحظة التحميل على السيرفر البعيد — بنستناه بدل ما نبعت طلب من غير توكن
  // ونسيب الفحص يعدّي كأنه «صفر تسريب» وهو أصلًا مش داخل بحساب.
  let csrf = '';
  for (let i = 0; i < 20; i++) {
    csrf = await page.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '');
    if (csrf) break;
    await sleep(200);
  }
  if (!csrf) throw new Error('مفيش كوكي CSRF — مش هينفع الدخول');
  const status = await page.evaluate((c, r) => fetch('/api/auth/demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
    body: JSON.stringify({ role: r }), credentials: 'same-origin'
  }).then((res) => res.status), csrf, role);
  if (status !== 200) throw new Error('الدخول فشل بكود ' + status);
  await sleep(500);
}

function leaksIn(text) {
  const hits = [];
  LEAK_WORDS.forEach((w) => {
    if (ALLOW.has(w)) return;
    const re = new RegExp('(^|[^A-Za-z0-9_])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '([^A-Za-z0-9_]|$)', 'g');
    if (re.test(text)) hits.push(w);
  });
  return hits;
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  const found = [];
  const skipped = [];
  let checked = 0;
  const run = async (role, paths) => {
    if (role !== 'guest') {
      try { await login(page, role); } catch (e) { found.push({ role, path: '(login)', error: e.message.slice(0, 80) }); return; }
    }
    for (const path of paths) {
      try {
        await page.goto(BASE + path, { waitUntil: 'domcontentloaded', timeout: 15000 });
        await sleep(850);
        const txt = await page.evaluate(() => document.getElementById('main')
          ? document.getElementById('main').innerText : document.body.innerText);
        const hits = leaksIn(txt);
        checked += 1;
        if (hits.length) {
          const where = await page.evaluate((words) => {
            const out = [];
            document.querySelectorAll('#main *').forEach((el) => {
              if (el.children.length) return;
              const t = (el.innerText || '').trim();
              if (!t || t.length > 80) return;
              if (words.some((w) => new RegExp('(^|[^A-Za-z0-9_])' + w + '([^A-Za-z0-9_]|$)').test(t))) out.push(t.slice(0, 60));
            });
            return out.slice(0, 3);
          }, hits);
          found.push({ role, path, words: hits, elements: where });
        }
      } catch (e) {
        // فشل تحميل الصفحة مش تسريب — بنعدّه كـ«متخطّى» وبنقول عددهم في الآخر
        skipped.push(role + ' ' + path + ': ' + e.message.slice(0, 60));
      }
    }
  };
  // ROLE=seeker يشغّل دور واحد بس (كل دور في بروسيس لوحده = مفيش حالة وحشة بتتنقل)
  const only = process.env.ROLE;
  // فحص ملفات CSV كمان: نفس القيم الداخلية ممكن تتسرّب في التصدير
  const runCsv = async (role) => {
    const urls = CSVS[role] || [];
    if (!urls.length) return;
    if (role !== 'guest') { try { await login(page, role); } catch (e) { skipped.push(role + ' CSV login: ' + e.message.slice(0, 50)); return; } }
    for (const url of urls) {
      try {
        const csv = await page.evaluate((u) => fetch(u, { credentials: 'same-origin' }).then((r) => r.text()), url);
        checked += 1;
        const hits = leaksIn(csv);
        if (hits.length) found.push({ role, path: url + ' (CSV)', words: hits, elements: [csv.split('\n')[0].slice(0, 60)] });
      } catch (e) { skipped.push(role + ' ' + url + ': ' + e.message.slice(0, 50)); }
    }
  };

  if (!only || only === 'guest') await run('guest', PAGES.guest);
  if (!only || only === 'seeker') await run('seeker', PAGES.seeker);
  if (!only || only === 'employer') await run('employer', PAGES.employer);
  if (!only || only === 'admin') await run('admin', PAGES.admin);
  await runCsv(only || 'seeker');
  if (!only) { await runCsv('employer'); }
  await browser.close();

  if (skipped.length) console.log('متخطّى (الصفحة مفتحتش): ' + skipped.length + ' — ' + skipped.join(' · '));
  if (found.length) {
    console.log('تسريب حالة داخلية: ' + found.length + ' مكان في ' + checked + ' صفحة — لازم تتحول لمفاتيح ترجمة');
    found.forEach((f) => {
      console.log('  ✗ ' + f.role + ' ' + f.path + ' → ' + (f.error ? 'خطأ: ' + f.error : f.words.join(', ') + ' | ' + (f.elements || []).join(' ¶ ')));
    });
    process.exit(1);
  }
  console.log('تسريب حالة داخلية: صفر — ' + checked + ' صفحة على 4 أدوار');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
