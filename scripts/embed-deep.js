// embed-deep.js — تدقيق /embed/:id: إرسال، تكرار، فاليديشن، وembed-mode مابيفضلش على body
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3680';
const SHOTS = process.env.SHOTS || '/tmp/shots-emb';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
  });
  await page.goto(BASE + '/jobs', { waitUntil: 'networkidle2' });
  const job = await page.evaluate(async function () {
    const r = await window.__j('/api/jobs?limit=3');
    const j = (r.d.jobs || [])[0];
    return { id: j && j.id, title: j && j.title, count: (r.d.jobs || []).length };
  });
  out.job = job;

  await page.goto(BASE + '/embed/' + job.id, { waitUntil: 'networkidle2' });
  await sleep(700);
  out.render = await page.evaluate(function () {
    return {
      embedMode: document.body.classList.contains('embed-mode'),
      topbarHidden: (function () { const t = document.querySelector('.topbar'); return t ? getComputedStyle(t).display === 'none' : null; })(),
      title: (document.querySelector('#main h2') || {}).innerText,
      submit: (document.querySelector('#embedForm button[type=submit]') || {}).innerText
    };
  });
  await page.screenshot({ path: SHOTS + '/1-embed.png' });

  // إيميل غلط → رسالة من السيرفر والزرار يرجع شغال
  // (بنتخطى فاليديشن المتصفح بـnoValidate عشان نختبر فاليديشن السيرفر نفسه)
  await page.evaluate(function () {
    const f = document.getElementById('embedForm');
    f.noValidate = true;
    f.querySelector('[name=name]').value = 'مجرب';
    f.querySelector('[name=email]').value = 'not-an-email';
    f.querySelector('button[type=submit]').click();
  });
  await sleep(1200);
  out.badEmail = await page.evaluate(function () {
    const btn = document.querySelector('#embedForm button[type=submit]');
    return { msg: (document.getElementById('embedMsg') || {}).innerText || '', btnDisabled: btn.disabled, btnText: btn.innerText };
  });

  // إرسال سليم — ضغطتين ورا بعض: لازم يبقى طلب واحد
  const email = 'embedtest' + Date.now() + '@example.com';
  out.send = await page.evaluate(async function (mail) {
    const f = document.getElementById('embedForm');
    f.querySelector('[name=name]').value = 'مجرب مضمّن';
    f.querySelector('[name=email]').value = mail;
    f.querySelector('[name=phone]').value = '01000000000';
    f.querySelector('[name=coverLetter]').value = 'مهتم بالوظيفة';
    const btn = f.querySelector('button[type=submit]');
    btn.click();
    btn.click();
    return { mail: mail };
  }, email);
  await sleep(1800);
  out.afterSend = await page.evaluate(function () {
    const btn = document.querySelector('#embedForm button[type=submit]');
    const ro = Array.prototype.slice.call(document.querySelectorAll('#embedForm input')).every(function (i) { return i.readOnly; });
    return { msg: (document.getElementById('embedMsg') || {}).innerText.replace(/\s+/g, ' '), btnDisabled: btn.disabled, btnText: btn.innerText, inputsReadOnly: ro };
  });
  await page.screenshot({ path: SHOTS + '/2-sent.png' });
  // كام طلب اتعمل بنفس البريد؟
  out.dupes = await page.evaluate(async function (args) {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'admin' }) });
    const users = (await window.__j('/api/admin/users')).d.users || [];
    const u = users.filter(function (x) { return x.email === args.mail || (x.email || '').indexOf('embedtest') === 0; })[0];
    return { found: !!u, applications: u ? u.applications : null };
  }, out.send);

  // نفس البريد تاني → 409 ورسالة عربية والزرار يرجع شغال
  await page.goto(BASE + '/embed/' + job.id, { waitUntil: 'networkidle2' });
  await sleep(600);
  await page.evaluate(function (mail) {
    const f = document.getElementById('embedForm');
    f.querySelector('[name=name]').value = 'مجرب مضمّن';
    f.querySelector('[name=email]').value = mail;
    f.querySelector('button[type=submit]').click();
  }, email);
  await sleep(1500);
  out.duplicate = await page.evaluate(function () {
    const btn = document.querySelector('#embedForm button[type=submit]');
    return { msg: (document.getElementById('embedMsg') || {}).innerText || '', btnDisabled: btn.disabled };
  });

  // الأهم: التنقّل من صفحة embed لصفحة تانية — لازم embed-mode يتشال
  await page.evaluate(function () { document.querySelector('a[href="/jobs"]').click(); });
  await sleep(1200);
  out.afterNav = await page.evaluate(function () {
    const t = document.querySelector('.topbar');
    return {
      url: location.pathname,
      embedMode: document.body.classList.contains('embed-mode'),
      topbarDisplay: t ? getComputedStyle(t).display : null,
      footerDisplay: (function () { const f = document.querySelector('.footer'); return f ? getComputedStyle(f).display : null; })()
    };
  });
  await page.screenshot({ path: SHOTS + '/3-after-nav.png' });

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
