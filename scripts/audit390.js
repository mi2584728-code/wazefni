const puppeteer = require('puppeteer');
const { auditText } = require('./ar-plural.js');
const fs = require('fs');
// سطر النتيجة النهائي بيتكتب في ملف البوابة — الفحص بيلخّص نفسه، مش البوابة.
function verdict(line) {
  const run = process.env.RUN_ID ? process.env.RUN_ID + '|' : '';
  const out = run + (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}

const BASE = process.env.BASE || 'http://localhost:3111';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = {
  seeker: ['/','/jobs','/companies','/about','/terms','/privacy','/salaries','/me/profile','/me/cv','/me/applications','/me/saved','/me/activity','/messages','/me/settings','/me/interviews','/me/offers','/me/referrals'],
  employer: ['/employer','/employer/jobs','/employer/jobs/new','/employer/applicants','/employer/compare','/employer/company','/employer/interviews','/employer/offers','/employer/settings','/employer/analytics','/employer/report','/employer/team'],
  admin: ['/admin','/admin/users','/admin/jobs','/admin/audit','/admin/manage','/admin/analytics']
};
(async () => {
  const b = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox','--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 390, height: 844 });
  const rows = [];
  for (const role of Object.keys(ROUTES)) {
    await p.goto(BASE + '/login', { waitUntil: 'load' }); await sleep(900);
    try {
      await p.evaluate((r) => fetch('/api/auth/demo', { method:'POST', headers:{'Content-Type':'application/json','X-CSRF-Token':(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||''}, body: JSON.stringify({role:r}), credentials:'same-origin' }), role);
    } catch (e) {}
    await sleep(900);
    for (const path of ROUTES[role]) {
      const errs = [];
      const onErr = e => errs.push(String(e).slice(0, 60));
      p.on('pageerror', onErr);
      try { await p.goto(BASE + path, { waitUntil: 'load' }); } catch (e) { rows.push([role, path, 'nav-fail']); continue; }
      await sleep(1600);
      const r = await p.evaluate(() => {
        const vw = innerWidth;
        const els = Array.from(document.querySelectorAll('#main button, #main a.btn, #main .chip-click, #main input, #main select, #main textarea')).filter(x => x.getBoundingClientRect().width > 0);
        const outside = els.filter(x => { const r = x.getBoundingClientRect(); return r.left < -0.5 || r.right > vw + 0.5; });
        const body = document.querySelector('#main');
        const arabicIndic = /[\u0660-\u0669]/.test(body.innerText);
        const english = /(scheduled|confirmed|cancelled|declined|online|onsite|job-page|bulk|draft|published|closed|active|blocked|pending)\b/.test(body.innerText);
        return { n: els.length, outside: outside.length, sample: outside.slice(0,3).map(x => (x.innerText||x.tagName).trim().slice(0,14)), h: document.documentElement.scrollWidth > vw + 1, arabicIndic, english, len: body.innerText.length, text: document.body.innerText };
      });
      p.off('pageerror', onErr);
      const plural = [];
      String(r.text || '').split('\n').forEach(function (line) { auditText(line).forEach(function (v) { plural.push(v); }); });
      delete r.text;
      r.plural = plural.length;
      if (plural.length) r.pluralSample = plural.slice(0, 4);
      rows.push([role, path, r]);
    }
  }
  const bad = rows.filter(function (row) { return row[2] && typeof row[2] === 'object' && (row[2].outside || row[2].h || row[2].arabicIndic || row[2].english || row[2].plural); });
  console.log(JSON.stringify(rows));
  console.log('ISSUES=' + bad.length + '/' + rows.length);
  verdict('ISSUES=' + bad.length + '/' + rows.length + ' ' + (bad.length === 0 ? 'PASS' : 'FAIL'));
  bad.forEach(function (row) { console.log('BAD ' + row[0] + ' ' + row[1] + ' ' + JSON.stringify(row[2])); });
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1500))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
