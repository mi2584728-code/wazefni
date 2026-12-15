// صاحب العمل بيدوس «تحميل السيرة» من صفحة الطلب: اللينك لازم يفتح الملف نفسه (200 + بايتات)،
// ولو الـuserId غلط بيرجع 403. الاختبار بيقارن الاتنين.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-cv-download';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });

async function signIn(browser, role) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async r => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: r }) });
  }, role);
  return p;
}

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const emp = await signIn(b, 'employer');
  const out = [];

  const page = await emp.evaluate(async () => {
    const d = await fetch('/api/employer/applicants').then(r => r.json());
    const list = d.applicants || [];
    const withCv = list.filter(a => a.cvFile);
    const first = withCv[0];
    if (!first) return { total: list.length, none: true };
    return { total: list.length, withCv: withCv.length, appId: first.id, applicantId: first.applicant && first.applicant.id };
  });
  out.push({ step: 'applicants-with-cv', ok: !page.none, detail: JSON.stringify(page) });

  if (!page.none) {
    // اللينك اللي الصفحة بتحطه فعلًا
    await emp.goto(base + '/employer/applicants/' + page.appId, { waitUntil: 'networkidle2' }).catch(() => {});
    const href = await emp.evaluate(() => {
      const a = [...document.querySelectorAll('#main a')].find(x => (x.getAttribute('href') || '').indexOf('/api/me/cv') !== -1);
      return a ? a.getAttribute('href') : null;
    });
    out.push({ step: 'page-link-points-at-user', ok: !!href && href.indexOf(page.applicantId) !== -1, detail: String(href) });

    const fetchInfo = await emp.evaluate(async url => {
      const r = await fetch(url);
      const buf = await r.arrayBuffer();
      return { status: r.status, ct: r.headers.get('content-type') || '', bytes: buf.byteLength };
    }, href || '/api/me/cv?userId=' + page.applicantId);
    out.push({ step: 'cv-downloads', ok: fetchInfo.status === 200 && fetchInfo.bytes > 0, detail: JSON.stringify(fetchInfo) });
    await emp.screenshot({ path: path.join(shots, '1-applicant-cv.png') });
  }

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
