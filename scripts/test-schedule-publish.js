// جدولة نشر إعلان على نسخة تجريبية: الحالة تبقى scheduled، وبعد ما الوقت يجي المؤقّت الخلفي ينشره (published).
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-schedule-publish';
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

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }) });
  });
  const job = await p.evaluate(async () => {
    const d = await fetch('/api/employer/jobs').then(r => r.json());
    const list = (d.jobs || []).filter(j => j.status !== 'closed');
    return list.length ? { id: list[0].id, status: list[0].status } : null;
  });
  if (!job) { console.log(JSON.stringify([{ step: 'need-job', ok: false, detail: 'none' }])); await b.close(); return; }

  await p.goto(base + '/employer/jobs/' + job.id + '/edit', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#scheduleJobBtn', { visible: true, timeout: 10000 });
  await p.click('#scheduleJobBtn');
  await p.waitForSelector('#doSchedule', { visible: true, timeout: 8000 });

  // وقت الجدولة: بعد دقيقتين تقريبًا بصيغة حقول dtFields
  const filled = await p.evaluate(() => {
    const target = new Date(Date.now() + 90 * 1000);
    const p2 = n => String(n).padStart(2, '0');
    const d = target.getFullYear() + '-' + p2(target.getMonth() + 1) + '-' + p2(target.getDate());
    const t = p2(target.getHours()) + ':' + p2(target.getMinutes());
    const set = (sel, val) => { const el = document.querySelector(sel); if (!el) return false; el.value = val; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; };
    const okDate = set('#schedAtDate', d);
    const okTime = set('#schedAtTime', t);
    return { okDate, okTime, d, t };
  });
  out.push({ step: 'schedule-form-filled', ok: filled.okDate && filled.okTime, detail: JSON.stringify(filled) });

  await p.click('#doSchedule');
  await sleep(2000);
  await p.screenshot({ path: path.join(shots, '1-scheduled.png') });
  const afterSchedule = await p.evaluate(async id => {
    const one = await fetch('/api/jobs/' + id).then(r => r.json());
    const j = one.job || one;
    return { status: j.status, publishAt: j.publishAt || j.scheduledAt || null };
  }, job.id);
  out.push({ step: 'status-is-scheduled', ok: afterSchedule.status === 'scheduled', detail: JSON.stringify(afterSchedule) });

  // المؤقّت الخلفي بيشتغل كل ٦٠ ثانية: نستنى ونشوف إن الإعلان اتنشر لوحده
  await sleep(75000);
  const afterWait = await p.evaluate(async id => {
    const one = await fetch('/api/jobs/' + id).then(r => r.json());
    return (one.job || one).status;
  }, job.id);
  out.push({ step: 'background-timer-published', ok: afterWait === 'published', detail: 'status=' + afterWait });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
