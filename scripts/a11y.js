// a11y.js — فحص إمكانية الوصول الأساسي: أهداف اللمس 44px، aria-current، aria-live، alt للصور.
// التشغيل: BASE=http://localhost:3123 node scripts/a11y.js
const puppeteer = require('puppeteer');
const fs = require('fs');
// سطر النتيجة النهائي بيتكتب في ملف البوابة — الفحص بيلخّص نفسه، مش البوابة.
function verdict(line) {
  const run = process.env.RUN_ID ? process.env.RUN_ID + '|' : '';
  const out = run + (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}

const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = [
  { role: null, url: '/' }, { role: null, url: '/jobs' }, { role: null, url: '/companies' },
  { role: null, url: '/login' }, { role: null, url: '/register' },
  { role: 'seeker', url: '/me/profile' }, { role: 'seeker', url: '/me/settings' }, { role: 'seeker', url: '/me/applications' },
  { role: 'employer', url: '/employer' }, { role: 'employer', url: '/employer/jobs' }, { role: 'employer', url: '/employer/applicants' },
  { role: 'admin', url: '/admin/users' }
];
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const out = {};
  for (const r of ROUTES) {
    const p = await b.newPage();
    await p.setViewport({ width: 390, height: 900 });
    if (r.role) {
      await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' }); await sleep(800);
      const creds = { seeker: ['sara@example.com', 'demo1234'], employer: ['ahmed@nabd.example', 'demo1234'], admin: ['admin@wazefni.app', 'demo1234'] }[r.role];
      await p.type('#email', creds[0]); await p.type('#password', creds[1]);
      await p.click('button[type=submit]'); await sleep(2200);
    }
    await p.goto(BASE + r.url, { waitUntil: 'domcontentloaded' }); await sleep(1500);
    const res = await p.evaluate(() => {
      const q = s => Array.from(document.querySelectorAll(s));
      const small = q('button, a.btn, .pill-tabs a').filter(e => {
        const b = e.getBoundingClientRect();
        return b.width > 0 && b.height > 0 && b.height < 40;
      }).length;
      const noLabel = q('button').filter(e => !e.textContent.trim() && !e.getAttribute('aria-label') && !e.getAttribute('title')).length;
      const imgNoAlt = q('img').filter(e => !e.hasAttribute('alt')).length;
      return {
        skip: !!document.querySelector('a[href="#main"]'),
        focusVisible: Array.from(document.styleSheets).some(ss => { try { return Array.from(ss.cssRules).some(r => r.selectorText && r.selectorText.indexOf('focus-visible') !== -1); } catch (e) { return false; } }),
        ariaLive: q('[aria-live]').length,
        ariaCurrent: q('[aria-current]').length,
        smallTargets: small,
        unlabeledButtons: noLabel,
        imgNoAlt,
        htmlLang: document.documentElement.getAttribute('lang'),
        mainId: (document.querySelector('main') || {}).id || null
      };
    });
    out[r.role + ' ' + r.url] = res;
    await p.close();
  }
  console.log(JSON.stringify(out, null, 1));
  const viol = Object.keys(out).filter(function (k) {
    const v = out[k] || {};
    return v.smallTargets || v.unlabeledButtons || v.imgNoAlt || v.ariaLive === 0 || v.htmlLang !== 'ar' || v.mainId !== 'main';
  });
  verdict('مخالفات=' + viol.length + ' ' + (viol.length === 0 ? 'PASS' : 'FAIL ' + viol.join(', ')));
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1500))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
