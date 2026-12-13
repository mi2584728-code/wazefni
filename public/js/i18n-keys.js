// ============================================================
// i18n-keys.js — نصوص الواجهة الثابتة بمفاتيح (عربي + إنجليزي)
// القاعدة: النص الثابت بيتكتب هنا بمفتاح، ومش بيتكتب جوّه الصفحة.
// الترجمة الإنجليزية متوقفة مؤقتًا (زرار EN مقفول) — العربي هو اللي بيظهر،
// والإنجليزي جاهز في نفس المكان لما الزرار يرجع.
// ============================================================
import { fmtNum, arPhrase } from './core.js';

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
  'emp.kpi.thisWeek': { ar: '+{n} هذا الأسبوع', en: '+{n} this week' },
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
  'common.cancel': { ar: 'إلغاء', en: 'Cancel' }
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
