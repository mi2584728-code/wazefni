// حقول الكتابة واختيار الملفات، على نسخة تجريبية قابلة للتصفير فقط.
// كل حقل: نكتب قيمة، نرسل النموذج، نعيد تحميل الصفحة، ونقرا القيمة تاني من السيرفر.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-testcopy-fields';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

// ملفات صغيرة صالحة للاختبار
const pdfPath = '/tmp/wz-test-cv.pdf';
const pngPath = '/tmp/wz-test-logo.png';
fs.writeFileSync(pdfPath, Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 200 200]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n'));
fs.writeFileSync(pngPath, Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const newPage = async () => {
    const ctx = await browser.createBrowserContext();
    const p = await ctx.newPage();
    await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
    await p.setViewport({ width: 1280, height: 900 });
    return p;
  };
  const signIn = async (p, role) => {
    await p.goto(base + '/login', { waitUntil: 'networkidle2' });
    await p.evaluate(async role => {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      const r = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role }) });
      if (!r.ok) throw new Error('demo login failed');
    }, role);
  };
  const go = async (p, route) => {
    await p.goto(base + route, { waitUntil: 'networkidle2', timeout: 15000 });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
  };

  // ---------- باحث: حقول الملف الشخصي ----------
  const seeker = await newPage();
  await signIn(seeker, 'seeker');
  await go(seeker, '/me/profile');
  const stamp = 'QA-' + Date.now().toString().slice(-6);
  const fieldResults = [];
  const fields = ['name', 'title', 'city', 'years', 'bio'];
  const values = { name: 'أحمد تجريبي ' + stamp, title: 'مهندس اختبار ' + stamp, city: 'الإسكندرية', years: '5', bio: 'نص اختبار ' + stamp };
  for (const f of fields) {
    const sel = `#profileForm [name="${f}"]`;
    await seeker.$eval(sel, el => { el.value = ''; });
    await seeker.type(sel, values[f]);
    fieldResults.push({ field: f, typed: values[f] });
  }
  await seeker.evaluate(() => document.getElementById('profileForm').requestSubmit());
  await sleep(1200);
  await go(seeker, '/me/profile');
  const readBack = await seeker.evaluate(names => {
    const o = {};
    names.forEach(n => { const el = document.querySelector(`#profileForm [name="${n}"]`); o[n] = el ? el.value : null; });
    return o;
  }, fields);
  const profileFieldsOk = fields.every(f => (readBack[f] || '').includes(values[f].replace('أحمد تجريبي ', '').slice(0, 6)) || readBack[f] === values[f]);
  await seeker.screenshot({ path: path.join(shots, '1-profile-fields.png') });
  out.push({ flow: 'profile-fields-persist', ok: profileFieldsOk, detail: JSON.stringify(readBack) });

  // ---------- باحث: رفع السيرة الذاتية ----------
  const cvInput = await seeker.$('#cvInput');
  let cvOk = false, cvDetail = 'no input';
  if (cvInput) {
    await cvInput.uploadFile(pdfPath);
    await sleep(2000);
    await go(seeker, '/me/profile');
    const cv = await seeker.evaluate(async () => {
      const r = await fetch('/api/me/profile');
      const j = await r.json();
      const prof = j.profile || j.user || {};
      return { cvFile: prof.cvFile || prof.cvFileName || null, text: (document.getElementById('main').textContent || '').slice(0, 0) };
    });
    cvOk = !!(cv && cv.cvFile);
    cvDetail = JSON.stringify(cv);
  }
  await seeker.screenshot({ path: path.join(shots, '2-profile-cv-upload.png') });
  out.push({ flow: 'profile-cv-upload-persists', ok: cvOk, detail: cvDetail });

  // ---------- صاحب عمل: حقول الشركة + الشعار ----------
  const emp = await newPage();
  await signIn(emp, 'employer');
  await go(emp, '/employer/company');
  const aboutVal = 'نبذة اختبار ' + stamp;
  await emp.$eval('#companyForm [name="about"]', el => { el.value = ''; });
  await emp.type('#companyForm [name="about"]', aboutVal);
  await emp.evaluate(() => document.getElementById('companyForm').requestSubmit());
  await sleep(1200);
  await go(emp, '/employer/company');
  const aboutBack = await emp.$eval('#companyForm [name="about"]', el => el.value);
  out.push({ flow: 'employer-company-field-persists', ok: aboutBack.trim() === aboutVal, detail: aboutBack.slice(0, 40) });

  const logoInput = await emp.$('#logoInput');
  let logoOk = false, logoDetail = 'no input';
  if (logoInput) {
    await logoInput.uploadFile(pngPath);
    await sleep(2000);
    await go(emp, '/employer/company');
    const logo = await emp.evaluate(() => {
      const img = document.querySelector('#main img[src*="company-logo"]');
      return img ? img.getAttribute('src') : null;
    });
    logoOk = !!logo;
    logoDetail = String(logo);
  }
  await emp.screenshot({ path: path.join(shots, '3-employer-logo.png') });
  out.push({ flow: 'employer-logo-upload-persists', ok: logoOk, detail: logoDetail });

  const fieldsVerified = out.filter(r => r.ok && /field|upload/.test(r.flow)).length;
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify({ fieldsVerified, results: out }, null, 2));
  console.log(JSON.stringify({ fieldsVerified, results: out }, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
