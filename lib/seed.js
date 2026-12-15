// ============================================================
// seed.js — البيانات التجريبية
// بتُزرع أول تشغيل فقط (أو لما الاستضافة تمسح القرص).
// كل الحسابات التجريبية كلمة مرورها: demo1234
// ============================================================

const fs = require('fs');
const path = require('path');
const { hashPassword } = require('./auth');
const store = require('./store');
const ar = require('./ar.js');

const DEMO_PASSWORD = 'demo1234';

function daysFromNow(n) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return d.toISOString();
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d.toISOString();
}

const DEPT_BULLETS = {
  engineering: [
    'كتابة كود نظيف ومختبر ومراجعة كود الزملاء',
    'المشاركة في تصميم الحلول التقنية وتقدير الوقت',
    'تحسين أداء الصفحات وتقليل زمن التحميل',
    'التعاون اليومي مع فريق المنتج والتصميم',
    'توثيق المهام والقرارات التقنية'
  ],
  data: [
    'بناء لوحات معلومات وتقارير دورية للإدارة',
    'تنظيف البيانات والتحقق من جودتها قبل التحليل',
    'تحويل الأسئلة التجارية إلى تحليلات قابلة للتنفيذ',
    'أتمتة التقارير المتكررة',
    'عرض النتائج على الفرق غير التقنية'
  ],
  design: [
    'تحويل المتطلبات إلى تصاميم قابلة للتنفيذ',
    'بناء والحفاظ على نظام تصميم موحد',
    'اختبار التصاميم مع مستخدمين حقيقيين',
    'تسليم ملفات منظمة للمطورين',
    'متابعة التنفيذ البصري حتى النشر'
  ],
  marketing: [
    'تخطيط وتنفيذ حملات رقمية ومتابعة نتائجها',
    'تحليل أداء القنوات وتحسين التكلفة',
    'كتابة المحتوى التسويقي ومراجعته',
    'العمل مع فريق التصميم على المواد الإعلانية',
    'إعداد تقرير شهري بالأرقام والملاحظات'
  ],
  product: [
    'تحديد أولويات الميزات بناء على بيانات المستخدمين',
    'كتابة متطلبات واضحة وتجارب استخدام',
    'قيادة الاجتماعات الأسبوعية مع الفرق',
    'قياس أثر كل إصدار ومقارنته بالهدف',
    'التواصل مع العملاء لفهم المشاكل'
  ],
  support: [
    'الرد على استفسارات العملاء بسرعة وبأسلوب واضح',
    'تسجيل المشاكل المتكررة في نظام التذاكر',
    'متابعة الحلول مع الفرق التقنية',
    'بناء قاعدة معرفة للإجابات الشائعة',
    'قياس رضا العملاء بعد كل تفاعل'
  ],
  finance: [
    'إعداد القيود والمراجعة الشهرية للحسابات',
    'مطابقة كشوف البنك ومعالجة الفروقات',
    'تجهيز الإقرارات الضريبية في مواعيدها',
    'إعداد تقارير مالية شهرية للإدارة',
    'متابعة التحصيل والمصروفات'
  ],
  hr: [
    'إدارة دورة التوظيف من الإعلان للمقابلة',
    'تحديث بيانات الموظفين وسجلاتهم',
    'تنظيم التقييمات الدورية',
    'متابعة الالتزام بسياسات الشركة',
    'تحسين تجربة الموظف الجديد'
  ],
  content: [
    'كتابة محتوى عربي سليم وسهل القراءة',
    'مراجعة المحتوى المنشور وتحديثه دورياً',
    'العمل مع فريق التسويق على خطة المحتوى',
    'قياس تفاعل المحتوى وتحسينه',
    'الالتزام بدليل الهوية اللغوية للشركة'
  ],
  ops: [
    'متابعة العمليات اليومية وحل المعوقات',
    'التنسيق مع الموردين وشركاء الشحن',
    'إعداد تقارير الأداء والتكاليف',
    'تحسين إجراءات العمل وتقليل الوقت',
    'الالتزام بمعايير السلامة والجودة'
  ],
  it: [
    'صيانة أجهزة وشبكات الفرع',
    'إدارة صلاحيات المستخدمين وحساباتهم',
    'الاستجابة للأعطال الطارئة بسرعة',
    'عمل نسخ احتياطية والتأكد من سلامتها',
    'تدريب الموظفين على الأدوات'
  ],
  mobile: [
    'بناء واجهات موبايل سريعة وسلسة',
    'ربط التطبيق بالخدمات الخلفية',
    'اختبار التطبيق على أجهزة مختلفة',
    'متابعة الأخطاء من المتجر وإصلاحها',
    'النشر والتحديث على Google Play و App Store'
  ],
  success: [
    'متابعة العملاء بعد التسجيل وضمان استخدامهم للمنتج',
    'تحليل أسباب التوقف والتواصل معهم',
    'إعداد تقارير الاحتفاظ بالعملاء',
    'التنسيق مع المنتج لنقل ملاحظات العملاء',
    'تنظيم جلسات تدريب للعملاء'
  ],
  business: [
    'تحليل العمليات الحالية وتوثيقها',
    'كتابة متطلبات العمل وتفصيلها للفرق',
    'بناء نماذج وتقارير لدعم القرار',
    'التنسيق بين الإدارات على المشاريع',
    'متابعة مؤشرات الأداء الشهرية'
  ],
  account: [
    'إدارة محفظة عملاء ومتابعة رضاهم',
    'تجهيز العروض والعقود',
    'متابعة التحصيل والمدفوعات',
    'تنظيم الاجتماعات الدورية مع العميل',
    'نقل متطلبات العميل للفريق الداخلي'
  ]
};

