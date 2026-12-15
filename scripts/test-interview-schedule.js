// جدولة مقابلة من صفحة الطلب (صاحب العمل) على نسخة تجريبية: تتحفظ فعلًا، والباحث يشوفها، وبيوصله إشعار.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-interview-schedule';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function signIn(browser, role) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async r => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: r }) });
  }, role);
  return p;
}

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const emp = await signIn(b, 'employer');
  const seek = await signIn(b, 'seeker');

  const appId = await emp.evaluate(async () => {
    const d = await fetch('/api/employer/applicants').then(r => r.json());
    const a = (d.applicants || [])[0];
    return a ? { id: a.id, seeker: a.applicant && a.applicant.id } : null;
  });
  if (!appId) { console.log(JSON.stringify([{ step: 'need-application', ok: false, detail: 'none' }])); await b.close(); return; }

  await emp.goto(base + '/employer/applicants', { waitUntil: 'networkidle2' });
  await emp.waitForSelector('[data-open]', { visible: true, timeout: 10000 });
  await emp.evaluate(id => {
    const btn = [...document.querySelectorAll('[data-open]')].find(b => b.getAttribute('data-open') === id) || document.querySelector('[data-open]');
    btn.click();
  }, appId.id);
  await emp.waitForSelector('#intBtn', { visible: true, timeout: 10000 });
  const hasInt = await emp.evaluate(() => {
    const b2 = document.getElementById('intBtn');
    if (!b2) return false;
    b2.setAttribute('data-test-int', '1');
    return true;
  });
  out.push({ step: 'interview-button', ok: hasInt, detail: 'intBtn=' + hasInt });
  if (!hasInt) { console.log(JSON.stringify(out, null, 1)); await b.close(); return; }

  await emp.click('[data-test-int]');
  await emp.waitForSelector('#saveInt', { visible: true, timeout: 8000 });
  const when = await emp.evaluate(() => {
    const t = new Date(Date.now() + 24 * 3600 * 1000);
    const p2 = n => String(n).padStart(2, '0');
    const d = t.getFullYear() + '-' + p2(t.getMonth() + 1) + '-' + p2(t.getDate());
    const hh = p2(t.getHours()) + ':' + p2(t.getMinutes());
    const set = (sel, v) => { const el = document.querySelector(sel); if (el) { el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); } };
    set('#whenDate', d); set('#whenTime', hh);
    const link = document.querySelector('#link'); if (link) link.value = 'https://meet.example.com/x';
    return { d, hh };
  });
  await emp.click('#saveInt');
  await sleep(2000);
  await emp.screenshot({ path: path.join(shots, '1-scheduled.png') });

  const created = await emp.evaluate(async () => {
    const d = await fetch('/api/interviews').then(r => r.json());
    const list = d.interviews || [];
    const last = list[list.length - 1] || list[0];
    return last ? { id: last.id, when: last.when, status: last.status } : null;
  });
  out.push({ step: 'interview-created', ok: !!created, detail: JSON.stringify(created) });

  const seekerSees = await seek.evaluate(async () => {
    const d = await fetch('/api/interviews').then(r => r.json());
    const list = d.interviews || [];
    const n = await fetch('/api/notifications').then(r => r.json());
    const hit = (n.notifications || []).find(x => /مقابل/.test(x.text || ''));
    return { interviews: list.length, notif: hit ? hit.text : null };
  });
  out.push({ step: 'seeker-sees-interview', ok: seekerSees.interviews > 0, detail: JSON.stringify(seekerSees).slice(0, 140) });

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
