// تصدير السيرة الذاتية DOCX: لازم يرجع ملف Word حقيقي (ZIP يبدأ بـPK) مش JSON أو صفحة خطأ.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
  });
  const info = await p.evaluate(async () => {
    const r = await fetch('/api/me/cv/docx', { credentials: 'same-origin' });
    const buf = new Uint8Array(await r.arrayBuffer());
    const magic = String.fromCharCode(buf[0] || 0, buf[1] || 0);
    return { status: r.status, ct: r.headers.get('content-type') || '', bytes: buf.length, magic, cd: (r.headers.get('content-disposition') || '').slice(0, 60) };
  });
  console.log(JSON.stringify(info));
  await b.close();
})();
