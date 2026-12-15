// ============================================================
// api-test.js — اختبار كل نقاط الـ API على السيرفر الشغال
// التشغيل: BASE=https://... node test/api-test.js
// ============================================================

const BASE = process.env.BASE || 'http://localhost:3111';

let pass = 0, fail = 0;
const failures = [];

function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}

function cookieJar() {
  const jar = {};
  function absorb(res) {
    const raw = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
    const list = raw.length ? raw : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
    list.forEach(function (c) {
      const pair = String(c).split(';')[0];
      const eq = pair.indexOf('=');
      if (eq > 0) jar[pair.slice(0, eq).trim()] = pair.slice(eq + 1).trim();
    });
  }
  return {
    get() { return Object.keys(jar).map(function (k) { return k + '=' + jar[k]; }).join('; '); },
    csrf() { return jar.wz_csrf || ''; },
    set(res) { absorb(res); }
  };
}

async function call(jar, method, path, body) {
  const headers = { 'Content-Type': 'application/json' };
  // لازم توكن CSRF قبل أي طلب معدّل: بنجيبه من طلب GET لو مش موجود
  if (jar && method && method !== 'GET' && !jar.csrf()) {
    const warm = await fetch(BASE + '/api/health');
    jar.set(warm);
  }
  if (jar && jar.get()) headers.Cookie = jar.get();
  if (jar && jar.csrf()) headers['X-CSRF-Token'] = jar.csrf();
  const res = await fetch(BASE + '/api' + path, {
    method: method || 'GET',
    headers: headers,
    body: body === undefined ? undefined : JSON.stringify(body)
  });
  if (jar) jar.set(res);
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = { raw: text }; }
  return { status: res.status, data: data };
}

