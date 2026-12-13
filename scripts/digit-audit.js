// digit-audit.js — بيصنّف كل عنصر فيه رقم: أرقام لاتينية ولا عربية-هندية، وكام عنصر فيهم الاتنين مع بعض.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/,/jobs,/companies,/salaries,/login,/register,/me/applications,/employer,/employer/jobs,/employer/applicants,/employer/jobs/new').split(',');
const AR = /[\u0660-\u0669]/;
const LAT = /[0-9]/;
function verdict(line) {
  const run = process.env.RUN_ID ? process.env.RUN_ID + '|' : '';
  const out = run + (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  if (process.env.LOGIN) {
    const [em, pw] = process.env.LOGIN.split(':');
    await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#email', { timeout: 15000 });
    await p.type('#email', em); await p.type('#password', pw);
    await p.click('button[type=submit]'); await sleep(3000);
  }
  const totals = { latin: 0, arabicIndic: 0, mixed: 0 };
  const problems = []; // {route, kind, tag, cls, text}
  for (const r of ROUTES) {
    await p.goto(BASE + r, { waitUntil: 'domcontentloaded' }); await sleep(1800);
    if (process.env.MODAL) {
      const btn = await p.$('[data-open]');
      if (btn) { await btn.click(); await p.waitForSelector('.modal', { timeout: 8000 }).catch(() => null); await sleep(700); }
    }
    const rows = await p.evaluate(() => {
      const ARr = /[\u0660-\u0669]/, LATr = /[0-9]/;
      const out = [];
      const scope = document.querySelector('.modal') || document.body;
      scope.querySelectorAll('*').forEach(function (el) {
        if (el.children.length) return;              // أوراق الشجرة بس
        const t = (el.textContent || '').trim();
        if (!t) return;
        const hasAr = ARr.test(t), hasLat = LATr.test(t);
        if (!hasAr && !hasLat) return;
        out.push({
          tag: el.tagName.toLowerCase(),
          cls: (el.className || '').toString().slice(0, 28),
          text: t.slice(0, 40),
          kind: hasAr && hasLat ? 'mixed' : hasAr ? 'arabicIndic' : 'latin'
        });
      });
      return out;
    });
    const c = { latin: 0, arabicIndic: 0, mixed: 0 };
    rows.forEach(function (x) { c[x.kind]++; });
    totals.latin += c.latin; totals.arabicIndic += c.arabicIndic; totals.mixed += c.mixed;
    console.log('== ' + r + (process.env.MODAL ? ' (+modal)' : '') + ' → لاتيني=' + c.latin + ' عربي-هندي=' + c.arabicIndic + ' مختلط=' + c.mixed);
    rows.filter(function (x) { return x.kind !== 'latin'; }).forEach(function (x) {
      problems.push({ route: r, kind: x.kind, tag: x.tag, cls: x.cls, text: x.text });
      console.log('   [' + x.kind + '] ' + r + ' <' + x.tag + ' class="' + x.cls + '"> ' + x.text);
    });
  }
  console.log('== الإجمالي: لاتيني=' + totals.latin + ' عربي-هندي=' + totals.arabicIndic + ' مختلط=' + totals.mixed);
  // رسالة الفشل لازم تقول: كام عنصر، في أنهي صفحة، وأنهي عنصر — مش «فشل» وخلاص
  if (problems.length) {
    const first = problems.slice(0, 3).map(function (x) {
      return x.route + ' → <' + x.tag + (x.cls ? ' class="' + x.cls + '"' : '') + '> «' + x.text + '»';
    }).join(' | ');
    verdict('أرقام عربي-هندية: ' + problems.length + ' عنصر في ' + ROUTES.length + ' صفحة — ' + first + ' FAIL');
    process.exitCode = 1;
  } else {
    verdict('صفر عربي-هندي وصفر مختلط في ' + totals.latin + ' عنصر فيه رقم على ' + ROUTES.length + ' صفحة PASS');
  }
  const bp = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (_) {}
})();
