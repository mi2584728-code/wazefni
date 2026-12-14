// تقديم فوري: بيدوس «قدّم بضغطة» أول ما الزرار يظهر (من غير استنى) — ده اللي بيبان للمستخدم.
// وبعدين يكمّل التقديم بسيرة مرفقة ويتأكد من التوست ومن ظهوره في «طلباتي».
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3330';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', (r) => { if (/\/api\//.test(r.url()) && r.request().method() !== 'GET' && !/run-alerts|view|typing/.test(r.url())) net.push(r.request().method() + ' ' + r.status() + ' ' + r.url().replace(BASE, '')); });
  p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 400) + ' STACK: ' + String(e.stack || '').split('\n').slice(0, 4).join(' | ')));
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERR: ' + m.text().slice(0, 200)); });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  console.log('login', await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }).then((x) => x.status), csrf));
  // نختار وظيفة من صفحة الوظائف المنشورة اللي فيها زرار «قدّم بضغطة»
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let hrefs = [];
  for (let i = 0; i < 40; i++) { hrefs = await p.evaluate(() => [...document.querySelectorAll('#main a[href^="/jobs/"]')].map((a) => a.getAttribute('href')).slice(0, 6)); if (hrefs.length) break; await sleep(400); }
  let target = null;
  for (const href of hrefs) {
    await p.goto(BASE + href, { waitUntil: 'domcontentloaded', timeout: 90000 });
    const has = await p.waitForFunction(() => !!document.getElementById('applyBtn'), { timeout: 5000, polling: 50 }).then(() => true).catch(() => false);
    if (has) { target = href.replace('/jobs/', ''); break; }
  }
  console.log('وظيفة هدف: ' + target);
  if (!target) { console.log('مفيش وظيفة فيها زرار تقديم'); await b.close(); process.exit(1); }
  const t0 = Date.now();
  await p.goto(BASE + '/jobs/' + target, { waitUntil: 'domcontentloaded', timeout: 90000 });
  // أول لحظة يظهر فيها الزرار — بنستنى عبر polling جوّه الصفحة
  const appeared = await p.waitForFunction(() => !!document.getElementById('applyBtn'), { timeout: 20000, polling: 50 }).then(() => Date.now() - t0).catch(() => null);
  console.log('الزرار ظهر بعد ' + appeared + 'ms');
  await p.click('#applyBtn');
  const opened = await p.waitForFunction(() => !!document.querySelector('.modal-backdrop'), { timeout: 4000, polling: 50 }).then(() => Date.now() - t0).catch(() => null);
  console.log('النافذة فتحت بعد ' + opened + 'ms من بداية التحميل');
  if (!opened) { await b.close(); process.exit(1); }
  const info = await p.evaluate(() => ({
    cv: (document.querySelector('.modal-backdrop .chip') || {}).innerText || null,
    hasFile: !!document.querySelector('#applyFiles'),
    submit: [...document.querySelectorAll('.modal-backdrop button')].map((x) => x.innerText.trim()).filter((x) => /إرسال|أرسل/.test(x))
  }));
  console.log('النافذة: ' + JSON.stringify(info));
  await p.type('#coverLetter', 'أنا مهتم بالوظيفة دي وخبرتي قريبة من المطلوب، وأقدر أبدأ فورًا.');
  // الأسئلة المطلوبة والاختبار الفني لو موجودين
  const reqCount = await p.evaluate(() => document.querySelectorAll('.modal-backdrop [data-required="1"], .modal-backdrop #techAnswer').length);
  if (reqCount) {
    await p.evaluate(() => {
      document.querySelectorAll('.modal-backdrop [data-required="1"], .modal-backdrop #techAnswer').forEach((t) => {
        t.value = 'اشتغلت على مشروع لوحة تحكم بـReact وNode، وكنت مسؤول عن الواجهة والـAPI.';
        t.dispatchEvent(new Event('input', { bubbles: true }));
      });
    });
    console.log('اتجاوب على ' + reqCount + ' سؤال مطلوب');
  }
  const input = await p.$('#applyFiles');
  if (input) await input.uploadFile('/tmp/cv-test.pdf');
  await sleep(500);
  await p.click('#submitApply');
  let done = null;
  for (let i = 0; i < 30; i++) {
    done = await p.evaluate(() => ({
      modal: !!document.querySelector('.modal-backdrop'),
      toasts: [...document.querySelectorAll('.toast')].map((x) => x.innerText.trim()),
      err: (document.querySelector('#applyError') || {}).innerText || null
    }));
    if (!done.modal || done.toasts.length || done.err) break;
    await sleep(300);
  }
  const btnState = await p.evaluate(() => { const b = document.getElementById('submitApply'); return b ? { text: b.innerText.trim(), disabled: b.disabled, modals: document.querySelectorAll('.modal-backdrop').length } : null; });
  console.log('بعد الإرسال: ' + JSON.stringify(done) + ' زرار=' + JSON.stringify(btnState));
  console.log('الشبكة: ' + JSON.stringify(net));
  await p.goto(BASE + '/me/applications', { waitUntil: 'domcontentloaded' });
  let listed = false;
  for (let i = 0; i < 40; i++) { listed = await p.evaluate(() => /أنا مهتم بالوظيفة دي/.test(document.body.innerText) || document.querySelectorAll('#main tbody tr, #main .card').length > 0); if (listed) break; await sleep(400); }
  const tail = await p.evaluate(() => (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 6));
  console.log('طلباتي: ' + JSON.stringify(tail));
  await p.screenshot({ path: '/downloads/wz-apply-flow.png' });
  await b.close();
})();
