// ============================================================
// format.js — تنسيق الأرقام وصيغ العدد في العربي
// موديول مستقل عشان i18n-keys تستخدمه من غير دورة استيراد مع core.js
// ============================================================

// مطابقة العدد للمعدود في العربي: 1 مفرد، 2 مثنى، 3–10 جمع، 11+ مفرد.
export function arPick(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const m = v % 100;
  if (m === 2) return two;
  if (m >= 3 && m <= 10) return few;
  return one;
}

// الكلمة بس (للعدّادات اللي الرقم فيها في عنصر لوحده)
export function arNoun(n, one, two, few) {
  return arPick(n, one, two, few);
}

// نظام أرقام واحد في كل التطبيق: عربي-هندي (٠١٢٣٤٥٦٧٨٩) في كل نص عربي ظاهر.
// الاستثناء الوحيد: أرقام التليفون والروابط والأكواد وأي حاجة المستخدم بيكتبها أو بينسخها.
const AR_DIGITS = ['\u0660', '\u0661', '\u0662', '\u0663', '\u0664', '\u0665', '\u0666', '\u0667', '\u0668', '\u0669'];

// بيحوّل أي أرقام لاتينية جوه نص لأرقام عربي-هندية (والنقطة العشرية لـ«٫»).
export function toArDigits(s) {
  // النقطة بتتحوّل للفاصلة العشرية العربية بس لو بين رقمين — غير كده دي نقطة آخر جملة
  return String(s)
    .replace(/([0-9])\.([0-9])/g, '$1\u0000$2')
    .replace(/[0-9]/g, function (d) { return AR_DIGITS[+d]; })
    .replace(/\u0000/g, '\u066B');
}

const AR_GROUP = '\u066C';   // فاصل الآلاف العربي «٬»
const AR_DEC = '\u066B';     // الفاصلة العشرية العربية «٫»

export function fmtNum(n) {
  const v = Number(n);
  if (!isFinite(v)) return AR_DIGITS[0];
  if (Math.abs(v) >= 1e15) return toArDigits(v.toExponential(2));
  // من ١٠٠٠٠ وطالع: فاصل آلاف عشان الراتب يتقرأ بلمحة. أربع خانات تفضل زي ما هي.
  if (Number.isInteger(v) && Math.abs(v) >= 10000) {
    const sign = v < 0 ? '-' : '';
    const groups = String(Math.abs(v)).replace(/\B(?=(\d{3})+(?!\d))/g, AR_GROUP);
    return sign + toArDigits(groups);
  }
  return toArDigits(String(v));
}

// عكس الاتجاه: المستخدم بيكتب ٣ أو ١٥٬٠٠٠ على كيبورد عربي — بنفهمها زي اللاتيني
export function parseNum(x) {
  const s = String(x == null ? '' : x)
    .replace(/[\u0660-\u0669]/g, function (d) { return String(d.charCodeAt(0) - 0x0660); })
    .replace(/[\u06F0-\u06F9]/g, function (d) { return String(d.charCodeAt(0) - 0x06F0); })
    .replace(/[\u066C\u066B,\s]/g, function (d) { return d === '\u066B' ? '.' : ''; });
  if (s === '' || s === '.' || s === '-') return NaN;
  return Number(s);
}

// الرقم + الكلمة
export function arPhrase(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const form = String(arPick(v, one, two, few));
  // لو الصيغة نفسها فيها مكان للرقم ({n}) نحطه مكانه — من غير كده «3 {n} عروض» بتظهر على الشاشة
  if (form.indexOf('{n}') !== -1) return form.replace('{n}', fmtNum(v));
  // واحد واتنين من غير رقم: «دقيقة»، «يومين»
  if (v === 1 || v === 2) return form;
  return fmtNum(v) + ' ' + form;
}
