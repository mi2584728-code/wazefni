// صفحة الطلب عند الباحث: بتعرض المرفقات، وبتسمح برفع ملف ناقص بعد الإرسال.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-app-attachments';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  const appId = await p.evaluate(async () => {
    const me = await fetch('/api/me/applications').then(r => r.json());
    const list = me.applications || me.items || [];
    return list.length ? list[0].id : null;
  });
  if (!appId) { console.log(JSON.stringify([{ step: 'need-application', ok: false, detail: 'no applications' }])); await browser.close(); return; }
  await p.goto(base + '/me/applications/' + appId, { waitUntil: 'networkidle2' });
  await p.waitForSelector('#main h1', { visible: true, timeout: 10000 });
  const card = await p.evaluate(() => ({
    hasInput: !!document.querySelector('#appAttachInput'),
    text: document.querySelector('#main').innerText.slice(0, 200)
  }));
  out.push({ step: 'attachments-card-present', ok: card.hasInput, detail: 'input=' + card.hasInput });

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
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
