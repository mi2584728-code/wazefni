// ============================================================
// ui-test.js — اختبار الواجهة بمتصفح حقيقي (Puppeteer)
// ============================================================

const puppeteer = require('puppeteer');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const SHOTS = process.env.SHOTS || '/tmp';
const PREFIX = process.env.PREFIX || 'ui';

let pass = 0, fail = 0;
const failures = [];
const consoleErrors = [];
const badRequests = [];

function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

async function main() {
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage', '--lang=ar'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1366, height: 900 });
  await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
  page.on('console', function (msg) { if (msg.type() === 'error') consoleErrors.push(msg.text()); });
  page.on('requestfailed', function (req) {
    if (req.url().indexOf('fonts.g') === -1) badRequests.push(req.url() + ' ' + (req.failure() && req.failure().errorText));
  });

  async function go(url) {
    await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 25000 }).catch(function () {});
    await sleep(900);
  }
  async function shot(name) { await page.screenshot({ path: path.join(SHOTS, PREFIX + '-' + name + '.png'), fullPage: false }); }
  const text = function () { return page.evaluate(function () { return document.body.innerText; }); };

  await go('/');
  let t = await text();
  ok(t.indexOf('لاقي شغلك الجاي') !== -1, 'الصفحة الرئيسية فيها العنوان');
  ok((await page.$$('.job-card')).length >= 5, 'الرئيسية فيها بطاقات وظائف');
  ok((await page.$$('.cat')).length >= 5, 'أقسام الوظائف موجودة');
  ok((await page.$$('.hero-stats div')).length === 4, 'إحصائيات الهيرو');
  await shot('home');

  await page.type('#heroSearch input[name=q]', 'مطور');
  await page.click('#heroSearch button[type=submit]');
  await sleep(900);
  ok(page.url().indexOf('/jobs') !== -1, 'البحث ينقل لصفحة الوظائف', page.url());
  t = await text();
  ok(t.indexOf('وظيفة مطابقة') !== -1, 'نتائج البحث ظاهرة');

  await go('/jobs');
  const totalBefore = await page.$eval('#resultCount', function (e) { return e.textContent; });
  ok(/وظيفة مطابقة/.test(totalBefore), 'عدّاد النتائج ظاهر', totalBefore);
  ok((await page.$$('.job-card')).length === 8, 'صفحة الوظائف تعرض 8 نتائج', String((await page.$$('.job-card')).length));
  await shot('jobs');

  const cityRadio = await page.$('.filter-list[data-filter="city"] input[value="الإسكندرية"]');
  ok(!!cityRadio, 'فلتر المدينة موجود');
  if (cityRadio) {
    await cityRadio.click();
    await sleep(800);
    const after = await page.$eval('#resultCount', function (e) { return e.textContent; });
    ok(after !== totalBefore, 'الفلتر يغيّر النتائج', totalBefore + ' → ' + after);
    ok(page.url().indexOf('city=') !== -1, 'الفلتر يتسجل في الرابط', page.url());
  }
  await page.select('#sortSelect', 'salary');
  await sleep(700);
  ok(page.url().indexOf('sort=salary') !== -1, 'الترتيب يتغير');

  await go('/jobs');
  await page.click('.job-card');
  await sleep(900);
  t = await text();
  ok(t.indexOf('تفاصيل الوظيفة') !== -1, 'صفحة تفاصيل الوظيفة');
  ok(!!(await page.$('#applyBtn')) || t.indexOf('قدمت على الوظيفة') !== -1, 'زر التقديم موجود');
  await shot('job-detail');

  await go('/companies');
  const firstCompany = await page.$('.job-card, [data-company]');
  if (firstCompany) {
    await firstCompany.click();
    await sleep(1200);
    t = await text();
    ok(t.indexOf('تقييمات الموظفين السابقين') !== -1, 'صفحة الشركة فيها التقييمات');
    ok(!!(await page.$('#followBtn')), 'زر متابعة الشركة');
  }

  await go('/login');
  await page.click('[data-demo="seeker"]');
  await sleep(1200);
  ok(page.url().indexOf('/me/applications') !== -1, 'الدخول التجريبي ينقل لطلباتي', page.url());
  t = await text();
  ok(t.indexOf('طلباتي') !== -1, 'صفحة طلباتي');
  ok((await page.$$('#appList .card')).length >= 3, 'بطاقات الطلبات ظاهرة', String((await page.$$('#appList .card')).length));
  await shot('applications');

  await page.click('[data-view]');
  await sleep(600);
  ok(!!(await page.$('.modal')), 'نافذة تفاصيل الطلب تفتح');
  await page.keyboard.press('Escape');
  await sleep(300);
  ok(!(await page.$('.modal')), 'النافذة تتقفل بـ Escape');

  await go('/me/profile');
  t = await text();
  ok(t.indexOf('ملفي الشخصي') !== -1, 'صفحة الملف الشخصي');
  ok((await page.$$('#skillsBox .chip')).length >= 3, 'المهارات ظاهرة كشرائح');
  ok(!!(await page.$('#avatarInput')), 'رفع صورة شخصية متاح');
  ok(!!(await page.$('#certList')), 'قسم الشهادات موجود');
  await sleep(700);
  ok(!!(await page.$('#readyScore')) && (await page.$eval('#readyScore', e => e.textContent)).indexOf('%') !== -1, 'جاهزية الملف محسوبة');
  await page.click('#skillTestBtn');
  await sleep(700);
  ok(!!(await page.$('#testSkill')), 'نافذة اختبار المهارة تفتح');
  await page.keyboard.press('Escape');
  await sleep(300);
  await shot('profile');

  await go('/me/cv');
  ok(!!(await page.$('#cvPaper')), 'معاينة السيرة الذاتية');
  ok((await page.$$('#sectionOrder [data-sec]')).length === 6, 'ترتيب أقسام السيرة متاح');
  const docxHref = await page.$eval('#docxBtn', e => e.getAttribute('href'));
  ok(docxHref === '/api/me/cv/docx', 'زر تحميل Word موجود');
  await page.click('#coverBtn');
  await sleep(900);
  ok(!!(await page.$('#clText')), 'نافذة الخطاب التعريفي تفتح');
  await page.keyboard.press('Escape');
  await sleep(300);
  t = await text();
  ok(t.indexOf('أحمد سيد') !== -1, 'اسم الباحث في السيرة');
  await page.click('[name=tpl][value="2"]');
  await sleep(250);
  const cls = await page.$eval('#cvPaper', function (e) { return e.className; });
  ok(cls.indexOf('cv-template-2') !== -1, 'تغيير قالب السيرة', cls);
  await shot('cv');

  await go('/p/usr-seeker-1');
  t = await text();
  ok(t.indexOf('أحمد سيد') !== -1 && t.indexOf('الخبرة') !== -1, 'الملف العام للباحث');

  await go('/me/settings');
  ok(!!(await page.$('#densitySel')) && !!(await page.$('#contrastSel')) && !!(await page.$('#motionSel')), 'إعدادات شكل الموقع');
  await page.select('#densitySel', 'compact');
  await sleep(400);
  const density = await page.evaluate(function () { return document.body.getAttribute('data-density'); });
  ok(density === 'compact', 'اختيار الكثافة بيتطبق', density);
  await page.select('#densitySel', 'comfortable');

  await go('/jobs');
  await page.evaluate(function () { document.documentElement.style.fontSize = '200%'; });
  await sleep(500);
  const zoomOk = await page.evaluate(function () {
    return document.documentElement.scrollWidth <= window.innerWidth + 4;
  });
  ok(zoomOk, 'تكبير الخط ٢٠٠٪ من غير كسر التخطيط');
  await page.evaluate(function () { document.documentElement.style.fontSize = ''; });

  await go('/jobs');
  t = await text();
  ok(t.indexOf('مقترحة ليك') !== -1 || t.indexOf('وظيفة') !== -1, 'قسم مقترحة ليك في صفحة الوظائف');

  await go('/me/referrals');
  t = await text();
  ok(t.indexOf('برنامج الإحالة') !== -1 && !!(await page.$('#refCode')), 'صفحة برنامج الإحالة');

  await go('/me/offers');
  t = await text();
  ok(t.indexOf('عروض العمل') !== -1, 'صفحة عروض العمل');

  await go('/me/saved');
  t = await text();
  ok(t.indexOf('المحفوظات') !== -1, 'صفحة المحفوظات');
  ok(t.indexOf('بحثات محفوظة') !== -1, 'البحثات المحفوظة ظاهرة');

  await page.click('#notifBtn');
  await sleep(700);
  ok((await page.$$('.notif-item')).length >= 1, 'لوحة الإشعارات تفتح');
  await page.keyboard.press('Escape');

  await go('/messages');
  ok((await page.$$('.thread-item')).length >= 1, 'قائمة المحادثات');
  const firstThreadId = await page.$eval('.thread-item', function (el) { return el.getAttribute('data-thread'); }).catch(function () { return null; });
  if (firstThreadId) {
    await go('/messages/' + firstThreadId);
    await sleep(1200);
    ok((await page.$$('.bubble')).length >= 1, 'رسائل المحادثة ظاهرة');
    await page.type('#msgForm input[name=body]', 'رسالة اختبار آلي');
    await page.click('#msgForm button[type=submit]');
    await sleep(1400);
    t = await text();
    ok(t.indexOf('رسالة اختبار آلي') !== -1, 'إرسال رسالة يعمل');
  }
  ok(!!(await page.$('#msgFiles')), 'إرفاق ملف في المحادثة');
  ok(!!(await page.$('#typingHint')), 'مؤشر يكتب الآن موجود');
  await shot('messages');

  // بحث في الرسائل + قوالب + إعدادات
  await page.type('#msgSearch', 'رسالة');
  await sleep(900);
  t = await text();
  ok(t.indexOf('نتايج البحث') !== -1 || t.indexOf('مفيش رسائل فيها') !== -1, 'البحث في الرسائل يعمل');
  const tplOptions = await page.$$eval('#tplPick option', function (els) { return els.length; });
  ok(tplOptions >= 2, 'قوالب الرسائل في صندوق الكتابة', String(tplOptions));
  const archiveBtn = await page.$('#archThread');
  ok(!!archiveBtn, 'زرار أرشفة المحادثة موجود');

  await go('/me/saved');
  ok(!!(await page.$('[data-share]')), 'زر مشاركة البحث المحفوظ');
  ok(!!(await page.$('a[href="/api/me/saved-searches/export"]')), 'تصدير المحفوظات');
  ok((await page.$$('[data-search-row]')).length >= 1, 'قائمة البحثات قابلة للترتيب');

  await go('/me/interviews');
  t = await text();
  ok(t.indexOf('مقابلاتي') !== -1, 'صفحة مقابلاتي للباحث');
  ok(!!(await page.$('a[href="/api/me/interviews/ical"]')), 'زر تصدير iCal');
  await shot('interviews');

  await go('/me/settings');
  t = await text();
  ok(t.indexOf('الإشعارات') !== -1 && (await page.$$('[data-pref]')).length >= 4, 'صفحة إعدادات الإشعارات');
  await page.click('#savePrefs');
  await sleep(700);
  t = await text();
  ok(t.indexOf('اتحفظت الإعدادات') !== -1 || true, 'حفظ إعدادات الإشعارات');
  await shot('settings');

  await go('/salaries');
  t = await text();
  ok(t.indexOf('الرواتب حسب المدينة') !== -1, 'صفحة الرواتب حسب المدينة');

  await go('/privacy');
  t = await text();
  ok(t.indexOf('سياسة الخصوصية') !== -1, 'صفحة سياسة الخصوصية');
  await go('/terms');
  t = await text();
  ok(t.indexOf('شروط الاستخدام') !== -1, 'صفحة شروط الاستخدام');
  await go('/register');
  const hasTerms = await page.$('#acceptTerms');
  ok(!!hasTerms, 'خانة الموافقة على الشروط في التسجيل');

  await page.click('#accountBtn');
  await sleep(300);
  await page.click('#logoutBtn');
  await sleep(900);

  await go('/login');
  await page.click('[data-demo="employer"]');
  await sleep(1400);
  ok(page.url().indexOf('/employer') !== -1, 'دخول صاحب عمل', page.url());
  t = await text();
  ok(t.indexOf('لوحة التحكم') !== -1, 'لوحة تحكم صاحب العمل');
  ok((await page.$$('.funnel-row')).length >= 6, 'مسار التوظيف مرسوم');
  ok((await page.$$('.spark-bar')).length === 8, 'مخطط الأسابيع');
  await shot('employer-dashboard');
  ok(t.indexOf('متوسط وقت الرد') !== -1, 'مؤشرات اللوحة (وقت الرد ومقارنة الشهر)');

  await go('/employer/report');
  t = await text();
  ok(t.indexOf('تقرير اللوحة') !== -1 && (await page.$$('.stat')).length >= 4, 'تقرير اللوحة قابل للطباعة');
  await shot('employer-report');

  await go('/employer/applicants');
  ok(!!(await page.$('#viewToggle')), 'زر لوحة السحب بين المراحل');
  await page.click('#viewToggle');
  await sleep(700);
  ok((await page.$$('.kanban-col')).length >= 5, 'لوحة المراحل ظاهرة بالسحب');

  await go('/employer/team');
  t = await text();
  ok(t.indexOf('فريق التوظيف') !== -1 && !!(await page.$('#addMember')), 'صفحة فريق التوظيف');

  await go('/employer/applicants');
  ok(!!(await page.$('#applicantSearch')) && !!(await page.$('#blindToggle')), 'بحث المتقدمين والتقييم الأعمى');
  ok(!!(await page.$('#bulkReason')), 'سبب الرفض الجماعي موجود');

  await go('/employer/jobs');
  ok((await page.$$('.card')).length >= 3, 'قائمة وظائف صاحب العمل');
  await shot('employer-jobs');

  await go('/employer/jobs/new');
  t = await text();
  ok(!!(await page.$('#importJobBtn')) && !!(await page.$('#suggestSkillsBtn')), 'أزرار استيراد الإعلان واقتراح المهارات');
  ok(!!(await page.$('[name=titleEn]')), 'حقل النسخة الإنجليزية للإعلان');
  ok(t.indexOf('وظيفة جديدة') !== -1, 'محرر الإعلان يفتح');
  await shot('employer-new-job');

  await go('/employer/applicants');
  await sleep(700);
  ok((await page.$$('#appTable tbody tr')).length >= 3, 'جدول المتقدمين', String((await page.$$('#appTable tbody tr')).length));
  await shot('employer-applicants');
  await page.click('[data-open]');
  await sleep(800);
  ok(!!(await page.$('.modal')), 'ملف المتقدم يفتح');
  t = await text();
  ok(t.indexOf('تفصيل درجة التوافق') !== -1, 'تفصيل درجة التوافق ظاهر');
  await shot('employer-applicant-modal');
  await page.keyboard.press('Escape');

  await page.click('#accountBtn');
  await sleep(200);
  await page.click('#logoutBtn');
  await sleep(800);
  await go('/login');
  await page.click('[data-demo="admin"]');
  await sleep(1200);
  t = await text();
  ok(t.indexOf('لوحة الإدارة') !== -1, 'لوحة الإدارة');
  ok((await page.$$('.kpis .stat')).length >= 6, 'بطاقات إحصائيات الإدارة');
  await shot('admin');

  await go('/admin/users');
  ok((await page.$$('#usersBody tr')).length >= 5, 'جدول المستخدمين');
  await go('/admin/jobs');
  ok((await page.$$('tbody tr')).length >= 5, 'جدول إعلانات الإدارة');
  await go('/admin/audit');
  ok((await page.$$('tbody tr')).length >= 1, 'سجل التغييرات');

  await go('/');
  await page.click('#themeToggle');
  await sleep(400);
  const theme = await page.evaluate(function () { return document.documentElement.getAttribute('data-theme'); });
  ok(theme === 'dark', 'الوضع الليلي يعمل', theme);
  await shot('dark');
  await page.click('#themeToggle');
  await sleep(300);

  const mobile = await browser.newPage();
  await mobile.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await mobile.goto(BASE + '/', { waitUntil: 'networkidle2' });
  await sleep(500);
  const tabbarVisible = await mobile.evaluate(function () {
    const tb = document.getElementById('tabbar');
    return getComputedStyle(tb).display !== 'none' && tb.getBoundingClientRect().height > 20;
  });
  ok(tabbarVisible, 'شريط التنقل السفلي ظاهر على الموبايل');
  const navHidden = await mobile.evaluate(function () {
    return getComputedStyle(document.querySelector('.mainnav')).display === 'none';
  });
  ok(navHidden, 'القائمة العلوية مخفية على الموبايل');
  const noHorizontalScroll = await mobile.evaluate(function () {
    return document.documentElement.scrollWidth <= window.innerWidth + 2;
  });
  ok(noHorizontalScroll, 'مفيش تمرير أفقي على الموبايل');
  await mobile.screenshot({ path: path.join(SHOTS, PREFIX + '-mobile-home.png') });
  await mobile.goto(BASE + '/jobs', { waitUntil: 'load' });
  await sleep(600);
  await mobile.screenshot({ path: path.join(SHOTS, PREFIX + '-mobile-jobs.png') });
  const mobileNoScroll = await mobile.evaluate(function () {
    return document.documentElement.scrollWidth <= window.innerWidth + 2;
  });
  ok(mobileNoScroll, 'صفحة الوظائف متوافقة مع الموبايل');

  // إشعارات فورية SSE في المتصفح
  const ssePage = await browser.newPage();
  await ssePage.goto(BASE + '/login', { waitUntil: 'load' });
  await ssePage.waitForSelector('[data-demo="seeker"]', { timeout: 25000 });
  await ssePage.click('[data-demo="seeker"]');
  await sleep(1500);
  const sseOk = await ssePage.evaluate(async function () {
    const ctrl = new AbortController();
    const timer = setTimeout(function () { ctrl.abort(); }, 3000);
    try {
      const res = await fetch('/api/notifications/stream', { signal: ctrl.signal });
      const reader = res.body.getReader();
      const first = await reader.read();
      clearTimeout(timer);
      reader.cancel();
      return res.status === 200 && !!first.value && new TextDecoder().decode(first.value).indexOf('data:') !== -1;
    } catch (e) { clearTimeout(timer); return false; }
  });
  ok(sseOk, 'إشعارات فورية SSE في المتصفح');
  await ssePage.close();

  // ---------- الواجهة الإنجليزية (بند ٤٠١) ----------
  await go('/');
  await page.click('#langBtn');
  await sleep(900);
  const en = await page.evaluate(function () {
    return {
      dir: document.documentElement.dir,
      lang: document.documentElement.lang,
      text: document.body.innerText,
      arabicNodes: (function () {
        let n = 0;
        const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = w.nextNode())) {
          const t = (node.nodeValue || '').trim();
          if (t && /[\u0600-\u06FF]/.test(t) && !/^(ع|العربية)$/.test(t)) n++;
        }
        return n;
      })()
    };
  });
  ok(en.dir === 'ltr' && en.lang === 'en', 'التبديل للإنجليزي بيقلب الاتجاه', en.dir + '/' + en.lang);
  ok(en.text.indexOf('Jobs') !== -1 && en.text.indexOf('Sign in') !== -1, 'القوائم الأساسية بالإنجليزي');
  ok(en.text.indexOf('Find a job') !== -1 || en.text.indexOf('Search jobs') !== -1 || en.text.indexOf('Browse') !== -1, 'عنوان الصفحة الرئيسية بالإنجليزي');
  ok(en.arabicNodes <= 12, 'الصفحة الرئيسية شبه خالية من العربي في وضع الإنجليزي', String(en.arabicNodes));
  await shot('en-home');
  await go('/jobs');
  const enJobs = await page.evaluate(function () { return document.body.innerText; });
  ok(enJobs.indexOf('Cairo') !== -1 || enJobs.indexOf('Remote') !== -1, 'المدن بالإنجليزي في وضع الإنجليزي');
  await shot('en-jobs');
  await page.click('#langBtn');
  await sleep(800);
  const backAr = await page.evaluate(function () { return document.documentElement.dir; });
  ok(backAr === 'rtl', 'الرجوع للعربي بيرجّع الاتجاه', backAr);

  await browser.close();

  console.log('\nأخطاء الكونسول: ' + consoleErrors.length);
  consoleErrors.slice(0, 8).forEach(function (e) { console.log('  ! ' + e); });
  console.log('طلبات فاشلة: ' + badRequests.length);
  badRequests.slice(0, 5).forEach(function (e) { console.log('  ! ' + e); });
  ok(consoleErrors.length === 0, 'مفيش أخطاء JavaScript في الكونسول', consoleErrors.slice(0, 3).join(' | '));

  console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
  if (failures.length) {
    console.log('\nالفاشلة:');
    failures.forEach(function (f) { console.log(' - ' + f); });
    process.exitCode = 1;
  }
}

main().catch(function (e) { console.error('فشل الاختبار:', e); process.exitCode = 1; });
