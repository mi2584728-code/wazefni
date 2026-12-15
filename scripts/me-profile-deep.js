// me-profile-deep.js — /me/profile: تحميل محمي، حفظ بدبل كليك، شيل مهارة بتراجع،
// شيل السيرة عند الفشل، ومفتاح «متاح للعمل»
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3666';
const SHOTS = process.env.SHOTS || '/downloads/wz-pf';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1000 });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? { text: e.innerText.replace(/\s+/g, ' ').trim(), cls: e.className, action: !!e.querySelector('.toast-action') } : null; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = { errors: errs };
  await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
  });
  await p.goto(BASE + '/me/profile', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1400);
  out.ui = await p.evaluate(function () {
    return {
      skills: document.querySelectorAll('#skillsBox .chip').length,
      hasCv: !!document.getElementById('removeCv'),
      saveBtn: !!document.querySelector('#profileForm button[type=submit]'),
      completeness: (document.querySelector('.card .row-between strong') || {}).textContent
    };
  });
  await p.screenshot({ path: SHOTS + '/1-profile.png', fullPage: false });

  // شيل مهارة + تراجع
  out.skill = await p.evaluate(async function () {
    const before = document.querySelectorAll('#skillsBox .chip').length;
    const x = document.querySelector('#skillsBox .x');
    const name = x.parentElement.getAttribute('data-skill');
    x.click();
    await new Promise(function (r) { setTimeout(r, 500); });
    const after = document.querySelectorAll('#skillsBox .chip').length;
    const t = window.__toast();
    const act = document.querySelector('#toasts .toast-action');
    if (act) act.click();
    await new Promise(function (r) { setTimeout(r, 400); });
    return { name: name, before: before, after: after, toast: t, afterUndo: document.querySelectorAll('#skillsBox .chip').length };
  });

  // حفظ: دبل كليك → PATCH واحد
  let patches = 0;
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    if (req.method() === 'PATCH' && req.url().indexOf('/api/me/profile') !== -1) patches++;
    req.continue();
  });
  if (!process.env.NO_WRITES) {
    await p.evaluate(function () {
      const btn = document.querySelector('#profileForm button[type=submit]');
      btn.click(); btn.click(); btn.click();
    });
    await sleep(2200);
    out.save = await p.evaluate(function () { return { toast: window.__toast() }; });
    out.save.patches = patches;
  } else { out.save = { skipped: true }; }

  // مفتاح «متاح للعمل»: تغيير + رجوع
  out.open = process.env.NO_WRITES ? { skipped: true } : await p.evaluate(async function () {
    const box = document.getElementById('openToWork');
    const before = box.checked;
    box.click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    const after = { checked: document.getElementById('openToWork').checked, toast: window.__toast() };
    // نرجّع الحالة
    document.getElementById('openToWork').click();
    await new Promise(function (r) { setTimeout(r, 1500); });
    return { before: before, after: after, restored: document.getElementById('openToWork').checked };
  });

  // شيل السيرة بفشل: رسالة عربية والسيرة تفضل
  let mode = 'cvdel';
  p.removeAllListeners('request');
  p.on('request', function (req) {
    if (mode === 'cvdel' && req.url().indexOf('/api/me/cv') !== -1 && req.method() === 'DELETE') return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    if (mode === 'loadfail' && /\/api\/me\/profile$/.test(req.url())) return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    req.continue();
  });
  const hasRemove = await p.evaluate(function () { return !!document.getElementById('removeCv'); });
  out.cvDelete = { hasButton: hasRemove };
  if (hasRemove) {
    // نفضّي التوستات القديمة عشان نقيس التوست الصح
    await p.evaluate(function () { const box = document.getElementById('toasts'); if (box) box.innerHTML = ''; });
    await sleep(200);
    await p.evaluate(function () { document.getElementById('removeCv').click(); });
    await sleep(700);
    await p.evaluate(function () {
      const btns = Array.from(document.querySelectorAll('.modal button, [role=dialog] button'));
      const ok = btns.filter(function (x) { return x.textContent.trim() === 'حذف'; })[0] ||
        btns.filter(function (x) { return x.textContent.trim() && !/إلغاء|رجوع|إغلاق/.test(x.textContent); })[0];
      if (ok) ok.click();
    });
    await sleep(1600);
    out.cvDelete.fail = await p.evaluate(function () {
      return { toast: window.__toast(), stillThere: !!document.getElementById('removeCv'), disabled: (document.getElementById('removeCv') || {}).disabled };
    });
    await p.screenshot({ path: SHOTS + '/2-profile-cvdel.png', fullPage: false });
  }

  // فشل التحميل + جرّب تاني
  mode = 'loadfail';
  await p.goto(BASE + '/me/profile', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1200);
  out.loadFail = await p.evaluate(function () {
    return { retry: !!document.querySelector('[data-retry]'), english: /boom|Failed|fetch/i.test(document.body.innerText) };
  });
  mode = 'ok';
  await p.evaluate(function () { document.querySelector('[data-retry]').click(); });
  await sleep(1600);
  out.loadFail.retryWorked = await p.evaluate(function () { return { form: !!document.getElementById('profileForm'), retryGone: !document.querySelector('[data-retry]') }; });
  out.errors = errs;
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})().catch(function (e) { console.log('ERR ' + e.message); process.exit(1); });
