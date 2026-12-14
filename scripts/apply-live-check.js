// تقديم على وظيفة بسيرة مرفقة — كليك حقيقي على اللايف.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('console', (m) => { if (m.type() === 'error') console.log('CONSOLE ERR: ' + m.text().slice(0, 200)); });
  p.on('pageerror', (e) => console.log('PAGEERROR: ' + String(e).slice(0, 200)));
  p.on('response', (r) => { if (/\/api\/(applications|apply)/.test(r.url()) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.url().replace(BASE, '') + ' -> ' + r.status()); });
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
  console.log('login', await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }).then((x) => x.status), csrf));
  await p.goto(BASE + '/jobs', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let href = null;
  for (let i = 0; i < 50; i++) { href = await p.evaluate(() => { const a = document.querySelector('#main a[href^="/jobs/"]'); return a ? a.getAttribute('href') : null; }); if (href) break; await sleep(400); }
  console.log('وظيفة: ' + href);
  await p.goto(BASE + href, { waitUntil: 'domcontentloaded', timeout: 90000 });
  let applyBtn = false;
  for (let i = 0; i < 50; i++) { applyBtn = await p.evaluate(() => [...document.querySelectorAll('#main button')].some((x) => /قدّم|قدم/.test(x.innerText))); if (applyBtn) break; await sleep(400); }
  console.log('زرار التقديم موجود: ' + applyBtn);
  const btnInfo = await p.evaluate(() => { const b = document.getElementById('applyBtn'); return b ? { text: b.innerText.trim(), disabled: b.disabled } : null; });
  console.log('زر #applyBtn: ' + JSON.stringify(btnInfo));
  await p.click('#applyBtn');
  let modal = false;
  for (let i = 0; i < 40; i++) { modal = await p.evaluate(() => !!document.querySelector('.modal-backdrop')); if (modal) break; await sleep(300); }
  console.log('النافذة فتحت: ' + modal);
  const info = await p.evaluate(() => ({
    coverFound: !!document.querySelector('#coverLetter'),
    fileInput: !!document.querySelector('#applyFiles'),
    cvChip: (document.querySelector('.modal-backdrop .chip') || {}).innerText || null,
    submitLabel: [...document.querySelectorAll('.modal-backdrop button')].map((x) => x.innerText.trim()).filter((x) => /أرسل|قدّم|إرسال/.test(x))
  }));
  console.log('النافذة: ' + JSON.stringify(info));
  if (info.coverFound) await p.type('#coverLetter', 'أنا مهتم بالوظيفة دي ومهاراتي قريبة من المطلوب.');
  if (info.fileInput) { const input = await p.$('#applyFiles'); if (input) await input.uploadFile('/tmp/cv-test.pdf'); }
  await sleep(600);
  const withFile = await p.evaluate(() => (document.querySelector('.modal-backdrop') || {}).innerText ? document.querySelector('.modal-backdrop').innerText.split('\n').filter((x) => /cv-test|مرفق|ملف/.test(x)).slice(0, 3) : []);
  console.log('بعد إرفاق الملف: ' + JSON.stringify(withFile));
  await p.evaluate(() => { const btn = [...document.querySelectorAll('.modal-backdrop button')].find((x) => /أرسل|قدّم|إرسال/.test(x.innerText)); if (btn) { btn.id = 'wzSubmitApply'; } });
  const submitSel = await p.evaluate(() => !!document.getElementById('wzSubmitApply'));
  if (submitSel) await p.click('#wzSubmitApply'); else console.log('مفيش زرار إرسال في النافذة');
  await sleep(3000);
  const after = await p.evaluate(() => ({
    modalStillOpen: !!document.querySelector('.modal-backdrop'),
    toasts: [...document.querySelectorAll('.toast')].map((t) => t.innerText.trim()),
    bodyTail: document.body.innerText.split('\n').filter(Boolean).slice(-3)
  }));
  console.log('بعد الإرسال: ' + JSON.stringify(after));
  const errText = await p.evaluate(() => { const e = document.querySelector('#applyError'); return e ? e.innerText.trim().slice(0, 160) : null; }).catch(() => null);
  console.log('خطأ النموذج: ' + JSON.stringify(errText));
  console.log('URL: ' + p.url());
  const dbg = await p.evaluate(() => ({
    hasStateUser: typeof window.__wzState !== 'undefined',
    modals: document.querySelectorAll('.modal-backdrop').length,
    dialogs: document.querySelectorAll('dialog[open]').length,
    html: document.querySelector('.modal-backdrop') ? 'yes' : 'no'
  })).catch((e) => ({ err: e.message }));
  console.log('تشخيص: ' + JSON.stringify(dbg));
  console.log('الشبكة: ' + JSON.stringify(net));
  await p.screenshot({ path: '/downloads/wz-live-apply.png' });
  await b.close();
})();
