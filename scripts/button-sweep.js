// مسح الأزرار: بيدوس على كل زرار في الصفحة (في نسخة جديدة من الصفحة كل مرة)
// ويسجّل إذا كان فيه أثر مرئي (توست / نافذة / تغيير DOM / تغيير عنوان / تبويب جديد).
// الهدف: نلقى الزرار اللي «مش بيعمل حاجة» — اللي المستخدم بيشتكي منه.
//
// قاعدة التطابق: بنلمس الزرار باسمه (وكم مرة اتكرر الاسم) مش بفهرسه،
// لأن الصفحة بتتغيّر بين كل دوسة والتانية (زرار «وقّف كل التنبيهات» بيغيّر أسماء أزرار تانية)
// والفهرس كان بيزحف فيخلّينا نضرب زرار تاني ونسجّل الاسم الغلط.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3250';
const ROLE = process.env.ROLE || 'seeker';
const ROUTES = (process.env.ROUTES || '/me/applications,/me/offers,/me/interviews,/me/saved,/me/settings,/me/profile').split(',');
// أزرار خطرة أو بتخرج من الصفحة — مش بنلمسها في المسح التلقائي
const SKIP = /حذف الحساب|تسجيل الخروج|سحب الطلب|إلغاء العرض|رفض|قبول العرض|حظر|إبلاغ|إعادة زرع|تصفير/i;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const LOAD = Number(process.env.LOAD || 1500);
const SETTLE = Number(process.env.SETTLE || 2600);

