// iv-check.js — تدقيق صفحة المقابلات: إعادة الجدولة، التقييم، تصدير CSV
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3177';
const DL = '/tmp/dl';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });

(async function () {
  const out = {};
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 900 });
  const client = await page.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });

  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await page.evaluate(function () {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    return fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }), credentials: 'same-origin' }).then(function (x) { return x.status; });
  });
  await sleep(400);
  await page.goto(BASE + '/employer/interviews', { waitUntil: 'networkidle2' });
  await sleep(600);

  const cardTime = await page.evaluate(function () {
    const c = document.querySelector('[data-ivjob]');
    return c ? c.innerText.replace(/\s+/g, ' ') : null;
  });
  out.cardTime = cardTime;

  // 1) إعادة جدولة: القيمة الافتراضية لازم تساوي ميعاد الكارت
  await page.click('[data-reschedule]');
  await sleep(400);
  out.newWhenValue = await page.$eval('#newWhen', function (i) { return i.value; });
  out.cardIso = await page.evaluate(function () { return null; });
  await page.evaluate(function () { const b = [...document.querySelectorAll('.modal button, [role=dialog] button')].find(function (x) { return x.innerText.trim() === 'إلغاء'; }); if (b) b.click(); });
  await sleep(300);

  // 2) تقييم 5/5 + ملاحظة
  await page.click('[data-feedback]');
  await sleep(400);
  await page.select('#fbScore', '5');
  await page.type('#fbNote', 'ممتاز جدًا');
  await page.evaluate(function () { document.querySelector('#doFeedback').click(); });
  await sleep(1200);
  out.afterFeedback = await page.evaluate(function () {
    const c = document.querySelector('[data-ivjob]');
    const t = document.querySelector('.toast');
    return { toast: t ? t.innerText.replace(/\s+/g, ' ').trim() : null, card: c ? c.innerText.replace(/\s+/g, ' ') : null };
  });

  // 3) تصدير CSV مع فلتر مطابق
  await page.click('#ivExport');
  await sleep(1500);
  out.exportFiles = fs.readdirSync(DL);
  if (out.exportFiles.length) {
    const f = DL + '/' + out.exportFiles[0];
    const txt = fs.readFileSync(f, 'utf8');
    out.csvHead = txt.split('\r\n').slice(0, 2);
    out.csvRows = txt.split('\r\n').filter(Boolean).length - 1;
  }
  out.exportToast = await page.evaluate(function () { const t = document.querySelector('.toast'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; });

  // 4) فلتر بلا نتائج: لازم يرفض التصدير برسالة
  fs.rmSync(DL, { recursive: true, force: true }); fs.mkdirSync(DL, { recursive: true });
  await page.type('#ivSearch', 'zzz');
  await sleep(300);
  await page.click('#ivExport');
  await sleep(900);
  out.emptyExport = { files: fs.readdirSync(DL), toast: await page.evaluate(function () { const t = document.querySelector('.toast'); return t ? t.innerText.replace(/\s+/g, ' ').trim() : null; }) };

  // 5) الواجهة البرمجية: هل التقييم اتسجل 5 فعلًا؟
  out.api = await page.evaluate(function () {
    return fetch('/api/interviews', { credentials: 'same-origin' }).then(function (r) { return r.json(); }).then(function (d) {
      const i = d.interviews[0];
      return { when: i.when, rating: i.rating, comment: i.feedbackComment, hasFeedback: i.hasFeedback, status: i.status };
    });
  });

  await browser.close();
  console.log(JSON.stringify(out, null, 1));
})().catch(function (e) { console.error('ERR', e.message); process.exit(1); });
