// plural-check.js — كل مفتاح جمع بيتقاس على ٠ ١ ٢ ٣ ٩ ١١ (مش رقم واحد)
// القاعدة: العربي فيه مفرد/مثنى/جمع، وأي دالة جمع بتقرا مصفوفة لازم تتقاس على الحالات كلها.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3123';
const COUNTS = [0, 1, 2, 3, 9, 11, 100];
function verdict(line) {
  const run = process.env.RUN_ID ? process.env.RUN_ID + '|' : '';
  const out = run + (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  const res = await p.evaluate(async (counts) => {
    const m = await import('/js/i18n-keys.js');
    const pluralKeys = Object.keys(m.STRINGS).filter(function (k) { return Array.isArray(m.STRINGS[k].ar); });
    const rows = [];
    pluralKeys.forEach(function (k) {
      const ar = counts.map(function (n) { return m.tPlural(k, n); });
      const arEn = counts.map(function (n) { return m.STRINGS[k].ar ? true : false; });
      const en = counts.map(function (n) { return m.STRINGS[k].en.length; });
      // لازم: ٠ = جمع، ١ = مفرد (من غير رقم أو برقم)، ٢ = مثنى مختلف عن المفرد، ٣ و٩ = جمع
      const forms = m.STRINGS[k].ar;
      // بنقارن الكلمة بس (بعد شيل الأرقام) عشان ٣ و٩ نفس الجمع برقمين مختلفين
      // بنشيل الرقم ومكان الرقم ({n}) — الصيغة ممكن تحط الرقم في نص الجملة مش في أولها
      const nounOf = function (x) { return String(x).replace(/\{n\}/g, '').replace(/[0-9\u0660-\u0669]/g, '').replace(/\s+/g, ' ').trim(); };
      const n0 = nounOf(ar[0]), n1 = nounOf(ar[1]), n2 = nounOf(ar[2]);
      const n3 = nounOf(ar[3]), n9 = nounOf(ar[4]), n11 = nounOf(ar[5]), n100 = nounOf(ar[6]);
      // عقد arPick في format.js: ٠ و١ و١١ و١٠٠ = مفرد، ٢ = مثنى، ٣–١٠ = جمع.
      // (المثنى والجمع ممكن يكونوا نفس الكلمة زي «متقدمين» — ده مقبول.)
      const f0 = nounOf(forms[0]), f1 = nounOf(forms[1]), f2 = nounOf(forms[2]);
      const ok = forms.length === 3 &&
        n0 === f0 && n1 === f0 && n11 === f0 && n100 === f0 &&
        n2 === f1 &&
        n3 === f2 && n9 === f2 &&
        f0 !== f1 && f0 !== f2;
      rows.push({ key: k, ar: ar, en: m.STRINGS[k].en, ok: ok });
    });
    return rows;
  }, COUNTS);
  let bad = 0;
  res.forEach(function (r) {
    console.log((r.ok ? 'ok   ' : 'BAD  ') + r.key + ' → ' + r.ar.join(' | '));
    if (!r.ok) bad++;
  });
  console.log('المفاتيح: ' + res.length + ' | غلط: ' + bad + ' | الأعداد: ' + COUNTS.join(','));
  verdict('صيغ العدد: ' + res.length + ' مفتاح على ' + COUNTS.length + ' أعداد، غلط=' + bad + ' ' + (bad === 0 ? 'PASS' : 'FAIL'));
  const bp = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (_) {}
})();