// نفس فلترة الأزرار بالحرف — بتتستخدم وقت الجمع ووقت الدوس
const FILTER_FN = `
  function visibleButtons() {
    const out = [];
    document.querySelectorAll('#main button, #main [role=button], #main a.btn').forEach(function (b) {
      const t = (b.innerText || '').replace(/\\s+/g, ' ').trim();
      if (!t || t.length > 40) return;
      const href = b.getAttribute('href') || '';
      const isDownload = /^\\/api\\//.test(href) || b.hasAttribute('download');
      const isActive = /chip-brand|active/.test(b.className || '') || b.getAttribute('aria-pressed') === 'true';
      // رابط بيودّي على نفس الصفحة (تاب الصفحة الحالية) — مش متوقع منه تغيير
      let selfLink = false;
      if (b.tagName === 'A' && href) {
        try { selfLink = new URL(href, location.origin).pathname === location.pathname; } catch (e) { selfLink = false; }
      }
      if (isDownload || isActive || selfLink) return;
      out.push(b);
    });
    return out;
  }
`;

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
  const skippedDisabled = [];
  const skippedDanger = [];
  let total = 0;
  for (const route of ROUTES) {
    await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
    if (process.env.FASTCLICK) {
      // نستنى أول زرار يظهر وندوس فورًا — لكشف الفترة اللي الصفحة بتبان جاهزة وأزرارها مش مربوطة
      await page.waitForFunction(() => document.querySelectorAll('#main button, #main a.btn').length > 0, { timeout: 15000, polling: 30 }).catch(() => {});
    } else {
      await sleep(LOAD);
    }
    let labels = [];
    try {
      labels = await page.evaluate((fn) => {
        eval(fn);
        return visibleButtons().map((b) => (b.innerText || '').replace(/\s+/g, ' ').trim());
      }, FILTER_FN);
    } catch (e) { console.log('  (تعذّر قراءة أزرار ' + route + ')'); continue; }

    for (let i = 0; i < Math.min(labels.length, 14); i++) {
      const label = labels[i];
      // رقم التكرار: «تشغيل» ممكن تكون في أكتر من صف
      const occurrence = labels.slice(0, i).filter((t) => t === label).length;
      if (SKIP.test(label)) { skippedDanger.push(route + ' → «' + label + '»'); continue; }
      try {
        await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
        if (process.env.FASTCLICK) {
          await page.waitForFunction(() => document.querySelectorAll('#main button, #main a.btn').length > 0, { timeout: 15000, polling: 30 }).catch(() => {});
        } else {
          await sleep(LOAD);
        }
        const before = await page.evaluate(() => ({
          url: location.pathname + location.search,
          html: (document.getElementById('main') || document.body).innerHTML.length,
          txt: (document.getElementById('main') || document.body).innerText,
          nodes: document.querySelectorAll('#main *').length
        }));
        // window.print بيفتح نافذة أصلية مش بتتشاف من الكروم الآلي — بنعدّها أثر مرئي لو اتنادت
        await page.evaluate(() => { window.__wzPrinted = false; window.print = function () { window.__wzPrinted = true; }; }).catch(() => {});
        const pagesBefore = (await browser.pages()).length;
        const clicked = await page.evaluate((fn, want, nth) => {
          eval(fn);
          const same = visibleButtons().filter((b) => (b.innerText || '').replace(/\s+/g, ' ').trim() === want);
          const b = same[nth];
          if (!b) return { found: false, count: same.length };
          if (b.disabled) return { found: true, disabled: true };
          const out = { found: true, disabled: false, blank: b.getAttribute('target') === '_blank', href: (b.getAttribute('href') || '').slice(0, 60) };
          // بنرجّع مكان الزرار ونعمل كليك ماوس حقيقي بعدين — element.click() مش بيحرّك كل الأزرار
          b.scrollIntoView({ block: 'center' });
          const r = b.getBoundingClientRect();
          out.x = Math.round(r.left + r.width / 2);
          out.y = Math.round(r.top + r.height / 2);
          out.visible = r.width > 0 && r.height > 0 && r.top >= 0 && r.bottom <= innerHeight + 1;
          if (!out.visible) b.click();
          return out;
        }, FILTER_FN, label, occurrence);
        if (!clicked.found) { console.log('  (مفيش زرار «' + label + '» بعد إعادة التحميل في ' + route + ')'); continue; }
        if (clicked.disabled) { skippedDisabled.push(route + ' → «' + label + '»'); continue; }
        if (clicked.visible) await page.mouse.click(clicked.x, clicked.y);
        await sleep(SETTLE);
        let after = null;
        try {
          after = await page.evaluate(() => ({
            url: location.pathname + location.search,
            html: (document.getElementById('main') || document.body).innerHTML.length,
            txt: (document.getElementById('main') || document.body).innerText,
            nodes: document.querySelectorAll('#main *').length,
            toast: !!document.querySelector('.toast'),
            modal: !!document.querySelector('.modal-backdrop'),
            dialogOpen: !!document.querySelector('dialog[open]'),
            printed: !!window.__wzPrinted
          }));
        } catch (e) { after = { navigated: true }; }
        // تبويب جديد = أثر مرئي (زي «رابط المقابلة» اللي بيفتح في تاب تاني)
        let openedTab = false;
        const pagesAfter = await browser.pages();
        if (pagesAfter.length > pagesBefore) {
          openedTab = true;
          for (const extra of pagesAfter.slice(pagesBefore)) { try { await extra.close(); } catch (e) {} }
        }
        total += 1;
        // أي فرق في نص الصفحة أو عدد العناصر = أثر مرئي (مش بس فرق الطول)
        const changed = openedTab || after.printed || after.navigated || after.url !== before.url || after.toast || after.modal || after.dialogOpen ||
          after.txt !== before.txt || after.nodes !== before.nodes || Math.abs(after.html - before.html) > 40;
        if (process.env.DEBUG) console.log('  · «' + label + '» href=' + (clicked.href || '') + ' blank=' + !!clicked.blank + ' tab=' + openedTab + ' before=' + JSON.stringify(before) + ' after=' + JSON.stringify(after) + ' changed=' + changed);
        if (!changed) dead.push(ROLE + ' ' + route + ' → «' + label + '»');
      } catch (e) {
        // انقطاع الإطار أثناء التنقل مش دليل على زرار ميت — بنعدّيه
        console.log('  (تخطّي «' + label + '» — ' + e.message.slice(0, 40) + ')');
      }
    }
  }
  await browser.close();
  const notes = [];
  if (skippedDisabled.length) notes.push('معطّل أصلًا (صح): ' + skippedDisabled.length);
  if (skippedDanger.length) notes.push('متخطّى (خطير): ' + skippedDanger.length);
  if (dead.length) {
    console.log('أزرار من غير أي أثر مرئي: ' + dead.length + ' من ' + total + ' زرار' + (notes.length ? ' — ' + notes.join(' · ') : ''));
    dead.forEach((d) => console.log('  ✗ ' + d));
    process.exit(1);
  }
  console.log('مسح الأزرار: كل الـ' + total + ' زرار عملوا أثر مرئي على ' + ROUTES.length + ' صفحة (' + ROLE + ')' + (notes.length ? ' — ' + notes.join(' · ') : ''));
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