const COMPANIES = [
  {
    id: 'com-1',
    name: 'مدى تك',
    industry: 'حلول برمجية',
    size: '٥٠ - ١٠٠ موظف',
    city: 'القاهرة',
    website: 'https://example.com/mada',
    color: '#1f6feb',
    verified: true,
    about: 'شركة برمجيات تبني منتجات ويب للشركات في مصر والخليج. نعمل على أنظمة تخطيط موارد وحلول دفع ولوحات بيانات، ونهتم بجودة الكود وبالتعليم المستمر داخل الفريق.'
  },
  {
    id: 'com-2',
    name: 'سوق بلس',
    industry: 'تجارة إلكترونية',
    size: '١٠٠ - ٢٠٠ موظف',
    city: 'القاهرة',
    website: 'https://example.com/souqplus',
    color: '#e8590c',
    verified: true,
    about: 'منصة تجارة إلكترونية متعددة الفئات تخدم مئات التجار في مصر. نكبر بسرعة ونعتمد على البيانات في كل قرار، من التسعير إلى تجربة الشراء.'
  },
  {
    id: 'com-3',
    name: 'بيت التصميم',
    industry: 'تصميم وعلامات تجارية',
    size: '١٠ - ٥٠ موظف',
    city: 'الإسكندرية',
    website: 'https://example.com/bayt',
    color: '#7048e8',
    verified: true,
    about: 'استوديو تصميم في الإسكندرية يبني هويات بصرية وتجارب رقمية لعلامات محلية وإقليمية. نؤمن أن التصميم الجيد حجة تجارية قبل أن يكون ذوقاً.'
  },
  {
    id: 'com-4',
    name: 'النيل للاستشارات',
    industry: 'استشارات إدارية',
    size: '١٠ - ٥٠ موظف',
    city: 'الجيزة',
    website: 'https://example.com/nile',
    color: '#0b7285',
    verified: false,
    about: 'مكتب استشارات إدارية ومالية يخدم شركات متوسطة الحجم. مشاريعنا بين إعادة الهيكلة والتحول الرقمي وتدريب الفرق.'
  },
  {
    id: 'com-5',
    name: 'سماء للبيانات',
    industry: 'تحليل بيانات',
    size: '١٠ - ٥٠ موظف',
    city: 'عن بعد',
    website: 'https://example.com/samaa',
    color: '#2b8a3e',
    verified: true,
    about: 'فريق بيانات يعمل بالكامل عن بعد لصالح عملاء في السعودية والإمارات. نبني مستودعات بيانات ولوحات معلومات ونماذج تنبؤية.'
  },
  {
    id: 'com-6',
    name: 'رواق التعليم',
    industry: 'تعليم إلكتروني',
    size: '٥٠ - ١٠٠ موظف',
    city: 'القاهرة',
    website: 'https://example.com/riwaq',
    color: '#c2255c',
    verified: true,
    about: 'منصة تعليم إلكتروني للمرحلة الثانوية. نصنع محتوى تفاعلي وبنحاول نخلي المذاكرة أقل ملل، وبنشتغل مع أكتر من ٢٠٠ مدرس.'
  },
  {
    id: 'com-7',
    name: 'أفق للخدمات اللوجستية',
    industry: 'لوجستيات وشحن',
    size: '١٠٠ - ٢٠٠ موظف',
    city: 'الإسكندرية',
    website: 'https://example.com/ofoq',
    color: '#f08c00',
    verified: false,
    about: 'شركة شحن وتخليص في ميناء الإسكندرية. ننقل بضائع العملاء من الميناء إلى المستودعات ونغطي الدلتا والقاهرة.'
  },
  {
    id: 'com-8',
    name: 'نبض الصحة',
    industry: 'رعاية صحية',
    size: '٥٠ - ١٠٠ موظف',
    city: 'القاهرة',
    website: 'https://example.com/nabd',
    color: '#1098ad',
    verified: true,
    about: 'مجموعة عيادات ومراكز تحاليل. نوسّع فروعنا وبنحتاج فريق تقني يمسك الأجهزة والشبكة داخل الفروع.'
  }
];

// قائمة الوظائف: [العنوان، القسم، الشركة، المدينة، طريقة العمل، النوع، المستوى، أقل راتب، أعلى راتب، المهارات، سنوات الخبرة، التعليم]

// ---------- نسخة إنجليزية للبيانات التجريبية (بند 487) ----------
const TITLES_EN = {
  'مطور واجهات أمامية (React)': 'Frontend Developer (React)',
  'مطور باك إند Node.js': 'Backend Developer (Node.js)',
  'مهندس اختبار جودة': 'QA Engineer',
  'قائد فريق هندسي': 'Engineering Team Lead',
  'مطور Full Stack': 'Full Stack Developer',
  'متدرب تطوير واجهات': 'Frontend Development Intern',
  'مهندس DevOps': 'DevOps Engineer',
  'أخصائي تسويق أداء': 'Performance Marketing Specialist',
  'مدير منتج': 'Product Manager',
  'مصمم جرافيك': 'Graphic Designer',
  'أخصائي دعم عملاء': 'Customer Support Specialist',
  'أخصائي SEO': 'SEO Specialist',
  'أخصائي تحسين تجربة المتجر': 'Store CRO Specialist',
  'مصمم واجهات UX/UI': 'UX/UI Designer',
  'كاتب محتوى تسويقي': 'Marketing Content Writer',
  'مدير حسابات': 'Account Manager',
  'مصمم موشن جرافيك': 'Motion Graphics Designer',
  'محرر فيديو': 'Video Editor',
  'محلل أعمال': 'Business Analyst',
  'محاسب': 'Accountant',
  'أخصائي موارد بشرية': 'HR Specialist',
  'محلل بيانات': 'Data Analyst',
  'مهندس بيانات': 'Data Engineer',
  'عالم بيانات': 'Data Scientist',
  'مطور تطبيقات موبايل (Flutter)': 'Mobile Developer (Flutter)',
  'مصمم مناهج تعليمية': 'Curriculum Designer',
  'أخصائي نجاح العملاء': 'Customer Success Specialist',
  'مدير تسويق': 'Marketing Manager',
  'مطور React Native': 'React Native Developer',
  'مشرف عمليات': 'Operations Supervisor',
  'منسق شحن': 'Shipping Coordinator',
  'أخصائي مشتريات': 'Procurement Specialist',
  'مسؤول تقني': 'IT Administrator',
  'محلل أمن سيبراني': 'Cybersecurity Analyst',
  'مهندس دعم فني': 'Technical Support Engineer',
  'أخصائي تسويق محتوى': 'Content Marketing Specialist',
  'مطور واجهات (مسودة)': 'Frontend Developer (draft)',
  'مصمم جرافيك (مسودة)': 'Graphic Designer (draft)'
};

const CITIES_EN = { 'القاهرة': 'Cairo', 'الإسكندرية': 'Alexandria', 'الجيزة': 'Giza', 'عن بعد': 'Remote' };

const DEPT_BULLETS_EN = {
  engineering: [
    'Write clean, tested code and review teammates\' work',
    'Take part in solution design and time estimates',
    'Improve page performance and load times',
    'Work daily with product and design',
    'Document tasks and technical decisions'
  ],
  data: [
    'Build dashboards and periodic reports for management',
    'Clean data and check quality before analysis',
    'Turn business questions into actionable analysis',
    'Automate recurring reports',
    'Present results to non-technical teams'
  ],
  design: [
    'Turn requirements into production-ready designs',
    'Build and maintain a shared design system',
    'Run usability reviews and iterate on feedback',
    'Hand off specs to engineering',
    'Keep brand guidelines consistent'
  ]
};

