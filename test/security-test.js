// ============================================================
// security-test.js — فحص الإغلاقات الأمنية على النسخة المنشورة
// التشغيل: BASE=https://... node test/security-test.js
// ============================================================

const BASE = process.env.BASE || 'http://localhost:3000';
let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}

function newJar() {
  const jar = { cookies: {}, token: '' };
  jar.absorb = function (res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    raw.forEach(function (c) {
      const pair = String(c).split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) jar.cookies[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    });
    if (jar.cookies.wz_csrf) jar.token = jar.cookies.wz_csrf;
  };
  jar.header = function () {
    return Object.keys(jar.cookies).map(function (k) { return k + '=' + jar.cookies[k]; }).join('; ');
  };
  return jar;
}

async function post(path, body, jar) {
  const headers = { 'Content-Type': 'application/json' };
  if (jar && jar.header()) headers.Cookie = jar.header();
  if (jar && jar.token) headers['X-CSRF-Token'] = jar.token;
  const res = await fetch(BASE + '/api' + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) });
  if (jar) jar.absorb(res);
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  return { status: res.status, data: data, res: res };
}

async function jar() {
  const j = newJar();
  j.absorb(await fetch(BASE + '/api/health'));
  return j;
}

async function get(path, j) {
  const res = await fetch(BASE + '/api' + path, { headers: j ? { Cookie: j.header() } : {} });
  if (j) j.absorb(res);
  return res;
}

