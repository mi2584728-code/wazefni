// ============================================================
// core.js — الأساس: الاتصال بالـ API، الراوتر، أدوات الواجهة
// ============================================================

export const state = {
  user: null,
  unread: 0,
  theme: localStorage.getItem('wz-theme') || 'light',
  lastSearch: null
};

// ---------- الاتصال بالسيرفر ----------

// لغة الواجهة الحالية
export function uiLang() {
  try {
    if (document.documentElement.getAttribute('dir') === 'ltr') return 'en';
    return localStorage.getItem('wz_lang') === 'en' ? 'en' : 'ar';
  } catch (e) { return 'ar'; }
}

// توكن الحماية من CSRF: بيتحط في كوكي من السيرفر وبينبع مع كل طلب معدّل
export function csrfToken() {
  const m = document.cookie.match(/(?:^|;\s*)wz_csrf=([a-f0-9]{32})/);
  return m ? m[1] : '';
}

export async function api(path, options) {
  const opts = options || {};
  const init = {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrfToken(), 'X-Lang': uiLang() },
    credentials: 'same-origin'
  };
  if (opts.body !== undefined) init.body = JSON.stringify(opts.body);
  // الشبكة نفسها ممكن تفشل (نت مقطوع/السيرفر نايم). قبل كده كان الخطأ بيطلع
  // «Failed to fetch» بالإنجليزي في وش المستخدم — بقى رسالة عربية واضحة
  const netFail = function () {
    const err = new Error(_t('err.net'));
    err.offline = true;
    return err;
  };
  let res;
  try { res = await fetch('/api' + path, init); }
  catch (e) { throw netFail(); }
  // لو رمز الحماية انتهى: نجيبه من جديد ونجرب مرة واحدة
  if (res.status === 403) {
    let peek = null;
    try { peek = await res.clone().json(); } catch (e) { peek = null; }
    if (peek && peek.csrf) {
      try {
        await fetch('/api/health', { credentials: 'same-origin' });
        init.headers['X-CSRF-Token'] = csrfToken();
        res = await fetch('/api' + path, init);
      } catch (e) { throw netFail(); }
    }
  }
  let data = null;
  const text = await res.text();
  try { data = text ? JSON.parse(text) : null; } catch (e) { data = { message: text }; }
  if (!res.ok) {
    const err = new Error((data && data.message) || _t('err.generic'));
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

// ---------- إشعارات الموبايل (بند 200) ----------

// بيسأل إذن الإشعارات مرة واحدة وبيرجّع الحالة
export async function askPushPermission() {
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  try { return await Notification.requestPermission(); } catch (e) { return 'error'; }
}

// بيبعت إشعار نظام (بانر على الموبايل) لو الإذن متاح
export async function notifyMobile(title, body, url) {
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
  const opts = {
    body: body || '',
    icon: '/img/logo.svg',
    badge: '/img/logo.svg',
    dir: 'rtl',
    lang: 'ar',
    tag: 'wz-notif',
    data: { url: url || '/' }
  };
  try {
    if (navigator.serviceWorker && navigator.serviceWorker.ready) {
      const reg = await navigator.serviceWorker.ready;
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(title, opts);
        return true;
      }
    }
    new Notification(title, opts);
    return true;
  } catch (e) { return false; }
}

// ---------- أدوات نصية ----------

