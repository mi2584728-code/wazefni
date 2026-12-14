// الخصوصية: hideContact = true ⇒ الزائر وصاحب العمل مايشوفوش الإيميل/الهاتف؛ وصاحب الملف يشوفهم.
// مهم: كل دور في context منفصل — كوكي الجلسة مشترك بين تابات نفس المتصفح.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3406';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
async function loginCtx(b, role) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
  let csrf = '';
  for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(400); }
  const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
  if (st !== 200) throw new Error('login ' + role + ' ' + st);
  return { ctx, p };
}
async function view(b, who, userId) {
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.goto(BASE + '/p/' + userId, { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(1500);
  const r = await p.evaluate(() => {
    const txt = (document.getElementById('main') || document.body).innerText;
    return { email: /@/.test(txt), phone: /(\+?20|01)\d{8,}/.test(txt) };
  });
  await ctx.close();
  return r;
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const s = await loginCtx(b, 'seeker');
  const me = await s.p.evaluate(async () => (await (await fetch('/api/auth/me', { credentials: 'same-origin' })).json()).user);
  log('المستخدم: ' + me.id + ' · hideContact=' + me.hideContact);
  // فعّل الإخفاء
  await s.p.evaluate(async () => {
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    await fetch('/api/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, credentials: 'same-origin', body: JSON.stringify({ hideContact: true }) });
  });
  await sleep(800);
  const nowHidden = await s.p.evaluate(async () => (await (await fetch('/api/auth/me', { credentials: 'same-origin' })).json()).user.hideContact);
  log('hideContact بعد الحفظ: ' + nowHidden);
  log('زائر: ' + JSON.stringify(await view(b, 'guest', me.id)));
  log('صاحب الملف: ' + JSON.stringify(await view(b, 'owner', me.id)));
  const emp = await loginCtx(b, 'employer');
  const empView = await emp.p.evaluate(async (id) => {
    const r = await fetch('/api/p/' + id, { credentials: 'same-origin' });
    const d = await r.json();
    return { status: r.status, contact: d.profile && d.profile.contact, contactHidden: d.profile && d.profile.contactHidden };
  }, me.id);
  log('صاحب عمل (API): ' + JSON.stringify(empView));
  // رجّع الإعداد
  await s.p.evaluate(async () => {
    const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
    await fetch('/api/me/profile', { method: 'PATCH', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, credentials: 'same-origin', body: JSON.stringify({ hideContact: false }) });
  });
  await b.close();
})();
