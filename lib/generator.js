// ============================================================
// generator.js — مولّد بيانات عشوائي بحجم أكبر (بند 488)
// بيولّد باحثين ووظائف وطلبات بكميات كبيرة للاختبار والحمل.
// كل الحسابات المولّدة كلمة مرورها demo1234.
// ============================================================

const { hashPassword } = require('./auth');
const ar = require('./ar.js');

// مولد أرقام عشوائي ثابت البذرة: نفس البذرة = نفس البيانات
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const FIRST = ['أحمد', 'محمد', 'محمود', 'مصطفى', 'كريم', 'عمر', 'يوسف', 'طارق', 'حسن', 'إبراهيم',
  'مريم', 'سارة', 'نور', 'هبة', 'دينا', 'أمنية', 'فاطمة', 'ياسمين', 'رنا', 'سلمى',
  'خالد', 'عمرو', 'شريف', 'وليد', 'زياد', 'منة', 'جنى', 'ريم', 'آية', 'شهد'];
const LAST = ['سيد', 'علي', 'حسن', 'محمود', 'إبراهيم', 'فؤاد', 'منير', 'عادل', 'سامي', 'شريف',
  'الشريف', 'مصطفى', 'خالد', 'فتحي', 'رمضان', 'عبد الله', 'النجار', 'الحلواني', 'سليمان', 'قاسم'];

const CITIES = ['القاهرة', 'الإسكندرية', 'الجيزة', 'طنطا', 'المنصورة', 'أسيوط', 'بورسعيد', 'عن بعد'];
const CITIES_EN = { 'القاهرة': 'Cairo', 'الإسكندرية': 'Alexandria', 'الجيزة': 'Giza', 'طنطا': 'Tanta', 'المنصورة': 'Mansoura', 'أسيوط': 'Assiut', 'بورسعيد': 'Port Said', 'عن بعد': 'Remote' };

const TITLES = [
  ['مطور واجهات أمامية', 'Frontend Developer', 'engineering', ['javascript', 'react', 'css', 'html', 'git']],
  ['مطور باك إند', 'Backend Developer', 'engineering', ['node.js', 'express', 'postgresql', 'redis']],
  ['مطور Full Stack', 'Full Stack Developer', 'engineering', ['react', 'node.js', 'postgresql', 'docker']],
  ['مهندس DevOps', 'DevOps Engineer', 'engineering', ['docker', 'kubernetes', 'linux', 'aws']],
  ['مهندس اختبار جودة', 'QA Engineer', 'engineering', ['testing', 'selenium', 'api', 'jira']],
  ['محلل بيانات', 'Data Analyst', 'data', ['sql', 'python', 'power bi', 'excel']],
  ['مهندس بيانات', 'Data Engineer', 'data', ['python', 'airflow', 'sql', 'aws']],
  ['عالم بيانات', 'Data Scientist', 'data', ['python', 'machine learning', 'statistics']],
  ['مصمم واجهات UX/UI', 'UX/UI Designer', 'design', ['figma', 'prototyping', 'user research']],
  ['مصمم جرافيك', 'Graphic Designer', 'design', ['photoshop', 'illustrator', 'branding']],
  ['محرر فيديو', 'Video Editor', 'design', ['premiere', 'after effects', 'video']],
  ['أخصائي تسويق رقمي', 'Digital Marketing Specialist', 'marketing', ['ads', 'seo', 'analytics']],
  ['أخصائي SEO', 'SEO Specialist', 'marketing', ['seo', 'content', 'analytics']],
  ['كاتب محتوى', 'Content Writer', 'content', ['copywriting', 'seo', 'arabic']],
  ['مدير منتج', 'Product Manager', 'product', ['product', 'analytics', 'agile']],
  ['محاسب', 'Accountant', 'finance', ['excel', 'erp', 'accounting']],
  ['محلل مالي', 'Financial Analyst', 'finance', ['excel', 'modeling', 'reporting']],
  ['أخصائي موارد بشرية', 'HR Specialist', 'hr', ['recruitment', 'hr', 'communication']],
  ['أخصائي دعم عملاء', 'Customer Support Specialist', 'support', ['communication', 'crm', 'english']],
  ['أخصائي نجاح العملاء', 'Customer Success Specialist', 'success', ['communication', 'crm', 'excel']],
  ['مشرف عمليات', 'Operations Supervisor', 'operations', ['operations', 'excel', 'logistics']],
  ['منسق شحن', 'Shipping Coordinator', 'logistics', ['logistics', 'excel', 'communication']],
  ['أخصائي مشتريات', 'Procurement Specialist', 'logistics', ['negotiation', 'excel', 'erp']],
  ['مهندس دعم فني', 'Technical Support Engineer', 'support', ['networking', 'windows', 'troubleshooting']],
  ['محلل أمن سيبراني', 'Cybersecurity Analyst', 'security', ['security', 'linux', 'networking']]
];