// اسم ملف للتحميل: كروم بيرمي الاسم كله لو فيه أي حرف مش لاتيني، فالمستخدم
// بيلاقي ملف اسمه «download» من غير امتداد ومش عارف يفتحه. بنحوّل لأقرب اسم لاتيني
// آمن، ولو ما فضلش حاجة نستخدم اسم بديل واضح.
export function dlFileName(raw, fallback) {
  const ascii = String(raw || '')
    .replace(/[^\x20-\x7E]/g, ' ')
    .replace(/[^A-Za-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  return ascii || String(fallback || 'wazefni-file');
}

export function esc(value) {
  return String(value === undefined || value === null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function initials(name) {
  const parts = String(name || _t('common.initialFallback')).trim().split(/\s+/);
  return parts.slice(0, 2).map(function (p) { return p.charAt(0); }).join('');
}

// دوال التنسيق اتنقلت لـ format.js — بنعيد تصديرها هنا عشان كل الاستيرادات القديمة تفضل شغالة
import { arPhrase, fmtNum, toArDigits, parseNum } from './format.js';
import { t as _t } from './i18n-keys.js';
export { fmtNum, toArDigits, parseNum, arPick, arNoun, arPhrase } from './format.js';

const AR_MONTHS = ['date.m0', 'date.m1', 'date.m2', 'date.m3', 'date.m4', 'date.m5',
  'date.m6', 'date.m7', 'date.m8', 'date.m9', 'date.m10', 'date.m11'];

export function fmtDate(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return toArDigits(d.getDate()) + ' ' + _t(AR_MONTHS[d.getMonth()]) + ' ' + toArDigits(d.getFullYear());
}

// أرقام لاتينية في كل حاجة: التاريخ والوقت والعدّادات بنفس شكل الأسعار
export function fmtDayShort(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return toArDigits(d.getDate()) + ' ' + _t(AR_MONTHS[d.getMonth()]);
}

export function fmtTime(iso) {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return '';
  return toArDigits(String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'));
}

export function fmtDateTime(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return fmtDate(iso) + ' · ' + toArDigits(hh + ':' + mm);
}

export function fmtRelative(iso) {
  if (!iso) return '';
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.round(diff / 60000);
  if (mins < 1) return _t('date.now');
  if (mins < 60) return _t('date.ago', { list: arPhrase(mins, _t('date.minOne'), _t('date.minTwo'), _t('date.minMany')) });
  const hours = Math.round(mins / 60);
  if (hours < 24) return _t('date.ago', { list: arPhrase(hours, _t('date.hourOne'), _t('date.hourTwo'), _t('date.hourMany')) });
  const days = Math.round(hours / 24);
  if (days === 1) return _t('date.yesterday');
  if (days < 30) return _t('date.ago', { list: arPhrase(days, _t('date.dayOne'), _t('date.dayTwo'), _t('date.dayMany')) });
  return fmtDate(iso);
}

export function fmtMoney(n) {
  if (!n) return _t('money.unknown');
  return fmtNum(n) + _t('money.egp');
}

// الراتب نص لاتيني جوه صفحة عربية: من غير عزل، المتصفح بيقلب ترتيب الطرفين
// بصريًا فيطلع «35,000 - 25,000» وهو في الداتا «25,000 - 35,000».
// U+2066 (LRI) و U+2069 (PDI) بيعزلوا الرقم كوحدة واحدة في أي سياق.
const LRI = '\u2066';
const PDI = '\u2069';
export function fmtSalary(min, max) {
  if (!min && !max) return _t('money.salaryTbd');
  // الأرقام عربي-هندي: العزل LTR بيخلّي «٤٥٠٠ - ٨٠٠٠» تقرأ من الصغير للكبير
  if (min && max) return LRI + fmtNum(min) + ' - ' + fmtNum(max) + _t('money.egp') + PDI;
  return LRI + fmtMoney(min || max) + PDI;
}

export const LABELS = {
  get type() {
    return { full: _t('job.type.full'), part: _t('job.type.part'), contract: _t('job.type.contract'), internship: _t('job.type.internship') };
  },
  get mode() {
    return { onsite: _t('job.mode.onsite'), remote: _t('job.mode.remote'), hybrid: _t('job.mode.hybrid') };
  },
  get seniority() {
    return {
      intern: _t('job.seniority.intern'), junior: _t('job.seniority.junior'), mid: _t('job.seniority.mid'),
      senior: _t('job.seniority.senior'), lead: _t('job.seniority.lead')
    };
  },
  get dept() {
    return {
      engineering: _t('job.dept.engineering'), data: _t('job.dept.data'), design: _t('job.dept.design'),
      marketing: _t('job.dept.marketing'), product: _t('job.dept.product'), support: _t('job.dept.support'),
      finance: _t('job.dept.finance'), hr: _t('job.dept.hr'), content: _t('job.dept.content'),
      ops: _t('job.dept.ops'), it: _t('job.dept.it'), mobile: _t('job.dept.mobile'),
      success: _t('job.dept.success'), business: _t('job.dept.business'), account: _t('job.dept.account')
    };
  },
  get education() {
    return {
      none: _t('job.edu.none'), diploma: _t('job.edu.diploma'), bachelor: _t('job.edu.bachelor'),
      master: _t('job.edu.master'), phd: _t('job.edu.phd')
    };
  },
  // أسماء المراحل من مفاتيح i18n (getter: بتتقرا باللغة الحالية كل مرة)
  get stage() {
    return {
      applied: _t('stage.applied'), screening: _t('stage.screening'), shortlisted: _t('stage.shortlisted'),
      interview: _t('stage.interview'), offer: _t('stage.offer'), hired: _t('stage.hired'),
      rejected: _t('stage.rejected'), withdrawn: _t('stage.withdrawn')
    };
  },
  // طريقة المقابلة (online/onsite) — عشان مايطلعش كود إنجليزي جوه جملة عربية
  get ivMode() {
    return { online: _t('emp.m.online'), onsite: _t('emp.m.onsite') };
  },
  // مصدر التقديم — القيم الداخلية (job-page, bulk, embed...) لازم تظهر بالعربي دايماً
  get source() {
    return {
      'job-page': _t('src.jobPage'), bulk: _t('src.bulk'), shared: _t('src.shared'),
      embed: _t('src.embed'), import: _t('src.import'), other: _t('src.other')
    };
  }
};

// أي مصدر مش معروف بيتكتب «أخرى» بدل ما يتسرّب كود إنجليزي على الصفحة
export function sourceLabel(value) {
  if (!value) return LABELS.source['job-page'];
  return LABELS.source[String(value)] || LABELS.source.other;
}

// ---------- أيقونات ----------

const ICON_PATHS = {
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  bell: '<path d="M18 8a6 6 0 1 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  briefcase: '<rect x="2" y="7" width="20" height="14" rx="2"/><path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9"/>',
  chart: '<path d="M3 3v18h18"/><path d="M18 9l-5 5-3-3-4 4"/>',
  message: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  doc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  star: '<path d="m12 2 3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>',
  filter: '<path d="M22 3H2l8 9.5V19l4 2v-8.5z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><path d="m16 17 5-5-5-5"/><path d="M21 12H9"/>',
  home: '<path d="m3 10 9-7 9 7v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-2.9 1.2V21a2 2 0 1 1-4 0v-.1A1.7 1.7 0 0 0 7 19.4a1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1A1.7 1.7 0 0 0 3 15H3a2 2 0 1 1 0-4h.1A1.7 1.7 0 0 0 4.6 7a1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1A1.7 1.7 0 0 0 9 3h.1A2 2 0 1 1 13 3v.1A1.7 1.7 0 0 0 15 4.6a1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1A1.7 1.7 0 0 0 21 9v.1a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1z"/>',
  location: '<path d="M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z"/><circle cx="12" cy="10" r="3"/>',
  money: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5-5 5 5"/><path d="M12 5v12"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="M7 10l5 5 5-5"/><path d="M12 15V3"/>',
  trash: '<path d="M3 6h18"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6M14 11v6"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  bookmark: '<path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"/>',
  building: '<rect x="4" y="2" width="16" height="20" rx="2"/><path d="M9 22v-4h6v4"/><path d="M8 6h.01M16 6h.01M8 10h.01M16 10h.01M8 14h.01M16 14h.01"/>',
  shield: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
};

export function icon(name, size) {
  const p = ICON_PATHS[name] || '';
  const s = size || 18;
  return '<svg class="icon" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + '</svg>';
}

// ---------- عناصر ----------

export function el(html) {
  const t = document.createElement('template');
  t.innerHTML = String(html).trim();
  return t.content.firstElementChild;
}

// أسماء التقنيات بأسمائها الصح (مش lowercase وسط جملة عربية)
const SKILL_LABELS = {
  html: 'HTML', css: 'CSS', javascript: 'JavaScript', js: 'JavaScript', typescript: 'TypeScript',
  react: 'React', 'react native': 'React Native', vue: 'Vue', angular: 'Angular', next: 'Next.js',
  'next.js': 'Next.js', node: 'Node.js', 'node.js': 'Node.js', express: 'Express', php: 'PHP',
  laravel: 'Laravel', python: 'Python', django: 'Django', flutter: 'Flutter', dart: 'Dart',
  swift: 'Swift', kotlin: 'Kotlin', java: 'Java', 'c#': 'C#', 'c++': 'C++', sql: 'SQL',
  mysql: 'MySQL', postgres: 'PostgreSQL', postgresql: 'PostgreSQL', mongodb: 'MongoDB',
  redis: 'Redis', git: 'Git', github: 'GitHub', docker: 'Docker', kubernetes: 'Kubernetes',
  aws: 'AWS', azure: 'Azure', figma: 'Figma', sketch: 'Sketch', photoshop: 'Photoshop',
  illustrator: 'Illustrator', seo: 'SEO', sem: 'SEM', copywriting: 'Copywriting',
  storytelling: 'السرد القصصي', arabic: 'اللغة العربية', english: 'اللغة الإنجليزية', excel: 'Excel',
  'power bi': 'Power BI', tableau: 'Tableau', jira: 'Jira', agile: 'Agile', scrum: 'Scrum',
  'rest api': 'REST API', graphql: 'GraphQL', 'ui/ux': 'UI/UX', ui: 'UI', ux: 'UX',
  'digital marketing': 'التسويق الرقمي', 'social media': 'السوشيال ميديا',
  'project management': 'إدارة المشاريع', 'data analysis': 'تحليل البيانات',
  'machine learning': 'تعلم الآلة', pytorch: 'PyTorch', tensorflow: 'TensorFlow',
  'content writing': 'كتابة المحتوى', 'video editing': 'مونتاج الفيديو', 'motion design': 'موشن جرافيك',
  'ui/ux': 'UI/UX', communication: 'التواصل', teamwork: 'العمل الجماعي', leadership: 'القيادة'
};

export function skillLabel(skill) {
  const raw = String(skill == null ? '' : skill).trim();
  if (!raw) return '';
  const hit = SKILL_LABELS[raw.toLowerCase()];
  if (hit) return hit;
  return raw.charAt(0).toUpperCase() + raw.slice(1);
}

export function avatar(user, size) {
  const cls = size === 'lg' ? 'avatar avatar-lg' : (size === 'sm' ? 'avatar avatar-sm' : 'avatar');
  const color = (user && user.avatarColor) || '#0e7c66';
  return '<span class="' + cls + '" style="background:' + esc(color) + '">' + esc(initials(user && user.name)) + '</span>';
}

export function jobLogo(company, big) {
  const color = (company && company.color) || '#0e7c66';
  const name = (company && company.name) || _t('common.company');
  const cls = big ? 'job-logo' : 'job-logo';
  return '<span class="' + cls + '" style="background:' + esc(color) + '">' + esc(name.slice(0, 2)) + '</span>';
}

export function badge(status) {
  const label = LABELS.stage[status] || status;
  return '<span class="badge badge-' + esc(status) + '">' + esc(label) + '</span>';
}

// ---------- تنبيهات ----------

export function toast(message, type, opts) {
  const box = document.getElementById('toasts');
  if (!box) return;
  // تنبيه واحد في المرة: بنشيل اللي قبله بدل ما يتكدسوا فوق بعض
  Array.prototype.slice.call(box.children).forEach(function (old) { old.remove(); });
  const node = el('<div class="toast ' + (type || '') + '">' + esc(message) + '</div>');
  // توست فيه إجراء (تراجع/إلغاء) مبيختفيش لوحده: التراجع إجراء مش إشعار، ولو المستخدم سابه ومشي
  // لازم الفرصة تفضل موجودة. بيختفي بس لما يدوس الإجراء أو يقفله. أي توست تاني بيختفي لوحده.
  const hasAction = !!(opts && opts.action);
  if (hasAction) {
    const act = document.createElement('button');
    act.type = 'button';
    act.className = 'toast-action';
    act.textContent = opts.action;
    act.addEventListener('click', function () {
      node.remove();
      if (typeof opts.onAction === 'function') opts.onAction();
    });
    node.appendChild(act);
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'toast-x';
    close.setAttribute('aria-label', _t('common.close'));
    close.textContent = '✕';
    close.addEventListener('click', function () { node.remove(); });
    node.appendChild(close);
  }
  box.appendChild(node);
  if (!hasAction) {
    setTimeout(function () {
      node.style.opacity = '0';
      node.style.transform = 'translateY(6px)';
      node.style.transition = 'all .25s';
      setTimeout(function () { node.remove(); }, 260);
    }, 4500);
  }
}

// ---------- نوافذ ----------

// رابط الإشعار: بيحوّل معرّف العنصر (job-…/app-…/thr-…) لصفحته حسب دور المستخدم.
// مستخدمة في صفحة الإشعارات وفي لوحة الجرس — قبل كده الجرس كان بيسجّل «مقروء» وبس ومش بينقل.
// حقول التاريخ والوقت: <input type="datetime-local"> بيظهر بصيغة المتصفح (12/17/2026, 01:37 PM)
// جوه واجهة عربية، فبنستخدم حقلين منفصلين (تاريخ + ساعة) ونركّبهم إحنا.
export function dtFields(idPrefix, isoValue) {
  let d = '';
  let t = '';
  if (isoValue) {
    const dt = new Date(isoValue);
    if (!isNaN(dt.getTime())) {
      const p2 = function (n) { return String(n).padStart(2, '0'); };
      d = dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate());
      t = p2(dt.getHours()) + ':' + p2(dt.getMinutes());
    }
  }
  return '<div class="row" style="gap:8px">' +
    '<input class="input" type="date" id="' + idPrefix + 'Date" value="' + d + '" style="flex:1" />' +
    '<input class="input" type="time" id="' + idPrefix + 'Time" value="' + t + '" style="max-width:140px" />' +
    '</div>' +
    '<div class="small muted" id="' + idPrefix + 'Preview" style="margin-top:6px">' +
      (d && t ? esc(fmtDateTime(new Date(d + 'T' + t).toISOString())) : '') +
    '</div>';
}

// أي حقل بيمنع الإرسال (required/min/max/pattern) كان المتصفح بيوقف الفورم
// بفقاعة إنجليزي من عنده من غير أي رسالة مننا — فالمستخدم يشوف الزرار «مش شغال».
// بنضيف توست عربي مرة واحدة لكل محاولة، وبنسيب الفقاعة توضّح الحقل نفسه.
if (typeof document !== 'undefined') {
  document.addEventListener('invalid', function (e) {
    const el = e.target;
    if (!el || el.__wzInvalidToasted) return;
    el.__wzInvalidToasted = true;
    setTimeout(function () { el.__wzInvalidToasted = false; }, 1500);
    // اسم الحقل من اللابل بتاعه عشان الرسالة تقول إيه اللي محتاج تصحيح مش «فيه حاجة غلط»
    const fieldBox = el.closest ? el.closest('.field') : null;
    const labelEl = (fieldBox && fieldBox.querySelector('label')) || (el.closest ? el.closest('label') : null);
    const label = labelEl ? String(labelEl.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 36) : '';
    if (el.type === 'checkbox') { toast(_t('common.invalidCheckbox'), 'error'); return; }
    toast(label ? _t('common.invalidFieldNamed', { f: label }) : _t('common.invalidField'), 'error');
  }, true);
}

// معاينة عربية للميعاد المختار: شكل الحقلين نفسه بيحكمه المتصفح (بيقدر يعرض 12/17/2026)،
// فبنكتب تحتهم الميعاد بالعربي عشان المستخدم يشوف اللي اختاره من غير لبس.
if (typeof document !== 'undefined') {
  document.addEventListener('input', function (e) {
    const el = e.target;
    if (!el || !el.id || !/(Date|Time)$/.test(el.id)) return;
    const prefix = el.id.replace(/(Date|Time)$/, '');
    const box = document.getElementById(prefix + 'Preview');
    const dEl = document.getElementById(prefix + 'Date');
    const tEl = document.getElementById(prefix + 'Time');
    if (!box || !dEl || !tEl) return;
    if (!dEl.value || !tEl.value) { box.textContent = ''; return; }
    const dt = new Date(dEl.value + 'T' + tEl.value);
    box.textContent = isNaN(dt.getTime()) ? '' : fmtDateTime(dt.toISOString());
  });
}

export function dtFieldsValue(root, idPrefix) {
  const d = root.querySelector('#' + idPrefix + 'Date');
  const t = root.querySelector('#' + idPrefix + 'Time');
  if (!d || !t || !d.value || !t.value) return '';
  const dt = new Date(d.value + 'T' + t.value);
  return isNaN(dt.getTime()) ? '' : dt.toISOString();
}

export function notifHref(n, role) {
  const l = String((n && n.link) || '');
  if (!l) return '';
  if (l.charAt(0) === '/') return l;
  if (/^job-/.test(l)) return '/jobs/' + l;
  if (/^app-/.test(l)) return role === 'employer' ? '/employer/applicants/' + l : '/me/applications/' + l;
  if (/^thr-/.test(l)) return '/messages/' + l;
  if (/^int-/.test(l)) return '/me/interviews';
  if (/^svs-/.test(l)) return '/me/saved';
  if (/^cmp-/.test(l)) return '/companies/' + l;
  if (l === 'jobs') return '/jobs';
  return '';
}

export function openModal(opts) {
  const root = document.getElementById('modalRoot');
  const backdrop = el(
    '<div class="modal-backdrop">' +
      '<div class="modal ' + (opts.wide ? 'modal-wide' : '') + '" role="dialog" aria-modal="true">' +
        '<div class="modal-head"><h3 style="margin:0">' + esc(opts.title || '') + '</h3>' +
          '<button class="icon-btn" data-close aria-label="' + esc(_t('common.close')) + '">' + icon('x') + '</button></div>' +
        '<div class="modal-body">' + (opts.body || '') + '</div>' +
        (opts.footer ? '<div class="modal-foot">' + opts.footer + '</div>' : '') +
      '</div>' +
    '</div>'
  );
  root.appendChild(backdrop);
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    backdrop.remove();
    document.removeEventListener('keydown', onKey);
    if (typeof opts.onClose === 'function') opts.onClose();
  }
  function onKey(e) { if (e.key === 'Escape') close(); }
  backdrop.addEventListener('click', function (e) {
    if (e.target === backdrop || e.target.closest('[data-close]')) close();
  });
  document.addEventListener('keydown', onKey);
  if (typeof opts.onMount === 'function') opts.onMount(backdrop, close);
  return close;
}

export function confirmDialog(title, message, confirmLabel) {
  return new Promise(function (resolve) {
    openModal({
      title: title,
      body: '<p class="mb-0">' + esc(message) + '</p>',
      footer: '<button class="btn btn-danger" data-yes>' + esc(confirmLabel || _t('common.confirm')) + '</button>' +
              '<button class="btn btn-ghost" data-close>' + esc(_t('common.cancel')) + '</button>',
      onClose: function () { resolve(false); },
      onMount: function (root, closeFn) {
        root.querySelector('[data-yes]').addEventListener('click', function () {
          resolve(true);
          closeFn();
        });
      }
    });
  });
}

// ---------- الراوتر ----------

const routeTable = [];

export function route(pattern, handler) {
  routeTable.push({ pattern: pattern, parts: pattern.split('/').filter(Boolean), handler: handler });
}

export function navigate(path, opts) {
  const options = opts || {};
  if (options.replace) history.replaceState({}, '', path);
  else history.pushState({}, '', path);
  resolveRoute();
  window.scrollTo({ top: 0, behavior: options.instant ? 'auto' : 'smooth' });
}

export function currentPath() {
  return location.pathname.replace(/\/+$/, '') || '/';
}

export function resolveRoute() {
  const path = currentPath();
  const parts = path.split('/').filter(Boolean);
  let match = null;
  for (const r of routeTable) {
    if (r.parts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let i = 0; i < r.parts.length; i++) {
      if (r.parts[i].charAt(0) === ':') params[r.parts[i].slice(1)] = decodeURIComponent(parts[i]);
      else if (r.parts[i] !== parts[i]) { ok = false; break; }
    }
    if (ok) { match = { handler: r.handler, params: params, pattern: r.pattern }; break; }
  }
  const main = document.getElementById('main');
  // embed-mode بيتشال مع كل تنقّل — قبل كده كان بيفضل على body فالتطبيق كله يبقى من غير هيدر/فوتر
  document.body.classList.remove('embed-mode');
  if (!match) {
    main.innerHTML = '<div class="empty"><div class="icon">🔍</div><h2>' + esc(_t('err.notFoundTitle')) + '</h2>' +
      '<p>' + esc(_t('err.notFoundBody')) + '</p><a class="btn btn-primary" href="/" data-link>' + esc(_t('chrome.home')) + '</a></div>';
    return;
  }
  document.querySelectorAll('[data-link]').forEach(function (a) {
    const href = a.getAttribute('href');
    const on = href === path || (href !== '/' && path.indexOf(href) === 0);
    a.classList.toggle('active', on);
    if (on && href && href !== '/') a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
  Promise.resolve(match.handler({ params: match.params, path: path })).catch(function (err) {
    console.error(err);
    main.innerHTML = '<div class="empty"><h2>' + esc(_t('err.loadTitle')) + '</h2><p>' + esc(err.message) + '</p></div>';
  });
}

// ---------- تحويل الجداول لكروت على الموبايل (تلقائي) ----------
// أي جدول .table بيتحول كروت تحت 720px، وكل خلية بتاخد اسم عمودها.
export function decorateTables(root) {
  const scope = root || document;
  scope.querySelectorAll('table.table').forEach(function (table) {
    if (table.classList.contains('table-cards')) return;
    const heads = Array.prototype.map.call(table.querySelectorAll('thead th'), function (th) {
      return (th.innerText || '').replace(/\s+/g, ' ').trim();
    });
    if (!heads.length) return;
    table.classList.add('table-cards');
    table.querySelectorAll('tbody tr').forEach(function (tr) {
      Array.prototype.forEach.call(tr.children, function (td, idx) {
        if (td.tagName !== 'TD') return;
        if (td.hasAttribute('colspan')) { td.setAttribute('data-label', ''); td.classList.add('full'); return; }
        const label = heads[idx] || '';
        td.setAttribute('data-label', label);
        if (!label) td.classList.add('actions');
      });
    });
  });
}

// أرقام لوحات التحكم: أي رقم لاتيني بيوصل الشاشة جوه نص عربي بيتحوّل عربي-هندي هنا،
// عند حدّ الرسم — عشان مفيش مكوّن يقدر يختلف مع اللي جنبه.
const AR_D = ['\u0660', '\u0661', '\u0662', '\u0663', '\u0664', '\u0665', '\u0666', '\u0667', '\u0668', '\u0669'];
// أي حاجة المستخدم بيكتبها أو بينسخها مش بتتلمس: input/textarea/contenteditable
const AR_SKIP = '[dir="ltr"], .ltr-num, input, textarea, [contenteditable], script, style, code, pre, [data-raw-digits], a[href^="mailto:"], a[href^="tel:"]';
// تليفون، إيميل، رابط، كود/معرّف، اسم ملف — دي بتفضل لاتيني زي ما هي
const AR_KEEP = /(@|:\/\/|www\.|\b[A-Za-z]+-\d+|\b[\w\u0600-\u06FF-]+\.(pdf|docx?|txt|xlsx?|png|jpe?g))\b/i;

export function arDigitsInDom(root) {
  const scope = root || document.body;   // المودالات بتترسم برّه #main
  if (!scope || !document.createTreeWalker) return;
  const walker = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT, {
    acceptNode: function (node) {
      if (!/[0-9]/.test(node.data)) return NodeFilter.FILTER_REJECT;
      const p = node.parentElement;
      if (!p || p.closest(AR_SKIP)) return NodeFilter.FILTER_REJECT;
      if (AR_KEEP.test(node.data)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    }
  });
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);
  const conv = function (t) {
    return t
      .replace(/([0-9])\.([0-9])/g, '$1\u0000$2')
      .replace(/[0-9]/g, function (d) { return AR_D[+d]; })
      .replace(/\u0000/g, '\u066B')
      .replace(/%/g, '\u066A');
  };
  // اللي جوه عزل LRI…PDI (تليفون/كود) بيتساب زي ما هو — العزل نفسه إشارة «ده لاتيني»
  const convOutside = function (t) {
    const re = /\u2066[^\u2069]*\u2069/g;
    let out = '', last = 0, m;
    while ((m = re.exec(t))) { out += conv(t.slice(last, m.index)) + m[0]; last = m.index + m[0].length; }
    return out + conv(t.slice(last));
  };
  nodes.forEach(function (n) { n.data = convOutside(n.data); });
}

export function watchTables() {
  let timer = null;
  const pass = function () { decorateTables(document); arDigitsInDom(document.body); };
  pass();
  const obs = new MutationObserver(function () {
    if (timer) return;
    timer = setTimeout(function () { timer = null; pass(); }, 120);
  });
  obs.observe(document.body, { childList: true, subtree: true, characterData: true });
}

export function bootRouter() {
  document.addEventListener('click', function (e) {
    const a = e.target.closest('a[data-link]');
    if (!a) return;
    if (a.target === '_blank' || a.hasAttribute('download')) return;
    const href = a.getAttribute('href');
    if (!href || href.charAt(0) === '#' || href.indexOf('http') === 0) return;
    e.preventDefault();
    navigate(href);
  });
  window.addEventListener('popstate', resolveRoute);
}

// ---------- أدوات نماذج ----------

export function formData(form) {
  const out = {};
  new FormData(form).forEach(function (v, k) { out[k] = v; });
  return out;
}

export function fieldError(form, name, message) {
  const input = form.querySelector('[name="' + name + '"]');
  if (!input) return;
  input.classList.toggle('invalid', !!message);
  let hint = input.parentElement.querySelector('.error-text');
  if (!hint) {
    hint = el('<div class="error-text"></div>');
    input.parentElement.appendChild(hint);
  }
  hint.textContent = message || '';
}

export function loading(text) {
  return '<div class="card" style="text-align:center;padding:40px"><div class="spinner" style="margin:auto"></div><p class="muted mt-2">' + esc(text || _t('common.loading')) + '</p></div>';
}
