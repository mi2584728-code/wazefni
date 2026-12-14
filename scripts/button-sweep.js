// مسح الأزرار: بيدوس على كل زرار في الصفحة (في نسخة جديدة من الصفحة كل مرة)
// ويسجّل إذا كان فيه أثر مرئي (توست / نافذة / تغيير DOM / تغيير عنوان).
// الهدف: نلقى الزرار اللي «مش بيعمل حاجة» — اللي المستخدم بيشتكي منه.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3250';
const ROLE = process.env.ROLE || 'seeker';
const ROUTES = (process.env.ROUTES || '/me/applications,/me/offers,/me/interviews,/me/saved,/me/settings,/me/profile').split(',');
// أزرار خطرة أو بتخرج من الصفحة — مش بنلمسها في المسح التلقائي
const SKIP = /حذف الحساب|تسجيل الخروج|سحب الطلب|إلغاء العرض|رفض|قبول العرض|حظر|إبلاغ/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function login(page) {
  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 20; i++) {
    csrf = await page.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '');
    if (csrf) break;
    await sleep(200);
  }
  if (!csrf) throw new Error('مفيش CSRF');
  const st = await page.evaluate((c, r) => fetch('/api/auth/demo', {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c },
    body: JSON.stringify({ role: r }), credentials: 'same-origin'
  }).then((x) => x.status), csrf, ROLE);
  if (st !== 200) throw new Error('الدخول فشل ' + st);
  await sleep(400);
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  await login(page);
  const dead = [];
  let total = 0;
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    await sleep(1500);
    let labels = [];
    try {
      labels = await page.evaluate(() => {
        const out = [];
        document.querySelectorAll('#main button, #main [role=button], #main a.btn').forEach((b) => {
          const t = (b.innerText || '').replace(/\s+/g, ' ').trim();
          if (!t || t.length > 40) return;
          // رابط تحميل (بيفتح ملف) أو شريحة فلتر مفعّلة أصلًا — مش متوقع منهم تغيير في الصفحة
          const href = b.getAttribute('href') || '';
          const isDownload = /^\/api\//.test(href) || b.hasAttribute('download');
          const isActive = /chip-brand|active/.test(b.className || '');
          if (isDownload || isActive) return;
          out.push(t);
        });
        return out;
      });
    } catch (e) { console.log('  (تعذّر قراءة أزرار ' + route + ')'); continue; }

    for (let i = 0; i < Math.min(labels.length, 14); i++) {
      if (SKIP.test(labels[i])) continue;
      try {
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
        await sleep(1500);
        const before = await page.evaluate(() => ({
          url: location.pathname + location.search,
          html: (document.getElementById('main') || document.body).innerHTML.length,
          txt: (document.getElementById('main') || document.body).innerText.length
        }));
        const clicked = await page.evaluate((idx) => {
          // لازم نفس الفلترة اللي اتجمعت بيها الأسماء — وإلا الفهرس بيزحف ونضرب زرار تاني
          const els = [...document.querySelectorAll('#main button, #main [role=button], #main a.btn')].filter((b) => {
            const t = (b.innerText || '').replace(/\s+/g, ' ').trim();
            if (!t || t.length > 40) return false;
            const href = b.getAttribute('href') || '';
            if (/^\/api\//.test(href) || b.hasAttribute('download')) return false;
            if (/chip-brand|active/.test(b.className || '')) return false;
            return true;
          });
          const b = els[idx];
          if (!b) return false;
          b.click();
          return true;
        }, i);
        if (!clicked) continue;
        await sleep(2600);
        let after = null;
        try {
          after = await page.evaluate(() => ({
            url: location.pathname + location.search,
            html: (document.getElementById('main') || document.body).innerHTML.length,
            txt: (document.getElementById('main') || document.body).innerText.length,
            toast: !!document.querySelector('.toast'),
            modal: !!document.querySelector('.modal-backdrop'),
            dialogOpen: !!document.querySelector('dialog[open]')
          }));
        } catch (e) { after = { navigated: true }; }
        total += 1;
        const changed = after.navigated || after.url !== before.url || after.toast || after.modal || after.dialogOpen ||
          Math.abs(after.html - before.html) > 40 || Math.abs(after.txt - before.txt) > 10;
        if (!changed) dead.push(ROLE + ' ' + route + ' → «' + labels[i] + '»');
      } catch (e) {
        // انقطاع الإطار أثناء التنقل مش دليل على زرار ميت — بنعدّيه
        console.log('  (تخطّي «' + labels[i] + '» — ' + e.message.slice(0, 40) + ')');
      }
    }
  }
  await browser.close();
  if (dead.length) {
    console.log('أزرار من غير أي أثر مرئي: ' + dead.length + ' من ' + total + ' زرار');
    dead.forEach((d) => console.log('  ✗ ' + d));
    process.exit(1);
  }
  console.log('مسح الأزرار: كل الـ' + total + ' زرار عملوا أثر مرئي على ' + ROUTES.length + ' صفحة (' + ROLE + ')');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