const COMPANY_EN = {
  'مدى تك': { nameEn: 'Mada Tech', industryEn: 'Software solutions' },
  'سوق بلس': { nameEn: 'Souq Plus', industryEn: 'E-commerce and marketing' },
  'بيت التصميم': { nameEn: 'Design House', industryEn: 'Design studio' },
  'النيل للاستشارات': { nameEn: 'Nile Consulting', industryEn: 'Business consulting' },
  'سماء للبيانات': { nameEn: 'Sama Data', industryEn: 'Data and analytics' },
  'رواق التعليم': { nameEn: 'Riwaq Education', industryEn: 'Education technology' },
  'أفق للخدمات اللوجستية': { nameEn: 'Ofoq Logistics', industryEn: 'Logistics' },
  'نبض الصحة': { nameEn: 'Nabd Health', industryEn: 'Healthcare' }
};

function titleEn(title) { return TITLES_EN[title] || title; }

// أرقام النصوص العربية بتتكتب عربي-هندي زي باقي الواجهة
function ard(n) {
  return String(n).replace(/[0-9]/g, function (d) { return '\u0660\u0661\u0662\u0663\u0664\u0665\u0666\u0667\u0668\u0669'[+d]; });
}

const JOBS = [
  ['مطور واجهات أمامية (React)', 'engineering', 'com-1', 'القاهرة', 'hybrid', 'full', 'mid', 18000, 28000, ['react', 'javascript', 'css', 'html', 'git'], 2, 'bachelor', true],
  ['مطور باك إند Node.js', 'engineering', 'com-1', 'القاهرة', 'remote', 'full', 'senior', 30000, 45000, ['node.js', 'express', 'postgresql', 'redis', 'docker'], 4, 'bachelor', false],
  ['مهندس اختبار جودة', 'engineering', 'com-1', 'القاهرة', 'onsite', 'full', 'mid', 14000, 20000, ['testing', 'selenium', 'api', 'jira'], 2, 'bachelor', false],
  ['قائد فريق هندسي', 'engineering', 'com-1', 'القاهرة', 'onsite', 'full', 'lead', 55000, 75000, ['leadership', 'react', 'node.js', 'architecture'], 7, 'bachelor', true],
  ['مطور Full Stack', 'engineering', 'com-1', 'القاهرة', 'hybrid', 'full', 'senior', 30000, 45000, ['react', 'node.js', 'postgresql', 'docker'], 4, 'bachelor', false],
  ['متدرب تطوير واجهات', 'engineering', 'com-1', 'القاهرة', 'onsite', 'internship', 'intern', 4000, 6000, ['html', 'css', 'javascript', 'git'], 0, 'none', false],
  ['مهندس DevOps', 'engineering', 'com-1', 'عن بعد', 'remote', 'full', 'senior', 35000, 50000, ['docker', 'kubernetes', 'ci/cd', 'linux', 'aws'], 4, 'bachelor', false],
  ['أخصائي تسويق أداء', 'marketing', 'com-2', 'القاهرة', 'onsite', 'full', 'mid', 15000, 22000, ['ads', 'google analytics', 'seo', 'copywriting'], 2, 'bachelor', false],
  ['مدير منتج', 'product', 'com-2', 'القاهرة', 'hybrid', 'full', 'senior', 35000, 50000, ['product', 'analytics', 'sql', 'agile'], 4, 'bachelor', true],
  ['مصمم جرافيك', 'design', 'com-2', 'القاهرة', 'onsite', 'full', 'junior', 9000, 14000, ['photoshop', 'illustrator', 'branding'], 1, 'bachelor', false],
  ['أخصائي دعم عملاء', 'support', 'com-2', 'القاهرة', 'onsite', 'full', 'junior', 8000, 12000, ['communication', 'crm', 'english'], 0, 'diploma', false],
  ['أخصائي SEO', 'marketing', 'com-2', 'القاهرة', 'remote', 'full', 'mid', 13000, 19000, ['seo', 'content', 'analytics', 'arabic'], 2, 'bachelor', false],
  ['أخصائي تحسين تجربة المتجر', 'marketing', 'com-2', 'القاهرة', 'hybrid', 'full', 'mid', 15000, 21000, ['analytics', 'ab testing', 'sql', 'ux'], 2, 'bachelor', false],
  ['مصمم واجهات UX/UI', 'design', 'com-3', 'الإسكندرية', 'hybrid', 'full', 'mid', 16000, 25000, ['figma', 'design systems', 'prototyping', 'user research'], 2, 'bachelor', true],
  ['كاتب محتوى تسويقي', 'content', 'com-3', 'الإسكندرية', 'remote', 'full', 'mid', 12000, 18000, ['copywriting', 'seo', 'arabic', 'storytelling'], 2, 'bachelor', false],
  ['مدير حسابات', 'account', 'com-3', 'الإسكندرية', 'onsite', 'full', 'mid', 14000, 20000, ['communication', 'crm', 'negotiation'], 3, 'bachelor', false],
  ['مصمم موشن جرافيك', 'design', 'com-3', 'الإسكندرية', 'onsite', 'full', 'mid', 14000, 20000, ['after effects', 'illustrator', 'video'], 2, 'bachelor', false],
  ['محرر فيديو', 'design', 'com-3', 'الإسكندرية', 'remote', 'contract', 'junior', 9000, 14000, ['premiere', 'after effects', 'video', 'storytelling'], 1, 'none', false],
  ['محلل أعمال', 'business', 'com-4', 'الجيزة', 'onsite', 'full', 'junior', 10000, 15000, ['excel', 'sql', 'documentation', 'communication'], 1, 'bachelor', false],
  ['محاسب', 'finance', 'com-4', 'الجيزة', 'onsite', 'full', 'mid', 12000, 18000, ['excel', 'erp', 'accounting', 'reporting'], 3, 'bachelor', false],
  ['أخصائي موارد بشرية', 'hr', 'com-4', 'الجيزة', 'onsite', 'full', 'mid', 13000, 19000, ['recruitment', 'hr', 'communication', 'excel'], 3, 'bachelor', false],
  ['محلل بيانات', 'data', 'com-5', 'عن بعد', 'remote', 'full', 'mid', 20000, 30000, ['sql', 'python', 'power bi', 'excel'], 2, 'bachelor', true],
  ['مهندس بيانات', 'data', 'com-5', 'عن بعد', 'remote', 'full', 'senior', 35000, 50000, ['python', 'airflow', 'sql', 'docker', 'aws'], 4, 'bachelor', false],
  ['عالم بيانات', 'data', 'com-5', 'عن بعد', 'remote', 'full', 'senior', 40000, 60000, ['python', 'machine learning', 'statistics', 'sql'], 5, 'master', false],
  ['مطور تطبيقات موبايل (Flutter)', 'mobile', 'com-6', 'القاهرة', 'remote', 'full', 'mid', 20000, 30000, ['flutter', 'dart', 'firebase', 'git'], 2, 'bachelor', false],
  ['مصمم مناهج تعليمية', 'content', 'com-6', 'القاهرة', 'onsite', 'full', 'mid', 11000, 16000, ['curriculum', 'arabic', 'education', 'research'], 2, 'bachelor', false],
  ['أخصائي نجاح العملاء', 'success', 'com-6', 'القاهرة', 'onsite', 'full', 'junior', 9000, 13000, ['communication', 'crm', 'english'], 1, 'bachelor', false],
  ['مدير تسويق', 'marketing', 'com-6', 'القاهرة', 'onsite', 'full', 'lead', 30000, 42000, ['marketing', 'leadership', 'ads', 'analytics'], 6, 'bachelor', false],
  ['مطور React Native', 'mobile', 'com-6', 'عن بعد', 'remote', 'contract', 'mid', 25000, 35000, ['react native', 'javascript', 'firebase'], 2, 'bachelor', false],
  ['مشرف عمليات', 'ops', 'com-7', 'الإسكندرية', 'onsite', 'full', 'mid', 12000, 17000, ['logistics', 'excel', 'operations', 'communication'], 3, 'diploma', false],
  ['منسق شحن', 'ops', 'com-7', 'الإسكندرية', 'onsite', 'full', 'junior', 8000, 11000, ['excel', 'english', 'logistics'], 1, 'diploma', false],
  ['أخصائي مشتريات', 'ops', 'com-7', 'الإسكندرية', 'onsite', 'part', 'mid', 11000, 16000, ['excel', 'negotiation', 'procurement'], 2, 'bachelor', false],
  ['مسؤول تقني', 'it', 'com-8', 'القاهرة', 'onsite', 'full', 'mid', 13000, 19000, ['networking', 'windows', 'troubleshooting', 'security'], 2, 'bachelor', false],
  ['محلل أمن سيبراني', 'it', 'com-8', 'القاهرة', 'onsite', 'full', 'mid', 18000, 26000, ['security', 'networking', 'linux', 'python'], 3, 'bachelor', false],
  ['مهندس دعم فني', 'it', 'com-8', 'القاهرة', 'onsite', 'part', 'junior', 7000, 10000, ['troubleshooting', 'networking', 'communication'], 1, 'diploma', false],
  ['أخصائي تسويق محتوى', 'marketing', 'com-8', 'القاهرة', 'hybrid', 'full', 'junior', 9000, 13000, ['copywriting', 'social media', 'arabic', 'design'], 1, 'bachelor', false]
];

