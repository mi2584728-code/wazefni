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
  'companies.contentNote': { ar: '', en: 'Company descriptions are in Arabic' }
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