async function main() {
  console.log('فحص الأمان على ' + BASE);

  // ١) دخول الإدارة السريع شغال (زرار الدور في صفحة الدخول) — بس البيانات مقنّعة
  const a = await jar();
  let r = await post('/auth/demo', { role: 'admin' }, a);
  ok(r.status === 200 && r.data.user && r.data.user.role === 'admin', 'دخول الإدارة السريع شغال لدور العرض', r.status);
  const demoAdminUsers = await get('/admin/users', a);
  const demoAdminBody = await demoAdminUsers.json();
  const demoAdminFirst = (demoAdminBody.users || [])[0] || {};
  ok(demoAdminUsers.status === 200 && /\*{3}/.test(demoAdminFirst.email || ''), 'دخول الإدارة السريع بيرجّع بيانات مقنّعة', demoAdminFirst.email);

  // ٢) التسجيل العام مقفول
  if (process.env.EXPECT_REGISTER_OPEN === '1') {
    console.log('  (التسجيل مفتوح محليًا — الاختبارين دول بيتشغّلوا على النسخة المنشورة بس)');
  } else {
    const b = await jar();
    r = await post('/auth/register', { role: 'seeker', name: 'زائر', email: 'x' + Date.now() + '@e.com', password: 'secret123', acceptTerms: true }, b);
    ok(r.status === 403, 'التسجيل العام مقفول (403)', r.status);
    ok(!!(r.data && r.data.message && r.data.message.length > 10), 'رسالة واضحة إن التسجيل مقفول في النسخة التجريبية');
  }

  // ٣) الدخول العادي شغال للباحث وصاحب العمل
  const c = await jar();
  r = await post('/auth/demo', { role: 'seeker' }, c);
  ok(r.status === 200 && r.data.user && r.data.user.role === 'seeker', 'دخول الباحث التجريبي شغال', r.status);
  const d = await jar();
  r = await post('/auth/demo', { role: 'employer' }, d);
  ok(r.status === 200 && r.data.user && r.data.user.role === 'employer', 'دخول صاحب العمل التجريبي شغال', r.status);

  // ٤) بيانات الإدارة محمية: الباحث مش قادر يقرأ قائمة المستخدمين
  const seekerCall = await get('/admin/users', c);
  ok(seekerCall.status === 403 || seekerCall.status === 401, 'الباحث مش قادر يفتح /admin/users', seekerCall.status);
  const seekerExport = await get('/admin/export/users', c);
  ok(seekerExport.status === 403 || seekerExport.status === 401, 'الباحث مش قادر يصدّر كل المستخدمين', seekerExport.status);

  // ٥) الإدارة بتدخل ببريدها وكلمة مرورها
  const e = await jar();
  const adminPw = process.env.ADMIN_PW || 'demo1234';
  r = await post('/auth/login', { email: process.env.ADMIN_EMAIL || 'admin@wazefni.app', password: adminPw }, e);
  ok(r.status === 200 && r.data.user && r.data.user.role === 'admin', 'دخول الإدارة بالبريد وكلمة المرور', r.status);
  const adminUsers = await get('/admin/users', e);
  ok(adminUsers.status === 200, 'الإدارة بتقرأ قائمة المستخدمين بعد الدخول', adminUsers.status);

  // ٦) تقنيع بيانات المستخدمين في لوحة الإدارة
  const usersRes = await get('/admin/users', e);
  const usersBody = await usersRes.json();
  const first = (usersBody.users || [])[0] || {};
  ok(usersRes.status === 200 && !!first.name, 'قائمة المستخدمين شغالة للإدارة', usersRes.status);
  ok(/\*\*\*/.test(first.email || ''), 'الإيميل مقنّع في قائمة المستخدمين', first.email);
  const withPhone = (usersBody.users || []).filter(function (u) { return u.phone; })[0];
  ok(!withPhone || /\*/.test(withPhone.phone), 'التليفون مقنّع في قائمة المستخدمين', withPhone && withPhone.phone);
  const csvRes = await get('/admin/export/users', e);
  const csv = await csvRes.text();
  ok(csvRes.status === 200 && csv.indexOf('***') !== -1, 'ملف التصدير بيطلع بالبيانات المقنّعة');

  // ---------- الضمانات الأربعة لزرار «إدارة» في صفحة الدخول ----------
  const EMAIL_LIKE = /[a-z0-9._%+*-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
  function emailsMasked(text) {
    const found = String(text).match(EMAIL_LIKE) || [];
    return found.every(function (x) { return x.indexOf('***') !== -1; });
  }

  // ضمان ١: التسجيل العام ٤٠٣ دايمًا
  const reg = await jar();
  const regRes = await post('/auth/register', { role: 'employer', name: 'زائر', email: 'z' + Date.now() + '@e.com', password: 'secret123', acceptTerms: true }, reg);
  ok(regRes.status === 403, 'ضمان ١: التسجيل العام ٤٠٣', regRes.status);

  // ضمان ٢: كل مسار إداري بيرجّع بيانات مقنّعة (مفيش إيميل خام في أي رد)
  const adminRoutes = ['/admin/users', '/admin/roles', '/admin/tickets', '/admin/companies', '/admin/audit', '/admin/stats', '/admin/reports'];
  for (const path of adminRoutes) {
    const res = await get(path, e);
    const body = await res.text();
    ok(res.status === 200, 'ضمان ٢: ' + path + ' بيرد 200', res.status);
    ok(emailsMasked(body), 'ضمان ٢: ' + path + ' مفيهوش إيميل خام', (body.match(EMAIL_LIKE) || []).slice(0, 2).join(' '));
    ok(!/\d{11,}/.test(body), 'ضمان ٢: ' + path + ' مفيهوش رقم تليفون كامل');
    ok(body.indexOf('scrypt') === -1, 'ضمان ٢: ' + path + ' مش بيسرّب هاش كلمة المرور');
  }
  const exp = await get('/admin/export/users', e);
  const expCsv = await exp.text();
  ok(emailsMasked(expCsv), 'ضمان ٢: تصدير المستخدمين مفيهوش إيميل خام', (expCsv.match(EMAIL_LIKE) || []).slice(0, 2).join(' '));
  ok(!/\d{11,}/.test(expCsv), 'ضمان ٢: تصدير المستخدمين مفيهوش رقم كامل');

  // ضمان ٢ (تكملة): النسخة الاحتياطية الكاملة ممنوعة في وضع الديمو
  const backupList = await get('/admin/backups', e);
  const backupBody = await backupList.json().catch(function () { return {}; });
  const firstBackup = (backupBody.backups || [])[0];
  if (firstBackup) {
    const dl = await get('/admin/backups/' + firstBackup.name, e);
    ok(dl.status === 403, 'ضمان ٢: تنزيل النسخة الاحتياطية ممنوع في الديمو', dl.status);
  } else {
    ok(true, 'ضمان ٢: مفيش نسخ احتياطية للتنزيل');
  }

  // ضمان ٣: جلسة الديمو مش قادرة تغيّر باسورد الإدارة ولا تكشفه
  const demoAdmin = await jar();
  await post('/auth/demo', { role: 'admin' }, demoAdmin);
  const wrongCurrent = await post('/auth/password', { current: 'not-the-password', next: 'Hacked123456' }, demoAdmin);
  ok(wrongCurrent.status === 400 || wrongCurrent.status === 403, 'ضمان ٣: تغيير باسورد الإدارة مرفوض من جلسة الديمو', wrongCurrent.status);
  const stillWorks = await jar();
  const stillRes = await post('/auth/login', { email: process.env.ADMIN_EMAIL || 'admin@wazefni.app', password: adminPw }, stillWorks);
  ok(stillRes.status === 200, 'ضمان ٣: باسورد الإدارة الحقيقي لسه شغال بعد المحاولة', stillRes.status);
  const meRes = await get('/auth/me', demoAdmin);
  const meBody = await meRes.json();
  ok(JSON.stringify(meBody).indexOf('scrypt') === -1 && JSON.stringify(meBody).indexOf('passwordHash') === -1, 'ضمان ٣: مفيش هاش في بيانات الحساب');
  const patchRes = await fetch(BASE + '/api/me/profile', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': demoAdmin.token, Cookie: demoAdmin.header() },
    body: JSON.stringify({ email: 'attacker@evil.example', name: 'محاولة' })
  });
  ok(patchRes.status === 200 || patchRes.status === 400, 'ضمان ٣: محاولة تغيير بريد الإدارة بتترفض أو بتتجاهل', patchRes.status);
  const loginAfter = await jar();
  const afterRes = await post('/auth/login', { email: 'attacker@evil.example', password: adminPw }, loginAfter);
  ok(afterRes.status === 401, 'ضمان ٣: بريد الإدارة ما اتغيّرش', afterRes.status);

  // ٧) مفيش ملفات داخلية متاحة على الموقع
  const internal = ['/IDEAS.md', '/README.md', '/docs', '/docs/', '/scripts/click-audit.js', '/package.json',
    '/server.js', '/lib/api.js', '/test/api-test.js', '/.git/HEAD', '/data/db.json', '/nonsense-xyz'];
  for (const p of internal) {
    const res = await fetch(BASE + p, { redirect: 'manual' });
    const body = await res.text();
    const leaksFile = /^# |\bconst |\brequire\(|root:|ref: refs\//.test(body.slice(0, 200));
    ok(res.status === 404 && !leaksFile, 'ملف داخلي مش متاح: ' + p, res.status);
  }
  const jobsPage = await fetch(BASE + '/jobs');
  ok(jobsPage.status === 200, 'صفحة عامة حقيقية لسه 200', jobsPage.status);

  // ٨) مفتاح التشفير مش منشور في الريبو
  const gh = await fetch('https://api.github.com/repos/mi2584728-code/wazefni/contents/data');
  ok(gh.status === 404, 'مجلد data (ومفتاح التشفير) مش موجود في الريبو', gh.status);

  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
}

main().catch(function (err) { console.error('فشل الفحص:', err); process.exitCode = 1; });
