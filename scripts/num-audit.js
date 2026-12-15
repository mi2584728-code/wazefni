// num-audit.js — أي رقم جاي من جسم طلب لازم يعدّي على toNum/readNum،
// مش Number() خام، عشان العربي-هندي ما يتحوّلش صفر في سكوت.
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..', 'lib');
const RE = /(Number|parseInt|parseFloat)\(\s*(body|b|ctx\.body|req\.body)\b/;
// الاسم ممكن يكون متسمّى حاجة تانية (p = ctx.body.parsed مثلاً)، فالفحص لازم يلاحق الأسماء المستعارة كمان
const ALIAS = /(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*[^;\n]*\b(?:ctx\.body|req\.body|body)\b/;
let bad = 0, scanned = 0;
fs.readdirSync(ROOT).filter(f => f.endsWith('.js')).forEach(function (f) {
  const src = fs.readFileSync(path.join(ROOT, f), 'utf8');
  const lines = src.split('\n');
  const aliases = [];
  lines.forEach(function (l) {
    const m = l.match(ALIAS);
    if (!m) return;
    if (['body', 'b', 'req', 'ctx', 'res', 'store', 'db'].indexOf(m[1]) !== -1) return;
    // اسم متاخد من المخزن (db./store.) مش جسم طلب
    if (/\b(db|store)\s*\./.test(l)) return;
    aliases.push(m[1]);
  });
  const reAlias = aliases.length
    ? new RegExp('(Number|parseInt|parseFloat)\\(\\s*(' + aliases.join('|') + ')[.\\[]')
    : null;
  lines.forEach(function (l, i) {
    scanned++;
    const hit = RE.test(l) || (reAlias && reAlias.test(l));
    if (!hit) return;
    if (/num-ok/.test(l)) return;
    bad++;
    console.log('X ' + f + ':' + (i + 1) + ' ' + l.trim().slice(0, 110));
  });
});
if (bad) { console.log('unescaped request-body numbers: ' + bad); process.exit(1); }
console.log('request-body numbers: ' + scanned + ' lines scanned, zero raw Number()');
