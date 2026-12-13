// fresh-visit.js — زائر جديد تمامًا: Storage فاضي + ريلود + الصفحة لازم ترسم.
// الدرس: كل الاختبارات بتعدّي والموقع بيطلع أبيض لأي حد جديد لأن الاختبار بيحط داتا الأول.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/,/jobs,/companies,/jobs/job-128').split(',');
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
  await p.setViewport({ width: 390, height: 844 });
  const errs = [];
  p.on('pageerror', e => errs.push(String(e.message).slice(0, 120)));
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 120)); });
  await p.setCacheEnabled(false);
  const rows = [];
  for (const r of ROUTES) {
    errs.length = 0;
    let navErr = '';
    try { await p.goto(BASE + r, { waitUntil: 'domcontentloaded', timeout: 25000 }); }
    catch (e) { navErr = e.message.slice(0, 60); }
    // امسح أي داتا محفوظة واعمل ريلود: ده اللي بيحصل لأي زائر جديد
    try { await p.evaluate(() => { try { localStorage.clear(); sessionStorage.clear(); } catch (_) {} }); } catch (_) {}
    try { await p.reload({ waitUntil: 'domcontentloaded', timeout: 25000 }); } catch (e) { navErr = navErr || e.message.slice(0, 60); }
    await sleep(1800);
    const info = await p.evaluate(() => {
      const m = document.getElementById('main');
      const txt = m ? m.innerText.trim() : document.body.innerText.trim();
      return { len: txt.length, head: txt.slice(0, 60).replace(/\s+/g, ' '), path: location.pathname, ls: Object.keys(localStorage).length };
    }).catch(e => ({ len: -1, head: 'EVAL FAIL ' + e.message.slice(0, 40), path: '', ls: 0 }));
    const ok = !navErr && info.len > 150 && errs.length === 0;
    rows.push({ route: r, ok, navErr, ...info, errs: errs.slice(0, 3) });
    console.log((ok ? 'PASS ' : 'FAIL ') + r + ' len=' + info.len + ' ls=' + info.ls + (navErr ? ' nav=' + navErr : '') + (errs.length ? ' errs=' + JSON.stringify(errs.slice(0, 2)) : '') + (info.head ? ' — ' + info.head : ''));
  }
  const bad = rows.filter(x => !x.ok);
  verdict((rows.length - bad.length) + '/' + rows.length + ' صفحة بترسم ' + (bad.length === 0 ? 'PASS' : 'FAIL ' + bad.map(x => x.route).join(',')));
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1500))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
