// تعديل إعلان على نسخة تجريبية: نغيّر العنوان ونحفظ، ونتأكد من الـAPI إن التغيير اتحفظ فعلًا.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-job-edit';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }) });
  });
  const jobs = await p.evaluate(async () => (await fetch('/api/employer/jobs').then(r => r.json())).jobs);
  const job = jobs[0];
  if (!job) { console.log(JSON.stringify([{ step: 'need-job', ok: false, detail: 'none' }])); await browser.close(); return; }

  await p.goto(base + '/employer/jobs/' + job.id + '/edit', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#main h1', { visible: true, timeout: 10000 });
  const hasTitleInput = await p.evaluate(() => !!document.querySelector('#jobTitle, input[name=title], #title'));
  out.push({ step: 'editor-opens', ok: hasTitleInput, detail: 'titleInput=' + hasTitleInput });
  if (!hasTitleInput) {
    fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
    console.log(JSON.stringify(out, null, 1));
    await browser.close();
    return;
  }
  const sel = await p.evaluate(() => {
    const el = document.querySelector('#jobTitle') || document.querySelector('input[name=title]') || document.querySelector('#title');
    return el ? (el.id ? '#' + el.id : 'input[name=title]') : null;
  });
  const newTitle = 'عنوان معدّل ' + Date.now().toString().slice(-5);
  await p.evaluate(s => { const el = document.querySelector(s); el.value = ''; }, sel);
  await p.type(sel, newTitle);
  const saveBtn = await p.evaluate(() => {
    const b = document.querySelector('#jobForm button[type=submit]');
    if (!b) return null;
    b.setAttribute('data-test-save', '1');
    return b.textContent.trim().slice(0, 20);
  });
  out.push({ step: 'save-button-found', ok: !!saveBtn, detail: String(saveBtn) });
  if (saveBtn) {
    await p.click('[data-test-save]');
    await sleep(2500);
    await p.screenshot({ path: path.join(shots, '1-after-save.png') });
    const after = await p.evaluate(async id => {
      const one = await fetch('/api/jobs/' + id).then(r => r.json());
      return (one.job || one).title;
    }, job.id);
    out.push({ step: 'edit-persists', ok: after === newTitle, detail: 'title now=' + String(after).slice(0, 40) });
  }
  out.push({ step: 'no-page-errors', ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
