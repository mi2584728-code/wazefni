// num-test.js — تأكيد إن أي شكل رقمي جاي من عميل بيتحوّل لرقم صح قبل التخزين.
const { toNum } = require('../lib/num');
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
if (!isNaN(Number('\u0665\u0660\u0660\u0660\u0660'))) { bad++; console.log('NOTE Number() now parses Arabic-Indic'); }
if (bad) { console.log('failed ' + bad + ' of ' + cases.length); process.exit(1); }
console.log('boundary numbers: ' + cases.length + ' cases ok');
