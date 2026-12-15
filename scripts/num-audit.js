// num-audit.js — أي رقم جاي من جسم طلب لازم يعدّي على toNum/readNum،
// مش Number() خام، عشان العربي-هندي ما يتحوّلش صفر في سكوت.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'lib');
const RE = /(Number|parseInt|parseFloat)\(\s*(body|b|ctx\.body|req\.body)\b/;
let bad = 0, scanned = 0;
fs.readdirSync(ROOT).filter(f => f.endsWith('.js')).forEach(function (f) {
  const lines = fs.readFileSync(path.join(ROOT, f), 'utf8').split('\n');
  lines.forEach(function (l, i) {
    scanned++;
    if (!RE.test(l)) return;
    if (/num-ok/.test(l)) return;
    bad++;
    console.log('X ' + f + ':' + (i + 1) + ' ' + l.trim().slice(0, 110));
  });
});
if (bad) { console.log('unescaped request-body numbers: ' + bad); process.exit(1); }
console.log('request-body numbers: ' + scanned + ' lines scanned, zero raw Number()');
