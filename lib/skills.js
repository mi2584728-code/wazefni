// ============================================================
// skills.js — بنك أسئلة اختبار المهارات (6 مهارات × 4 أسئلة)
// الأسئلة بتُعرض بدون الإجابات الصح، والتصحيح على السيرفر.
// ============================================================

const BANK = {
  react: {
    label: 'React',
    questions: [
      { q: 'إيه اللي بيخلّي React يعيد رسم المكوّن؟', options: ['تغيير الحالة أو الخصائص', 'إعادة تحميل الصفحة', 'تغيير ملف CSS', 'فتح أدوات المطور'], answer: 0 },
      { q: 'الـ hook المناسب لجلب بيانات عند أول تحميل؟', options: ['useEffect', 'useMemo', 'useRef', 'useContext'], answer: 0 },
      { q: 'الـ key في القوائم بيستخدم في إيه؟', options: ['تمييز العناصر بين الرسمات', 'ترتيب العناصر أبجدياً', 'تحديد اللون', 'إضافة أنيميشن'], answer: 0 },
      { q: 'إزاي نمرر دالة من الأب للابن؟', options: ['كخاصية (prop)', 'بمتغير عام', 'بملف JSON', 'مش ممكن'], answer: 0 }
    ]
  },
  javascript: {
    label: 'JavaScript',
    questions: [
      { q: 'الفرق بين let و const؟', options: ['const مش بيتغير ربطها', 'let ثابت', 'مفيش فرق', 'const أسرع'], answer: 0 },
      { q: 'نتيجة typeof null؟', options: ['"object"', '"null"', '"undefined"', '"boolean"'], answer: 0 },
      { q: 'الدالة اللي بتنفذ كود بعد تأخير؟', options: ['setTimeout', 'setInterval', 'requestAnimationFrame', 'console.log'], answer: 0 },
      { q: 'الـ Promise بيتعامل مع إيه؟', options: ['عمليات غير متزامنة', 'تنسيق النصوص', 'تخزين الملفات', 'رسم الصفحة'], answer: 0 }
    ]
  },
  sql: {
    label: 'SQL',
    questions: [
      { q: 'أمر جلب البيانات من جدول؟', options: ['SELECT', 'INSERT', 'UPDATE', 'DELETE'], answer: 0 },
      { q: 'لربط جدولين بشرط؟', options: ['JOIN', 'GROUP BY', 'ORDER BY', 'LIMIT'], answer: 0 },
      { q: 'لحساب عدد الصفوف؟', options: ['COUNT(*)', 'SUM(*)', 'AVG(*)', 'MAX(*)'], answer: 0 },
      { q: 'لفلترة النتائج بعد التجميع؟', options: ['HAVING', 'WHERE', 'LIMIT', 'OFFSET'], answer: 0 }
    ]
  },
  python: {
    label: 'Python',
    questions: [
      { q: 'نوع البيانات اللي مش بيتغير؟', options: ['tuple', 'list', 'dict', 'set'], answer: 0 },
      { q: 'قراءة ملف بشكل آمن؟', options: ['with open(...) as f', 'open(...).read()', 'file = open(...)', 'import file'], answer: 0 },
      { q: 'الدالة لطول القائمة؟', options: ['len()', 'size()', 'count()', 'length()'], answer: 0 },
      { q: 'الـ list comprehension بيعمل إيه؟', options: ['يبني قائمة من تكرار', 'يحذف القائمة', 'يرتب القائمة', 'يطبع القائمة'], answer: 0 }
    ]
  },
  excel: {
    label: 'Excel',
    questions: [
      { q: 'دالة البحث عن قيمة في عمود؟', options: ['VLOOKUP', 'SUM', 'AVERAGE', 'CONCAT'], answer: 0 },
      { q: 'تثبيت صف عند التمرير؟', options: ['Freeze Panes', 'Wrap Text', 'Merge', 'Filter'], answer: 0 },
      { q: 'لجمع بشرط؟', options: ['SUMIF', 'SUM', 'COUNT', 'MAX'], answer: 0 },
      { q: 'لتحويل نص لتاريخ؟', options: ['DATEVALUE', 'TEXT', 'LEFT', 'TRIM'], answer: 0 }
    ]
  },
  figma: {
    label: 'Figma',
    questions: [
      { q: 'الـ Component بيفيد في إيه؟', options: ['إعادة استخدام عنصر متكرر', 'تصدير الصور', 'رسم الأيقونات', 'تغيير اللغة'], answer: 0 },
      { q: 'Auto Layout بيعمل إيه؟', options: ['يرتب العناصر تلقائياً', 'يغير الألوان', 'يصدّر PDF', 'يضيف تعليقات'], answer: 0 },
      { q: 'الـ Prototype بيستخدم في إيه؟', options: ['محاكاة تفاعل الشاشات', 'كتابة الكود', 'إدارة النسخ', 'قياس الأداء'], answer: 0 },
      { q: 'الـ Variant بيفيد في إيه؟', options: ['حالات مختلفة للمكوّن', 'تصدير الأصول', 'مشاركة الملف', 'إضافة خطوط'], answer: 0 }
    ]
  }
};

function publicQuestions(skill) {
  const entry = BANK[skill];
  if (!entry) return null;
  return entry.questions.map(function (q, i) {
    return { id: i, text: q.q, options: q.options };
  });
}

function grade(skill, answers) {
  const entry = BANK[skill];
  if (!entry) return null;
  let correct = 0;
  entry.questions.forEach(function (q, i) {
    if (Number(answers[i]) === q.answer) correct++;
  });
  const score = Math.round((correct / entry.questions.length) * 100);
  return { correct: correct, total: entry.questions.length, score: score, passed: score >= 75 };
}

function skills() {
  return Object.keys(BANK).map(function (k) { return { skill: k, label: BANK[k].label, questions: BANK[k].questions.length }; });
}

module.exports = { BANK, publicQuestions, grade, skills };
