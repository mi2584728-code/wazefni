// تدقيق كل ملفات CSV اللي الموقع بيصدّرها: أعمدة عربية، مفيش قيم داخلية إنجليزية،
// مفيش تواريخ ISO، ومفيش عمود فاضي في كل الصفوف.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'https://wazefni.onrender.com';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TARGETS = [
  { role: 'seeker', url: '/api/me/saved-searches/export' },
  { role: 'seeker', url: '/api/me/applications/export' },
  { role: 'employer', url: '/api/employer/applicants/export' },
  { role: 'employer', url: '/api/employer/export/applicants' },
  { role: 'admin', url: '/api/admin/export/users' }
];
// أعمدة فلتر اختيارية: ممكن تبقى فاضية كلها لأن البحث المحفوظ مش مستخدم الفلتر ده
const OPTIONAL = {
  '/api/me/saved-searches/export': ['كلمة البحث', 'المدينة', 'النوع', 'طريقة العمل', 'القسم', 'المهارة']
};
const EN = /\b(seeker|employer|admin|active|blocked|deleted|applied|screening|shortlisted|interview|offer|hired|rejected|withdrawn|pending|open|closed|remote|onsite|hybrid|full-time|part-time)\b/i;
const ISO = /\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;

function parseCsv(t) {
  // بسيط كفاية لملفاتنا: كل حقل بين علامتي تنصيص
  return t.replace(/^\ufeff/, '').split('\n').filter(Boolean).map((line) => {
    const out = []; let cur = ''; let q = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (q) {
        if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
        else if (ch === '"') q = false;
        else cur += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { out.push(cur); cur = ''; }
      else cur += ch;
    }
    out.push(cur);
    return out;
  });
}

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const problems = [];
  // ملاحظة مهمة: كوكي الجلسة مشترك بين كل تابات نفس المتصفح،
  // فبنعمل دخول جديد قبل كل دور — وإلا بنقرا ملفات الدور الغلط ونطلع بنتيجة كاذبة.
  const p = await browser.newPage();
  let currentRole = '';
  async function loginAs(role) {
    if (currentRole === role) return true;
    await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 90000 });
    let csrf = '';
    for (let i = 0; i < 60; i++) { csrf = await p.evaluate(() => (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || ''); if (csrf) break; await sleep(500); }
    const st = await p.evaluate((c, r) => fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c }, body: JSON.stringify({ role: r }), credentials: 'same-origin' }).then((x) => x.status), csrf, role);
    if (st !== 200) { problems.push(role + ': الدخول فشل ' + st); return false; }
    currentRole = role;
    return true;
  }
  for (const t of TARGETS) {
    if (!(await loginAs(t.role))) { problems.push(t.role + ' ' + t.url + ': مفيش دخول'); continue; }
    const res = await p.evaluate(async (u) => {
      const r = await fetch(u, { credentials: 'same-origin' });
      return { status: r.status, body: await r.text() };
    }, t.url);
    if (res.status !== 200) { problems.push(t.role + ' ' + t.url + ': HTTP ' + res.status); continue; }
    const rows = parseCsv(res.body);
    const head = rows[0] || [];
    const data = rows.slice(1);
    const tag = t.role + ' ' + t.url.replace('/api', '');
    console.log('=== ' + tag + ' — ' + data.length + ' صف · ' + head.length + ' عمود: ' + head.join(' | '));
    if (data.length === 0) { problems.push(tag + ': الملف فاضي (مفيش صفوف)'); continue; }
    // عمود فاضي في كل الصفوف
    const optional = OPTIONAL[t.url] || [];
    head.forEach((h, i) => {
      const allEmpty = data.every((r) => !String(r[i] || '').trim());
      if (!allEmpty) return;
      if (optional.indexOf(h) !== -1) { console.log('  (عمود اختياري فاضي: ' + h + ')'); return; }
      problems.push(tag + ': عمود «' + h + '» فاضي في كل الصفوف');
    });
    // قيم إنجليزية داخلية / تواريخ ISO
    data.forEach((r, ri) => {
      r.forEach((c, ci) => {
        const v = String(c || '');
        if (EN.test(v)) problems.push(tag + ': قيمة إنجليزية داخلية «' + v + '» في عمود «' + head[ci] + '» صف ' + (ri + 1));
        if (ISO.test(v)) problems.push(tag + ': تاريخ ISO «' + v + '» في عمود «' + head[ci] + '»');
      });
    });
    console.log('  أول صف: ' + data[0].join(' | '));
  }
  await browser.close();
  if (problems.length) {
    console.log('\nمشاكل: ' + problems.length);
    problems.slice(0, 25).forEach((x) => console.log('  ✗ ' + x));
    process.exit(1);
  }
  console.log('\nكل ملفات التصدير نضيفة: أعمدة عربية، مفيش إنجليزي داخلي، مفيش ISO، مفيش عمود فاضي.');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
