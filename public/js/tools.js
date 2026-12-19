/* أدوات الباحث عن عمل — كل الحسابات على الجهاز، ومفيش أي بيانات بتتبعت للسيرفر. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'wazefni.tools.v1';
  var saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || '{}'); } catch (e) { saved = {}; }
  var applications = saved.applications || [];

  function store() {
    saved.applications = applications;
    try { localStorage.setItem(KEY, JSON.stringify(saved)); } catch (e) { /* ignore */ }
  }

  /* 1) فحص السيرة */
  var CV_CHECKS = [
    { key: 'contact', label: 'وسيلة تواصل (إيميل أو موبايل)', test: function (t) { return /[\w.+-]+@[\w-]+\.[\w.]+|01[0-9]{9}/.test(t); }, points: 20 },
    { key: 'length', label: 'طول مناسب (٦٠٠ حرف على الأقل)', test: function (t) { return t.length >= 600; }, points: 15 },
    { key: 'numbers', label: 'أرقام وإنجازات قابلة للقياس', test: function (t) { return /[0-9]/.test(t); }, points: 15 },
    { key: 'skills', label: 'قسم مهارات', test: function (t) { return /مهار|skills|تقنيات|أدوات/i.test(t); }, points: 15 },
    { key: 'experience', label: 'خبرة أو مشاريع', test: function (t) { return /خبر|عمل|مشروع|experience|project/i.test(t); }, points: 15 },
    { key: 'education', label: 'تعليم أو شهادات', test: function (t) { return /تعليم|جامعة|بكالوريوس|شهادة|education|university/i.test(t); }, points: 10 },
    { key: 'verbs', label: 'أفعال إنجاز (طوّرت، قدت، بنيت)', test: function (t) { return /طوّرت|طورت|قدت|بنيت|أدرت|نفذت|led|built|managed|developed/i.test(t); }, points: 10 }
  ];

  $('cv-go').onclick = function () {
    var text = $('cv-text').value || '';
    if (text.trim().length < 50) { $('cv-out').innerHTML = '<p class="bad">الصق نص السيرة الأول.</p>'; return; }
    var score = 0;
    var lines = CV_CHECKS.map(function (check) {
      var pass = check.test(text);
      if (pass) score += check.points;
      return '<div>' + (pass ? '<span class="ok">✓</span>' : '<span class="bad">✗</span>') + ' ' + check.label +
        ' <span class="pillx">' + check.points + '</span></div>';
    }).join('');
    $('cv-out').innerHTML = '<div class="score">' + score + ' / 100</div>' + lines +
      '<p class="h" style="margin-top:8px">' + (score >= 80 ? 'السيرة قوية — راجع الصياغة بس.' : score >= 50 ? 'محترمة، ناقصها عناصر مهمة فوق.' : 'محتاجة شغل قبل ما تبعت.') + '</p>';
  };

  /* 2) الصافي */
  function net() {
    var gross = Number($('net-gross').value) || 0;
    var ins = Number($('net-ins').value) || 0;
    var tax = Number($('net-tax').value) || 0;
    var insValue = gross * (ins / 100);
    var taxValue = (gross - insValue) * (tax / 100);
    var netValue = gross - insValue - taxValue;
    $('net-out').innerHTML = '<div>التأمينات: <b>' + Math.round(insValue).toLocaleString('en-US') + ' ج.م</b></div>' +
      '<div>الضريبة التقديرية: <b>' + Math.round(taxValue).toLocaleString('en-US') + ' ج.م</b></div>' +
      '<div>الصافي الشهري: <b>' + Math.round(netValue).toLocaleString('en-US') + ' ج.م</b></div>' +
      '<p class="h">أرقام استرشادية — الشرائح الفعلية بتتغير حسب القانون وملفك الضريبي.</p>';
  }
  ['net-gross', 'net-ins', 'net-tax'].forEach(function (id) { $(id).oninput = net; });
  net();

  /* 3) مقارنة */
  function compare() {
    var a = { salary: Number($('cmp-a-salary').value) || 0, travel: Number($('cmp-a-travel').value) || 0, ins: Number($('cmp-a-ins').value) || 0 };
    var b = { salary: Number($('cmp-b-salary').value) || 0, travel: Number($('cmp-b-travel').value) || 0, ins: Number($('cmp-b-ins').value) || 0 };
    function score(offer) {
      var travelCost = offer.travel * 22 * 120; /* ساعتين مواصلات × ٢٢ يوم × قيمة الساعة التقريبية */
      return offer.salary * 12 + offer.ins * 600 - travelCost;
    }
    var sa = score(a), sb = score(b);
    var winner = sa === sb ? 'العرضين متقاربين' : (sa > sb ? 'العرض الأول أحسن' : 'العرض التاني أحسن');
    $('cmp-out').innerHTML = '<div>قيمة العرض الأول السنوية التقديرية: <b>' + Math.round(sa).toLocaleString('en-US') + '</b></div>' +
      '<div>قيمة العرض التاني السنوية التقديرية: <b>' + Math.round(sb).toLocaleString('en-US') + '</b></div>' +
      '<div class="score" style="font-size:18px">' + winner + '</div>' +
      '<p class="h">الحساب بيخصم قيمة وقت المواصلات ويزوّد وزن التأمين الصحي.</p>';
  }
  ['cmp-a-salary', 'cmp-b-salary', 'cmp-a-travel', 'cmp-b-travel', 'cmp-a-ins', 'cmp-b-ins'].forEach(function (id) { $(id).oninput = compare; });
  compare();

  /* 4) رسالة تقديم */
  $('cl-go').onclick = function () {
    var role = $('cl-role').value || 'الوظيفة';
    var company = $('cl-company').value || 'الشركة';
    var years = Number($('cl-years').value) || 0;
    var text = 'السلام عليكم،\n\nأنا مهتم بوظيفة ' + role + ' في ' + company + '. ' +
      (years > 0 ? 'عندي ' + years + ' سنة خبرة ' : '') +
      'في نفس المجال، واشتغلت على مهام قريبة من اللي مكتوب في الإعلان.\n\n' +
      'أقدر أضيف قيمة من أول شهر: متابعة دقيقة للتفاصيل، تسليم في المواعيد، وتعلّم سريع لأدوات جديدة.\n\n' +
      'السيرة الذاتية مرفقة، وأنا متاح لمقابلة في أي وقت مناسب.\n\nشكرًا،\n[اسمك]';
    $('cl-out').innerHTML = '<textarea rows="9" id="cl-text">' + text + '</textarea>' +
      '<button class="btn btn-ghost" id="cl-copy" style="margin-top:6px">انسخ الرسالة</button>';
    $('cl-copy').onclick = function () {
      var box = $('cl-text');
      box.select();
      document.execCommand('copy');
      $('cl-copy').textContent = 'اتنسخت ✓';
    };
  };

  /* 5) أسئلة المقابلة */
  var QUESTIONS = [
    ['حدّثني عن نفسك.', 'خد دقيقة: الحاضر، والخبرة المرتبطة بالوظيفة، وليه الوظيفة دي.'],
    ['إيه أكبر مشكلة واجهتها في شغل؟', 'استخدم STAR: الموقف، المهمة، اللي عملته، النتيجة بالأرقام.'],
    ['ليه عايز تشتغل معانا؟', 'اربط بمنتج أو مشروع للشركة وعرفته قبل المقابلة.'],
    ['إيه نقط ضعفك؟', 'اختار نقطة حقيقية + الخطوة اللي بتعملها لتحسينها.'],
    ['إزاي بتتعامل مع الديدلاين الضيق؟', 'مثال: ترتيب أولويات، تقسيم المهام، تواصل مبكر مع الفريق.'],
    ['إيه آخر حاجة اتعلمتها؟', 'حاجة قريبة من الوظيفة، مع مثال عملي.'],
    ['إزاي بتتعامل مع زميل صعب؟', 'ركز على الحل والتواصل، مش الشكوى.'],
    ['إيه توقعاتك للراتب؟', 'قول نطاق مبني على بحثك في السوق واذكر إنك مرن.'],
    ['عندك أسئلة لنا؟', 'اسأل عن أول ٣ شهور، وشكل النجاح في الدور، وفريق العمل.'],
    ['ليه سبت شغلك القديم؟', 'سبب إيجابي: نمو، تخصص، أو فرصة أقرب لأهدافك.'],
    ['إزاي بتنظم شغلك اليومي؟', 'اذكر أدوات أو طريقة واضحة (قائمة مهام، أولويات أسبوعية).'],
    ['إيه اللي بيميزك عن باقي المتقدمين؟', 'مزيج مهارة + تجربة محددة + دليل (مشروع أو رقم).']
  ];
  $('iq-next').onclick = function () {
    var pick = QUESTIONS[Math.floor(Math.random() * QUESTIONS.length)];
    $('iq-out').innerHTML = '<div style="font-weight:700;font-size:15px">' + pick[0] + '</div><p class="h">' + pick[1] + '</p>';
  };
  $('iq-next').click();

  /* 6) توافق الوظيفة */
  $('mt-go').onclick = function () {
    var job = ($('mt-job').value || '').toLowerCase();
    var skills = ($('mt-skills').value || '').toLowerCase().split(/[,،\n]/).map(function (s) { return s.trim(); }).filter(Boolean);
    if (!job || !skills.length) { $('mt-out').innerHTML = '<p class="bad">اكتب وصف الوظيفة ومهاراتك.</p>'; return; }
    var present = skills.filter(function (s) { return job.indexOf(s) !== -1; });
    var missing = skills.filter(function (s) { return job.indexOf(s) === -1; });
    var percent = Math.round((present.length / skills.length) * 100);
    $('mt-out').innerHTML = '<div class="score">' + percent + '%</div>' +
      '<div>مهارات موجودة في الإعلان: ' + (present.map(function (s) { return '<span class="pillx">' + s + '</span>'; }).join('') || '—') + '</div>' +
      '<div style="margin-top:6px">مهاراتك اللي مش مذكورة: ' + (missing.map(function (s) { return '<span class="pillx">' + s + '</span>'; }).join('') || '—') + '</div>' +
      '<p class="h">لو نسبة كبيرة من مهاراتك مش مذكورة، غالبًا الإعلان مش متوافق معاك أو محتاج تعدّل صياغة سيرتك.</p>';
  };

  /* 7) متتبع التقديمات */
  function paintApplications() {
    $('ap-out').innerHTML = applications.length
      ? '<table><thead><tr><th>الشركة</th><th>الوظيفة</th><th>الحالة</th><th></th></tr></thead><tbody>' +
        applications.map(function (row, index) {
          return '<tr><td>' + row.company + '</td><td>' + row.role + '</td><td>' + row.status + '</td>' +
            '<td><button class="btn btn-ghost" data-del="' + index + '" style="padding:2px 8px">حذف</button></td></tr>';
        }).join('') + '</tbody></table>'
      : '<p class="h">لسه مسجلتش أي تقديم.</p>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-del]'), function (button) {
      button.onclick = function () {
        applications.splice(Number(button.getAttribute('data-del')), 1);
        store();
        paintApplications();
      };
    });
  }
  $('ap-add').onclick = function () {
    var company = $('ap-company').value.trim();
    var role = $('ap-role').value.trim();
    if (!company || !role) return;
    applications.push({ company: company, role: role, status: $('ap-status').value, at: new Date().toISOString().slice(0, 10) });
    $('ap-company').value = '';
    $('ap-role').value = '';
    store();
    paintApplications();
  };
  $('ap-csv').onclick = function () {
    var rows = [['الشركة', 'الوظيفة', 'الحالة', 'التاريخ']].concat(applications.map(function (r) { return [r.company, r.role, r.status, r.at]; }));
    var text = '\ufeff' + rows.map(function (r) { return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(','); }).join('\r\n');
    var blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'applications.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  };
  paintApplications();

  /* 8) الإشعار */
  function notice() {
    var start = $('np-date').value;
    var days = Number($('np-days').value) || 30;
    if (!start) { $('np-out').innerHTML = '<p class="h">اختار تاريخ الإشعار.</p>'; return; }
    var last = new Date(start + 'T12:00:00');
    last.setDate(last.getDate() + days);
    var next = new Date(last.getTime());
    next.setDate(next.getDate() + 1);
    $('np-out').innerHTML = '<div>آخر يوم عمل: <b>' + last.toLocaleDateString('ar-EG') + '</b></div>' +
      '<div>تقدر تبدأ الشغل الجديد من: <b>' + next.toLocaleDateString('ar-EG') + '</b></div>';
  }
  ['np-date', 'np-days'].forEach(function (id) { $(id).oninput = notice; });
  notice();

  /* 9) الخبرة */
  function experience() {
    var start = $('ex-start').value;
    if (!start) { $('ex-out').innerHTML = '<p class="h">اختار تاريخ البداية.</p>'; return; }
    var from = new Date(start + 'T12:00:00');
    var now = new Date();
    var months = (now.getFullYear() - from.getFullYear()) * 12 + (now.getMonth() - from.getMonth());
    if (now.getDate() < from.getDate()) months -= 1;
    months = Math.max(0, months);
    $('ex-out').innerHTML = '<div>خبرتك: <b>' + Math.floor(months / 12) + ' سنة و ' + (months % 12) + ' شهر</b></div>' +
      '<p class="h">استخدم الرقم ده في السيرة والمقابلة بدل تقدير تقريبي.</p>';
  }
  $('ex-start').oninput = experience;
  experience();

  /* 10) خطة الأسبوع */
  $('plan-go').onclick = function () {
    var plan = [
      ['السبت', 'حدّث السيرة + افحصها بالأداة رقم ١'],
      ['الأحد', 'اعمل قائمة ١٥ شركة مستهدفة'],
      ['الاثنين', 'قدّم على ٥ وظائف برسالة مخصصة'],
      ['الثلاثاء', 'راجع أسئلة المقابلة بصوت عالي'],
      ['الأربعاء', 'قدّم على ٥ وظائف تانية'],
      ['الخميس', 'تابع الردود وسجّلها في متتبع التقديمات'],
      ['الجمعة', 'راجع الأسبوع وحدّد تعديل واحد للسيرة']
    ];
    $('plan-out').innerHTML = '<table><tbody>' + plan.map(function (row) {
      return '<tr><td><b>' + row[0] + '</b></td><td>' + row[1] + '</td><td>☐</td></tr>';
    }).join('') + '</tbody></table>';
  };
})();
