// اختبار مسار فشل رفع المرفقات في التقديم: الطلب اتبعت، المرفق فشل -> رسالة + إعادة محاولة تنجح.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-apply-retry';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  let blockAttach = true;
  await p.setRequestInterception(true);
  p.on('request', r => {
    if (blockAttach && /\/applications\/[^/]+\/attachments/.test(r.url())) return r.abort();
    r.continue();
  });
  const cvPath = '/tmp/cv-test.pdf';
  fs.writeFileSync(cvPath, Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'));

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  const jobId = await p.evaluate(async () => {
    const j = await fetch('/api/jobs?limit=20').then(r => r.json());
    const list = j.jobs || j.items || [];
    for (const cand of list) {
      const one = await fetch('/api/jobs/' + cand.id).then(r => r.json());
      const job = one.job || one;
      if (!job.myApplication) return job.id;
    }
    return list.length ? list[0].id : null;
  });
  if (!jobId) { console.log('NO_JOB'); await browser.close(); return; }
  await p.goto(base + '/jobs/' + jobId, { waitUntil: 'networkidle2' });
  await p.waitForSelector('#applyBtn', { visible: true, timeout: 10000 });
  await p.click('#applyBtn');
  await sleep(800);
  await p.waitForSelector('#submitApply', { visible: true, timeout: 8000 });
  await p.type('#coverLetter', 'أنا مهتم بالوظيفة دي وخبرتي مناسبة.');
  // الأسئلة المطلوبة لازم تتجاوب قبل الإرسال
  await p.evaluate(() => {
    document.querySelectorAll('[data-required=\'1\']').forEach(el => {
      el.value = 'مشروع متجر إلكتروني بواجهة React وربط API.';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    const tech = document.querySelector('#techAnswer');
    if (tech) { tech.value = 'بستخدم اختبارات وحدة ومراجعة كود.'; tech.dispatchEvent(new Event('input', { bubbles: true })); }
  });
  const input = await p.$('#applyFiles');
  await input.uploadFile(cvPath);
  await p.click('#submitApply');
  await sleep(1500);
  const failState = await p.evaluate(() => ({
    err: (document.querySelector('#applyError') || {}).innerText || '',
    retry: !!document.querySelector('#retryAttach'),
    stillOpen: !!document.querySelector('#submitApply'),
    btnDisabled: (document.querySelector('#submitApply') || {}).disabled
  }));
  await p.evaluate(() => {
    const box = document.querySelector('#applyError');
    if (box) box.scrollIntoView({ block: 'center' });
  });
  await sleep(300);
  await p.screenshot({ path: path.join(shots, '1-attach-failed.png') });
  out.push({ step: 'attach-failure-says-so', ok: /مش اترفعت/.test(failState.err) && failState.retry && failState.stillOpen && failState.btnDisabled === false, detail: JSON.stringify(failState).slice(0, 200) });

  blockAttach = false;
  console.log('FAILSTATE ' + JSON.stringify(failState));
  if (!failState.retry) { fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)); await browser.close(); return; }
  await p.click('#retryAttach');
  await sleep(2000);
  const afterRetry = await p.evaluate(() => ({ url: location.pathname }));
  await p.screenshot({ path: path.join(shots, '2-attach-retried.png') });
  const attachCount = await p.evaluate(async () => {
    const me = await fetch('/api/me/applications').then(r => r.json());
    const list = me.applications || me.items || [];
    const app = list[0];
    if (!app) return -1;
    const full = await fetch('/api/applications/' + app.id).then(r => r.json());
    const a = full.application || full;
    return (a.attachments || []).length;
  });
  out.push({ step: 'retry-uploads-for-real', ok: afterRetry.url === '/me/applications' && attachCount >= 1, detail: 'url=' + afterRetry.url + ' attachments=' + attachCount });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
