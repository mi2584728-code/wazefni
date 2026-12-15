// اختبار المهارة على نسخة تجريبية: لو تحميل الاختبار أو إرسال الإجابات فشل لازم يقول للمستخدم،
// ولما ينجح لازم النتيجة تظهر والاختبار يتحفظ.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-skill-test';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await b.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  let blockSubmit = true;
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (blockSubmit && r.method() === 'POST' && r.url().indexOf('/api/skills/test') !== -1) return r.abort();
    r.continue();
  });

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  await p.goto(base + '/me/profile', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#skillTestBtn', { visible: true, timeout: 10000 });
  await p.click('#skillTestBtn');
  await p.waitForSelector('#startTest', { visible: true, timeout: 8000 });
  await p.click('#startTest');
  await sleep(1500);
  const hasQuestions = await p.evaluate(() => !!document.querySelector('#submitTest') && document.querySelectorAll('#testArea input[type=radio]').length > 0);
  out.push({ step: 'test-loads', ok: hasQuestions, detail: 'questions=' + hasQuestions });

  // نجيب على أول اختيار في كل سؤال ثم نرسل مع الشبكة مقطوعة
  await p.evaluate(() => {
    const names = new Set([...document.querySelectorAll('#testArea input[type=radio]')].map(i => i.name));
    names.forEach(n => { const el = document.querySelector('#testArea input[name="' + n + '"]'); if (el) el.click(); });
  });
  await p.click('#submitTest');
  await sleep(1200);
  const failState = await p.evaluate(() => ({
    err: (document.querySelector('#testResult') || {}).textContent || '',
    btnDisabled: (document.querySelector('#submitTest') || {}).disabled
  }));
  await p.screenshot({ path: path.join(shots, '1-submit-failed.png') });
  out.push({ step: 'submit-failure-shown', ok: failState.err.trim().length > 3 && failState.btnDisabled === false, detail: JSON.stringify(failState).slice(0, 140) });

  blockSubmit = false;
  await p.click('#submitTest');
  await sleep(1800);
  const ok = await p.evaluate(() => (document.querySelector('#testResult') || {}).textContent || '');
  await p.screenshot({ path: path.join(shots, '2-submitted.png') });
  out.push({ step: 'submit-succeeds', ok: /%/.test(ok), detail: ok.slice(0, 80) });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
