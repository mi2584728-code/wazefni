// صفحة الطلب عند الباحث: بتعرض المرفقات، وبتسمح برفع ملف ناقص بعد الإرسال، وصاحب العمل بيوصله إشعار.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-app-attachments';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function signIn(browser, role) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async r => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: r }) });
  }, role);
  return { ctx, p };
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];

  // صاحب العمل التجريبي: مين هو وإعلاناته
  const emp = await signIn(browser, 'employer');
  const empInfo = await emp.p.evaluate(async () => {
    const me = await fetch('/api/auth/me').then(r => r.json());
    const jobs = await fetch('/api/employer/jobs').then(r => r.json());
    return { id: me.user && me.user.id, jobIds: (jobs.jobs || []).map(j => j.id) };
  });

  // الباحث: طلب على واحد من إعلاناته، ولو مفيش بنقدّم واحد
  const seek = await signIn(browser, 'seeker');
  const p = seek.p;
  const appId = await p.evaluate(async jobIds => {
    const me = await fetch('/api/me/applications').then(r => r.json());
    const mine = (me.applications || []).find(a => jobIds.indexOf(a.jobId) !== -1);
    if (mine) return mine.id;
    const jobId = jobIds[0];
    if (!jobId) return null;
    const tok = document.cookie.match(/wz_csrf=([a-f0-9]{32})/)[1];
    const r = await fetch('/api/jobs/' + jobId + '/apply', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': tok },
      body: JSON.stringify({ coverLetter: 'طلب تجريبي للمرفقات.', answers: [], source: 'job-page', techTestAnswer: '' })
    });
    const j = await r.json();
    return j && j.application ? j.application.id : null;
  }, empInfo.jobIds);
  if (!appId) { console.log(JSON.stringify([{ step: 'need-application', ok: false, detail: 'no application on the demo employer jobs' }])); await browser.close(); return; }

  await p.goto(base + '/me/applications/' + appId, { waitUntil: 'networkidle2' });
  await p.waitForSelector('#main h1', { visible: true, timeout: 10000 });
  const hasInput = await p.evaluate(() => !!document.querySelector('#appAttachInput'));
  out.push({ step: 'attachments-card-present', ok: hasInput, detail: 'input=' + hasInput });

  const before = await p.evaluate(async id => {
    const r = await fetch('/api/applications/' + id).then(x => x.json());
    return ((r.application || r).attachments || []).length;
  }, appId);
  fs.writeFileSync('/tmp/att-test.pdf', Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'));
  const input = await p.$('#appAttachInput');
  await input.uploadFile('/tmp/att-test.pdf');
  await sleep(2000);
  await p.screenshot({ path: path.join(shots, '1-after-upload.png') });
  const after = await p.evaluate(async id => {
    const r = await fetch('/api/applications/' + id).then(x => x.json());
    const a = r.application || r;
    return { n: (a.attachments || []).length, names: (a.attachments || []).map(x => x.name) };
  }, appId);
  out.push({ step: 'upload-after-send-works', ok: after.n === before + 1, detail: before + ' -> ' + after.n + ' ' + JSON.stringify(after.names) });
  const shown = await p.evaluate(() => document.body.innerText.includes('att-test.pdf'));
  out.push({ step: 'file-shows-on-page', ok: shown, detail: 'listed=' + shown });

  // صاحب العمل لازم يشوف إشعار إن ملف وصل بعد الإرسال
  const notif = await emp.p.evaluate(async () => {
    const d = await fetch('/api/notifications').then(r => r.json());
    const list = d.notifications || [];
    const hit = list.find(n => /أضاف/.test(n.text || ''));
    return { hit: hit ? hit.text : null, sample: list.slice(0, 3).map(n => n.text) };
  });
  out.push({ step: 'employer-notified', ok: !!notif.hit, detail: String(notif.hit || JSON.stringify(notif.sample)).slice(0, 110) });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
