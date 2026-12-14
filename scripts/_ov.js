const puppeteer = require('puppeteer');
const BASE = process.env.BASE;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 390, height: 844 });  // موبايل ضيق
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 40; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(300); }
  await p.evaluate((c) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: 'seeker' }), credentials: 'same-origin' }), csrf);
  await p.goto(BASE + '/messages', { waitUntil: 'domcontentloaded' });
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => document.querySelectorAll('[data-thread]').length); if (n) break; await sleep(400); }
  await p.evaluate(() => { const t = document.querySelector('[data-thread]'); if (t) t.click(); });
  for (let i = 0; i < 40; i++) { const n = await p.evaluate(() => !!document.querySelector('#msgForm [name=body]')); if (n) break; await sleep(400); }
  // رابط طويل بدون مسافات + كلمة عربية طويلة
  await p.type('#msgForm [name=body]', 'https://example.com/' + 'a'.repeat(120) + ' ' + 'ط'.repeat(150));
  await p.keyboard.press('Enter');
  await sleep(2000);
  const out = await p.evaluate(() => {
    const bubbles = [...document.querySelectorAll('#main .bubble')];
    const last = bubbles[bubbles.length - 1];
    const box = document.querySelector('#main .chat-body, #main .messages, #main');
    const docOverflow = document.documentElement.scrollWidth - document.documentElement.clientWidth;
    return {
      bubbleCount: bubbles.length,
      lastLen: last ? last.innerText.length : 0,
      bubbleOverflow: last ? last.scrollWidth - last.clientWidth : null,
      bubbleWidth: last ? Math.round(last.getBoundingClientRect().width) : null,
      boxOverflow: box ? box.scrollWidth - box.clientWidth : null,
      pageOverflowX: docOverflow,
      bodyScrollWidth: document.documentElement.scrollWidth
    };
  });
  console.log(JSON.stringify(out, null, 1));
  await p.screenshot({ path: '/downloads/wz-msg-overflow.png' });
  await b.close();
})();
