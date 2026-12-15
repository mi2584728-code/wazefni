// نشر وظيفة جديدة من الصفر على نسخة تجريبية: نملأ الفورم وننشر، ونتأكد إن الإعلان ظهر منشور فعلاً.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-new-job';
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
  const errors = [];
  p.on('pageerror', e => errors.push(e.message.slice(0, 120)));

  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'employer' }) });
  });
  const before = await p.evaluate(async () => (await fetch('/api/employer/jobs').then(r => r.json())).jobs.length);

  await p.goto(base + '/employer/jobs/new', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#jobForm', { visible: true, timeout: 10000 });
  const title = 'وظيفة تجريبية ' + Date.now().toString().slice(-4);
  const filled = await p.evaluate(t => {
    const set = (sel, val) => {
      const el = document.querySelector(sel);
      if (!el) return false;
      el.value = val;
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    };
    const form = document.getElementById('jobForm');
    const byName = n => form.querySelector('[name="' + n + '"]');
    const setN = (n, v) => { const el = byName(n); if (!el) return false; el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); return true; };
    const res = {
      title: setN('title', t),
      description: setN('description', 'وصف تجريبي للوظيفة: مطلوب مطور واجهات بخبرة سنتين على الأقل في React وJavaScript، العمل عن بعد بدوام كامل مع فريق صغير.'),
      city: setN('city', 'الإسكندرية'),
      salaryMin: setN('salaryMin', '12000'),
      salaryMax: setN('salaryMax', '18000'),
      deadline: setN('deadline', new Date(Date.now() + 20 * 86400000).toISOString().slice(0, 10))
    };
    const d = new Date(Date.now() + 20 * 86400000);
    const p2 = n => String(n).padStart(2, '0');
    const deadlineLocal = d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
    setN('deadline', deadlineLocal);
    return res;
  }, title);
  out.push({ step: 'form-filled', ok: filled.title && filled.description, detail: JSON.stringify(filled) });

  // مهارة واحدة على الأقل
  const skillAdded = await p.evaluate(() => {
    const inp = document.getElementById('skillInput');
    if (!inp) return false;
    inp.value = 'React';
    const btn = document.getElementById('addSkill');
    if (btn) { btn.click(); return true; }
    return false;
  });
  out.push({ step: 'skill-added', ok: skillAdded, detail: 'skill=' + skillAdded });

  const submit = await p.evaluate(() => {
    const btn = document.querySelector('#jobForm button[type=submit][data-mode="published"]');
    if (!btn) return null;
    btn.setAttribute('data-test-publish', '1');
    return btn.textContent.trim().slice(0, 20);
  });
  out.push({ step: 'publish-button', ok: !!submit, detail: String(submit) });
  if (submit) {
    await p.click('[data-test-publish]');
    await sleep(2500);
    await p.screenshot({ path: path.join(shots, '1-after-publish.png') });
    const after = await p.evaluate(async t => {
      const d = await fetch('/api/employer/jobs').then(r => r.json());
      const job = (d.jobs || []).find(j => j.title === t);
      return { total: (d.jobs || []).length, found: !!job, status: job ? job.status : null, id: job ? job.id : null };
    }, title);
    out.push({ step: 'job-published', ok: after.found && after.total === before + 1, detail: before + ' -> ' + after.total + ' status=' + after.status });

    // والإعلان لازم يظهر للزوار في /jobs
    if (after.id) {
      const visible = await p.evaluate(async id => {
        const list = await fetch('/api/jobs?limit=50').then(r => r.json());
        return (list.jobs || []).some(j => j.id === id);
      }, after.id);
      out.push({ step: 'job-visible-publicly', ok: visible, detail: 'in /api/jobs=' + visible });
    }
  }

  out.push({ step: 'no-page-errors', ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
