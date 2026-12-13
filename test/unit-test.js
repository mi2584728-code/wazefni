// ============================================================
// unit-test.js — اختبارات وحدة لدوال حساب التوافق والدرجات
// بتشتغل بدون سيرفر: node test/unit-test.js
// ============================================================

const assert = require('assert');
const { scoreApplication, profileCompleteness, yearsOfExperience } = require('../lib/match');

let pass = 0;
const failures = [];

function test(name, fn) {
  try {
    fn();
    pass++;
    console.log('  ✓ ' + name);
  } catch (err) {
    failures.push(name + ' — ' + err.message);
    console.log('  ✗ ' + name + ' — ' + err.message);
  }
}

const baseJob = {
  title: 'مطور واجهات', city: 'القاهرة', skills: ['react', 'javascript'],
  minYears: 2, education: 'bachelor'
};

const strongUser = {
  name: 'مطور قوي', city: 'القاهرة', skills: ['react', 'javascript', 'css'],
  years: 4, educationLevel: 'bachelor',
  experience: [{ role: 'مطور', company: 'شركة', from: '2020', to: '2024' }],
  education: [{ degree: 'بكالوريوس', school: 'جامعة' }],
  bio: 'مطور واجهات بخبرة في بناء منتجات ويب',
  links: [{ label: 'GitHub', url: 'https://github.com/x' }],
  certifications: [{ name: 'شهادة', issuer: 'جهة', year: '2023' }]
};

test('التوافق الكامل بياخد درجة عالية', function () {
  const r = scoreApplication(baseJob, strongUser);
  assert.ok(r.total >= 80, 'الدرجة المتوقعة ٨٠+، جات ' + r.total);
});

test('المهارات الناقصة بتنقص الدرجة', function () {
  const weak = Object.assign({}, strongUser, { skills: ['photoshop'] });
  const r = scoreApplication(baseJob, weak);
  assert.ok(r.total < scoreApplication(baseJob, strongUser).total, 'المفروض الدرجة تقل');
});

test('المدينة المختلفة بتنقص درجة الموقع', function () {
  const elsewhere = Object.assign({}, strongUser, { city: 'أسوان' });
  const a = scoreApplication(baseJob, strongUser);
  const b = scoreApplication(baseJob, elsewhere);
  assert.ok(b.parts.location < a.parts.location, 'درجة المدينة المفروض تقل');
});

test('الخبرة الأقل من المطلوب بتنقص الدرجة', function () {
  const junior = Object.assign({}, strongUser, { years: 0, experience: [] });
  const a = scoreApplication(baseJob, strongUser);
  const b = scoreApplication(baseJob, junior);
  assert.ok(b.parts.years < a.parts.years, 'درجة الخبرة المفروض تقل');
});

test('درجة التوافق دايمًا بين ٠ و١٠٠', function () {
  const weird = { name: 'x', skills: [], city: '', years: 99, educationLevel: 'none' };
  const r = scoreApplication(baseJob, weird);
  assert.ok(r.total >= 0 && r.total <= 100, 'الدرجة بره النطاق: ' + r.total);
});

test('اكتمال الملف بيزيد مع البيانات', function () {
  const empty = { name: 'x', skills: [], experience: [], education: [], links: [], bio: '' };
  const a = profileCompleteness(empty).percent;
  const b = profileCompleteness(strongUser).percent;
  assert.ok(b > a, 'الملف الكامل المفروض أعلى: ' + a + ' vs ' + b);
});

test('سنين الخبرة بتتحسب من الخبرات لو الرقم مش مكتوب', function () {
  const u = { experience: [{ from: '2018', to: '2020' }, { from: '2020', to: '2023' }] };
  const y = yearsOfExperience(u);
  assert.ok(y >= 3, 'المتوقع ٣+ سنين، طلع ' + y);
});

test('حساب سنوات الخبرة بيشتغل مع الخبرة الحالية', function () {
  const u = { experience: [{ from: String(new Date().getFullYear() - 2), to: '', current: true }] };
  assert.ok(yearsOfExperience(u) >= 2, 'المفروض ٢ سنة على الأقل');
});

console.log('\nالنتيجة: ' + pass + ' ناجح، ' + failures.length + ' فاشل');
if (failures.length) {
  console.log('\nالفاشلة:');
  failures.forEach(function (f) { console.log(' - ' + f); });
  process.exitCode = 1;
}