const SEEKERS = [
  {
    id: 'usr-seeker-1', name: 'أحمد سيد', email: 'ahmed@example.com', title: 'مطور واجهات أمامية',
    city: 'الإسكندرية', phone: '+20 100 111 2233', years: 3, educationLevel: 'bachelor',
    skills: ['javascript', 'react', 'css', 'html', 'git', 'figma'],
    bio: 'مطور واجهات أمامية بخبرة ثلاث سنوات في بناء لوحات تحكم وتطبيقات ويب سريعة. بحب الكود البسيط القابل للقراءة وبشتغل كويس مع المصممين.',
    experience: [
      { role: 'مطور واجهات أمامية', company: 'شركة صغيرة للبرمجيات', from: '2023', to: '', current: true, desc: 'بناء لوحات تحكم بـ React وتحسين سرعة التحميل بنسبة 40٪.' },
      { role: 'مطور واجهات (متدرب)', company: 'استوديو ويب', from: '2022', to: '2023', current: false, desc: 'تحويل تصاميم Figma إلى صفحات متجاوبة.' }
    ],
    education: [{ degree: 'بكالوريوس حاسبات ومعلومات', school: 'جامعة الإسكندرية', from: '2018', to: '2022' }],
    links: [{ label: 'GitHub', url: 'https://github.com/example' }]
  },
  {
    id: 'usr-seeker-2', name: 'مريم الشريف', email: 'mariam@example.com', title: 'محللة بيانات',
    city: 'القاهرة', phone: '+20 101 222 3344', years: 2, educationLevel: 'bachelor',
    skills: ['sql', 'python', 'power bi', 'excel', 'statistics'],
    bio: 'محللة بيانات بتحول الأرقام لقرارات. اشتغلت على تقارير مبيعات ومخزون لمتاجر إلكترونية، وبفضل لوحة معلومات واحدة توصل الفكرة.',
    experience: [{ role: 'محللة بيانات', company: 'متجر إلكتروني', from: '2024', to: '', current: true, desc: 'بناء لوحات Power BI ومتابعة مؤشرات المبيعات الأسبوعية.' }],
    education: [{ degree: 'بكالوريوس إحصاء وعلوم حاسب', school: 'جامعة القاهرة', from: '2019', to: '2023' }],
    links: []
  },
  {
    id: 'usr-seeker-3', name: 'يوسف علي', email: 'youssef@example.com', title: 'مطور باك إند',
    city: 'القاهرة', phone: '+20 102 333 4455', years: 4, educationLevel: 'bachelor',
    skills: ['node.js', 'express', 'postgresql', 'redis', 'docker', 'linux'],
    bio: 'مطور باك إند بخبرة أربع سنوات في أنظمة الدفع والتكاملات. مهتم بالأداء وبقواعد البيانات الكبيرة.',
    experience: [
      { role: 'مطور باك إند', company: 'شركة مدفوعات', from: '2022', to: '', current: true, desc: 'بناء واجهات برمجية لخدمة دفع تخدم 50 ألف عملية شهرياً.' },
      { role: 'مطور Node.js', company: 'وكالة رقمية', from: '2020', to: '2022', current: false, desc: 'تطوير خدمات خلفية لمتاجر إلكترونية.' }
    ],
    education: [{ degree: 'بكالوريوس هندسة حاسبات', school: 'جامعة عين شمس', from: '2016', to: '2021' }],
    links: [{ label: 'LinkedIn', url: 'https://linkedin.com/in/example' }]
  },
  {
    id: 'usr-seeker-4', name: 'دينا مصطفى', email: 'dina@example.com', title: 'مصممة واجهات UX/UI',
    city: 'الإسكندرية', phone: '+20 103 444 5566', years: 2, educationLevel: 'bachelor',
    skills: ['figma', 'design systems', 'prototyping', 'user research', 'html', 'css'],
    bio: 'مصممة تجربة مستخدم بتبدأ من مشكلة العميل مش من الشاشة. بعمل أنظمة تصميم كاملة وبتابع التنفيذ مع المطورين لحد النشر.',
    experience: [{ role: 'مصممة واجهات', company: 'استوديو تصميم', from: '2024', to: '', current: true, desc: 'تصميم تطبيق حجوزات كامل من الصفر مع نظام تصميم موحد.' }],
    education: [{ degree: 'بكالوريوس فنون جميلة', school: 'جامعة الإسكندرية', from: '2019', to: '2023' }],
    links: [{ label: 'Behance', url: 'https://behance.net/example' }]
  },
  {
    id: 'usr-seeker-5', name: 'عمر خالد', email: 'omar@example.com', title: 'أخصائي تسويق رقمي',
    city: 'الجيزة', phone: '+20 104 555 6677', years: 3, educationLevel: 'bachelor',
    skills: ['ads', 'google analytics', 'seo', 'copywriting', 'social media'],
    bio: 'مسوق رقمي بيدير ميزانيات إعلانات صغيرة ومتوسطة وبيحب الأرقام. جرّب حملات لمتاجر محلية وقلل تكلفة الطلب بنسبة 30٪.',
    experience: [{ role: 'أخصائي تسويق', company: 'وكالة إعلانات', from: '2023', to: '', current: true, desc: 'إدارة حملات Meta وGoogle لعملاء تجارة إلكترونية.' }],
    education: [{ degree: 'بكالوريوس تجارة', school: 'جامعة القاهرة', from: '2017', to: '2021' }],
    links: []
  },
  {
    id: 'usr-seeker-6', name: 'هبة الله سامي', email: 'heba@example.com', title: 'محاسبة',
    city: 'القاهرة', phone: '+20 105 666 7788', years: 5, educationLevel: 'bachelor',
    skills: ['excel', 'erp', 'accounting', 'reporting'],
    bio: 'محاسبة بخبرة خمس سنوات في إعداد القوائم المالية والإقرارات الضريبية. دقيقة وبتحب الأنظمة المنظمة.',
    experience: [{ role: 'محاسبة أولى', company: 'شركة مقاولات', from: '2021', to: '', current: true, desc: 'إعداد القوائم الشهرية ومطابقة البنك.' }],
    education: [{ degree: 'بكالوريوس تجارة - محاسبة', school: 'جامعة حلوان', from: '2015', to: '2019' }],
    links: []
  },
  {
    id: 'usr-seeker-7', name: 'طارق منير', email: 'tarek@example.com', title: 'مهندس DevOps',
    city: 'عن بعد', phone: '+20 106 777 8899', years: 3, educationLevel: 'bachelor',
    skills: ['docker', 'kubernetes', 'ci/cd', 'linux', 'aws', 'python'],
    bio: 'مهندس DevOps مهتم بالبنية التحتية ككود والاستقرار. اشتغلت على نقل خدمات لـ Kubernetes وتقليل وقت النشر من ساعات لدقائق.',
    experience: [{ role: 'مهندس DevOps', company: 'شركة سحابية', from: '2023', to: '', current: true, desc: 'إدارة عناقيد Kubernetes وخطوط CI/CD.' }],
    education: [{ degree: 'بكالوريوس حاسبات ومعلومات', school: 'جامعة المنصورة', from: '2018', to: '2022' }],
    links: []
  },
  {
    id: 'usr-seeker-8', name: 'سارة عادل', email: 'sara@example.com', title: 'أخصائية دعم عملاء',
    city: 'القاهرة', phone: '+20 107 888 9900', years: 1, educationLevel: 'diploma',
    skills: ['communication', 'crm', 'english', 'troubleshooting'],
    bio: 'أخصائية دعم عملاء بتحب تحل المشكلة من أول مرة. اشتغلت على تذاكر شات وبريد بمعدل رضا عالي.',
    experience: [{ role: 'أخصائية دعم', company: 'شركة اتصالات', from: '2025', to: '', current: true, desc: 'الرد على تذاكر العملاء وحل مشاكل الفواتير.' }],
    education: [{ degree: 'دبلوم نظم معلومات', school: 'معهد فني', from: '2022', to: '2024' }],
    links: []
  }
];

