// هل الزرار بيرد على أول كليك بعد ظهوره؟ (لو رد بعد ثانية ونص بس، يبقى فيه فترة الصفحة بتبان جاهزة وأزرارها مش مربوطة)
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3350';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const CASES = [
  { role: 'seeker', route: '/me/profile', sel: '#addSkill', effect: () => document.querySelectorAll('#main input[type=text], #main .chip-input, #main input').length },
  { role: 'seeker', route: '/me/settings', sel: '#installApp', effect: () => document.querySelectorAll('.toast').length },
  { role: 'employer', route: '/employer/jobs', sel: '#newJob, #postJob, #createJob', effect: () => document.querySelectorAll('.modal-backdrop').length + document.querySelectorAll('form').length },
  { role: 'admin', route: '/admin/manage', sel: '[data-approve]', effect: () => document.querySelectorAll('.toast').length }
];
async function login(p, role) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  let csrf = '';
  for (let i = 0; i < 40; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(300); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const bad = [];
  for (const c of CASES) {
    await login(p, c.role);
    const t0 = Date.now();
    await p.goto(BASE + c.route, { waitUntil: 'domcontentloaded' });
    const appeared = await p.waitForFunction((sel) => !!document.querySelector(sel), { timeout: 20000, polling: 30 }, c.sel).then(() => Date.now() - t0).catch(() => null);
    if (appeared === null) { console.log(c.route + ' ' + c.sel + ': العنصر ماظهرش'); continue; }
    const before = await p.evaluate(c.effect);
    // كليك فورًا
    await p.click(c.sel).catch((e) => console.log('  كليك فشل: ' + e.message.slice(0, 60)));
    await sleep(700);
    const afterFast = await p.evaluate(c.effect);
    const fastOk = afterFast !== before;
    // لو مافيش أثر: نجرب تاني بعد ثانية ونص
    let slowOk = null;
    if (!fastOk) {
      await sleep(1500);
      const b2 = await p.evaluate(c.effect);
      await p.click(c.sel).catch(() => {});
      await sleep(900);
      slowOk = (await p.evaluate(c.effect)) !== b2;
    }
    console.log(c.route + ' · ' + c.sel + ' ظهر بعد ' + appeared + 'ms · كليك فوري: ' + (fastOk ? 'رد' : 'مردّش') + (slowOk === null ? '' : ' · بعد ١.٥ ث: ' + (slowOk ? 'رد' : 'مردّش')));
    if (!fastOk) bad.push(c.route + ' ' + c.sel + (slowOk ? ' (فترة ميتة)' : ' (ميت دايمًا؟)'));
  }
  await b.close();
  if (bad.length) { console.log('\nمشاكل: ' + bad.length); bad.forEach((x) => console.log('  ✗ ' + x)); process.exit(1); }
  console.log('\nكل الأزرار بترد على أول كليك.');
})();
