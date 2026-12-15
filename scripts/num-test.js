// num-test.js — تأكيد إن أي شكل رقمي جاي من عميل بيتحوّل لرقم صح قبل التخزين.
const { toNum, readNum } = require('../lib/num');
const cases = [
  ['15000', 15000], ['\u0665\u0660\u0660\u0660\u0660', 50000], ['\u0661\u0665\u066C\u0660\u0660\u0660', 15000],
  ['\u0666\u0665\u066C\u0660\u0660\u0660', 65000], ['\u0662\u066B\u0665', 2.5], ['0', 0], ['', 0],
  [null, 0], ['abc', 0], [15000, 15000], ['\u0663', 3]
];
let bad = 0;
cases.forEach(function (c) {
  const got = toNum(c[0]);
  if (got !== c[1]) { bad++; console.log('FAIL toNum(' + JSON.stringify(c[0]) + ') = ' + got + ' expected ' + c[1]); }
});

// readNum: الحقل الغايب بياخد الافتراضي، واللي اتبعت ومش رقم بيرجع invalid عشان الطلب يترفض بـ400.
const readCases = [
  [{}, 'x', { dflt: 0 }, true, 0],
  [{ x: '\u0665\u0660\u0660\u0660\u0660' }, 'x', { dflt: 0 }, true, 50000],
  [{ x: '' }, 'x', { dflt: 7 }, true, 7],
  [{ x: 'abc' }, 'x', { dflt: 0 }, false, null],
  [{ x: 'abc' }, 'x', {}, false, null]
];
readCases.forEach(function (c) {
  const r = readNum(c[0], c[1], c[2]);
  const ok = c[3] ? (r.ok === true && r.value === c[4]) : (r.ok === false && r.invalid === true);
  if (!ok) { bad++; console.log('FAIL readNum(' + JSON.stringify(c[0]) + ') = ' + JSON.stringify(r)); }
});

if (!isNaN(Number('\u0665\u0660\u0660\u0660\u0660'))) { bad++; console.log('NOTE Number() now parses Arabic-Indic'); }
if (bad) { console.log('failed ' + bad + ' of ' + cases.length); process.exit(1); }
console.log('boundary numbers: ' + (cases.length + readCases.length) + ' cases ok');
