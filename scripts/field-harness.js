// الرقم الخامس: هارنس الكتابة في الحقول واختيار الملفات.
// بيكتب في كل حقل نصي/رقمي وبيختار ملف لكل حقل ملف وبيتأكد إن القيمة «ثبتت» في الحقل،
// ومش بيبعت أي فورم (مفيش حفظ) — يشتغل على النسخة التجريبية بس.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const routes = (process.env.ROUTES || '/employer/applicants').split(',').map(s => s.trim());
const role = process.env.ROLE || 'employer';
const outDir = process.env.OUT || '/downloads/wz-fields';
fs.mkdirSync(outDir, { recursive: true });

// ملف تجريبي صغير (PNG 1x1) بنكتبه مرة واحدة ونستخدمه لكل حقول الملفات
const probeFile = path.join(outDir, 'probe.png');
fs.writeFileSync(probeFile, Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

const sleep = ms => new Promise(r => setTimeout(r, ms));
const SEL = '#main input, #main textarea, #main select';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const results = [];
  for (const route of routes) {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.setViewport({ width: 1280, height: 900 });
    await p.goto(base + '/login', { waitUntil: 'networkidle2' });
    if (role !== 'none') await p.evaluate(async r => {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: r }) });
    }, role);
    await p.goto(base + route, { waitUntil: 'networkidle2', timeout: 20000 });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 }).catch(() => {});
    await sleep(500);

    // ترقيم الحقول بترتيب ظهورها في الصفحة
    const fields = await p.evaluate(SEL => {
      const nodes = [...document.querySelectorAll(SEL)].filter(el => el.getClientRects().length);
      return nodes.map((el, i) => {
        el.setAttribute('data-fh', String(i));
        const labelEl = el.id ? document.querySelector('label[for="' + el.id + '"]') : null;
        return {
          i,
          tag: el.localName,
          type: el.type || '', inputmode: el.getAttribute('inputmode') || '',
          id: el.id || '',
          name: el.getAttribute('name') || '',
          label: ((labelEl && labelEl.innerText) || el.getAttribute('aria-label') || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 50),
          disabled: !!el.disabled,
          readonly: !!el.readOnly
        };
      });
    }, SEL);

    // بعض الحقول بتعمل re-render للصفحة (زي فلتر الوظايف)، فالترقيم بيتم تجديده قبل كل حقل
    const retag = () => p.evaluate(SEL => {
      const nodes = [...document.querySelectorAll(SEL)].filter(el => el.getClientRects().length);
      return nodes.map((el, i) => {
        el.setAttribute('data-fh', String(i));
        const labelEl = el.id ? document.querySelector('label[for="' + el.id + '"]') : null;
        return { i, tag: el.localName, type: el.type || '', inputmode: el.getAttribute('inputmode') || '', label: ((labelEl && labelEl.innerText) || el.getAttribute('aria-label') || el.placeholder || '').trim().replace(/\s+/g, ' ').slice(0, 50) };
      });
    }, SEL);

    // الترتيب: مربعات الاختيار والملفات الأول، وبعدهم النصوص والأرقام (اللي بتفلتر القايمة)، وبعدهم القوايم
    const rank = f => (['checkbox', 'radio'].includes(f.type) || f.type === 'file') ? 0 : (f.tag === 'select' ? 2 : 1);
    const order = fields.slice().sort((a, b) => rank(a) - rank(b));
    for (const f of order) {
      const sel = '[data-fh="' + f.i + '"]';
      let status = 'unverified';
      let note = '';
      try {
        const nowFields = await retag();
        const at = nowFields[f.i];
        if (!at || at.tag !== f.tag || at.type !== f.type) {
          results.push({ route, ...f, status: 'gone', note: 'الحقل مش موجود بعد إعادة رسم الصفحة' });
          continue;
        }
        if (f.disabled || f.readonly) { status = 'isolated'; note = 'الحقل مقفول/للقراءة فقط في الحالة دي'; }
        else if (f.tag === 'select') {
          const changed = await p.$eval(sel, el => {
            const other = [...el.options].find(o => o.value !== el.value && !o.disabled);
            if (!other) return null;
            el.value = other.value;
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return other.value;
          });
          await sleep(300);
          await sleep(400);
          await retag();
          const now = await p.$eval(sel, el => el.value).catch(() => null);
          if (changed === null) { status = 'isolated'; note = 'مفيش اختيار تاني متاح'; }
          else if (now === changed) { status = 'field'; note = 'اتغير لـ' + changed + ' وثبت'; }
          else { status = 'unverified'; note = 'الاختيار رجع لـ' + now + ' بعد التغيير'; }
        } else if (f.tag === 'input' && f.type === 'file') {
          const input = await p.$(sel);
          await input.uploadFile(probeFile);
          await sleep(300);
          const val = await p.$eval(sel, el => (el.files && el.files.length) ? el.files[0].name : '');
          if (val) { status = 'field'; note = 'اتختار ملف ' + val; }
          else { status = 'unverified'; note = 'الملف مش اتسجل في الحقل'; }
        } else if (f.tag === 'input' && ['checkbox', 'radio'].includes(f.type)) {
          const before = await p.$eval(sel, el => el.checked);
          if (before && f.type === 'radio') { status = 'field'; note = 'مختار أصلًا'; results.push({ route, ...f, status, note }); continue; }
          const now = await p.$eval(sel, el => { el.click(); return el.checked; });
          await sleep(200);
          if (now !== before) { status = 'field'; note = 'اتغيّرت الحالة من ' + before + ' لـ' + now; } else { status = 'unverified'; note = 'الحالة مااتغيرتش بالنقر'; }
        } else {
          const numeric = f.type === 'number' || f.inputmode === 'numeric';
          const probe = numeric ? '15000' : f.type === 'email' ? 'probe@example.com' : f.type === 'date' ? '2026-12-20' : f.type === 'tel' ? '01000000000' : f.type === 'url' ? 'https://example.com' : 'اختبار الحقل 123';
          await p.$eval(sel, (el, probe) => {
            el.value = probe;
            el.dispatchEvent(new Event('input', { bubbles: true }));
            el.dispatchEvent(new Event('change', { bubbles: true }));
          }, probe);
          await sleep(200);
          const now = await p.$eval(sel, el => el.value);
          // الحقل الرقمي بيرجّع الرقم منسّق (١٥٬٠٠٠) — بنقارن القيمة نفسها مش شكلها
          const digits = function (x) {
            return String(x).replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
              .replace(/[\u066c\u066b,\s]/g, function (d) { return d === '\u066b' ? '.' : ''; });
          };
          const ok = numeric ? Number(digits(now)) === Number(probe) : now === probe;
          if (ok) { status = 'field'; note = numeric ? ('اتكتب ' + probe + ' ورجع ' + now) : 'اتكتب وثبت'; }
          else { status = 'unverified'; note = 'القيمة اللي في الحقل: ' + JSON.stringify(now); }
        }
      } catch (e) {
        status = 'unverified';
        note = 'خطأ: ' + String(e).slice(0, 80);
      }
      results.push({ route, ...f, status, note });
    }
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(outDir, 'fields.json'), JSON.stringify(results, null, 2));
  const counts = results.reduce((a, x) => { a[x.status] = (a[x.status] || 0) + 1; return a; }, {});
  console.log(JSON.stringify({ total: results.length, counts }, null, 1));
  results.filter(r => r.status !== 'field').forEach(r => console.log('NOT-FIELD', r.route, r.tag, r.type, JSON.stringify(r.label), r.status, r.note));
})();
