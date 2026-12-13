// ============================================================
// i18n-keys.js — نصوص الواجهة الثابتة بمفاتيح (عربي + إنجليزي)
// القاعدة: النص الثابت بيتكتب هنا بمفتاح، ومش بيتكتب جوّه الصفحة.
// الترجمة الإنجليزية متوقفة مؤقتًا (زرار EN مقفول) — العربي هو اللي بيظهر،
// والإنجليزي جاهز في نفس المكان لما الزرار يرجع.
// ============================================================
import { fmtNum, arPhrase } from './format.js';

export const STRINGS = {
  // ---------- الشركات ----------
  'companies.title': { ar: 'الشركات', en: 'Companies' },
  'companies.company': { ar: ['شركة', 'شركتين', 'شركات'], en: ['company', 'companies'] },
  'companies.jobsPublished': { ar: ['وظيفة منشورة', 'وظيفتين منشورتين', 'وظائف منشورة'], en: ['published job', 'published jobs'] },
  'companies.jobChip': { ar: ['وظيفة', 'وظيفتين', 'وظائف'], en: ['job', 'jobs'] },
  'companies.searchPlaceholder': { ar: 'دوّر باسم الشركة أو المجال', en: 'Search by company or industry' },
  'companies.sortJobs': { ar: 'الأكثر وظائف', en: 'Most jobs' },
  'companies.sortName': { ar: 'أبجدي', en: 'A to Z' },
  'companies.hiringNow': { ar: 'بتوظف دلوقتي', en: 'Hiring now' },
  'companies.onlyHiring': { ar: 'بتوظف دلوقتي بس', en: 'hiring now only' },
  'companies.count': { ar: 'الظاهر {shown} من {total}', en: 'Showing {shown} of {total}' },
  'companies.searchLabel': { ar: 'بحث «{q}»', en: 'search "{q}"' },
  'companies.following': { ar: 'بتتابعها', en: 'Following' },
  'companies.verified': { ar: 'موثقة', en: 'Verified' },
  'companies.lastJob': { ar: 'آخر وظيفة نُشرت {when}', en: 'Last job posted {when}' },
  'companies.empty': { ar: 'مفيش شركة تطابق البحث', en: 'No company matches your search' },
  'companies.clearSearch': { ar: 'امسح البحث', en: 'Clear search' },
  // في الوضع الإنجليزي: محتوى الشركات عربي، فبيتقال للقاريء بصراحة
  'companies.contentNote': { ar: '', en: 'Company descriptions are in Arabic' },

  // ---------- لوحة صاحب العمل ----------
  'emp.dashboard': { ar: 'لوحة التحكم', en: 'Dashboard' },
  'emp.yourCompany': { ar: 'شركتك', en: 'Your company' },
  'emp.companyPage': { ar: 'صفحة الشركة', en: 'Company page' },
  'emp.newJob': { ar: 'وظيفة جديدة', en: 'New job' },
  'emp.kpi.published': { ar: 'وظائف منشورة', en: 'Published jobs' },
  'emp.kpi.jobsTotal': { ar: ['إعلان في الإجمالي', 'إعلانين في الإجمالي', 'إعلانات في الإجمالي'], en: ['ad in total', 'ads in total'] },
  'emp.kpi.applicants': { ar: 'إجمالي المتقدمين', en: 'Total applicants' },
  'emp.kpi.thisWeek': { ar: '{n} هذا الأسبوع', en: '{n} this week' },
  'emp.kpi.interviews': { ar: 'مقابلات', en: 'Interviews' },
  'emp.kpi.hired': { ar: 'تعيينات', en: 'Hires' },
  'emp.kpi.views': { ar: 'مشاهدات الإعلانات', en: 'Job views' },
  'emp.kpi.avgScore': { ar: 'متوسط التوافق', en: 'Average match' },
  'emp.funnel.title': { ar: 'مسار التوظيف', en: 'Hiring funnel' },
  'emp.funnel.sub': { ar: 'من التقديم للتعيين', en: 'From application to hire' },
  'emp.weeks.title': { ar: 'طلبات آخر 8 أسابيع', en: 'Applications in the last 8 weeks' },
  'emp.weeks.oldest': { ar: 'الأقدم', en: 'Oldest' },
  'emp.weeks.thisWeek': { ar: 'هذا الأسبوع', en: 'This week' },
  'emp.perf.title': { ar: 'أداء الإعلانات', en: 'Job performance' },
  'emp.perf.all': { ar: 'كل الوظائف', en: 'All jobs' },
  'emp.th.job': { ar: 'الوظيفة', en: 'Job' },
  'emp.th.status': { ar: 'الحالة', en: 'Status' },
  'emp.th.views': { ar: 'مشاهدات', en: 'Views' },
  'emp.th.applicants': { ar: 'متقدمين', en: 'Applicants' },
  'emp.th.shortlisted': { ar: 'قائمة مختصرة', en: 'Shortlisted' },
  'emp.th.hired': { ar: 'تعيينات', en: 'Hires' },
  'emp.th.rate': { ar: 'تحويل', en: 'Conversion' },
  'emp.th.action': { ar: 'الإجراء', en: 'Action' },
  'emp.status.published': { ar: 'منشورة', en: 'Published' },
  'emp.status.draft': { ar: 'مسودة', en: 'Draft' },
  'emp.status.closed': { ar: 'مقفولة', en: 'Closed' },
  'emp.viewApplicants': { ar: 'عرض المتقدمين', en: 'View applicants' },
  'emp.noJobs': { ar: 'مفيش إعلانات بعد', en: 'No jobs yet' },
  'emp.top.title': { ar: 'أفضل المتقدمين', en: 'Top applicants' },
  'emp.top.all': { ar: 'كل المتقدمين', en: 'All applicants' },
  'emp.top.empty': { ar: 'مفيش متقدمين لسه', en: 'No applicants yet' },
  'emp.ins.monthApplicants': { ar: 'متقدمين الشهر ده', en: 'Applicants this month' },
  'emp.ins.vsLastMonth': { ar: '{delta} عن الشهر اللي فات', en: '{delta} vs last month' },
  'emp.ins.goal': { ar: 'هدف الشهر: {n} تعيين', en: 'Monthly goal: {n} hires' },
  'emp.ins.setGoal': { ar: 'حدد هدف شهري للتعيينات', en: 'Set a monthly hiring goal' },
  'emp.ins.avgResponse': { ar: 'متوسط وقت الرد', en: 'Average response time' },
  'emp.ins.hours': { ar: ['ساعة', 'ساعتين', 'ساعات'], en: ['hour', 'hours'] },
  'emp.ins.basedOn': { ar: 'محسوب على {n}', en: 'Based on {n}' },
  'emp.ins.responded': { ar: ['طلب اترد عليه', 'طلبين اترد عليهم', 'طلبات اترد عليها'], en: ['replied application', 'replied applications'] },
  'emp.ins.stale': { ar: 'إعلانات محتاجة متابعة', en: 'Jobs needing follow-up' },
  'emp.ins.staleWaiting': { ar: ['متقدم مستني', 'متقدمين مستنيين', 'متقدمين مستنيين'], en: ['applicant waiting', 'applicants waiting'] },
  'emp.ins.staleOldest': { ar: '، أقدمهم {n}', en: ', oldest {n}' },
  'emp.ins.days': { ar: ['يوم', 'يومين', 'أيام'], en: ['day', 'days'] },
  'emp.ins.allGood': { ar: 'كل الإعلانات متتابعة كويس.', en: 'All jobs are up to date.' },
  'emp.report': { ar: 'تقرير اللوحة (طباعة / PDF)', en: 'Dashboard report (print / PDF)' },
  'emp.goal.title': { ar: 'هدف شهري للتعيينات', en: 'Monthly hiring goal' },
  'emp.goal.label': { ar: 'عدد التعيينات اللي مستهدفها الشهر ده', en: 'How many hires you are targeting this month' },
  'emp.goal.save': { ar: 'حفظ الهدف', en: 'Save goal' },
  'emp.goal.saved': { ar: 'اتحفظ الهدف', en: 'Goal saved' },
  'common.cancel': { ar: 'إلغاء', en: 'Cancel' },

  // ---------- مراحل مسار التوظيف ----------
  // ترتيب العربي: [مفرد، مثنى، جمع]
  'funnel.applied': { ar: ['طلب', 'طلبان', 'طلبات'], en: ['application', 'applications'] },
  'funnel.screening': { ar: ['مراجعة أولية', 'مراجعتان أوليتان', 'مراجعات أولية'], en: ['screening review', 'screening reviews'] },
  'funnel.shortlisted': { ar: ['قائمة مختصرة', 'قائمتان مختصرتان', 'قوائم مختصرة'], en: ['shortlist', 'shortlists'] },
  'funnel.interview': { ar: ['مقابلة', 'مقابلتان', 'مقابلات'], en: ['interview', 'interviews'] },
  'funnel.offer': { ar: ['عرض عمل', 'عرضان', 'عروض عمل'], en: ['offer', 'offers'] },
  'funnel.hired': { ar: ['تعيين', 'تعيينان', 'تعيينات'], en: ['hire', 'hires'] },

  // ---------- وظائفي ----------
  'emp.jobs.title': { ar: 'وظائفي', en: 'My jobs' },
  'emp.jobs.counts': { ar: '{published} منشورة · {draft} مسودة · {closed} مقفولة', en: '{published} published · {draft} draft · {closed} closed' },
  'emp.jobs.tabAll': { ar: 'الكل', en: 'All' },
  'emp.jobs.tabPublished': { ar: 'منشورة', en: 'Published' },
  'emp.jobs.tabDraft': { ar: 'مسودات', en: 'Drafts' },
  'emp.jobs.tabClosed': { ar: 'مقفولة', en: 'Closed' },
  'emp.jobs.emptyTitle': { ar: 'مفيش إعلانات هنا', en: 'No jobs here' },
  'emp.jobs.emptyAction': { ar: 'انشر أول وظيفة', en: 'Post your first job' },
  'emp.jobs.salaryTbd': { ar: 'الراتب حسب الخبرة', en: 'Salary depends on experience' },
  'emp.jobs.applicantChip': { ar: ['متقدم', 'متقدمين', 'متقدمين'], en: ['applicant', 'applicants'] },
  'emp.jobs.viewsChip': { ar: '{n} مشاهدة', en: '{n} views' },
  'emp.jobs.applicants': { ar: 'المتقدمون', en: 'Applicants' },
  'emp.jobs.edit': { ar: 'تعديل', en: 'Edit' },
  'emp.jobs.close': { ar: 'إغلاق الإعلان', en: 'Close job' },
  'emp.jobs.publish': { ar: 'نشر', en: 'Publish' },
  'emp.jobs.duplicate': { ar: 'نسخ', en: 'Duplicate' },
  'emp.jobs.delete': { ar: 'حذف', en: 'Delete' },
  'emp.jobs.confirmCloseTitle': { ar: 'إغلاق الإعلان', en: 'Close job' },
  'emp.jobs.confirmCloseBody': { ar: 'الإعلان هيتشال من القايمة العامة ومش هيقبل تقديمات جديدة. تقدر ترجّعه للنشر في أي وقت.', en: 'The job will be removed from the public list and will stop accepting applications. You can republish it any time.' },
  'emp.jobs.confirmCloseOk': { ar: 'إغلاق', en: 'Close' },
  'emp.jobs.closedToast': { ar: 'اتقفل الإعلان', en: 'Job closed' },
  'emp.jobs.publishedToast': { ar: 'اتنشر الإعلان', en: 'Job published' },
  'emp.jobs.dupToast': { ar: 'تم إنشاء نسخة مسودة', en: 'Draft copy created' },
  'emp.jobs.confirmDeleteTitle': { ar: 'حذف الإعلان', en: 'Delete job' },
  'emp.jobs.confirmDeleteBody': { ar: 'لو فيه متقدمين، الإعلان هيتقفل بدل ما يتمسح.', en: 'If it has applicants, the job will be closed instead of deleted.' },
  'emp.jobs.confirmDeleteOk': { ar: 'حذف', en: 'Delete' },
  'emp.jobs.deletedToast': { ar: 'تم الحذف', en: 'Deleted' },

  // ---------- مراحل الطلب ----------
  'stage.applied': { ar: 'تم التقديم', en: 'Applied' },
  'stage.screening': { ar: 'مراجعة أولية', en: 'Screening' },
  'stage.shortlisted': { ar: 'قائمة مختصرة', en: 'Shortlisted' },
  'stage.interview': { ar: 'مقابلة', en: 'Interview' },
  'stage.offer': { ar: 'عرض عمل', en: 'Offer' },
  'stage.hired': { ar: 'تم التعيين', en: 'Hired' },
  'stage.rejected': { ar: 'مرفوض', en: 'Rejected' },
  'stage.withdrawn': { ar: 'مسحوب', en: 'Withdrawn' },

  // ---------- المتقدمون ----------
  'emp.app.title': { ar: 'المتقدمون', en: 'Applicants' },
  'emp.app.countLine': { ar: '{n} — {hint}', en: '{n} — {hint}' },
  'emp.app.hintScore': { ar: 'مرتبين بدرجة التوافق', en: 'sorted by match score' },
  'emp.app.hintRating': { ar: 'مرتبين بالتقييم', en: 'sorted by rating' },
  'emp.app.hintNew': { ar: 'مرتبين بالأحدث', en: 'sorted by newest' },
  'emp.app.applicantChip': { ar: ['متقدم', 'متقدمين', 'متقدمين'], en: ['applicant', 'applicants'] },
  'emp.app.boardView': { ar: 'لوحة بالسحب', en: 'Board view' },
  'emp.app.tableView': { ar: 'عرض جدول', en: 'Table view' },
  'emp.app.export': { ar: 'تصدير الفرز (CSV)', en: 'Export shortlist (CSV)' },
  'emp.app.allJobs': { ar: 'كل الوظائف', en: 'All jobs' },
  'emp.app.allStages': { ar: 'كل المراحل', en: 'All stages' },
  'emp.app.searchPlaceholder': { ar: 'ابحث بالاسم أو المهارة', en: 'Search by name or skill' },
  'emp.app.minScorePlaceholder': { ar: 'أقل توافق %', en: 'Min match %' },
  'emp.app.blind': { ar: 'تقييم أعمى', en: 'Blind screening' },
  'emp.app.starredOnly': { ar: 'المميزون فقط', en: 'Starred only' },
  'emp.app.sortScore': { ar: 'الأعلى توافقاً', en: 'Best match' },
  'emp.app.sortRating': { ar: 'الأعلى تقييماً', en: 'Highest rated' },
  'emp.app.sortNew': { ar: 'الأحدث', en: 'Newest' },
  'emp.app.selected': { ar: 'محدد', en: 'selected' },
  'emp.app.moveStage': { ar: 'نقل إلى مرحلة...', en: 'Move to stage...' },
  'emp.app.reasonPlaceholder': { ar: 'سبب (للرفض مثلاً)', en: 'Reason (e.g. rejection)' },
  'emp.app.apply': { ar: 'تطبيق', en: 'Apply' },
  'emp.app.compareSelected': { ar: 'قارن المحددين', en: 'Compare selected' },
  'emp.app.thApplicant': { ar: 'المتقدم', en: 'Applicant' },
  'emp.app.thJob': { ar: 'الوظيفة', en: 'Job' },
  'emp.app.thSource': { ar: 'المصدر', en: 'Source' },
  'emp.app.thMatch': { ar: 'التوافق', en: 'Match' },
  'emp.app.thStage': { ar: 'المرحلة', en: 'Stage' },
  'emp.app.thRating': { ar: 'التقييم', en: 'Rating' },
  'emp.app.thApplied': { ar: 'التقديم', en: 'Applied' },
  'emp.app.empty': { ar: 'مفيش متقدمين بالفلاتر دي', en: 'No applicants match these filters' },
  'emp.app.openProfile': { ar: 'ملف', en: 'Profile' },
  'emp.app.openPage': { ar: 'صفحة', en: 'Page' },
  'emp.app.pickTwo': { ar: 'اختار متقدمين اتنين على الأقل', en: 'Pick at least two applicants' },
  'emp.app.pickTwoTitle': { ar: 'اختار متقدمين اتنين على الأقل', en: 'Pick at least two applicants' },
  'emp.app.compareTitle': { ar: 'افتح المقارنة في صفحة', en: 'Open the comparison page' },
  'emp.app.pickStage': { ar: 'اختار المرحلة الأول', en: 'Pick a stage first' },
  'emp.app.updatedToast': { ar: 'تم تحديث {n}', en: 'Updated {n}' },
  'emp.app.skippedToast': { ar: ' وتخطي {n}', en: ' and skipped {n}' },
  'emp.app.requestChip': { ar: ['طلب', 'طلبين', 'طلبات'], en: ['application', 'applications'] },
  'emp.app.movedToast': { ar: 'اتنقل المتقدم لـ {stage}', en: 'Applicant moved to {stage}' },
  'emp.app.boardMatch': { ar: '{n}% توافق', en: '{n}% match' },
  'emp.app.blindOn': { ar: 'التقييم الأعمى اتفعّل', en: 'Blind screening enabled' },
  'emp.app.blindOff': { ar: 'التقييم الأعمى اتقفل', en: 'Blind screening disabled' },

  // ---------- ملف المتقدم (مودال) ----------
  'emp.m.title': { ar: 'ملف المتقدم', en: 'Applicant profile' },
  'emp.m.techAnswer': { ar: 'حل الاختبار التقني', en: 'Technical test answer' },
  'emp.m.years': { ar: ['سنة خبرة', 'سنتين خبرة', 'سنوات خبرة'], en: ['year of experience', 'years of experience'] },
  'emp.m.match': { ar: 'توافق', en: 'match' },
  'emp.m.breakdown': { ar: 'تفصيل درجة التوافق', en: 'Match score breakdown' },
  'emp.m.partSkills': { ar: 'المهارات', en: 'Skills' },
  'emp.m.partYears': { ar: 'الخبرة', en: 'Experience' },
  'emp.m.partEducation': { ar: 'المؤهل', en: 'Education' },
  'emp.m.partLocation': { ar: 'المدينة', en: 'Location' },
  'emp.m.partProfile': { ar: 'اكتمال الملف', en: 'Profile completeness' },
  'emp.m.matched': { ar: 'مهارات متطابقة', en: 'Matched skills' },
  'emp.m.missing': { ar: 'مهارات ناقصة', en: 'Missing skills' },
  'emp.m.none': { ar: 'لا شيء', en: 'None' },
  'emp.m.bio': { ar: 'نبذة', en: 'About' },
  'emp.m.experience': { ar: 'الخبرة', en: 'Experience' },
  'emp.m.education': { ar: 'التعليم', en: 'Education' },
  'emp.m.cover': { ar: 'الرسالة التعريفية', en: 'Cover letter' },
  'emp.m.coverNone': { ar: 'لا يوجد', en: 'None' },
  'emp.m.now': { ar: 'الآن', en: 'Present' },
  'emp.m.answers': { ar: 'إجابات الأسئلة', en: 'Question answers' },
  'emp.m.myRating': { ar: 'تقييمي', en: 'My rating' },
  'emp.m.starred': { ar: '★ مميز', en: '★ Starred' },
  'emp.m.star': { ar: '☆ تمييز', en: '☆ Star' },
  'emp.m.notes': { ar: 'ملاحظات داخلية', en: 'Internal notes' },
  'emp.m.saveNotes': { ar: 'حفظ الملاحظات', en: 'Save notes' },
  'emp.m.moveStage': { ar: 'نقل المرحلة', en: 'Move stage' },
  'emp.m.finalStage': { ar: 'المرحلة النهائية', en: 'Final stage' },
  'emp.m.cv': { ar: 'السيرة الذاتية', en: 'CV' },
  'emp.m.message': { ar: 'مراسلة', en: 'Message' },
  'emp.m.schedule': { ar: 'تحديد مقابلة', en: 'Schedule interview' },
  'emp.m.timeline': { ar: 'المسار', en: 'Timeline' },
  'emp.m.ratedToast': { ar: 'تم التقييم', en: 'Rating saved' },
  'emp.m.notesToast': { ar: 'تم حفظ الملاحظات', en: 'Notes saved' },
  'emp.m.movedToast': { ar: 'تم النقل إلى: {stage}', en: 'Moved to: {stage}' },
  'emp.m.interviewTitle': { ar: 'تحديد مقابلة', en: 'Schedule interview' },
  'emp.m.when': { ar: 'الميعاد', en: 'When' },
  'emp.m.kind': { ar: 'النوع', en: 'Type' },
  'emp.m.online': { ar: 'أونلاين', en: 'Online' },
  'emp.m.onsite': { ar: 'في المكتب', en: 'On site' },
  'emp.m.linkLabel': { ar: 'الرابط أو العنوان', en: 'Link or address' },
  'emp.m.notesLabel': { ar: 'ملاحظات', en: 'Notes' },
  'emp.m.save': { ar: 'تحديد', en: 'Schedule' },
  'emp.m.interviewToast': { ar: 'تم تحديد المقابلة', en: 'Interview scheduled' }
};

