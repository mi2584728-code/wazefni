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

  // ١) دخول الإدارة السريع مقفول
  const a = await jar();
  let r = await post('/auth/demo', { role: 'admin' }, a);
  ok(r.status === 403, 'دخول الإدارة السريع (demo admin) مرفوض', r.status);
  ok(!(r.data && r.data.user), 'مفيش أي بيانات مستخدم في رد demo admin');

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
  ok(!withPhone || /\*\*\*\*/.test(withPhone.phone), 'التليفون مقنّع في قائمة المستخدمين', withPhone && withPhone.phone);
  const csvRes = await get('/admin/export/users', e);
  const csv = await csvRes.text();
  ok(csvRes.status === 200 && csv.indexOf('***') !== -1, 'ملف التصدير بيطلع بالبيانات المقنّعة');

  // ٧) مفتاح التشفير مش منشور في الريبو
  const gh = await fetch('https://api.github.com/repos/mi2584728-code/wazefni/contents/data');
  ok(gh.status === 404, 'مجلد data (ومفتاح التشفير) مش موجود في الريبو', gh.status);

  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
}

main().catch(function (err) { console.error('فشل الفحص:', err); process.exitCode = 1; });