const EMPLOYERS = [
  { id: 'usr-emp-1', name: 'نورة عبد الرحمن', email: 'noura@madatech.example', companyId: 'com-1', jobTitle: 'مديرة التوظيف' },
  { id: 'usr-emp-2', name: 'كريم فؤاد', email: 'karim@souqplus.example', companyId: 'com-2', jobTitle: 'مدير الموارد البشرية' },
  { id: 'usr-emp-3', name: 'سلمى حسن', email: 'salma@bayt.example', companyId: 'com-3', jobTitle: 'شريكة مؤسسة' },
  { id: 'usr-emp-4', name: 'محمود نبيل', email: 'mahmoud@nile.example', companyId: 'com-4', jobTitle: 'مدير تنفيذي' },
  { id: 'usr-emp-5', name: 'ريم القحطاني', email: 'reem@samaa.example', companyId: 'com-5', jobTitle: 'قائدة فريق البيانات' },
  { id: 'usr-emp-6', name: 'حسام الدين', email: 'hossam@riwaq.example', companyId: 'com-6', jobTitle: 'مدير التوظيف' },
  { id: 'usr-emp-7', name: 'إيمان صبري', email: 'eman@ofoq.example', companyId: 'com-7', jobTitle: 'مديرة العمليات' },
  { id: 'usr-emp-8', name: 'أمير جمال', email: 'amir@nabd.example', companyId: 'com-8', jobTitle: 'مدير تقنية المعلومات' }
];

const APPLICATION_PLAN = [
  // [job index, seeker id, status, days ago, rating, starred]
  [0, 'usr-seeker-1', 'interview', 9, 5, true],
  [4, 'usr-seeker-1', 'shortlisted', 6, 4, true],
  [1, 'usr-seeker-3', 'shortlisted', 8, 5, true],
  [2, 'usr-seeker-3', 'screening', 4, 3, false],
  [21, 'usr-seeker-2', 'interview', 7, 5, true],
  [22, 'usr-seeker-2', 'screening', 3, 4, false],
  [11, 'usr-seeker-2', 'applied', 2, 0, false],
  [13, 'usr-seeker-4', 'shortlisted', 5, 4, false],
  [16, 'usr-seeker-4', 'applied', 1, 0, false],
  [7, 'usr-seeker-5', 'screening', 6, 3, false],
  [27, 'usr-seeker-5', 'rejected', 12, 2, false],
  [19, 'usr-seeker-6', 'hired', 15, 5, true],
  [18, 'usr-seeker-6', 'applied', 2, 0, false],
  [6, 'usr-seeker-7', 'shortlisted', 5, 4, true],
  [23, 'usr-seeker-7', 'applied', 1, 0, false],
  [10, 'usr-seeker-8', 'screening', 3, 3, false],
  [9, 'usr-seeker-8', 'applied', 2, 0, false],
  [14, 'usr-seeker-1', 'applied', 1, 0, false],
  [20, 'usr-seeker-5', 'applied', 1, 0, false],
  [12, 'usr-seeker-2', 'applied', 1, 0, false],
  [30, 'usr-seeker-6', 'applied', 2, 0, false],
  [32, 'usr-seeker-8', 'applied', 2, 0, false],
  [33, 'usr-seeker-7', 'applied', 1, 0, false]
];