let lang = 'ar';

export function setLang(l) {
  lang = l === 'en' ? 'en' : 'ar';
}

export function getLang() {
  return lang;
}

function fill(tpl, vars) {
  if (!vars) return tpl;
  return String(tpl).replace(/\{(\w+)\}/g, function (m, k) {
    return Object.prototype.hasOwnProperty.call(vars, k) ? String(vars[k]) : m;
  });
}

// نص ثابت بمفتاح
export function t(key, vars) {
  const e = STRINGS[key];
  if (!e) return key; // مفتاح ناقص = بنشوفه على الشاشة بدل ما يختفي
  const v = e[lang];
  const s = Array.isArray(v) ? v[0] : v;
  return fill(s, vars);
}

// الكلمة لوحدها بصيغة معيّنة: 'one' مفرد، 'two' مثنى (عربي)، 'few' جمع.
// للعدّادات اللي الرقم فيها بيتكتب برّا الكلمة (زي مسار التوظيف).
export function noun(key, form) {
  const e = STRINGS[key];
  if (!e) return key;
  if (lang === 'en') return form === 'one' ? e.en[0] : e.en[1];
  return form === 'one' ? e.ar[0] : form === 'two' ? e.ar[1] : e.ar[2];
}

// نص بعدد: بياخد صيغ الجمع الصح للغة (عربي: مفرد/مثنى/جمع، إنجليزي: مفرد/جمع)
export function tPlural(key, n) {
  const e = STRINGS[key];
  if (!e) return key;
  const v = Math.abs(Math.trunc(Number(n) || 0));
  if (lang === 'en') {
    const f = e.en;
    return fmtNum(v) + ' ' + (v === 1 ? f[0] : (f[1] || f[0]));
  }
  const f = e.ar;
  return arPhrase(v, f[0], f[1], f[2]);
}
