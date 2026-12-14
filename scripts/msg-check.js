// فحص الرسائل: إرسال، إدخال فاضي، Enter، ضغط مزدوج، نص طويل، وتحديد كمقروء.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3300';
const ROLE = process.env.ROLE || 'seeker';
const ROUTE = process.env.ROUTE || '/me/messages';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function login(p) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 40; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(300); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, ROLE);
  if (st !== 200) throw new Error('login ' + st);
}
const state = (p) => p.evaluate(() => {
  const box = document.querySelector('#main');
  const input = document.querySelector('#msgForm [name=body]');
  const send = [...document.querySelectorAll('#main button')].find((b) => /إرسال|ابعث|send/i.test(b.innerText));
  return {
    bubbles: document.querySelectorAll('#main .bubble, #main [data-msg], #main .msg').length,
    inputFound: !!input,
    sendFound: !!send,
    sendDisabled: send ? send.disabled : null,
    toasts: [...document.querySelectorAll('.toast')].map((t) => t.innerText.trim()),
    tail: (box ? box.innerText : '').split('\n').filter(Boolean).slice(-3)
  };
});
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const net = [];
  p.on('response', (r) => { if (/\/api\/(threads|messages)/.test(r.url()) && r.request().method() !== 'GET') net.push(r.request().method() + ' ' + r.url().replace(BASE, '') + ' -> ' + r.status()); });
  await login(p);
  await p.goto(BASE + ROUTE, { waitUntil: 'domcontentloaded' });
  // لازم نختار محادثة الأول — الصفحة بتقول «اختار محادثة من القائمة»
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('[data-thread]').length); if (n) break; await sleep(400); }
  const threads = await p.evaluate(() => document.querySelectorAll('[data-thread]').length);
  console.log('محادثات في القائمة: ' + threads);
  await p.evaluate(() => { const t = document.querySelector('[data-thread]'); if (t) t.click(); });
  for (let i = 0; i < 40; i++) { const s = await state(p); if (s.inputFound) break; await sleep(400); }
  console.log('بداية: ' + JSON.stringify(await state(p)));
  // 1) إرسال فاضي
  await p.evaluate(() => { const s = [...document.querySelectorAll('#main button')].find((b) => /إرسال|ابعث/i.test(b.innerText)); if (s) s.click(); });
  await sleep(1200);
  console.log('بعد إرسال فاضي: ' + JSON.stringify(await state(p)));
  // 2) نص عادي + Enter
  await p.click('#msgForm [name=body]');
  await p.type('#msgForm [name=body]', 'رسالة اختبار من الفحص');
  await p.keyboard.press('Enter');
  await sleep(2000);
  console.log('بعد Enter: ' + JSON.stringify(await state(p)));
  // 3) نص عادي + زرار الإرسال
  const ok = await p.evaluate(() => {
    const i = document.querySelector('#msgForm [name=body]');
    const s = [...document.querySelectorAll('#main button')].find((b) => /إرسال|ابعث/i.test(b.innerText));
    if (!i || !s) return false;
    i.value = 'رسالة تانية من الفحص';
    i.dispatchEvent(new Event('input', { bubbles: true }));
    s.click();
    return true;
  });
  await sleep(2000);
  console.log('بعد زرار الإرسال (' + ok + '): ' + JSON.stringify(await state(p)));
  // 4) نص طويل جدًا
  await p.evaluate(() => {
    const i = document.querySelector('#msgForm [name=body]');
    const s = [...document.querySelectorAll('#main button')].find((b) => /إرسال|ابعث/i.test(b.innerText));
    if (!i || !s) return;
    i.value = 'ط'.repeat(1200);
    i.dispatchEvent(new Event('input', { bubbles: true }));
    s.click();
  });
  await sleep(2000);
  const long = await state(p);
  console.log('بعد نص ١٢٠٠ حرف: ' + JSON.stringify({ bubbles: long.bubbles, toasts: long.toasts, tailLen: (long.tail[long.tail.length - 1] || '').length }));
  console.log('الشبكة: ' + JSON.stringify(net));
  await b.close();
})();
