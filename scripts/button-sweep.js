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
    await page.goto(BASE + route, { waitUntil: 'networkidle2' });
    await sleep(1200);
    const labels = await page.evaluate(() => {
      const out = [];
      document.querySelectorAll('#main button, #main [role=button], #main a.btn').forEach((b, i) => {
        const t = (b.innerText || '').replace(/\s+/g, ' ').trim();
        if (!t || t.length > 40) return;
        b.setAttribute('data-sweep-idx', String(out.length));
        out.push(t);
      });
      return out;
    });
    for (let i = 0; i < labels.length; i++) {
      if (SKIP.test(labels[i])) continue;
      try { await page.goto(BASE + route, { waitUntil: 'networkidle2' }); } catch (e) { continue; }
      await sleep(1000);
      const before = await page.evaluate(() => ({
        url: location.pathname + location.search,
        html: (document.getElementById('main') || document.body).innerHTML.length,
        txt: (document.getElementById('main') || document.body).innerText.length
      }));
      let clicked = false;
      try {
        clicked = await page.evaluate((idx) => {
          const els = [...document.querySelectorAll('#main button, #main [role=button], #main a.btn')];
          const b = els[idx];
          if (!b) return false;
          b.click();
          return true;
        }, i);
      } catch (e) { clicked = false; }
      if (!clicked) continue;
      await sleep(1100);
      let after;
      try { after = await page.evaluate(() => ({
        url: location.pathname + location.search,
        html: (document.getElementById('main') || document.body).innerHTML.length,
        txt: (document.getElementById('main') || document.body).innerText.length,
        toast: !!document.querySelector('.toast'),
        modal: !!document.querySelector('.modal-backdrop'),
        dialogOpen: !!document.querySelector('dialog[open]')
      })); } catch (e) { after = { url: 'navigated', html: 0, txt: 0, toast: false, modal: false, dialogOpen: false }; }
      total += 1;
      const changed = after.url !== before.url || after.toast || after.modal || after.dialogOpen ||
        Math.abs(after.html - before.html) > 40 || Math.abs(after.txt - before.txt) > 10;
      if (!changed) dead.push(ROLE + ' ' + route + ' → «' + labels[i] + '»');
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
