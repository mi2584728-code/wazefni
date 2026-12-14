// مسح ثابت: أي مستمع كليك بيعمل طلب تعديل (POST/PATCH/PUT/DELETE) ومافيهوش توست = زرار بيعدّل من غير رسالة.
const fs = require('fs');
const path = require('path');
const DIR = path.join(__dirname, '..', 'public', 'js');
const files = fs.readdirSync(DIR).filter((f) => f.endsWith('.js'));
const out = [];
for (const f of files) {
  const src = fs.readFileSync(path.join(DIR, f), 'utf8');
  const re = /addEventListener\('click',\s*(?:async\s*)?function\s*\([^)]*\)\s*\{/g;
  let m;
  while ((m = re.exec(src))) {
    // اقف على نهاية البلوك بموازنة الأقواس
    let i = m.index + m[0].length - 1;
    let depth = 0;
    let body = '';
    for (; i < src.length; i++) {
      const ch = src[i];
      if (ch === '{') depth++;
      else if (ch === '}') { depth--; if (depth === 0) { body = src.slice(m.index, i + 1); break; } }
    }
    if (!body) continue;
    const mutates = /api\([^)]*method:\s*'(POST|PATCH|PUT|DELETE)'/.test(body);
    if (!mutates) continue;
    if (/toast\(/.test(body)) continue;
    const line = src.slice(0, m.index).split('\n').length;
    const label = (body.match(/ui\('([a-z.]+)'\)|t\('([a-z.]+)'\)/) || [])[1] || '';
    out.push(f + ':' + line + (label ? ' [' + label + ']' : ''));
  }
}
if (out.length) {
  console.log('مستمعات بتعدّل من غير توست: ' + out.length);
  out.forEach((x) => console.log('  ✗ ' + x));
  process.exit(1);
}
console.log('كل مستمعات التعديل فيها توست.');