const STATUS_FLOW = {
  applied: ['applied'],
  screening: ['applied', 'screening'],
  shortlisted: ['applied', 'screening', 'shortlisted'],
  interview: ['applied', 'screening', 'shortlisted', 'interview'],
  offer: ['applied', 'screening', 'shortlisted', 'interview', 'offer'],
  hired: ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired'],
  rejected: ['applied', 'rejected'],
  withdrawn: ['applied', 'withdrawn']
};

const COVER_LETTERS = [
  'أتابع شركتكم من فترة وبحب طريقة شغلكم. خبرتي في المجال ده قريبة من اللي مطلوب في الإعلان، وأنا جاهز أبدأ فوراً وأتعلم أي حاجة ناقصة.',
  'الوظيفة دي بتجمع بين حاجتين بحبهم. في شغلي السابق اشتغلت على مشاريع مشابهة وحققت نتائج ملموسة، ويسعدني أشرحها في مقابلة.',
  'أنا مهتم بالوظيفة لأنها فرصة أطور فيها مهاراتي مع فريق محترم. عندي أساس قوي في المهارات المطلوبة ومستعد أثبت نفسي.',
  'قرأت الإعلان أكتر من مرة، والمهام واضحة ومتوافقة مع خبرتي. لو في تفاصيل محتاجة توضيح أنا موجود.',
  'بحب الشغل المنظم والواضح، والوصف هنا واضح جداً. أتمنى تكون فرصة نتكلم فيها.'
];

