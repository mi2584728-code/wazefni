// قياس تغطية الترجمة الإنجليزية: نسبة الحروف العربية المتبقية بعد التحويل
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function login(p, email, pass) {
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1200);
  await p.type('#email', email); await p.type('#password', pass || 'demo1234');
  await p.click('button[type=submit]'); await sleep(2600);
}
const AR = /[\u0600-\u06FF]/g;
function arRatio(text) {
  const clean = String(text || '').replace(/\s+/g, '');
  const ar = (clean.match(AR) || []).length;
  const latin = (clean.match(/[A-Za-z]/g) || []).length;
  const total = ar + latin;
  return total ? Math.round((ar / total) * 100) : 0;
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(1500);
  await p.evaluate(() => localStorage.setItem('wz_lang', 'en'));
  const ROUTES = [
    { role: null, url: '/' }, { role: null, url: '/jobs' }, { role: null, url: '/jobs/job-101' },
    { role: null, url: '/companies' }, { role: null, url: '/login' },
    { role: 'seeker', url: '/me/applications' }, { role: 'employer', url: '/employer' },
    { role: 'employer', url: '/employer/applicants' }
  ];
  const out = [];
  for (const r of ROUTES) {
    if (r.role === 'seeker') await login(p, 'sara@example.com');
    if (r.role === 'employer') await login(p, 'noura@madatech.example');
    await p.evaluate(() => localStorage.setItem('wz_lang', 'en'));
    await p.goto(BASE + r.url, { waitUntil: 'domcontentloaded', timeout: 60000 }); await sleep(2600);
    const data = await p.evaluate(() => {
      const main = document.getElementById('main');
      const header = document.querySelector('.topbar');
      const footer = document.querySelector('footer');
      const grab = el => el ? el.innerText : '';
      return { main: grab(main), header: grab(header), footer: grab(footer), lang: document.documentElement.lang, dir: document.documentElement.dir };
    });
    const total = arRatio(data.main + ' ' + data.header + ' ' + data.footer);
    const mainOnly = arRatio(data.main);
    out.push({ route: r.url, role: r.role || 'guest', arabicLeft: total, mainOnly, lang: data.lang, dir: data.dir, sample: (data.main.match(/[\u0600-\u06FF][\u0600-\u06FF\s]{6,40}/) || [''])[0].slice(0, 40) });
  }
  console.log(JSON.stringify(out, null, 1));
  const avg = Math.round(out.reduce((a, o) => a + o.arabicLeft, 0) / out.length);
  console.log('AVG ARABIC LEFT:', avg + '%');
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1500))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