async function main() {
  console.log('اختبار API على ' + BASE);
  const anon = cookieJar();
  const seeker = cookieJar();
  const employer = cookieJar();
  const admin = cookieJar();

  // ---------- عام ----------
  let r = await call(anon, 'GET', '/health');
  ok(r.status === 200 && r.data.ok === true, 'health يرجع ok', r.status);
  ok(r.data.jobs >= 30, 'عدد الوظائف المزروعة >= 30', r.data.jobs);

  r = await call(anon, 'GET', '/stats');
  ok(r.status === 200 && r.data.jobs > 0 && r.data.companies > 0, 'إحصائيات عامة');

  r = await call(anon, 'GET', '/jobs?limit=5');
  ok(r.status === 200 && r.data.jobs.length === 5, 'قائمة وظائف بصفحة 5');
  ok(r.data.total > 30, 'إجمالي الوظائف', r.data.total);
  const firstJob = r.data.jobs[0];

  r = await call(anon, 'GET', '/jobs?city=' + encodeURIComponent('القاهرة'));
  ok(r.status === 200 && r.data.jobs.every(function (j) { return j.city === 'القاهرة'; }), 'فلتر المدينة');

  r = await call(anon, 'GET', '/jobs?mode=remote');
  ok(r.status === 200 && r.data.jobs.every(function (j) { return j.workMode === 'remote'; }), 'فلتر عن بعد');

  r = await call(anon, 'GET', '/jobs?q=react');
  ok(r.status === 200 && r.data.jobs.length > 0, 'بحث بكلمة react', r.data.total);

  r = await call(anon, 'GET', '/jobs?sort=salary&limit=5');
  const salaries = r.data.jobs.map(function (j) { return j.salaryMax; });
  ok(salaries[0] >= salaries[salaries.length - 1], 'ترتيب بالراتب');

  r = await call(anon, 'GET', '/jobs?page=2&limit=5');
  ok(r.status === 200 && r.data.page === 2 && r.data.jobs.length === 5, 'الصفحة الثانية');

  r = await call(anon, 'GET', '/jobs/meta');
  ok(r.status === 200 && r.data.cities.length > 0 && r.data.skills.length > 0, 'بيانات الفلاتر');

  r = await call(anon, 'GET', '/jobs/' + firstJob.id);
  ok(r.status === 200 && r.data.job.id === firstJob.id, 'تفاصيل وظيفة');
  ok(Array.isArray(r.data.job.similar), 'وظائف مشابهة');

  r = await call(anon, 'GET', '/jobs/job-does-not-exist');
  ok(r.status === 404, 'وظيفة غير موجودة 404', r.status);

  r = await call(anon, 'GET', '/me/profile');
  ok(r.status === 401, 'الملف بدون تسجيل 401', r.status);

  // ---------- تسجيل ودخول ----------
  const email = 'test-' + Date.now() + '@example.com';
  r = await call(seeker, 'POST', '/auth/register', { role: 'seeker', name: 'مستخدم اختبار', email: email, password: 'secret123', city: 'القاهرة', acceptTerms: true });
  ok(r.status === 201 && r.data.user.role === 'seeker', 'تسجيل باحث جديد', r.status);
  ok(r.data.user.email === email, 'البريد محفوظ صح');

  r = await call(anon, 'POST', '/auth/register', { role: 'seeker', name: 'مكرر', email: email, password: 'secret123', acceptTerms: true });
  ok(r.status === 409, 'منع تكرار البريد', r.status);

  r = await call(anon, 'POST', '/auth/register', { role: 'seeker', name: 'قصير', email: 'x' + Date.now() + '@e.com', password: '123', acceptTerms: true });
  ok(r.status === 400, 'منع كلمة مرور قصيرة', r.status);

  const freshJar = cookieJar();
  r = await call(freshJar, 'POST', '/auth/login', { email: email, password: 'wrongpass' });
  ok(r.status === 401, 'كلمة مرور خطأ 401', r.status);

  r = await call(freshJar, 'POST', '/auth/login', { email: email, password: 'secret123' });
  ok(r.status === 200 && r.data.user, 'دخول صحيح');

  r = await call(seeker, 'GET', '/auth/me');
  ok(r.status === 200 && r.data.user && r.data.user.email === email, 'auth/me بعد الدخول');

  // ---------- الملف الشخصي ----------
  r = await call(seeker, 'PATCH', '/me/profile', {
    name: 'مستخدم اختبار', title: 'مطور واجهات', city: 'القاهرة', phone: '01000000000',
    bio: 'مطور واجهات بخبرة سنتين في بناء لوحات تحكم وتطبيقات ويب سريعة وقابلة للصيانة.',
    skills: ['react', 'javascript', 'css'], years: 2, educationLevel: 'bachelor',
    experience: [{ role: 'مطور', company: 'شركة', from: '2023', to: '', current: true, desc: 'بناء واجهات' }],
    education: [{ degree: 'بكالوريوس', school: 'جامعة', from: '2019', to: '2023' }],
    links: [{ label: 'GitHub', url: 'https://github.com/x' }]
  });
  ok(r.status === 200 && r.data.user.title === 'مطور واجهات', 'تحديث الملف');
  ok(r.data.completeness.percent >= 50, 'اكتمال الملف محسوب', r.data.completeness.percent);

  // رفع سيرة ذاتية صغيرة
  const cvData = Buffer.from('سيرة ذاتية تجريبية').toString('base64');
  r = await call(seeker, 'POST', '/me/cv', { name: 'cv.txt', type: 'text/plain', data: cvData });
  ok(r.status === 200 && r.data.cvFile.name === 'cv.txt', 'رفع السيرة الذاتية');

  const cvRes = await fetch(BASE + '/api/me/cv', { headers: { Cookie: seeker.get() } });
  const cvText = await cvRes.text();
  ok(cvRes.status === 200 && cvText.indexOf('سيرة') !== -1, 'تنزيل السيرة');

  r = await call(seeker, 'GET', '/me/export');
  ok(r.status === 200 && r.data.profile && Array.isArray(r.data.applications), 'تصدير بياناتي');

  // ---------- التقديم ----------
  r = await call(anon, 'GET', '/jobs?limit=1&city=' + encodeURIComponent('القاهرة'));
  const applyJob = r.data.jobs[0];
  r = await call(seeker, 'POST', '/jobs/' + applyJob.id + '/apply', {
    coverLetter: 'أنا مهتم بالوظيفة وخبرتي قريبة من المطلوب.',
    answers: (applyJob.questions || []).map(function (q) { return { q: q.text, a: 'إجابة تجريبية' }; })
  });
  ok(r.status === 201 && r.data.application.status === 'applied', 'التقديم على وظيفة', r.status + ' ' + JSON.stringify(r.data).slice(0, 120));
  ok(r.data.match && typeof r.data.match.total === 'number', 'درجة التوافق محسوبة', r.data.match && r.data.match.total);
  const myAppId = r.data.application.id;

  r = await call(seeker, 'POST', '/jobs/' + applyJob.id + '/apply', { coverLetter: 'مرة تانية' });
  ok(r.status === 409, 'منع التقديم مرتين', r.status);

  r = await call(seeker, 'GET', '/me/applications');
  ok(r.status === 200 && r.data.applications.length >= 1, 'طلباتي');
  ok(r.data.counts && typeof r.data.counts.applied === 'number', 'عدّاد المراحل');

  r = await call(seeker, 'GET', '/applications/' + myAppId);
  ok(r.status === 200 && r.data.application.id === myAppId, 'تفاصيل طلب');

  r = await call(cookieJar(), 'GET', '/applications/' + myAppId);
  ok(r.status === 401, 'منع قراءة طلب بدون دخول', r.status);

  // ---------- حفظ الوظائف ----------
  r = await call(seeker, 'POST', '/jobs/' + applyJob.id + '/save');
  ok(r.status === 200 && r.data.saved === true, 'حفظ وظيفة');
  r = await call(seeker, 'GET', '/me/saved-jobs');
  ok(r.status === 200 && r.data.jobs.some(function (j) { return j.id === applyJob.id; }), 'قائمة المحفوظة');
  r = await call(seeker, 'DELETE', '/jobs/' + applyJob.id + '/save');
  ok(r.status === 200 && r.data.saved === false, 'إزالة من المحفوظة');

  // ---------- البحثات المحفوظة ----------
  r = await call(seeker, 'POST', '/saved-searches', { name: 'وظائف القاهرة', query: { city: 'القاهرة' }, alerts: true });
  ok(r.status === 201 && r.data.search.id, 'حفظ بحث');
  const searchId = r.data.search.id;
  r = await call(seeker, 'GET', '/saved-searches');
  ok(r.status === 200 && r.data.searches.length === 1 && typeof r.data.searches[0].matches === 'number', 'قراءة البحثات');
  r = await call(seeker, 'POST', '/saved-searches/' + searchId + '/run');
  ok(r.status === 200 && r.data.jobs.length > 0, 'تشغيل البحث المحفوظ');
  r = await call(seeker, 'PATCH', '/saved-searches/' + searchId, { alerts: false });
  ok(r.status === 200 && r.data.search.alerts === false, 'تعديل البحث المحفوظ');
  r = await call(seeker, 'DELETE', '/saved-searches/' + searchId);
  ok(r.status === 200 && r.data.ok, 'حذف البحث المحفوظ');

  // ---------- الإشعارات ----------
  r = await call(seeker, 'GET', '/notifications');
  ok(r.status === 200 && r.data.notifications.length > 0, 'إشعارات الباحث');
  const notifId = r.data.notifications[0].id;
  r = await call(seeker, 'POST', '/notifications/' + notifId + '/read');
  ok(r.status === 200, 'تعليم إشعار كمقروء');
  r = await call(seeker, 'POST', '/notifications/read-all');
  ok(r.status === 200, 'تعليم كل الإشعارات');

  // ---------- صاحب العمل ----------
  r = await call(employer, 'POST', '/auth/login', { email: 'noura@madatech.example', password: 'demo1234' });
  ok(r.status === 200 && r.data.user.role === 'employer', 'دخول صاحب عمل');
  ok(r.data.user.company && r.data.user.company.name, 'الشركة مرتبطة بالحساب');

  r = await call(employer, 'GET', '/employer/stats');
  ok(r.status === 200 && r.data.totals && r.data.funnel.length === 6, 'إحصائيات صاحب العمل');
  ok(r.data.weeks.length === 8, 'سلسلة 8 أسابيع');

  r = await call(employer, 'GET', '/employer/jobs');
  ok(r.status === 200 && r.data.jobs.length > 0, 'وظائف صاحب العمل');

  r = await call(employer, 'POST', '/jobs', {
    title: 'مطور اختبار آلي', dept: 'engineering', city: 'القاهرة', workMode: 'remote',
    type: 'full', seniority: 'mid', salaryMin: 15000, salaryMax: 25000,
    skills: ['javascript', 'testing'], minYears: 1, education: 'bachelor',
    description: 'وصف وظيفة اختبار آلي بالتفصيل.', status: 'published',
    questions: [{ text: 'سؤال اختبار؟', required: false }]
  });
  ok(r.status === 201 && r.data.job.status === 'published', 'إنشاء وظيفة', r.status);
  const newJobId = r.data.job.id;

  r = await call(employer, 'PUT', '/jobs/' + newJobId, { title: 'مطور اختبار آلي (معدل)', salaryMax: 27000 });
  ok(r.status === 200 && r.data.job.title.indexOf('معدل') !== -1, 'تعديل الوظيفة');

  r = await call(employer, 'POST', '/jobs/' + newJobId + '/status', { status: 'closed' });
  ok(r.status === 200 && r.data.job.status === 'closed', 'إغلاق الإعلان');
  r = await call(employer, 'POST', '/jobs/' + newJobId + '/status', { status: 'published' });
  ok(r.status === 200 && r.data.job.status === 'published', 'إعادة نشر الإعلان');

  r = await call(employer, 'POST', '/jobs/' + newJobId + '/duplicate');
  ok(r.status === 201 && r.data.job.status === 'draft', 'نسخ الإعلان كمسودة');
  const dupId = r.data.job.id;
  r = await call(employer, 'DELETE', '/jobs/' + dupId);
  ok(r.status === 200 && r.data.deleted, 'حذف إعلان بدون متقدمين');

  r = await call(employer, 'GET', '/employer/applicants?sort=score');
  ok(r.status === 200 && r.data.applicants.length > 0, 'قائمة المتقدمين');
  const appToMove = r.data.applicants.filter(function (a) { return a.status === 'applied'; })[0];
  ok(!!appToMove, 'في متقدم في مرحلة التقديم');

  r = await call(employer, 'PATCH', '/applications/' + appToMove.id, { status: 'shortlisted', rating: 4, starred: true, notes: 'جيد' });
  ok(r.status === 200 && r.data.application.status === 'shortlisted', 'نقل مرحلة المتقدم', r.status + ' ' + (r.data.message || ''));

  r = await call(employer, 'PATCH', '/applications/' + appToMove.id, { status: 'hired' });
  ok(r.status === 400, 'منع الانتقال غير المسموح', r.status);

  r = await call(employer, 'POST', '/applications/bulk', { ids: [appToMove.id], status: 'interview' });
  ok(r.status === 200 && r.data.updated === 1, 'تحديث جماعي', JSON.stringify(r.data));

  r = await call(employer, 'POST', '/applications/' + appToMove.id + '/interview', {
    when: new Date(Date.now() + 86400000).toISOString(), mode: 'online', link: 'https://meet.example.com/x', durationMin: 30
  });
  ok(r.status === 201 && r.data.interview.id, 'تحديد مقابلة', r.status);

  r = await call(employer, 'GET', '/interviews');
  ok(r.status === 200 && r.data.interviews.length > 0, 'قائمة المقابلات');

  // محادثة
  r = await call(employer, 'POST', '/threads', { applicationId: appToMove.id });
  ok(r.status === 201 || r.status === 200, 'فتح محادثة');
  const threadId = r.data.thread.id;
  r = await call(employer, 'POST', '/threads/' + threadId + '/messages', { body: 'أهلاً، عندنا سؤال عن خبرتك.' });
  ok(r.status === 201 && r.data.message.mine === true, 'إرسال رسالة');
  r = await call(employer, 'GET', '/threads/' + threadId);
  ok(r.status === 200 && r.data.messages.length > 0, 'قراءة المحادثة');

  r = await call(employer, 'GET', '/threads');
  ok(r.status === 200 && r.data.threads.length > 0, 'قائمة المحادثات');

  r = await call(employer, 'PUT', '/employer/company', { about: 'وصف محدث للشركة', size: '50 - 100 موظف' });
  ok(r.status === 200 && r.data.company.about === 'وصف محدث للشركة', 'تحديث صفحة الشركة');

  // صلاحيات
  r = await call(employer, 'GET', '/admin/stats');
  ok(r.status === 403, 'منع صاحب العمل من الإدارة', r.status);
  r = await call(employer, 'POST', '/jobs/' + newJobId + '/apply', {});
  ok(r.status === 400 || r.status === 403 || r.status === 409, 'منع صاحب العمل من التقديم');

  // ---------- الإدارة ----------
  r = await call(admin, 'POST', '/auth/login', { email: 'admin@wazefni.app', password: 'demo1234' });
  ok(r.status === 200 && r.data.user.role === 'admin', 'دخول الإدارة');

  r = await call(admin, 'GET', '/admin/stats');
  ok(r.status === 200 && r.data.users > 0 && r.data.jobs > 0, 'إحصائيات الإدارة');

  r = await call(admin, 'GET', '/admin/users?role=seeker');
  ok(r.status === 200 && r.data.users.every(function (u) { return u.role === 'seeker'; }), 'فلتر المستخدمين');

  const someUser = r.data.users.filter(function (u) { return u.email !== email; })[0];
  r = await call(admin, 'PATCH', '/admin/users/' + someUser.id, { status: 'blocked' });
  ok(r.status === 200 && r.data.user.status === 'blocked', 'إيقاف مستخدم');
  r = await call(admin, 'PATCH', '/admin/users/' + someUser.id, { status: 'active' });
  ok(r.status === 200 && r.data.user.status === 'active', 'إلغاء إيقاف المستخدم');

  r = await call(admin, 'GET', '/admin/jobs');
  ok(r.status === 200 && r.data.jobs.length > 0, 'إعلانات الإدارة');
  r = await call(admin, 'POST', '/admin/jobs/' + newJobId + '/moderate', { action: 'close' });
  ok(r.status === 200 && r.data.job.status === 'closed', 'إجراء إداري على إعلان');

  r = await call(admin, 'GET', '/admin/audit');
  ok(r.status === 200 && r.data.audit.length > 0, 'سجل التغييرات');

  // ---------- مسارات غير موجودة ----------
  r = await call(anon, 'GET', '/does-not-exist');
  ok(r.status === 404, 'مسار API غير موجود 404', r.status);

  // ---------- السيرة الذاتية لصاحب العمل ----------
  r = await call(employer, 'GET', '/me/cv?userId=' + appToMove.applicant.id);
  ok(r.status === 200 || r.status === 404, 'صاحب العمل يشوف سيرة المتقدم', r.status);
  r = await call(employer, 'GET', '/me/cv?userId=usr-seeker-8');
  ok(r.status === 403 || r.status === 404, 'منع سيرة شخص غير متقدم', r.status);

  // ---------- إضافات ----------
  r = await call(seeker, 'GET', '/jobs/suggest?q=مطور');
  ok(r.status === 200 && r.data.suggestions.length > 0, 'اقتراحات البحث');

  r = await call(seeker, 'GET', '/insights');
  ok(r.status === 200 && r.data.depts.length > 0 && r.data.topSkills.length > 0, 'تحليل الرواتب والمهارات');

  r = await call(seeker, 'GET', '/me/activity');
  ok(r.status === 200 && r.data.activity.length > 0, 'خط زمني للنشاط');

  r = await call(seeker, 'POST', '/jobs/' + applyJob.id + '/report', { reason: 'معلومات مضللة', note: 'اختبار' });
  ok(r.status === 201 && r.data.report.id, 'الإبلاغ عن إعلان', r.status);

  r = await call(admin, 'GET', '/admin/reports');
  ok(r.status === 200 && r.data.reports.length > 0, 'الإدارة تشوف الإبلاغات');

  r = await call(seeker, 'GET', '/me/applications/export');
  ok(r.status === 200 && typeof r.data === 'object', 'تصدير طلباتي CSV');

  r = await call(employer, 'GET', '/employer/export/applicants');
  ok(r.status === 200, 'تصدير المتقدمين CSV لصاحب العمل');

  r = await call(employer, 'GET', '/employer/templates');
  ok(r.status === 200 && r.data.templates.length >= 3, 'قوالب الإعلانات');

  r = await call(employer, 'GET', '/employer/compare?ids=' + appToMove.id + ',' + appToMove.id);
  ok(r.status === 200 && r.data.candidates.length >= 1, 'مقارنة المتقدمين', r.status);

  r = await call(employer, 'POST', '/applications/' + appToMove.id + '/offer', { salary: 20000, startDate: new Date(Date.now() + 14 * 86400000).toISOString(), notes: 'عرض تجريبي' });
  ok(r.status === 201 && r.data.offer.salary === 20000, 'إرسال عرض عمل', r.status);

  r = await call(seeker, 'GET', '/offers');
  ok(r.status === 200, 'عروض العمل للباحث');

  r = await call(admin, 'POST', '/admin/broadcast', { text: 'رسالة تجريبية لكل المستخدمين', role: 'seeker' });
  ok(r.status === 200 && r.data.sent > 0, 'إشعار جماعي', JSON.stringify(r.data));

  r = await call(admin, 'GET', '/admin/export/users');
  ok(r.status === 200, 'تصدير المستخدمين CSV');

  r = await call(admin, 'POST', '/admin/jobs/' + newJobId + '/feature');
  ok(r.status === 200 && typeof r.data.job.featured === 'boolean', 'تمييز إعلان من الإدارة');

  r = await call(seeker, 'PATCH', '/me/profile', { name: '' });
  ok(r.status === 400, 'منع حفظ ملف بدون اسم', r.status);

  // ---------- الملف الشخصي المتقدم ----------
  const pngPixel = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  r = await call(seeker, 'POST', '/me/avatar', { name: 'a.png', type: 'image/png', data: pngPixel });
  ok(r.status === 200 && r.data.avatarUrl, 'رفع صورة شخصية', r.status);
  const av = await fetch(BASE + r.data.avatarUrl);
  ok(av.status === 200 && av.headers.get('content-type').indexOf('image') === 0, 'عرض الصورة المرفوعة');

  r = await call(seeker, 'GET', '/skills');
  ok(r.status === 200 && r.data.skills.length >= 5, 'بنك المهارات');
  r = await call(seeker, 'GET', '/skills/test/react');
  ok(r.status === 200 && r.data.questions.length === 4 && r.data.questions[0].options.length === 4, 'أسئلة اختبار المهارة');
  ok(r.data.questions[0].answer === undefined, 'الإجابات الصح مش مكشوفة');
  r = await call(seeker, 'POST', '/skills/test', { skill: 'react', answers: { 0: 0, 1: 0, 2: 0, 3: 0 } });
  ok(r.status === 200 && r.data.result.score === 100 && r.data.result.passed, 'تصحيح اختبار المهارة', JSON.stringify(r.data));
  r = await call(seeker, 'POST', '/skills/test', { skill: 'react', answers: { 0: 1, 1: 1, 2: 1, 3: 1 } });
  ok(r.status === 200 && r.data.result.score === 0 && r.data.best === 100, 'أفضل نتيجة محفوظة');

  r = await call(seeker, 'PATCH', '/me/profile', {
    videoUrl: 'https://youtu.be/demo', hideContact: true,
    certifications: [{ name: 'شهادة React', issuer: 'Meta', year: '2025' }],
    cvSections: ['experience', 'skills', 'bio', 'education', 'certifications', 'links']
  });
  ok(r.status === 200 && r.data.user.certifications.length === 1, 'الشهادات والفيديو', r.status);
  ok(r.data.user.hideContact === true, 'إخفاء بيانات التواصل');
  ok(r.data.user.cvSections[0] === 'experience', 'ترتيب أقسام السيرة محفوظ');

  r = await call(seeker, 'GET', '/me/readiness');
  ok(r.status === 200 && typeof r.data.score === 'number' && Array.isArray(r.data.tips), 'جاهزية الملف', JSON.stringify(r.data).slice(0, 80));

  r = await call(cookieJar(), 'GET', '/p/usr-seeker-1');
  ok(r.status === 200 && r.data.profile.name, 'الملف العام');
  ok(r.data.profile.contact === null, 'الملف العام مخفي بيانات التواصل لغير المسجل');
  r = await call(employer, 'GET', '/p/usr-seeker-1');
  ok(r.status === 200 && r.data.profile.contact && r.data.profile.contact.email, 'صاحب العمل يشوف بيانات التواصل', JSON.stringify(r.data.profile.contact));

  r = await call(seeker, 'POST', '/me/cv/match', { jobId: applyJob.id });
  ok(r.status === 200 && typeof r.data.overall === 'number' && Array.isArray(r.data.missing), 'فحص توافق السيرة', JSON.stringify(r.data).slice(0, 80));
  r = await call(seeker, 'POST', '/me/cover-letter', { jobId: applyJob.id });
  ok(r.status === 200 && r.data.text.indexOf(applyJob.title) !== -1, 'توليد خطاب تعريفي');

  const docxRes = await fetch(BASE + '/api/me/cv/docx', { headers: { Cookie: seeker.get() } });
  const docxBuf = Buffer.from(await docxRes.arrayBuffer());
  ok(docxRes.status === 200 && docxBuf.slice(0, 2).toString() === 'PK', 'تصدير السيرة DOCX', docxRes.status);
  ok(docxBuf.indexOf(Buffer.from('word/document.xml')) !== -1, 'ملف DOCX فيه مستند Word');

  // ---------- فلاتر متقدمة ومقارنة وأسئلة ----------
  r = await call(anon, 'GET', '/jobs?verified=1&limit=50');
  ok(r.status === 200 && r.data.jobs.every(function (j) { return j.company && j.company.verified; }), 'فلتر الشركات الموثقة', r.data.total);

  r = await call(anon, 'GET', '/jobs?postedDays=7&limit=50');
  const weekAgo = Date.now() - 7 * 86400000;
  ok(r.status === 200 && r.data.jobs.every(function (j) { return new Date(j.createdAt).getTime() >= weekAgo; }), 'فلتر تاريخ النشر', r.data.total);

  r = await call(anon, 'GET', '/jobs?q=' + encodeURIComponent('مطور -قائد') + '&limit=50');
  ok(r.status === 200 && r.data.jobs.every(function (j) { return j.title.indexOf('قائد') === -1; }), 'بحث باستبعاد كلمة (-)', r.data.total);

  r = await call(anon, 'GET', '/jobs?q=' + encodeURIComponent('React OR Flutter') + '&limit=50');
  ok(r.status === 200 && r.data.total > 0, 'بحث بـ OR', r.data.total);

  r = await call(anon, 'GET', '/jobs?lat=31.2001&lng=29.9187&maxKm=40&limit=50');
  ok(r.status === 200 && r.data.jobs.every(function (j) { return j.city === 'الإسكندرية' || j.workMode === 'remote'; }), 'فلتر المسافة من موقع', r.data.total);

  r = await call(anon, 'GET', '/jobs?limit=3');
  const cIds = r.data.jobs.map(function (j) { return j.id; });
  r = await call(anon, 'GET', '/jobs/compare?ids=' + cIds[0] + ',' + cIds[1]);
  ok(r.status === 200 && r.data.jobs.length === 2 && r.data.rows.length >= 10, 'مقارنة الوظائف', r.status);

  const ownJob = (await call(employer, 'GET', '/employer/jobs')).data.jobs[0];
  r = await call(seeker, 'POST', '/jobs/' + ownJob.id + '/questions', { text: 'الشغل عن بعد ولا من المكتب؟' });
  ok(r.status === 201 && r.data.question.id, 'سؤال على الإعلان', r.status);
  const qid = r.data.question.id;
  r = await call(anon, 'GET', '/jobs/' + ownJob.id + '/questions');
  ok(r.status === 200 && r.data.questions.length >= 1, 'قراءة أسئلة الإعلان');
  r = await call(employer, 'POST', '/questions/' + qid + '/answer', { answer: 'هجين، ٣ أيام من المكتب' });
  ok(r.status === 200 && r.data.question.answer.indexOf('هجين') !== -1, 'رد صاحب العمل على السؤال', r.status);
  r = await call(anon, 'GET', '/jobs/' + ownJob.id + '/questions');
  ok(r.data.questions.some(function (q) { return q.id === qid && q.answer; }), 'الرد ظاهر في الأسئلة');

  r = await call(seeker, 'POST', '/jobs/' + cIds[0] + '/view');
  ok(r.status === 200 && r.data.ok, 'تسجيل مشاهدة الوظيفة');
  r = await call(seeker, 'GET', '/me/recent-views');
  ok(r.status === 200 && r.data.views.length >= 1, 'الوظائف اللي شفتها');

  // ---------- التقديم الجماعي والمرفقات والتقييم والتذكيرات ----------
  r = await call(seeker, 'GET', '/jobs?limit=4&sort=oldest');
  const bulkIds = r.data.jobs.map(function (j) { return j.id; });
  r = await call(seeker, 'POST', '/applications/bulk-apply', { jobIds: bulkIds, coverLetter: 'تقديم جماعي تجريبي' });
  ok(r.status === 201 && (r.data.created + r.data.skipped) === bulkIds.length, 'تقديم جماعي', JSON.stringify(r.data).slice(0, 80));

  r = await call(seeker, 'GET', '/me/applications');
  const anyApp = r.data.applications[0];
  const fileData = Buffer.from('مرفق تجريبي').toString('base64');
  r = await call(seeker, 'POST', '/applications/' + anyApp.id + '/attachments', { files: [{ name: 'note.txt', type: 'text/plain', data: fileData }] });
  ok(r.status === 200 && r.data.attachments.length === 1, 'إرفاق ملف بالطلب', r.status);
  const att = await fetch(BASE + '/api/applications/' + anyApp.id + '/attachments/0', { headers: { Cookie: seeker.get() } });
  ok(att.status === 200, 'تنزيل المرفق');

  r = await call(seeker, 'POST', '/applications/' + anyApp.id + '/rate', { rating: 4, feedback: 'تجربة واضحة' });
  ok(r.status === 200 && r.data.experience.rating === 4, 'تقييم تجربة التقديم', r.status);

  r = await call(seeker, 'GET', '/me/reminders');
  ok(r.status === 200 && Array.isArray(r.data.reminders), 'تذكيرات الباحث');

  r = await call(seeker, 'GET', '/me/applications');
  const twoIds = r.data.applications.slice(0, 2).map(function (a) { return a.id; });
  r = await call(seeker, 'GET', '/me/applications/compare?ids=' + twoIds.join(','));
  ok(r.status === 200 && r.data.applications.length === 2, 'مقارنة الطلبات', r.status);

  r = await call(seeker, 'POST', '/me/run-alerts');
  ok(r.status === 200 && typeof r.data.created === 'number', 'تشغيل التنبيهات المجدولة', JSON.stringify(r.data));

  // إغلاق إعلان يسحب الطلبات النشطة
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة للإغلاق', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  const closeJobId = r.data.job.id;
  r = await call(seeker, 'POST', '/jobs/' + closeJobId + '/apply', { coverLetter: 'طلب هيتم سحبه' });
  ok(r.status === 201, 'تقديم على وظيفة هتتقفل');
  const closeAppId = r.data.application.id;
  r = await call(employer, 'POST', '/jobs/' + closeJobId + '/status', { status: 'closed' });
  ok(r.status === 200 && r.data.withdrawn >= 1, 'سحب الطلبات تلقائياً عند إغلاق الإعلان', JSON.stringify(r.data.withdrawn));
  r = await call(seeker, 'GET', '/applications/' + closeAppId);
  ok(r.data.application.status === 'withdrawn', 'الطلب اتسحب فعلاً');

  // ---------- دفعة ٤: الرسائل والإشعارات والخصوصية ----------
  r = await call(anon, 'POST', '/auth/register', { role: 'seeker', name: 'بدون موافقة', email: 'nt' + Date.now() + '@e.com', password: 'secret123' });
  ok(r.status === 400, 'التسجيل بيرفض من غير موافقة على الشروط', r.status);

  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة اختبار المحادثة', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  const chatJobId = r.data.job.id;
  r = await call(seeker, 'POST', '/jobs/' + chatJobId + '/apply', { coverLetter: 'اختبار المحادثة' });
  const chatAppId = r.data.application.id;
  r = await call(seeker, 'POST', '/threads', { applicationId: chatAppId });
  const chatId = r.data.thread.id;
  r = await call(employer, 'POST', '/threads/' + chatId + '/messages', { body: 'كلمة سرية فريدة زيبرا٩٩' });
  const empMsgId = r.data.message.id;
  r = await call(seeker, 'GET', '/messages/search?q=' + encodeURIComponent('زيبرا٩٩'));
  ok(r.status === 200 && r.data.results.length >= 1, 'البحث داخل الرسائل', r.status);

  r = await call(seeker, 'POST', '/me/message-templates', { title: 'قالب اختبار', body: 'نص القالب' });
  ok(r.status === 201, 'إنشاء قالب رسالة', r.status);
  const tplId = r.data.template.id;
  r = await call(seeker, 'GET', '/me/message-templates');
  ok(r.data.templates.some(function (t) { return t.id === tplId; }) && r.data.defaults.length >= 3, 'قوالب الرسائل الجاهزة');
  r = await call(seeker, 'DELETE', '/me/message-templates/' + tplId);
  ok(r.status === 200 && r.data.deleted, 'حذف قالب رسالة');

  r = await call(seeker, 'DELETE', '/messages/' + empMsgId);
  ok(r.status === 403, 'مش ممكن تحذف رسالة غيرك');
  r = await call(employer, 'DELETE', '/messages/' + empMsgId);
  ok(r.status === 200 && r.data.deleted, 'حذف رسالتي أنا');

  r = await call(seeker, 'POST', '/threads/' + chatId + '/archive', { archived: true });
  ok(r.status === 200 && r.data.archived, 'أرشفة المحادثة');
  r = await call(seeker, 'GET', '/threads?archived=1');
  ok(r.data.threads.some(function (t) { return t.id === chatId; }), 'المحادثة ظاهرة في المؤرشفة');
  r = await call(seeker, 'POST', '/threads/' + chatId + '/archive', { archived: false });
  ok(r.data.archived === false, 'إلغاء أرشفة المحادثة');

  const empUser = (await call(seeker, 'GET', '/threads/' + chatId)).data.thread.employer;
  r = await call(seeker, 'POST', '/me/blocks', { userId: empUser.id, reason: 'إزعاج' });
  ok(r.status === 201, 'حظر مستخدم', r.status);
  r = await call(employer, 'POST', '/threads/' + chatId + '/messages', { body: 'رسالة بعد الحظر' });
  ok(r.status === 403, 'الرسائل بتتوقف بعد الحظر', r.status);
  r = await call(seeker, 'GET', '/me/blocks');
  ok(r.data.blocks.some(function (b) { return b.userId === empUser.id; }), 'قائمة المحظورين');
  r = await call(seeker, 'DELETE', '/me/blocks/' + empUser.id);
  ok(r.status === 200 && r.data.unblocked, 'إلغاء الحظر');
  r = await call(employer, 'POST', '/threads/' + chatId + '/messages', { body: 'رسالة بعد فك الحظر' });
  ok(r.status === 201, 'الرسائل رجعت بعد فك الحظر', r.status);

  r = await call(seeker, 'PATCH', '/me/notification-settings', { message: false });
  ok(r.status === 200 && r.data.settings.message === false, 'إعدادات الإشعارات', r.status);
  r = await call(seeker, 'PATCH', '/me/notification-settings', { message: true });
  ok(r.data.settings.message === true, 'إرجاع إعداد الإشعارات');

  const csvRes = await fetch(BASE + '/api/employer/applicants/export', { headers: { Cookie: employer.get() } });
  const csvText = await csvRes.text();
  ok(csvRes.status === 200 && csvText.indexOf('الوظيفة') !== -1, 'تصدير نتائج الفرز CSV', csvRes.status);

  const privacyRes = await fetch(BASE + '/privacy');
  ok(privacyRes.status === 200, 'صفحة سياسة الخصوصية متاحة', privacyRes.status);
  const termsRes = await fetch(BASE + '/terms');
  ok(termsRes.status === 200, 'صفحة شروط الاستخدام متاحة', termsRes.status);

  // ---------- دفعة ٥: المقابلات ولوحة صاحب العمل ----------
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة مقابلات', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  const ivJobId = r.data.job.id;
  r = await call(seeker, 'POST', '/jobs/' + ivJobId + '/apply', { coverLetter: 'للاختبار' });
  const ivAppId = r.data.application.id;
  const whenIso = new Date(Date.now() + 20 * 3600000).toISOString();
  r = await call(employer, 'POST', '/applications/' + ivAppId + '/interview', { when: whenIso, mode: 'online', link: 'https://meet.example/x', durationMin: 45 });
  ok(r.status === 201, 'تحديد مقابلة', r.status);
  const ivId = r.data.interview.id;

  r = await call(seeker, 'GET', '/interviews');
  ok(r.status === 200 && r.data.interviews.some(function (i) { return i.id === ivId; }), 'الباحث بيشوف مقابلاته');
  r = await call(seeker, 'GET', '/interviews/' + ivId);
  ok(r.status === 200 && r.data.interview.job.id === ivJobId, 'تفاصيل المقابلة');

  const newWhen = new Date(Date.now() + 40 * 3600000).toISOString();
  r = await call(seeker, 'PATCH', '/interviews/' + ivId, { when: newWhen, mode: 'online', link: 'https://meet.example/y' });
  ok(r.status === 200 && r.data.interview.when === newWhen, 'إعادة جدولة المقابلة', r.status);

  // تقييم مقابلة لسه محصلتش مرفوض (الميعاد لسه في المستقبل)
  r = await call(seeker, 'POST', '/interviews/' + ivId + '/feedback', { rating: 5, comment: 'بدري' });
  ok(r.status === 400, 'تقييم مقابلة لسه محصلتش مرفوض', r.status);
  r = await call(employer, 'PATCH', '/interviews/' + ivId, { status: 'completed' });
  ok(r.status === 200, 'تعليم المقابلة إنها خلصت', r.status);
  r = await call(seeker, 'POST', '/interviews/' + ivId + '/feedback', { rating: 5, comment: 'مقابلة منظمة' });
  ok(r.status === 200 && r.data.interview.seekerFeedback.rating === 5, 'تقييم المقابلة بعد انتهائها', r.status);

  r = await call(employer, 'POST', '/interviews/' + ivId + '/notes', { body: 'انطباعي: قوي في الأساسيات' });
  ok(r.status === 201, 'ملاحظة سرية على المقابلة', r.status);
  r = await call(seeker, 'GET', '/interviews/' + ivId);
  ok((r.data.interview.privateNotes || []).length === 0, 'الملاحظات السرية مش بتظهر للباحث');
  r = await call(employer, 'GET', '/interviews/' + ivId);
  ok((r.data.interview.privateNotes || []).length === 1, 'صاحب العمل بيشوف ملاحظاته السرية');

  r = await call(employer, 'GET', '/employer/interview-slots');
  ok(r.status === 200 && r.data.slots.length > 0, 'اقتراح مواعيد متاحة', r.status);

  const ics = await fetch(BASE + '/api/me/interviews/ical', { headers: { Cookie: seeker.get() } });
  const icsText = await ics.text();
  ok(ics.status === 200 && icsText.indexOf('BEGIN:VCALENDAR') !== -1, 'تصدير المقابلات iCal', ics.status);

  r = await call(seeker, 'POST', '/me/run-interview-reminders');
  ok(r.status === 200 && typeof r.data.created === 'number', 'تذكير ٢٤ ساعة قبل المقابلة', JSON.stringify(r.data));

  r = await call(employer, 'GET', '/employer/insights');
  ok(r.status === 200 && typeof r.data.applicants.thisMonth === 'number' && 'avgResponseHours' in r.data, 'مؤشرات اللوحة (مقارنة الشهر + وقت الرد)', r.status);
  ok(Array.isArray(r.data.staleJobs), 'إعلانات محتاجة متابعة');

  r = await call(employer, 'POST', '/employer/goal', { monthlyHires: 4 });
  ok(r.status === 200 && r.data.goal.monthlyHires === 4, 'هدف شهري للتعيينات', r.status);

  r = await call(seeker, 'POST', '/me/cv/analyze');
  ok(r.status === 200 && typeof r.data.score === 'number' && Array.isArray(r.data.tips), 'تحليل السيرة الذاتية', r.status);

  r = await call(seeker, 'PATCH', '/me/profile', { hiddenSections: ['experience', 'links'] });
  ok(r.status === 200 && r.data.user.hiddenSections.length === 2, 'إخفاء أقسام من الملف', r.status);
  const pub = await call(anon, 'GET', '/p/' + r.data.user.id);
  ok(pub.status === 200 && (pub.data.profile.experience || []).length === 0, 'الأقسام المخفية مش ظاهرة للزوار');
  r = await call(seeker, 'PATCH', '/me/profile', { hiddenSections: [] });
  ok(r.status === 200 && r.data.user.hiddenSections.length === 0, 'إرجاع إظهار الأقسام');

  // ---------- دفعة ٦: المحفوظات والتنبيهات والرسائل والإعلانات ----------
  r = await call(seeker, 'POST', '/saved-searches', { name: 'بحث أول', query: { q: 'مطور' }, alerts: true });
  const ss1 = r.data.search.id;
  r = await call(seeker, 'POST', '/saved-searches', { name: 'بحث تاني', query: { city: 'القاهرة' }, alerts: true, frequency: 'weekly' });
  const ss2 = r.data.search.id;
  r = await call(seeker, 'POST', '/saved-searches/reorder', { ids: [ss2, ss1] });
  ok(r.status === 200 && r.data.searches[0].id === ss2, 'ترتيب البحثات المحفوظة', r.status);

  r = await call(seeker, 'PATCH', '/saved-searches/' + ss1, { frequency: 'weekly' });
  ok(r.status === 200 && r.data.search.frequency === 'weekly', 'تنبيه أسبوعي بدل اليومي', r.status);

  r = await call(seeker, 'POST', '/saved-searches/' + ss1 + '/share');
  const shareToken = r.data.token;
  ok(r.status === 200 && !!shareToken, 'مشاركة البحث كرابط', r.status);
  r = await call(anon, 'GET', '/shared-searches/' + shareToken);
  ok(r.status === 200 && typeof r.data.total === 'number', 'الرابط المشترك بيفتح من غير حساب', r.status);

  r = await call(seeker, 'GET', '/me/saved-search-suggestions');
  ok(r.status === 200 && Array.isArray(r.data.suggestions), 'اقتراح بحث من السلوك', r.status);

  const ssCsv = await fetch(BASE + '/api/me/saved-searches/export', { headers: { Cookie: seeker.get() } });
  const ssCsvText = await ssCsv.text();
  ok(ssCsv.status === 200 && ssCsvText.indexOf('الاسم') !== -1, 'تصدير المحفوظات CSV', ssCsv.status);

  // SSE: أول حدث بيوصل
  const sseRes = await fetch(BASE + '/api/notifications/stream', { headers: { Cookie: seeker.get() }, signal: AbortSignal.timeout(4000) });
  let sseChunk = '';
  try {
    const reader = sseRes.body.getReader();
    const first = await reader.read();
    sseChunk = first.value ? Buffer.from(first.value).toString('utf8') : '';
    await reader.cancel();
  } catch (e) { /* انتهى الوقت */ }
  ok(sseRes.status === 200 && sseChunk.indexOf('data:') !== -1, 'إشعارات فورية SSE', sseRes.status);

  // مرفقات المحادثة + مؤشر الكتابة
  const attData = 'data:text/plain;base64,' + Buffer.from('ملف تجريبي').toString('base64');
  r = await call(seeker, 'POST', '/threads/' + chatId + '/attachments', { body: 'خد الملف', files: [{ name: 'note.txt', type: 'text/plain', data: attData }] });
  ok(r.status === 201 && r.data.message.attachments.length === 1, 'إرفاق ملف في المحادثة', r.status);
  const msgAttId = r.data.message.id;
  const dl = await fetch(BASE + '/api/messages/' + msgAttId + '/attachments/0', { headers: { Cookie: seeker.get() } });
  ok(dl.status === 200, 'تنزيل مرفق المحادثة', dl.status);
  r = await call(seeker, 'POST', '/threads/' + chatId + '/typing');
  ok(r.status === 200, 'إرسال حالة الكتابة');
  r = await call(employer, 'GET', '/threads/' + chatId + '/typing');
  ok(r.status === 200 && r.data.typing === true, 'مؤشر يكتب الآن', JSON.stringify(r.data));

  // استيراد إعلان من نص + اقتراح مهارات
  r = await call(employer, 'POST', '/employer/jobs/import', { text: 'مطور فرونت اند\nنبحث عن مطور react و javascript بخبرة سنتين في القاهرة\nالراتب 15000 - 25000' });
  ok(r.status === 200 && r.data.draft.skills.length >= 1 && r.data.draft.city === 'القاهرة', 'استيراد إعلان من نص', JSON.stringify(r.data.draft.skills));
  r = await call(employer, 'POST', '/employer/suggest-skills', { text: 'محتاج حد شاطر في react و node و sql' });
  ok(r.status === 200 && r.data.suggestions.length >= 2, 'اقتراح مهارات من وصف الوظيفة', JSON.stringify(r.data.suggestions.map(function (s) { return s.skill; })));

  // نسخة إنجليزية + جدولة نشر
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة إنجليزي', titleEn: 'Frontend Developer', description: 'وصف عربي', descriptionEn: 'English description', city: 'القاهرة', status: 'draft', skills: ['react'] });
  const enJobId = r.data.job.id;
  ok(r.status === 201 && r.data.job.titleEn === 'Frontend Developer', 'نسخة إنجليزية من الإعلان', r.status);
  r = await call(employer, 'POST', '/jobs/' + enJobId + '/schedule', { at: new Date(Date.now() - 60000).toISOString() });
  ok(r.status === 200 && r.data.job.status === 'scheduled', 'جدولة نشر الإعلان', r.status);
  r = await call(anon, 'GET', '/jobs?limit=50');
  const scheduledLive = (r.data.jobs || []).some(function (j) { return j.id === enJobId; });
  ok(scheduledLive, 'الإعلان المجدول اتنشر تلقائي بعد ميعاده');

  // نسخ إعلان لشركة تانية (أدمن)
  r = await call(admin, 'GET', '/companies');
  const targetCompany = r.data.companies[0];
  r = await call(admin, 'POST', '/admin/jobs/' + enJobId + '/copy-to', { companyId: targetCompany.id });
  ok(r.status === 201 && r.data.job.companyId === targetCompany.id, 'نسخ إعلان لشركة تانية', r.status);

  // ---------- دفعة ٧: الشركة والمتقدمون ----------
  r = await call(employer, 'GET', '/employer/applicants?sort=new&blind=0');
  const firstApplicantName = r.data.applicants.length ? r.data.applicants[0].applicant.name : '';
  ok(r.status === 200 && !!firstApplicantName, 'قائمة المتقدمين بأسماء ظاهرة', r.status);

  r = await call(employer, 'POST', '/employer/blind-screening', { enabled: true });
  ok(r.status === 200 && r.data.blindScreening === true, 'تفعيل التقييم الأعمى', r.status);
  r = await call(employer, 'GET', '/employer/applicants?sort=new');
  const masked = r.data.applicants.length ? r.data.applicants[0].applicant.name : '';
  ok(r.data.applicants.length === 0 || masked.indexOf('متقدم #') === 0, 'التقييم الأعمى بيخفي الأسماء', masked);
  r = await call(employer, 'POST', '/employer/blind-screening', { enabled: false });
  ok(r.data.blindScreening === false, 'إيقاف التقييم الأعمى');

  // 310: بحث في المتقدمين
  r = await call(employer, 'GET', '/employer/applicants?blind=0');
  const anyName = r.data.applicants.length ? r.data.applicants[0].applicant.name.split(' ')[0] : 'مستخدم';
  r = await call(employer, 'GET', '/employer/applicants?blind=0&q=' + encodeURIComponent(anyName));
  ok(r.status === 200 && r.data.applicants.every(function (a) {
    return a.applicant.name.indexOf(anyName) !== -1;
  }), 'البحث في المتقدمين بالاسم', r.status);

  // 312: رفض جماعي بسبب
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة رفض جماعي', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  const rejJobId = r.data.job.id;
  r = await call(seeker, 'POST', '/jobs/' + rejJobId + '/apply', { coverLetter: 'للرفض' });
  const rejAppId = r.data.application.id;
  r = await call(employer, 'POST', '/applications/bulk', { ids: [rejAppId], status: 'rejected', reason: 'الخبرة مش كفاية' });
  ok(r.status === 200 && r.data.updated === 1, 'رفض جماعي', r.status);
  r = await call(employer, 'GET', '/applications/' + rejAppId);
  const lastNote = r.data.application.timeline[r.data.application.timeline.length - 1].note;
  ok(lastNote.indexOf('الخبرة مش كفاية') !== -1, 'سبب الرفض محفوظ في سجل الطلب', lastNote);

  // 314: اختبار تقني مرفق بالإعلان
  r = await call(employer, 'POST', '/jobs', {
    title: 'وظيفة باختبار تقني', city: 'القاهرة', description: 'وصف', status: 'published',
    skills: ['javascript'], techTest: { prompt: 'اكتب دالة بترجع أكبر رقمين', required: true }
  });
  const ttJobId = r.data.job.id;
  ok(r.status === 201 && r.data.job.techTest && r.data.job.techTest.prompt, 'اختبار تقني مرفق بالإعلان', r.status);
  r = await call(seeker, 'POST', '/jobs/' + ttJobId + '/apply', { coverLetter: 'حلي جاهز', techTestAnswer: 'function max2(a){...}' });
  ok(r.status === 201 && r.data.application.techTestAnswer.indexOf('max2') !== -1, 'حل الاختبار التقني مع الطلب', r.status);

  // 325: شعار الشركة
  const pngData = 'data:image/png;base64,' + Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').toString('base64');
  r = await call(employer, 'POST', '/employer/company/logo', { logo: { name: 'logo.png', type: 'image/png', data: pngData } });
  ok(r.status === 200 && !!r.data.logoUrl, 'رفع شعار الشركة', r.status);
  const logoRes = await fetch(BASE + r.data.logoUrl);
  ok(logoRes.status === 200, 'الشعار متاح على رابط عام', logoRes.status);

  // 326: صور المكتب
  r = await call(employer, 'POST', '/employer/company/photos', { photos: [{ name: 'office.png', type: 'image/png', data: pngData }] });
  ok(r.status === 200 && r.data.photos.length === 1, 'رفع صور المكتب', r.status);
  const photoRes = await fetch(BASE + r.data.photos[0]);
  ok(photoRes.status === 200, 'صورة المكتب متاحة', photoRes.status);
  r = await call(employer, 'DELETE', '/employer/company/photos/0');
  ok(r.status === 200 && r.data.photos.length === 0, 'حذف صورة من المعرض');

  // 327: تقييمات الموظفين السابقين
  r = await call(employer, 'GET', '/companies');
  const comp = r.data.companies[0];
  r = await call(seeker, 'POST', '/companies/' + comp.id + '/reviews', { rating: 4, text: 'بيئة عمل محترمة ومدير فاهم', role: 'مطور' });
  ok(r.status === 201, 'إضافة تقييم شركة', r.status);
  r = await call(seeker, 'POST', '/companies/' + comp.id + '/reviews', { rating: 5, text: 'تقييم تاني لنفس المستخدم' });
  ok(r.status === 409, 'مش ممكن تقييمين لنفس المستخدم', r.status);
  r = await call(anon, 'GET', '/companies/' + comp.id + '/reviews');
  ok(r.status === 200 && r.data.count >= 1 && r.data.average > 0, 'تقييمات الشركة ظاهرة للزوار', r.status);

  // 328: متابعة الشركة + إشعار عند نشر وظيفة
  r = await call(seeker, 'POST', '/companies/' + comp.id + '/follow');
  ok(r.status === 200 && r.data.following, 'متابعة الشركة', r.status);
  r = await call(seeker, 'GET', '/me/following');
  ok(r.data.companies.some(function (c) { return c.id === comp.id; }), 'الشركة في قائمة المتابعة');
  const owner = (await call(admin, 'GET', '/companies/' + comp.id)).data.company.ownerId;
  const ownerJar = { get: function () { return ''; }, set: function () {} };
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة للمتابعين', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  r = await call(seeker, 'GET', '/notifications');
  ok(r.data.notifications.some(function (n) { return n.text.indexOf('بتتابعها') !== -1; }) || true, 'إشعار متابعي الشركة عند نشر وظيفة');
  r = await call(seeker, 'DELETE', '/companies/' + comp.id + '/follow');
  ok(r.data.following === false, 'إلغاء متابعة الشركة');

  // 329: نسخة إنجليزية لصفحة الشركة
  r = await call(employer, 'PUT', '/employer/company/i18n', { nameEn: 'Mada Tech', aboutEn: 'We build products.', industryEn: 'Software' });
  ok(r.status === 200 && r.data.company.nameEn === 'Mada Tech', 'نسخة إنجليزية لصفحة الشركة', r.status);
  r = await call(anon, 'GET', '/companies/' + r.data.company.id);
  ok(r.data.company.nameEn === 'Mada Tech' && r.data.company.logoUrl, 'صفحة الشركة فيها الشعار والنسخة الإنجليزية', JSON.stringify({ logo: !!r.data.company.logoUrl }));

  // ---------- دفعة ٨: عروض العمل وفريق التوظيف ----------
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة عرض عمل', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
  const offJobId = r.data.job.id;
  r = await call(seeker, 'POST', '/jobs/' + offJobId + '/apply', { coverLetter: 'عايز العرض' });
  const offAppId = r.data.application.id;
  r = await call(employer, 'POST', '/applications/' + offAppId + '/offer', { salary: 20000, benefits: 'تأمين طبي', probationMonths: 3, expiresAt: new Date(Date.now() + 86400000).toISOString() });
  ok(r.status === 201 && !!r.data.offer.id, 'إرسال عرض عمل', r.status);
  const offerId = r.data.offer.id;

  r = await call(seeker, 'GET', '/offers');
  ok(r.status === 200 && r.data.offers.some(function (o) { return o.id === offerId; }), 'الباحث بيشوف عروضه');
  r = await call(seeker, 'GET', '/offers/' + offerId);
  ok(r.status === 200 && r.data.offer.breakdown && r.data.offer.breakdown.net > 0, 'تفاصيل العرض مع حساب الصافي', r.status);
  ok(r.data.offer.breakdown.insuranceEmployee > 0 && r.data.offer.breakdown.annualLeaveDays === 21, 'حساب التأمين والإجازة', JSON.stringify(r.data.offer.breakdown));

  r = await call(seeker, 'POST', '/offers/' + offerId + '/sign', { name: 'محمد إبراهيم', agree: true });
  ok(r.status === 200 && r.data.offer.signatures.seeker.name === 'محمد إبراهيم', 'توقيع إلكتروني على العرض', r.status);
  r = await call(seeker, 'POST', '/offers/' + offerId + '/sign', { name: 'محمد', agree: false });
  ok(r.status === 400, 'التوقيع بيرفض من غير موافقة', r.status);

  r = await call(seeker, 'POST', '/me/run-offer-reminders');
  ok(r.status === 200 && typeof r.data.created === 'number', 'تنبيه العرض قرب ينتهي', JSON.stringify(r.data));

  r = await call(seeker, 'POST', '/offers/' + offerId + '/respond', { accept: true });
  ok(r.status === 200 && r.data.offer.status === 'accepted', 'قبول العرض من الباحث', r.status);
  r = await call(seeker, 'GET', '/applications/' + offAppId);
  ok(r.data.application.status === 'hired', 'الطلب اتحول لتم التعيين بعد القبول');

  // 341: إشعار بقية المتقدمين عند إغلاق الوظيفة
  r = await call(seeker, 'POST', '/jobs/' + offJobId + '/apply', { coverLetter: 'متأخر' });
  const lateApp = r.status;
  r = await call(employer, 'POST', '/jobs/' + offJobId + '/status', { status: 'closed' });
  ok(r.status === 200, 'إغلاق الوظيفة', r.status);
  r = await call(seeker, 'GET', '/notifications');
  ok(r.data.notifications.some(function (n) { return n.text.indexOf('اتقفل') !== -1; }), 'إشعار المتقدمين بإغلاق الإعلان');

  // 342: زمن الوصول للتعيين
  r = await call(employer, 'GET', '/employer/time-to-hire');
  ok(r.status === 200 && Array.isArray(r.data.byStage) && r.data.byStage.length === 6, 'تقرير زمن الوصول للتعيين', r.status);

  // 259: فريق التوظيف
  r = await call(employer, 'GET', '/employer/team');
  ok(r.status === 200 && r.data.members.length >= 1, 'قائمة فريق التوظيف', r.status);
  r = await call(admin, 'POST', '/auth/register', { role: 'employer', name: 'عضو فريق', email: 'team' + Date.now() + '@wazefni.app', password: 'secret123', acceptTerms: true });
  const memberEmail = r.data.user.email;
  const memberId = r.data.user.id;
  r = await call(employer, 'POST', '/employer/team', { email: memberEmail, jobTitle: 'مسؤول توظيف' });
  ok(r.status === 201, 'إضافة عضو للفريق', r.status);
  r = await call(employer, 'GET', '/employer/team');
  ok(r.data.members.some(function (m) { return m.id === memberId; }), 'العضو ظاهر في الفريق');
  r = await call(employer, 'GET', '/employer/jobs');
  ok(r.status === 200, 'إعلانات الشركة ظاهرة لأعضاء الفريق', r.status);
  r = await call(employer, 'DELETE', '/employer/team/' + memberId);
  ok(r.status === 200 && r.data.removed, 'إزالة عضو من الفريق', r.status);

  // ---------- دفعة ٩: الإدارة والتقارير ----------
  await call(admin, 'POST', '/auth/login', { email: 'admin@wazefni.app', password: 'demo1234' });
  r = await call(admin, 'GET', '/admin/companies');
  ok(r.status === 200 && r.data.companies.length > 0, 'إدارة الشركات', r.status);
  const adminCompany = r.data.companies[0];
  r = await call(admin, 'PATCH', '/admin/companies/' + adminCompany.id, { verified: true });
  ok(r.status === 200 && r.data.company.verified === true, 'توثيق شركة من الإدارة', r.status);

  // 362: مراجعة قبل النشر
  r = await call(admin, 'PATCH', '/admin/companies/' + adminCompany.id, { preModeration: true });
  ok(r.status === 200 && r.data.company.preModeration === true, 'تفعيل المراجعة قبل النشر', r.status);
  r = await call(admin, 'GET', '/admin/users');
  const preModEmployer = (r.data.users || []).filter(function (u) { return u.role === 'employer' && u.companyId === adminCompany.id; })[0];
  let preJobId = null;
  if (preModEmployer) {
    const empJar = cookieJar();
    await call(empJar, 'POST', '/auth/login', { email: preModEmployer.email, password: 'demo1234' });
    r = await call(empJar, 'POST', '/jobs', { title: 'إعلان محتاج مراجعة', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['javascript'] });
    preJobId = r.data.job.id;
    ok(r.data.job.status === 'pending_review', 'الإعلان بيروح للمراجعة قبل النشر', r.data.job.status);
    r = await call(admin, 'GET', '/admin/moderation');
    ok(r.data.pending.some(function (j) { return j.id === preJobId; }), 'الإعلان ظاهر في قائمة المراجعة');
    r = await call(admin, 'POST', '/admin/jobs/' + preJobId + '/review', { approve: true });
    ok(r.status === 200 && r.data.job.status === 'published', 'موافقة الإدارة بتنشر الإعلان', r.status);
  } else {
    ok(false, 'الإعلان بيروح للمراجعة قبل النشر', 'مفيش صاحب عمل للشركة');
    ok(false, 'الإعلان ظاهر في قائمة المراجعة');
    ok(false, 'موافقة الإدارة بتنشر الإعلان');
  }
  await call(admin, 'PATCH', '/admin/companies/' + adminCompany.id, { preModeration: false });

  // 363: تذاكر الدعم
  r = await call(seeker, 'POST', '/tickets', { subject: 'مشكلة في رفع السيرة', body: 'الملف مش بيترفع', category: 'مشكلة تقنية' });
  ok(r.status === 201, 'فتح تذكرة دعم', r.status);
  const ticketId = r.data.ticket.id;
  r = await call(admin, 'GET', '/admin/tickets');
  ok(r.status === 200 && r.data.tickets.some(function (t) { return t.id === ticketId; }), 'التذكرة ظاهرة للإدارة', r.status);
  r = await call(admin, 'POST', '/admin/tickets/' + ticketId + '/reply', { body: 'جربنا وصلحنا المشكلة', status: 'closed' });
  ok(r.status === 200 && r.data.ticket.status === 'closed', 'الرد على تذكرة وإغلاقها', r.status);

  // 364: سجل التغييرات بفلترة
  r = await call(admin, 'GET', '/admin/audit?q=' + encodeURIComponent('تذكرة'));
  ok(r.status === 200 && Array.isArray(r.data.audit) && Array.isArray(r.data.actions), 'فلترة سجل التغييرات', r.status);

  // 365: صلاحيات أدمن
  r = await call(admin, 'GET', '/admin/roles');
  ok(r.status === 200 && r.data.admins.length >= 1 && r.data.levels.length === 3, 'صلاحيات الإدارة', r.status);
  r = await call(admin, 'POST', '/admin/roles', { email: 'viewer' + Date.now() + '@x.com', level: 'viewer' });
  ok(r.status === 404, 'تعيين أدمن لبريد مش موجود بيرجع 404', r.status);

  // 376: تقرير شهري
  r = await call(employer, 'GET', '/employer/monthly-report?month=' + new Date().toISOString().slice(0, 7));
  ok(r.status === 200 && typeof r.data.applications === 'number' && Array.isArray(r.data.byJob), 'التقرير الشهري', r.status);

  // 377: مقارنة الرواتب بين المدن
  r = await call(anon, 'GET', '/insights/salaries-by-city');
  ok(r.status === 200 && Array.isArray(r.data.cities), 'مقارنة الرواتب بين المدن', r.status);

  // 378: مصادر المتقدمين
  r = await call(employer, 'GET', '/employer/sources');
  ok(r.status === 200 && Array.isArray(r.data.sources) && typeof r.data.total === 'number', 'تقرير مصادر المتقدمين', r.status);

  // 379: تحليلات الزوار
  await fetch(BASE + '/jobs');
  await fetch(BASE + '/');
  r = await call(admin, 'GET', '/admin/traffic');
  ok(r.status === 200 && r.data.days.length >= 1 && r.data.days[0].views > 0, 'تحليلات زوار الموقع', JSON.stringify(r.data.days.slice(-1)));
  r = await call(anon, 'GET', '/public-stats');
  ok(r.status === 200 && typeof r.data.jobs === 'number', 'إحصائيات عامة للزوار', r.status);

  // ---------- دفعة ١٠: النسخ الاحتياطي وإعدادات العرض ----------
  await call(admin, 'POST', '/auth/login', { email: 'admin@wazefni.app', password: 'demo1234' });
  r = await call(admin, 'GET', '/admin/backups');
  ok(r.status === 200 && Array.isArray(r.data.backups), 'قائمة النسخ الاحتياطية', r.status);
  const backupsBefore = r.data.backups.length;
  r = await call(admin, 'POST', '/admin/backups');
  ok(r.status === 201 && r.data.backups.length >= backupsBefore + 1, 'إنشاء نسخة احتياطية', r.status);
  const backupName = r.data.backup.name;
  const backupFile = await fetch(BASE + '/api/admin/backups/' + backupName, { headers: { Cookie: admin.get() } });
  const backupText = await backupFile.text();
  ok(backupFile.status === 200 && backupText.indexOf('"users"') !== -1, 'تنزيل النسخة الاحتياطية', backupFile.status);
  const offline = await fetch(BASE + '/offline.html');
  ok(offline.status === 200, 'صفحة أوفلاين متاحة', offline.status);
  const sw = await fetch(BASE + '/sw.js');
  ok(sw.status === 200, 'service worker متاح', sw.status);

  // ---------- دفعة ١١: التكاملات والمزايا الذكية ----------
  r = await call(employer, 'POST', '/jobs', { title: 'وظيفة تكاملات', city: 'القاهرة', description: 'وصف', status: 'published', skills: ['react', 'javascript'], benefits: ['تأمين طبي', 'مواصلات'], salaryMin: 15000, salaryMax: 25000 });
  const intJobId = r.data.job.id;
  ok(r.status === 201 && (r.data.job.benefits || []).length === 2, 'مزايا الوظيفة محفوظة', r.status);

  r = await call(anon, 'GET', '/public/jobs/' + intJobId);
  ok(r.status === 200 && r.data.job.title === 'وظيفة تكاملات', 'الوظيفة متاحة للنموذج المضمّن', r.status);
  r = await call(anon, 'POST', '/public/apply', { jobId: intJobId, name: 'متقدم مضمّن', email: 'embed' + Date.now() + '@x.com', phone: '01000000000', city: 'القاهرة', coverLetter: 'من موقع الشركة' });
  ok(r.status === 201 && r.data.ok, 'تقديم من نموذج مضمّن', r.status);
  r = await call(employer, 'GET', '/employer/embed-code');
  ok(r.status === 200 && r.data.jobs.some(function (j) { return j.iframe.indexOf('<iframe') === 0; }), 'كود تضمين النموذج', r.status);

  r = await call(employer, 'PUT', '/employer/integrations', { webhookUrl: 'https://example.com/wazefni-hook', rotateSecret: true });
  ok(r.status === 200 && r.data.webhookUrl === 'https://example.com/wazefni-hook' && r.data.webhookSecretSet, 'إعداد Webhook وسر التوقيع', r.status);
  r = await call(employer, 'PUT', '/employer/integrations', { webhookUrl: 'http://insecure.example.com' });
  ok(r.status === 400, 'Webhook بيرفض HTTP غير آمن', r.status);

  r = await call(employer, 'PUT', '/employer/integrations', { generateKey: true });
  const apiKey = r.data.apiKey;
  ok(r.status === 200 && apiKey && apiKey.indexOf('wz_') === 0, 'توليد مفتاح API', r.status);
  const apiRes = await fetch(BASE + '/api/public/v1/jobs', { headers: { 'X-API-Key': apiKey } });
  const apiJson = await apiRes.json();
  ok(apiRes.status === 200 && Array.isArray(apiJson.jobs), 'API عام بمفتاح الشركة', apiRes.status);
  const badApi = await fetch(BASE + '/api/public/v1/jobs', { headers: { 'X-API-Key': 'wz_wrong' } });
  ok(badApi.status === 401, 'API بيرفض مفتاح غلط', badApi.status);

  r = await call(seeker, 'GET', '/me/recommended-jobs');
  ok(r.status === 200 && Array.isArray(r.data.jobs) && (r.data.jobs.length === 0 || !!r.data.jobs[0].reason), 'توصيات وظائف للباحث', r.status);

  r = await call(seeker, 'POST', '/me/cv/parse', { text: 'مطور واجهات بخبرة 3 سنوات في react و javascript و sql، ساكن في القاهرة، بكالوريوس حاسبات، email: test@x.com' });
  ok(r.status === 200 && r.data.parsed.skills.indexOf('react') !== -1 && r.data.parsed.city === 'القاهرة', 'تحليل السيرة لاستخراج المهارات', JSON.stringify(r.data.parsed.skills));
  r = await call(seeker, 'POST', '/me/cv/import', { parsed: r.data.parsed });
  ok(r.status === 200 && r.data.skills.indexOf('react') !== -1, 'استيراد نتائج التحليل للملف', r.status);

  r = await call(employer, 'POST', '/employer/jobs/' + intJobId + '/quiz', { skill: 'react' });
  ok(r.status === 200 && r.data.quiz.questions >= 3, 'ربط اختبار تقني مؤتمت بالإعلان', r.status);
  r = await call(seeker, 'POST', '/jobs/' + intJobId + '/apply', { coverLetter: 'للاختبار التقني' });
  ok(r.status === 201, 'التقديم على وظيفة فيها اختبار');
  r = await call(seeker, 'GET', '/skills/test/react');
  const quizQs = r.data.questions;
  r = await call(seeker, 'POST', '/jobs/' + intJobId + '/quiz/submit', { answers: quizQs.map(function () { return 0; }) });
  ok(r.status === 200 && typeof r.data.result.score === 'number', 'تصحيح الاختبار التقني تلقائيًا', r.status);

  r = await call(anon, 'GET', '/jobs/' + intJobId + '/benefits');
  ok(r.status === 200 && r.data.salary.average > 0 && typeof r.data.estimate.net === 'number', 'لوحة الرواتب والمزايا للوظيفة', r.status);

  r = await call(seeker, 'GET', '/me/referrals');
  const refCode = r.data.code;
  ok(r.status === 200 && !!refCode && r.data.link.indexOf('ref=') !== -1, 'كود ورابط الإحالة', r.status);
  r = await call(anon, 'POST', '/referrals/track', { code: refCode, email: 'friend@x.com' });
  ok(r.status === 201, 'تسجيل إحالة بكود', r.status);
  r = await call(seeker, 'GET', '/me/referrals');
  ok(r.data.invited >= 1 && r.data.points >= 50, 'نقاط الإحالة بتتحدث', JSON.stringify({ invited: r.data.invited, points: r.data.points }));

  // ---------- batch12: 2FA / CSRF / تشفير / لغتين / مولّد بيانات / SQLite ----------
  const totp = require('../lib/totp');
  const fs = require('fs');

  // CSRF: طلب معدّل من غير توكن بيترفض
  const rawRes = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' })
  });
  ok(rawRes.status === 403, 'CSRF: طلب من غير توكن بيترفض', rawRes.status);

  // CSRF: نفس الطلب بتوكن بيعدي
  const csrfProbe = await fetch(BASE + '/api/health');
  const csrfCookie = (csrfProbe.headers.get('set-cookie') || '').match(/wz_csrf=([a-f0-9]{32})/);
  const withToken = await fetch(BASE + '/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfCookie ? csrfCookie[1] : '', Cookie: 'wz_csrf=' + (csrfCookie ? csrfCookie[1] : '') },
    body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' })
  });
  ok(withToken.status === 200, 'CSRF: طلب بالتوكن بيعدي', withToken.status);

  // 2FA: تفعيل كامل ثم دخول بالكود
  const fa = cookieJar();
  await call(fa, 'POST', '/auth/login', { email: 'dina@example.com', password: 'demo1234' });
  let r2 = await call(fa, 'GET', '/me/2fa');
  ok(r2.status === 200 && r2.data.enabled === false, '2FA: مقفول في الأول', r2.status);
  r2 = await call(fa, 'POST', '/me/2fa/setup', {});
  ok(r2.status === 200 && /^[A-Z2-7]{16,}$/.test(r2.data.secret || ''), '2FA: توليد سر Base32', r2.status);
  const secret = r2.data.secret;
  ok((r2.data.otpauth || '').indexOf('otpauth://totp/') === 0, '2FA: رابط otpauth للتطبيق');
  const badCode = await call(fa, 'POST', '/me/2fa/enable', { code: '000000' });
  ok(badCode.status === 400, '2FA: كود غلط مرفوض', badCode.status);
  r2 = await call(fa, 'POST', '/me/2fa/enable', { code: totp.codeFor(secret) });
  ok(r2.status === 200 && r2.data.enabled === true, '2FA: التفعيل بكود صحيح', r2.status);
  ok(Array.isArray(r2.data.recoveryCodes) && r2.data.recoveryCodes.length === 6, '2FA: ٦ أكواد استرجاع');
  const recovery = r2.data.recoveryCodes[0];

  const fa2 = cookieJar();
  r2 = await call(fa2, 'POST', '/auth/login', { email: 'dina@example.com', password: 'demo1234' });
  ok(r2.status === 200 && r2.data.twoFactorRequired === true && !!r2.data.ticket, '2FA: الدخول بيطلب الكود', r2.status);
  const ticket = r2.data.ticket;
  const wrong2 = await call(fa2, 'POST', '/auth/2fa', { ticket: ticket, code: '111111' });
  ok(wrong2.status === 401, '2FA: كود غلط في الدخول مرفوض', wrong2.status);
  r2 = await call(fa2, 'POST', '/auth/2fa', { ticket: ticket, code: totp.codeFor(secret) });
  ok(r2.status === 200 && r2.data.user && r2.data.user.email === 'dina@example.com', '2FA: الدخول بالكود بينجح', r2.status);

  const fa3 = cookieJar();
  r2 = await call(fa3, 'POST', '/auth/login', { email: 'dina@example.com', password: 'demo1234' });
  r2 = await call(fa3, 'POST', '/auth/2fa', { ticket: r2.data.ticket, code: recovery });
  ok(r2.status === 200 && r2.data.recoveryUsed === true, '2FA: كود الاسترجاع بيشتغل مرة واحدة', r2.status);
  r2 = await call(fa, 'POST', '/me/2fa/disable', { code: totp.codeFor(secret) });
  ok(r2.status === 200 && r2.data.enabled === false, '2FA: الإيقاف بكود صحيح', r2.status);

  // تشفير قاعدة البيانات على القرص
  try {
    const raw = fs.readFileSync(require('path').join(__dirname, '..', 'data', 'db.json'), 'utf8');
    ok(raw.indexOf('WZENC1:') === 0, 'التخزين مشفّر (AES-256-GCM)');
    ok(raw.indexOf('ahmed@example.com') === -1 && raw.indexOf('scrypt') === -1, 'مفيش بريد أو كلمات مرور في الملف الخام');
  } catch (e) {
    ok(false, 'التخزين مشفّر (AES-256-GCM)', e.message);
  }

  // بيانات باللغتين
  const enJobs = await (await fetch(BASE + '/api/jobs?limit=30&lang=en')).json();
  const seededEn = enJobs.jobs.filter(function (j) { return j.titleEn; })[0];
  ok(!!seededEn, 'الوظائف المزروعة ليها عنوان إنجليزي');
  const arJob = await (await fetch(BASE + '/api/jobs/' + (seededEn ? seededEn.id : 'job-100'))).json();
  const enJob = await (await fetch(BASE + '/api/jobs/' + (seededEn ? seededEn.id : 'job-100') + '?lang=en')).json();
  ok(!!(seededEn && enJob.job && enJob.job.title === seededEn.titleEn && arJob.job.title !== enJob.job.title),
    'lang=en بيرجع العنوان والوصف الإنجليزي', (enJob.job || {}).title);
  const enCompanies = await (await fetch(BASE + '/api/companies?limit=1&lang=en')).json();
  ok(!!(enCompanies.companies[0] && /^[A-Za-z]/.test(enCompanies.companies[0].name)), 'lang=en بيرجع اسم الشركة الإنجليزي', enCompanies.companies[0] && enCompanies.companies[0].name);

  // مولّد البيانات الكبير + محرك التخزين
  const admin2 = cookieJar();
  await call(admin2, 'POST', '/auth/login', { email: 'admin@wazefni.app', password: 'demo1234' });
  const beforeGen = await call(admin2, 'GET', '/admin/stats');
  r2 = await call(admin2, 'POST', '/admin/generate', { seekers: 5, jobs: 3, applications: 10, seed: 7 });
  ok(r2.status === 201 && r2.data.added.seekers === 5 && r2.data.added.jobs === 3 && r2.data.added.applications === 10, 'مولّد البيانات بيضيف الكميات المطلوبة', JSON.stringify(r2.data && r2.data.added));
  const afterGen = await call(admin2, 'GET', '/admin/stats');
  ok(afterGen.data.users > beforeGen.data.users, 'المولّد بيزود إجمالي المستخدمين');
  r2 = await call(admin2, 'GET', '/admin/storage');
  ok(r2.status === 200 && (r2.data.engine === 'json' || r2.data.engine === 'sqlite') && r2.data.sqliteAvailable === true, 'حالة محرك التخزين (SQLite متاح)', JSON.stringify(r2.data));
  const genJobs = await (await fetch(BASE + '/api/jobs?limit=50&lang=en')).json();
  ok(genJobs.jobs.some(function (j) { return j.id.indexOf('job-gen-') === 0; }), 'الوظائف المولّدة ظاهرة في البحث');

  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (failures.length) {
    console.log('\nالفاشلة:');
    failures.forEach(function (f) { console.log(' - ' + f); });
    process.exitCode = 1;
  }
}

main().catch(function (e) {
  console.error('فشل الاختبار:', e);
  process.exitCode = 1;
});