function seed(db) {
  db.users = [];
  db.companies = COMPANIES.map(function (c) {
    const extra = COMPANY_EN[c.name] || {};
    extra.cityEn = CITIES_EN[c.city] || c.city;
    return Object.assign({}, c, extra);
  });
  db.jobs = [];
  db.applications = [];
  db.threads = [];
  db.messages = [];
  db.savedSearches = [];
  db.notifications = [];
  db.interviews = [];
  db.offers = [];
  db.audit = [];

  // حساب الإدارة — الباسورد ممكن ييجي من متغير بيئة (مش بيتكتب في الكود ولا في الريبو)
  const adminPassword = process.env.WZ_ADMIN_PASSWORD || DEMO_PASSWORD;
  db.users.push({
    id: 'usr-admin', role: 'admin', name: 'إدارة وظفني', email: process.env.WZ_ADMIN_EMAIL || 'admin@wazefni.app',
    passwordHash: hashPassword(adminPassword), city: 'القاهرة', createdAt: daysAgo(120),
    status: 'active', avatarColor: '#212529'
  });

  // أصحاب العمل
  EMPLOYERS.forEach(function (e, i) {
    db.users.push({
      id: e.id, role: 'employer', name: e.name, email: e.email,
      passwordHash: hashPassword(DEMO_PASSWORD), companyId: e.companyId,
      jobTitle: e.jobTitle, city: db.companies[i].city, phone: '+20 100 000 000' + i,
      createdAt: daysAgo(90 - i), status: 'active',
      avatarColor: db.companies[i].color
    });
  });

  // الباحثون عن عمل
  SEEKERS.forEach(function (s, i) {
    db.users.push({
      id: s.id, role: 'seeker', name: s.name, email: s.email, title: s.title,
      city: s.city, phone: s.phone, years: s.years, educationLevel: s.educationLevel,
      skills: s.skills, bio: s.bio, experience: s.experience, education: s.education,
      links: s.links, passwordHash: hashPassword(DEMO_PASSWORD),
      createdAt: daysAgo(60 - i * 3), status: 'active',
      avatarColor: ['#1f6feb', '#7048e8', '#0b7285', '#c2255c', '#2b8a3e', '#e8590c', '#1098ad', '#f08c00'][i],
      cvFile: i < 3 ? { name: 'cv-' + s.name.split(' ')[0] + '.txt', size: 1200, type: 'text/plain', storedName: 'seed-cv-' + (i + 1) + '.txt', uploadedAt: daysAgo(10) } : null,
      openToWork: true
    });
  });

  // الوظائف
  JOBS.forEach(function (row, i) {
    const title = row[0];
    const dept = row[1];
    const companyId = row[2];
    const city = row[3];
    const mode = row[4];
    const type = row[5];
    const seniority = row[6];
    const smin = row[7];
    const smax = row[8];
    const skills = row[9];
    const years = row[10];
    const edu = row[11];
    const featured = row[12];
    const bullets = (DEPT_BULLETS[dept] || DEPT_BULLETS.engineering).slice(0, 4);
    const company = COMPANIES.filter(function (c) { return c.id === companyId; })[0];
    const summary = 'ندور على ' + title + ' للانضمام لفريق ' + company.name + ' في ' + city + '.';
    const desc = [
      summary,
      '',
      'المسؤوليات:',
      bullets.map(function (b) { return '- ' + b; }).join('\n'),
      '',
      'المتطلبات:',
      '- خبرة ' + (years === 0 ? 'لا تُشترط، ندرّب من الصفر' : ard(years) + ' سنة على الأقل') + ' في المجال',
      '- إجادة: ' + skills.slice(0, 3).join('، '),
      '- مهارات تواصل والقدرة على العمل داخل فريق'
    ].join('\n');

    db.jobs.push({
      id: 'job-' + (100 + i),
      companyId: companyId,
      employerId: EMPLOYERS.filter(function (e) { return e.companyId === companyId; })[0].id,
      title: title,
      titleEn: titleEn(title),
      dept: dept,
      city: city,
      cityEn: CITIES_EN[city] || city,
      workMode: mode,
      type: type,
      seniority: seniority,
      salaryMin: smin,
      salaryMax: smax,
      currency: 'EGP',
      skills: skills,
      minYears: years,
      education: edu,
      summary: summary,
      summaryEn: 'We are hiring a ' + titleEn(title) + ' to join ' + (COMPANY_EN[company.name] ? COMPANY_EN[company.name].nameEn : company.name) + ' in ' + (CITIES_EN[city] || city) + '.',
      descriptionEn: [
        'We are hiring a ' + titleEn(title) + ' to join ' + (COMPANY_EN[company.name] ? COMPANY_EN[company.name].nameEn : company.name) + ' in ' + (CITIES_EN[city] || city) + '.',
        '',
        'Responsibilities:',
        (DEPT_BULLETS_EN[dept] || DEPT_BULLETS_EN.engineering).slice(0, 4).map(function (b) { return '- ' + b; }).join('\n'),
        '',
        'Requirements:',
        '- ' + (years === 0 ? 'No prior experience required, we train from scratch' : years + '+ years of experience'),
        '- Hands-on: ' + skills.slice(0, 3).join(', '),
        '- Good communication and teamwork'
      ].join('\n'),
      description: desc,
      requirements: ['خبرة ' + ar.phrase(years, 'سنة', 'سنتين', 'سنوات'), 'إجادة ' + skills.slice(0, 2).join(' و'), 'مهارات تواصل'],
      questions: [
        { id: 'q1', text: 'إيه أقرب مشروع عملته للوظيفة دي؟', required: true },
        { id: 'q2', text: 'إمتى تقدر تبدأ؟', required: false }
      ],
      deadline: daysFromNow(20 + (i % 25)),
      status: 'published',
      featured: !!featured,
      views: 40 + ((i * 37) % 400),
      createdAt: daysAgo(1 + (i % 14)),
      updatedAt: daysAgo(i % 5)
    });
  });

  // وظيفتان كمسودة (مش منشورين)
  db.jobs.push({
    id: 'job-900', companyId: 'com-1', employerId: 'usr-emp-1',
    title: 'مطور واجهات (مسودة)', dept: 'engineering', city: 'القاهرة',
    workMode: 'hybrid', type: 'full', seniority: 'mid', salaryMin: 16000, salaryMax: 24000,
    currency: 'EGP', skills: ['react', 'javascript'], minYears: 2, education: 'bachelor',
    summary: 'مسودة إعلان لم يتم نشره بعد.',
    description: 'مسودة: نكتب هنا تفاصيل الوظيفة قبل النشر.',
    requirements: [], questions: [], deadline: daysFromNow(30), status: 'draft',
    featured: false, views: 0, createdAt: daysAgo(1), updatedAt: daysAgo(1)
  });
  db.jobs.push({
    id: 'job-901', companyId: 'com-3', employerId: 'usr-emp-3',
    title: 'مصمم جرافيك (مسودة)', dept: 'design', city: 'الإسكندرية',
    workMode: 'onsite', type: 'full', seniority: 'junior', salaryMin: 9000, salaryMax: 13000,
    currency: 'EGP', skills: ['photoshop', 'illustrator'], minYears: 1, education: 'bachelor',
    summary: 'مسودة إعلان لم يتم نشره بعد.',
    description: 'مسودة: نكتب هنا تفاصيل الوظيفة قبل النشر.',
    requirements: [], questions: [], deadline: daysFromNow(30), status: 'draft',
    featured: false, views: 0, createdAt: daysAgo(2), updatedAt: daysAgo(2)
  });

  // الطلبات
  APPLICATION_PLAN.forEach(function (row, i) {
    const job = db.jobs[row[0]];
    const seeker = db.users.filter(function (u) { return u.id === row[1]; })[0];
    const status = row[2];
    const ago = row[3];
    const chain = STATUS_FLOW[status] || ['applied'];
    const timeline = chain.map(function (s, idx) {
      return {
        status: s,
        at: daysAgo(Math.max(0, ago - idx * 2)),
        by: idx === 0 ? seeker.id : job.employerId,
        note: idx === 0 ? 'تم التقديم' : 'تحديث الحالة'
      };
    });
    db.applications.push({
      id: 'app-' + (200 + i),
      jobId: job.id,
      userId: seeker.id,
      status: status,
      coverLetter: COVER_LETTERS[i % COVER_LETTERS.length],
      answers: [
        { q: 'إيه أقرب مشروع عملته للوظيفة دي؟', a: 'شغلت على مشروع قريب جداً من المهام المطلوبة، وأقدر أعرض تفاصيله في المقابلة.' },
        { q: 'إمتى تقدر تبدأ؟', a: 'خلال أسبوعين من العرض.' }
      ],
      cvFile: seeker.cvFile ? seeker.cvFile.name : null,
      rating: row[4],
      starred: row[5],
      notes: row[4] >= 4 ? 'انطباع أولي جيد، يستحق مقابلة.' : '',
      timeline: timeline,
      createdAt: daysAgo(ago),
      updatedAt: daysAgo(Math.max(0, ago - 2))
    });
  });

  // عروض عمل تجريبية — صفحة «عروض العمل» كانت فاضية تمامًا في الديمو،
  // فمحدش يقدر يشوف شكل العرض المستني رد/المقبول/المنتهي
  const OFFER_PLAN = [
    // [appId, status, salary, createdDaysAgo, expiresInDays, startInDays, notes]
    ['app-200', 'sent', 24000, 2, 5, 21, 'عرض لمطور واجهات أمامية في فريق المنتج.'],
    // التواريخ بعد تاريخ التقديم دايمًا — عرض بتاريخ أقدم من الطلب بيطلّع «زمن وصول» بالسالب
    ['app-202', 'accepted', 38000, 4, 4, 14, 'عرض لمطور باك إند Node.js في فريق المنصة.'],
    ['app-213', 'sent', 42000, 3, -1, 10, 'عرض لمهندس DevOps في فريق البنية التحتية.']
  ];
  OFFER_PLAN.forEach(function (row, i) {
    const app = db.applications.filter(function (a) { return a.id === row[0]; })[0];
    if (!app) return;
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    if (!job) return;
    const seeker = db.users.filter(function (u) { return u.id === app.userId; })[0];
    const offer = {
      id: 'off-' + (500 + i),
      applicationId: app.id, jobId: job.id, seekerId: app.userId, employerId: job.employerId,
      salary: row[2],
      startDate: daysFromNow(row[5]),
      notes: row[6],
      benefits: 'تأمين طبي، 21 يوم إجازة سنوية، وإمكانية العمل الهجين.',
      probationMonths: 3,
      status: row[1],
      createdAt: daysAgo(row[3]),
      expiresAt: daysFromNow(row[4]),
      respondedAt: row[1] === 'accepted' ? daysAgo(row[3] - 2) : null,
      declineReason: ''
    };
    if (row[1] === 'accepted') {
      // موقّع من الطرفين ومربوط بمرحلة «تم التعيين» في نفس الطلب
      offer.signatures = {
        employer: { name: 'نورة عبد الرحمن', at: daysAgo(row[3]), userId: job.employerId },
        seeker: { name: seeker ? seeker.name : '', at: daysAgo(Math.max(0, row[3] - 2)), userId: app.userId }
      };
      app.status = 'hired';
      app.timeline.push({ status: 'hired', at: daysAgo(Math.max(0, row[3] - 2)), by: app.userId, note: 'الباحث قبل العرض' });
    } else {
      app.status = 'offer';
      app.timeline.push({ status: 'offer', at: daysAgo(row[3]), by: job.employerId, note: 'تم إرسال عرض عمل' });
    }
    app.updatedAt = daysAgo(Math.max(0, row[3] - 1));
    db.offers.push(offer);
  });

  // وظائف محفوظة تجريبية لأحمد — عمود «وظائف محفوظة» كان فاضي تمامًا في الديمو.
  // مختارة من مهاراته (react/javascript/css/html/git/figma)
  const ahmedUser = db.users.filter(function (u) { return u.id === 'usr-seeker-1'; })[0];
  if (ahmedUser) ahmedUser.savedJobs = ['job-100', 'job-104', 'job-113', 'job-128'];

  // محادثات
  const threadSeed = [
    { appIdx: 0, msgs: [['employer', 'أهلاً أحمد، ملفك عجبنا. تحب نحدد مقابلة الأسبوع الجاي؟'], ['seeker', 'أهلاً، متاح يوم الثلاثاء أو الأربعاء بعد العصر.'], ['employer', 'تمام، الثلاثاء الساعة 4 عصراً عبر جوجل ميت.']] },
    { appIdx: 4, msgs: [['seeker', 'شكراً على الاهتمام بطلبي. لو في أي تفاصيل ناقصة أنا موجود.'], ['employer', 'تمام، بنراجع الملفات وبنرد خلال أسبوع.']] },
    { appIdx: 3, msgs: [['employer', 'مرحباً يوسف، عندنا سؤال عن خبرتك في قواعد البيانات.']] },
    { appIdx: 11, msgs: [['seeker', 'أنا مهتم جداً بالوظيفة، ويسعدني أجاوب على أي أسئلة.']] }
  ];
  threadSeed.forEach(function (t, i) {
    const app = db.applications[t.appIdx];
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    const thread = {
      id: 'thr-' + (300 + i),
      jobId: app.jobId,
      applicationId: app.id,
      seekerId: app.userId,
      employerId: job.employerId,
      createdAt: daysAgo(5 - i),
      updatedAt: daysAgo(1)
    };
    db.threads.push(thread);
    t.msgs.forEach(function (m, k) {
      db.messages.push({
        id: 'msg-' + (400 + i * 10 + k),
        threadId: thread.id,
        senderId: m[0] === 'employer' ? job.employerId : app.userId,
        senderRole: m[0],
        body: m[1],
        readBy: [],
        createdAt: daysAgo(4 - i),
        ts: daysAgo(4 - i) + '-' + k
      });
    });
  });

  // بحثات محفوظة
  db.savedSearches.push({
    id: 'svs-1', userId: 'usr-seeker-1', name: 'وظائف React في القاهرة',
    query: { q: 'React', city: 'القاهرة', type: '', mode: '' }, alerts: true,
    frequency: 'daily', createdAt: daysAgo(8), lastRunAt: daysAgo(1)
  });
  db.savedSearches.push({
    id: 'svs-2', userId: 'usr-seeker-1', name: 'كل الوظائف عن بعد',
    query: { q: '', city: '', type: '', mode: 'remote' }, alerts: false,
    frequency: 'weekly', createdAt: daysAgo(3), lastRunAt: null
  });

  // إشعارات
  const notifSeed = [
    ['usr-seeker-1', 'application', 'تم نقلك لمرحلة المقابلة في وظيفة "مطور واجهات أمامية (React)".', 'app-200'],
    ['usr-seeker-1', 'message', 'رسالة جديدة من نورة عبد الرحمن بخصوص طلبك.', 'thr-300'],
    ['usr-seeker-1', 'job', 'وظيفة جديدة تناسب ملفك: مطور Full Stack في شركة نون.', 'job-104'],
    ['usr-emp-1', 'application', 'طلب جديد على وظيفة "مطور واجهات أمامية (React)".', 'app-200'],
    ['usr-emp-1', 'application', 'طلب جديد على وظيفة "مطور Full Stack".', 'app-217'],
    ['usr-seeker-2', 'application', 'تم نقلك لمرحلة المقابلة في وظيفة "محلل بيانات".', 'app-204']
  ];
  notifSeed.forEach(function (n, i) {
    db.notifications.push({
      id: 'ntf-' + (500 + i), userId: n[0], type: n[1], text: n[2], link: n[3],
      read: i > 3, createdAt: daysAgo(i % 3)
    });
  });

  // مقابلات
  db.interviews.push({
    id: 'int-1', applicationId: 'app-200', jobId: 'job-100', seekerId: 'usr-seeker-1',
    employerId: 'usr-emp-1', mode: 'online', link: 'https://meet.example.com/wazefni',
    when: daysFromNow(3), durationMin: 45, notes: 'مقابلة تقنية أولى', status: 'scheduled',
    createdAt: daysAgo(1)
  });
  db.interviews.push({
    id: 'int-2', applicationId: 'app-204', jobId: 'job-121', seekerId: 'usr-seeker-2',
    employerId: 'usr-emp-5', mode: 'online', link: 'https://meet.example.com/data',
    when: daysFromNow(5), durationMin: 30, notes: 'مقابلة مع قائدة الفريق', status: 'scheduled',
    createdAt: daysAgo(1)
  });

  // ملفات السيرة الذاتية للباحثين التجريبيين: لازم الملف يكون مكتوب على القرص،
  // مش metadata بس — وإلا زرار «تحميل السيرة» بيرجّع 404 JSON.
  db.users.forEach(function (u) {
    if (!u.cvFile || !u.cvFile.storedName) return;
    const body = [
      u.name, (u.title || '') + ' — ' + (u.city || ''), u.email + ' · ' + (u.phone || ''), '',
      'نبذة', u.bio || '', '',
      'المهارات', (u.skills || []).join(' · '), '',
      'الخبرة',
      (u.experience || []).map(function (e) {
        return '- ' + (e.role || '') + ' — ' + (e.company || '') + (e.from ? ' (' + e.from + (e.to ? ' - ' + e.to : '') + ')' : '') + (e.note ? ': ' + e.note : '');
      }).join('\n'),
      '',
      'التعليم',
      (u.education || []).map(function (e) {
        return '- ' + (e.degree || '') + ' — ' + (e.school || '') + (e.year ? ' (' + e.year + ')' : '');
      }).join('\n'),
      '', 'روابط', Object.keys(u.links || {}).map(function (k) { return k + ': ' + u.links[k]; }).join(' · ')
    ].join('\n');
    try {
      fs.mkdirSync(store.UPLOAD_DIR, { recursive: true });
      const target = path.join(store.UPLOAD_DIR, u.cvFile.storedName);
      fs.writeFileSync(target, '\ufeff' + body, 'utf8');
      u.cvFile.size = fs.statSync(target).size;
    } catch (e) {
      // لو الكتابة فشلت، سيب الميتاداتا زي ما هي — الصفحة بتقول للمستخدم الملف مش موجود
    }
  });

  db.meta.seededAt = new Date().toISOString();
}

module.exports = { seed, DEMO_PASSWORD };
