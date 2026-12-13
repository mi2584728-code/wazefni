// مطابقة العدد للمعدود في العربي: 1 مفرد، 2 مثنى، 3–10 جمع، 11+ مفرد.
function pick(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const m = v % 100;
  if (m === 2) return two;
  if (m >= 3 && m <= 10) return few;
  return one;
}

// الكلمة بس
function noun(n, one, two, few) { return pick(n, one, two, few); }

// الرقم + الكلمة
function phrase(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  return v + ' ' + pick(v, one, two, few);
}

module.exports = { noun: noun, phrase: phrase };
