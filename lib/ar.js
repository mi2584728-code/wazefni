// مطابقة العدد للمعدود في العربي: 1 مفرد، 2 مثنى، 3–10 جمع، 11+ مفرد.
function pick(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const m = v % 100;
  if (m === 2) return two;
  if (m >= 3 && m <= 10) return few;
  return one;
}

// الكلمة بس
function noun(n, one, two, few) { return pick(n, one, two, few); }

// الرقم + الكلمة
function phrase(n, one, two, few) {
  const v = Math.abs(Math.trunc(Number(n) || 0));
  const form = pick(v, one, two, few);
  if (v === 1 || v === 2) return form;
  return v + ' ' + form;
}

const SKILLS = {
  html: 'HTML', css: 'CSS', javascript: 'JavaScript', typescript: 'TypeScript', react: 'React',
  'react native': 'React Native', vue: 'Vue', angular: 'Angular', next: 'Next.js', 'next.js': 'Next.js',
  node: 'Node.js', 'node.js': 'Node.js', express: 'Express', php: 'PHP', laravel: 'Laravel', python: 'Python',
  django: 'Django', flutter: 'Flutter', dart: 'Dart', swift: 'Swift', kotlin: 'Kotlin', java: 'Java',
  'c#': 'C#', 'c++': 'C++', sql: 'SQL', mysql: 'MySQL', postgres: 'PostgreSQL', postgresql: 'PostgreSQL',
  mongodb: 'MongoDB', redis: 'Redis', git: 'Git', github: 'GitHub', docker: 'Docker', kubernetes: 'Kubernetes',
  aws: 'AWS', azure: 'Azure', figma: 'Figma', sketch: 'Sketch', photoshop: 'Photoshop', illustrator: 'Illustrator',
  seo: 'SEO', sem: 'SEM', copywriting: 'الكتابة الإعلانية', storytelling: 'السرد القصصي', arabic: 'اللغة العربية', english: 'اللغة الإنجليزية',
  excel: 'Excel', 'power bi': 'Power BI', tableau: 'Tableau', jira: 'Jira', agile: 'Agile', scrum: 'Scrum',
  'rest api': 'REST API', graphql: 'GraphQL', 'ui/ux': 'UI/UX', ui: 'UI', ux: 'UX',
  premiere: 'Premiere Pro', 'after effects': 'After Effects', video: 'مونتاج الفيديو', design: 'التصميم', ads: 'الإعلانات المدفوعة',

  'digital marketing': 'التسويق الرقمي', 'social media': 'السوشيال ميديا', 'project management': 'إدارة المشاريع',
  'data analysis': 'تحليل البيانات', 'machine learning': 'تعلم الآلة', 'content writing': 'كتابة المحتوى'
};

function skillLabel(skill) {
  const raw = String(skill == null ? '' : skill).trim();
  if (!raw) return '';
  const hit = SKILLS[raw.toLowerCase()];
  if (hit) return hit;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

module.exports = { noun: noun, phrase: phrase, skillLabel: skillLabel };
