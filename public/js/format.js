// ============================================================
// format.js — تنسيق الأرقام وصيغ العدد في العربي
// موديول مستقل عشان i18n-keys تستخدمه من غير دورة استيراد مع core.js
// ============================================================

// مطابقة العدد للمعدود في العربي: 1 مفرد، 2 مثنى، 3–10 جمع، 11+ مفرد.
export function arPick(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  // صفر بياخد صيغة الجمع: «0 متقدم واحد» كانت بتطلع على الشاشة قبل كده
  if (v === 0) return few;
  const m = v % 100;
  if (m === 2) return two;
  if (m >= 3 && m <= 10) return few;
  return one;
}

// الكلمة بس (للعدّادات اللي الرقم فيها في عنصر لوحده)
export function arNoun(n, one, two, few) {
  return arPick(n, one, two, few);
}

// نظام أرقام واحد في كل التطبيق: لاتيني بفاصلة آلاف (الرواتب والعدادات والفلاتر كلها).
export function fmtNum(n) {
  const v = Number(n);
  if (!isFinite(v)) return '0';
  return v.toLocaleString('en-US');
}

// الرقم + الكلمة
export function arPhrase(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const form = String(arPick(v, one, two, few));
  // لو الصيغة نفسها فيها مكان للرقم ({n}) نحطه مكانه — من غير كده «3 {n} عروض» بتظهر على الشاشة
  if (form.indexOf('{n}') !== -1) return form.replace('{n}', fmtNum(v));
  // واحد واتنين من غير رقم: «دقيقة»، «يومين»
  if (v === 1 || v === 2) return form;
  // من 11 وطالع العربي بياخد الاسم المفرد من غير «واحد»: «11 متقدم» مش «11 متقدم واحد»
  if (v >= 11) return fmtNum(v) + ' ' + form.replace(/\s*واحد$/, '');
  return fmtNum(v) + ' ' + form;
}