const LEVELS = ['none', 'diploma', 'bachelor', 'master'];
const SENIORITY = ['intern', 'junior', 'mid', 'senior', 'lead'];
const MODES = ['onsite', 'hybrid', 'remote'];
const TYPES = ['full', 'part', 'contract', 'internship'];
const APP_STATUSES = ['new', 'screening', 'interview', 'offer', 'hired', 'rejected'];

const BULLETS_EN = [
  'Own day-to-day delivery for the assigned area',
  'Collaborate with product, design and engineering',
  'Improve quality and reduce turnaround time',
  'Document decisions and share progress weekly'
];

function pick(rand, arr) { return arr[Math.floor(rand() * arr.length) % arr.length]; }
function int(rand, min, max) { return min + Math.floor(rand() * (max - min + 1)); }
function daysAgo(n) { const d = new Date(); d.setDate(d.getDate() - n); return d.toISOString(); }
function daysFromNow(n) { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString(); }

/**
 * يضيف بيانات عشوائية للقاعدة.
 * @param {object} db القاعدة
 * @param {object} opts {seekers, jobs, applications, seed}
 */
function generate(db, opts) {
  const o = opts || {};
  const seekersWanted = Math.max(0, Math.min(2000, o.seekers === undefined ? 50 : o.seekers));
  const jobsWanted = Math.max(0, Math.min(2000, o.jobs === undefined ? 20 : o.jobs));
  const appsWanted = Math.max(0, Math.min(5000, o.applications === undefined ? 100 : o.applications));
  const rand = mulberry32(o.seed === undefined ? 42 : o.seed);
  const stamp = Date.now().toString(36);
  const password = hashPassword('demo1234');
  const out = { seekers: 0, jobs: 0, applications: 0 };

  // 1) باحثين عن عمل
  const newSeekers = [];
  for (let i = 0; i < seekersWanted; i++) {
    const first = pick(rand, FIRST);
    const last = pick(rand, LAST);
    const t = pick(rand, TITLES);
    const city = pick(rand, CITIES);
    const years = int(rand, 0, 12);
    const skills = t[3].slice();
    if (rand() > 0.5) skills.push(pick(rand, ['git', 'excel', 'english', 'communication', 'sql']));
    const u = {
      id: 'usr-gen-' + stamp + '-' + i,
      role: 'seeker',
      name: first + ' ' + last,
      email: 'gen-' + stamp + '-' + i + '@example.com',
      passwordHash: password,
      title: t[0],
      titleEn: t[1],
      city: city,
      cityEn: CITIES_EN[city] || city,
      phone: '+20 1' + int(rand, 0, 9) + ' ' + int(rand, 100, 999) + ' ' + int(rand, 1000, 9999),
      years: years,
      educationLevel: pick(rand, LEVELS),
      skills: skills,
      bio: t[1] + ' with ' + years + ' years of experience, based in ' + (CITIES_EN[city] || city) + '.',
      experience: years > 0 ? [{
        role: t[0], company: 'شركة ' + int(rand, 1, 40), from: String(2026 - years), to: '', current: true,
        desc: 'عمل على ' + skills.slice(0, 3).join(' و') + ' ضمن فريق من ' + int(rand, 3, 12) + ' أفراد.'
      }] : [],
      education: [{ degree: 'بكالوريوس', school: 'جامعة ' + pick(rand, ['القاهرة', 'الإسكندرية', 'عين شمس', 'المنصورة']), from: String(2026 - years - 4), to: String(2026 - years) }],
      links: [],
      status: 'active',
      openToWork: true,
      profileCompleteness: int(rand, 40, 100),
      createdAt: daysAgo(int(rand, 1, 120)),
      generated: true
    };
    db.users.push(u);
    newSeekers.push(u);
    out.seekers++;
  }

  // 2) وظائف
  const employers = db.users.filter(function (u) { return u.role === 'employer'; });
  const newJobs = [];
  for (let i = 0; i < jobsWanted; i++) {
    const emp = employers.length ? pick(rand, employers) : null;
    const t = pick(rand, TITLES);
    const city = pick(rand, CITIES);
    const years = int(rand, 0, 8);
    const smin = int(rand, 6, 40) * 1000;
    const smax = smin + int(rand, 2, 20) * 1000;
    const job = {
      id: 'job-gen-' + stamp + '-' + i,
      companyId: emp ? emp.companyId : (db.companies[0] && db.companies[0].id),
      employerId: emp ? emp.id : null,
      title: t[0],
      titleEn: t[1],
      dept: t[2],
      city: city,
      cityEn: CITIES_EN[city] || city,
      workMode: pick(rand, MODES),
      type: pick(rand, TYPES),
      seniority: pick(rand, SENIORITY),
      salaryMin: smin,
      salaryMax: smax,
      currency: 'EGP',
      skills: t[3],
      minYears: years,
      education: pick(rand, LEVELS),
      summary: 'ندور على ' + t[0] + ' للانضمام لفريقنا في ' + city + '.',
      summaryEn: 'We are hiring a ' + t[1] + ' to join our team in ' + (CITIES_EN[city] || city) + '.',
      description: ['المسؤوليات:', BULLETS_EN.map(function (b) { return '- ' + b; }).join('\n'), '', 'المتطلبات:', '- خبرة ' + ar.phrase(years, 'سنة', 'سنتين', 'سنوات'), '- إجادة ' + t[3].slice(0, 3).join('، ')].join('\n'),
      requirements: ['خبرة ' + ar.phrase(years, 'سنة', 'سنتين', 'سنوات'), 'إجادة ' + t[3].slice(0, 2).join(' و')],
      questions: [{ id: 'q1', text: 'إيه أقرب مشروع عملته للوظيفة دي؟', required: true }],
      deadline: daysFromNow(int(rand, 5, 60)),
      status: 'published',
      featured: rand() > 0.85,
      views: int(rand, 0, 900),
      createdAt: daysAgo(int(rand, 0, 60)),
      updatedAt: daysAgo(int(rand, 0, 5)),
      generated: true
    };
    db.jobs.push(job);
    newJobs.push(job);
    out.jobs++;
  }

  // 3) طلبات
  const pool = newSeekers.length ? newSeekers : db.users.filter(function (u) { return u.role === 'seeker'; });
  const jobPool = newJobs.length ? newJobs : db.jobs.filter(function (j) { return j.status === 'published'; });
  if (pool.length && jobPool.length) {
    for (let i = 0; i < appsWanted; i++) {
      const seeker = pick(rand, pool);
      const job = pick(rand, jobPool);
      const status = pick(rand, APP_STATUSES);
      const ago = int(rand, 0, 45);
      const app = {
        id: 'app-gen-' + stamp + '-' + i,
        jobId: job.id,
        userId: seeker.id,
        status: status,
        coverLetter: 'مهتم بالوظيفة وبخبرة ' + (seeker.years || 0) + ' سنة في ' + (seeker.skills || []).slice(0, 2).join(' و') + '.',
        answers: [],
        cvFile: null,
        rating: int(rand, 0, 5),
        starred: rand() > 0.8,
        notes: '',
        timeline: [{ status: 'new', at: daysAgo(ago), by: seeker.id }],
        createdAt: daysAgo(ago),
        updatedAt: daysAgo(Math.max(0, ago - 1)),
        generated: true
      };
      db.applications.push(app);
      out.applications++;
    }
  }

  return out;
}

module.exports = { generate };
