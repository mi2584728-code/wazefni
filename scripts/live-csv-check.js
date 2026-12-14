const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const JOBS = [
  { role: 'seeker', url: '/api/me/saved-searches/export', name: 'saved-searches.csv' },
  { role: 'seeker', url: '/api/me/applications/export', name: 'applications.csv' },
  { role: 'employer', url: '/api/employer/applicants/export', name: 'applicants.csv' }
];
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  for (const role of ['seeker', 'employer']) {
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 1000 });
    await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
    let csrf = '';
    for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
    const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
    if (st !== 200) { console.log(role + ': الدخول فشل ' + st); await p.close(); continue; }
    for (const j of JOBS.filter((x) => x.role === role)) {
      const out = await p.evaluate(async (u) => {
        const r = await fetch(u, { credentials: 'same-origin' });
        const t = await r.text();
        return { status: r.status, ct: r.headers.get('content-type'), body: t };
      }, j.url);
      console.log('=== ' + j.name + ' status=' + out.status + ' ct=' + out.ct);
      console.log(out.body.split('\n').slice(0, 8).join('\n'));
      // أي قيم إنجليزية داخلية أو تواريخ ISO
      const lines = out.body.split('\n');
      const iso = out.body.match(/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/g);
      console.log('ISO:' + (iso ? iso.slice(0, 3).join(',') : 'none') + ' lines=' + lines.length);
    }
    await p.close();
  }
  await b.close();
})();
