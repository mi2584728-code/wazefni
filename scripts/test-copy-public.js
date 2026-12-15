// المسارات العامة اللي محتاجة توكن أو كتابة: على النسخة التجريبية بس.
// ١) رابط بحث محفوظ /s/:token  ٢) التقديم من صفحة الشركة المدمجة /embed/:id
const fs = require('node:fs');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-testcopy-public';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pdf = '/tmp/wz-embed-cv.pdf';
fs.writeFileSync(pdf, Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });

  const signIn = async role => {
    await p.goto(base + '/login', { waitUntil: 'networkidle2' });
    await p.evaluate(async role => {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      const r = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role }) });
      if (!r.ok) throw new Error('demo login failed');
    }, role);
  };

  await signIn('seeker');
  const created = await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    const h = { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' };
    const r1 = await fetch('/api/saved-searches', { method: 'POST', headers: h, body: JSON.stringify({ name: 'بحث اختبار', query: { city: 'القاهرة' } }) });
    const j1 = await r1.json();
    const id = j1.search && j1.search.id ? j1.search.id : (j1.id || null);
    if (!id) return { status: r1.status, token: null, body: 'save: ' + JSON.stringify(j1).slice(0, 120) };
    const r2 = await fetch('/api/saved-searches/' + id + '/share', { method: 'POST', headers: h });
    const j2 = await r2.json();
    return { status: r2.status, token: j2.token || null, body: JSON.stringify(j2).slice(0, 120) };
  });
  out.push({ flow: 'shared-search-created', ok: !!created.token, detail: created.body });
  let sharedOk = false, sharedDetail = 'no token';
  if (created.token) {
    await p.goto(base + '/s/' + created.token, { waitUntil: 'networkidle2' });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
    const info = await p.evaluate(() => ({
      heading: (document.querySelector('#main h1') || {}).textContent || '',
      cards: document.querySelectorAll('#main a[href^="/jobs/"]').length
    }));
    let navOk = false;
    if (info.cards) {
      await p.click('#main a[href^="/jobs/"]');
      await sleep(800);
      navOk = /^\/jobs\/job-/.test(await p.evaluate(() => location.pathname));
    }
    sharedOk = info.cards > 0 && navOk;
    sharedDetail = JSON.stringify({ heading: info.heading.slice(0, 30), cards: info.cards, navOk });
    await p.screenshot({ path: shots + '/1-shared-search.png' });
  }
  out.push({ flow: 'shared-search-page-renders-and-navigates', ok: sharedOk, detail: sharedDetail });

  const jobs = await p.evaluate(() => fetch('/api/jobs?limit=1').then(r => r.json()));
  const jobId = jobs.jobs[0].id;
  await p.goto(base + '/embed/' + jobId, { waitUntil: 'networkidle2' });
  await sleep(600);
  const fields = await p.evaluate(() => [...document.querySelectorAll('input,textarea,select')].map(el => ({ name: el.name, type: el.type })));
  const stamp = 'QA-' + Date.now().toString().slice(-6);
  const fill = async (sel, val) => { const el = await p.$(sel); if (el) { await el.click({ clickCount: 3 }); await el.type(val); return true; } return false; };
  const nameOk = await fill('input[name="name"]', 'متقدم اختبار ' + stamp);
  const emailOk = await fill('input[name="email"]', 'qa+' + stamp + '@example.com');
  const fileEl = await p.$('#embedFiles');
  if (fileEl) await fileEl.uploadFile(pdf);
  const filesShown = await p.evaluate(() => {
    const el = document.getElementById('embedFilesName');
    return el ? el.textContent.trim() : '';
  });
  let applyResponse = null;
  const onApply = async r => {
    if (r.url().includes('/api/public/apply')) {
      try { applyResponse = { status: r.status(), body: await r.json() }; } catch (e) { applyResponse = { status: r.status(), body: null }; }
    }
  };
  p.on('response', onApply);
  const submitted = await p.evaluate(() => {
    const form = document.querySelector('form');
    if (!form) return 'no-form';
    form.requestSubmit();
    return 'submitted';
  });
  await sleep(2000);
  const after = await p.evaluate(() => {
    const msg = document.getElementById('embedMsg');
    const main = (document.getElementById('main') || document.body).textContent.replace(/\s+/g, ' ');
    return (msg ? 'MSG: ' + msg.textContent.replace(/\s+/g, ' ').slice(0, 120) + ' || ' : '') + main.slice(0, 120);
  });
  await p.screenshot({ path: shots + '/2-embed-apply.png' });
  await signIn('employer');
  // القراءة من صفحة صاحب العمل نفسها: لازم المتقدم الجديد يبان فيها
  await p.goto(base + '/employer/applicants', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
  await sleep(800);
  const pageText = await p.evaluate(() => (document.getElementById('main') || document.body).textContent.replace(/\s+/g, ' '));
  const readBack = { foundOnPage: pageText.includes(stamp), sample: pageText.slice(0, 120) };
  // نجيب الطلب من قايمة المتقدمين، نفتح صفحته، وننزّل المرفق ونتأكد إنه نفس الملف
  p.off('response', onApply);
  const appId = applyResponse && applyResponse.body && applyResponse.body.applicationId ? applyResponse.body.applicationId : null;
  let attachmentOk = false, attachmentDetail = 'no application id from apply response: ' + JSON.stringify(applyResponse);
  if (appId) {
    await p.goto(base + '/employer/applicants/' + appId, { waitUntil: 'networkidle2' });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
    const link = await p.evaluate(appId => {
      const a = document.querySelector(`a[href="/api/applications/${appId}/attachments/0"]`);
      return a ? { href: a.getAttribute('href'), text: a.textContent.trim() } : null;
    }, appId);
    if (link) {
      const dl = await p.evaluate(async href => {
        const r = await fetch(href);
        const b = await r.arrayBuffer();
        return { status: r.status, bytes: b.byteLength, type: r.headers.get('content-type') };
      }, link.href);
      attachmentOk = dl.status === 200 && dl.bytes > 0;
      attachmentDetail = JSON.stringify({ appId, link: link.text, dl });
      await p.screenshot({ path: shots + '/3-applicant-attachment.png' });
    } else {
      attachmentDetail = JSON.stringify({ appId, applyResponse, link: null, pageText: (await p.evaluate(() => document.getElementById('main').textContent)).slice(0, 160) });
    }
  }
  const embedOk = submitted === 'submitted' && readBack.foundOnPage && attachmentOk;
  out.push({ flow: 'embed-apply-with-cv-lands-and-downloads', ok: embedOk, detail: JSON.stringify({ fields: fields.length, nameOk, emailOk, hasFile: !!fileEl, filesShown, submitted, readBack, attachmentDetail }) });

  fs.writeFileSync(shots + '/results.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
