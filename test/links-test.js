// ============================================================
// links-test.js — كل لينك داخلي لازم يوصل لمسار مسجل فعلاً
// التشغيل: node test/links-test.js
// ============================================================

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const JS_DIR = path.join(ROOT, 'public', 'js');

let pass = 0, fail = 0;
const failures = [];
function ok(cond, name, extra) {
  if (cond) { pass++; console.log('  ✓ ' + name); }
  else { fail++; failures.push(name + (extra ? ' — ' + extra : '')); console.log('  ✗ ' + name + (extra ? ' — ' + extra : '')); }
}

function norm(route) {
  return route.replace(/:[A-Za-z]+/g, ':id').replace(/\/+$/, '') || '/';
}

const appSrc = fs.readFileSync(path.join(JS_DIR, 'app.js'), 'utf8');
const routes = (appSrc.match(/route\('([^']+)'/g) || []).map(function (m) { return m.slice(7, -1); });
const have = new Set(routes.map(norm));
console.log('المسارات المسجلة: ' + routes.length);

const files = [path.join(ROOT, 'public', 'index.html')].concat(
  fs.readdirSync(JS_DIR).filter(function (f) { return f.endsWith('.js'); }).map(function (f) { return path.join(JS_DIR, f); })
);
const found = [];
files.forEach(function (file) {
  const src = fs.readFileSync(file, 'utf8');
  const re = /(?:href|navigate\()\s*[=(]?\s*['"](\/[^'"]*)['"]/g;
  let m;
  while ((m = re.exec(src))) {
    const raw = m[1].split('?')[0].split('#')[0];
    if (!raw) continue;
    if (/^\/(api|img|css|js)\//.test(raw)) continue;
    if (/\.(png|svg|jpg|jpeg|webp|css|js|json|webmanifest|xml|txt|md)$/.test(raw)) continue;
    const cleaned = raw.replace(/'\s*\+\s*[^+]*\+\s*'/g, ':id').replace(/'/g, '').replace(/\/+$/, '') || '/';
    found.push({ raw: cleaned, file: path.basename(file) });
  }
});

const seen = new Set();
const dead = [];
found.forEach(function (item) {
  if (seen.has(item.raw)) return;
  seen.add(item.raw);
  if (!have.has(norm(item.raw))) dead.push(item);
});

ok(dead.length === 0, 'كل اللينكات بتوصل لمسارات مسجلة (' + seen.size + ' لينك)', dead.map(function (d) { return d.raw + ' ← ' + d.file; }).join(' | '));

const serverSrc = fs.readFileSync(path.join(ROOT, 'server.js'), 'utf8');
const spaBlock = serverSrc.slice(serverSrc.indexOf('const SPA_ROUTES'), serverSrc.indexOf('function isSpaRoute'));
['/employer/reports', '/employer/settings', '/employer/interviews', '/admin/companies', '/admin/reports']
  .forEach(function (bad) {
    ok(spaBlock.indexOf(bad) === -1, 'مسار غير موجود مش مسموح في السيرفر: ' + bad);
  });

console.log('\nالنتيجة: ' + pass + ' ناجح، ' + fail + ' فاشل');
if (fail) { console.log('\nالفاشلة:'); failures.forEach(function (f) { console.log(' - ' + f); }); process.exitCode = 1; }
