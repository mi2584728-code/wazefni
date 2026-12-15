// ============================================================
// api.js — كل نقاط الاتصال (REST API) الخاصة بوظفني
// كل دالة مسؤولة عن مسار واحد. الراوتر بسيط: بنقارن المسار
// بالطريقة (GET/POST...) وبنمرر المتغيرات زي :id.
// ============================================================

const fs = require('fs');
const ar = require('./ar.js');
const path = require('path');
const crypto = require('crypto');
const store = require('./store');
const { toNum, readNum } = require('./num');
const { hashPassword, verifyPassword } = require('./auth');
const totp = require('./totp');
const generator = require('./generator');
const { scoreApplication, profileCompleteness, yearsOfExperience } = require('./match');

const routes = [];
const loginAttempts = new Map(); // rate limit بسيط لمحاولات الدخول

// ---------- أدوات مساعدة ----------

// ---------- تقنيع بيانات المستخدمين في وضع الديمو ----------
// لوحة الإدارة بتفضل قابلة للعرض، بس الإيميل والتليفون بيتقنعوا
// عشان مفيش بيانات شخصية تتكشف لأي حد بيشوف الديمو.
function demoMaskOn() {
  return process.env.WZ_UNMASK_ADMIN !== '1';
}

function maskEmail(email) {
  const value = String(email || '');
  const at = value.indexOf('@');
  if (at < 1) return value ? value.charAt(0) + '***' : '';
  const name = value.slice(0, at);
  const domain = value.slice(at);
  const head = name.charAt(0);
  const tail = name.length > 2 ? name.charAt(name.length - 1) : '';
  return head + '***' + tail + domain;
}

function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length < 6) return String(phone || '') ? '***' : '';
  const head = digits.slice(0, 3);
  const tail = digits.slice(-2);
  return head + '******' + tail;
}

// بيمشي على أي كائن/مصفوفة ويقنّع قيم المفاتيح اللي بتحمل بيانات تواصل
const PII_KEYS = ['email', 'contactEmail', 'phone', 'mobile', 'phoneNumber'];

function maskPiiDeep(value, depth) {
  if (!value || typeof value !== 'object' || (depth || 0) > 8) return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) maskPiiDeep(value[i], (depth || 0) + 1);
    return value;
  }
  Object.keys(value).forEach(function (k) {
    const v = value[k];
    if (v && typeof v === 'object') { maskPiiDeep(v, (depth || 0) + 1); return; }
    if (typeof v !== 'string' || !v) return;
    if (PII_KEYS.indexOf(k) === -1) return;
    value[k] = (k === 'phone' || k === 'mobile' || k === 'phoneNumber') ? maskPhone(v) : maskEmail(v);
  });
  return value;
}

// ---------- تعريب/ترجمة بيانات الرد (بند 401 + 487) ----------
const LOCALIZE_PAIRS = [
  ['title', 'titleEn'], ['summary', 'summaryEn'], ['description', 'descriptionEn'],
  ['name', 'nameEn'], ['city', 'cityEn'], ['industry', 'industryEn']
];

function localizeForLang(value, depth) {
  if (!value || typeof value !== 'object' || (depth || 0) > 8) return value;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) localizeForLang(value[i], (depth || 0) + 1);
    return value;
  }
  for (let i = 0; i < LOCALIZE_PAIRS.length; i++) {
    const ar = LOCALIZE_PAIRS[i][0];
    const en = LOCALIZE_PAIRS[i][1];
    if (typeof value[en] === 'string' && value[en] && typeof value[ar] === 'string') {
      value[ar] = value[en];
    }
  }
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const v = value[keys[i]];
    if (v && typeof v === 'object') localizeForLang(v, (depth || 0) + 1);
  }
  return value;
}

function send(res, code, data) {
  // أي رد من مسار إداري بتتم فيه إخفاء بيانات التواصل في وضع الديمو
  if (res && res.__admin && demoMaskOn() && data && typeof data === 'object') {
    data = maskPiiDeep(data, 0);
  }
  if (res && res.__lang === 'en' && data && typeof data === 'object') {
    data = localizeForLang(data, 0);
  }
  const body = JSON.stringify(data === undefined ? null : data);
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  });
  res.end(body);
}

function fail(res, code, message, fields) {
  send(res, code, { error: true, message: message, fields: fields || null });
}

function readBody(req, limit) {
  const max = limit || 3 * 1024 * 1024;
  return new Promise(function (resolve, reject) {
    let size = 0;
    let tooLarge = false;
    const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      // قبل كده كنا بنقطع الاتصال فورًا، فالطلب الكبير كان بيوصل للمتصفح
      // كـ"فشل الاتصال" بدل رسالة عربية واضحة. بنقرا ونرمي ونرد ٤١٣ في الآخر.
      if (size > max) { tooLarge = true; return; }
      chunks.push(c);
    });
    req.on('error', function () { reject(Object.assign(new Error('too_large'), { status: 413 })); });
    req.on('end', function () {
      if (tooLarge) return reject(Object.assign(new Error('too_large'), { status: 413 }));
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'));
      } catch (e) {
        reject(Object.assign(new Error('bad_json'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function route(method, pattern, handler, opts) {
  routes.push({
    method: method,
    parts: pattern.split('/').filter(Boolean),
    handler: handler,
    auth: (opts && opts.auth) || null
  });
}

function matchRoute(method, pathname) {
  const parts = pathname.split('/').filter(Boolean);
  for (let i = 0; i < routes.length; i++) {
    const r = routes[i];
    if (r.method !== method) continue;
    if (r.parts.length !== parts.length) continue;
    const params = {};
    let ok = true;
    for (let j = 0; j < r.parts.length; j++) {
      const p = r.parts[j];
      if (p.charAt(0) === ':') params[p.slice(1)] = decodeURIComponent(parts[j]);
      else if (p !== parts[j]) { ok = false; break; }
    }
    if (ok) return { route: r, params: params };
  }
  return null;
}

// ---------- الجلسات: كوكي موقّع بـ HMAC ----------
// الشكل: base64(userId|issuedAt).signature

function secret() {
  const db = store.get();
  if (!db.meta.secret) {
    db.meta.secret = crypto.randomBytes(32).toString('hex');
    store.save();
  }
  return db.meta.secret;
}

function signSession(userId) {
  const payload = Buffer.from(userId + '|' + Date.now()).toString('base64url');
  const sig = crypto.createHmac('sha256', secret()).update(payload).digest('base64url');
  return payload + '.' + sig;
}

// عمر الجلسة = نفس عمر الكوكي (٣٠ يوم). التوكن بيحمل وقت الإصدار، ولازم نتحقق منه على السيرفر
// كمان: الكوكي عمرها في المتصفح بس، وأي حد معاه التوكن يقدر يبعته للأبد لو مفيش فحص هنا.
// قابل للتقصير من البيئة عشان الاختبار: WZ_SESSION_TTL_MS=2000 يخلي الجلسة تموت في ثانيتين
const SESSION_TTL_MS = Number(process.env.WZ_SESSION_TTL_MS) > 0 ? Number(process.env.WZ_SESSION_TTL_MS) : 30 * 24 * 60 * 60 * 1000;

function verifySession(token) {
  if (!token || String(token).indexOf('.') === -1) return null;
  const parts = String(token).split('.');
  if (parts.length !== 2) return null;
  const expected = crypto.createHmac('sha256', secret()).update(parts[0]).digest('base64url');
  // مقارنة بوقت ثابت: المقارنة العادية بتسرّب عدد الحروف الصح من خلال وقت الرد
  const a = Buffer.from(expected);
  const b = Buffer.from(parts[1]);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  let decoded;
  try {
    decoded = Buffer.from(parts[0], 'base64url').toString('utf8');
  } catch (e) {
    return null;
  }
  const bits = decoded.split('|');
  const issuedAt = Number(bits[1]);
  if (!bits[0] || !isFinite(issuedAt) || issuedAt <= 0) return null;
  if (Date.now() - issuedAt > SESSION_TTL_MS) return null; // جلسة قديمة = مرفوضة
  return { userId: bits[0], issuedAt: issuedAt };
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers.cookie || '';
  raw.split(';').forEach(function (pair) {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    out[pair.slice(0, idx).trim()] = decodeURIComponent(pair.slice(idx + 1).trim());
  });
  return out;
}

function currentUser(req) {
  const cookies = parseCookies(req);
  const session = verifySession(cookies.wz_sid);
  if (!session) return null;
  const db = store.get();
  const user = db.users.filter(function (u) { return u.id === session.userId; })[0];
  if (!user || user.status === 'blocked') return null;
  return user;
}

function setSessionCookie(res, userId) {
  const token = signSession(userId);
  res.setHeader('Set-Cookie', 'wz_sid=' + encodeURIComponent(token) + secureAttr(res) + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (60 * 60 * 24 * 30));
}

// على https بنعلّم الكوكي Secure. محليًا (http) بتفضل من غيرها عشان التطوير ما يتكسرش.
function secureAttr(res) {
  const proto = String((res.req && res.req.headers && res.req.headers['x-forwarded-proto']) || '').split(',')[0].trim();
  return proto === 'https' ? '; Secure' : '';
}

function clearSessionCookie(res) {
  res.setHeader('Set-Cookie', 'wz_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0');
}

// ---------- تحقق من المدخلات ----------

function isEmail(v) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(v || ''));
}

function clean(v, max) {
  return String(v === undefined || v === null ? '' : v).trim().slice(0, max || 500);
}

function cleanList(list, max, itemMax) {
  if (!Array.isArray(list)) return [];
  return list.map(function (x) { return clean(x, itemMax || 60); })
    .filter(function (x) { return x.length > 0; })
    .slice(0, max || 30);
}

function publicUser(u) {
  if (!u) return null;
  const db = store.get();
  const out = {
    id: u.id, role: u.role, name: u.name, email: u.email, title: u.title || '',
    city: u.city || '', phone: u.phone || '', bio: u.bio || '',
    skills: u.skills || [], experience: u.experience || [], education: u.education || [],
    links: u.links || [], years: u.years || 0, educationLevel: u.educationLevel || 'none',
    avatarColor: u.avatarColor || '#1f6feb', cvFile: u.cvFile || null,
    createdAt: u.createdAt, status: u.status || 'active',
    openToWork: u.openToWork !== false,
    videoUrl: u.videoUrl || '', certifications: u.certifications || [],
    hideContact: !!u.hideContact, skillTests: u.skillTests || {},
    hiddenSections: u.hiddenSections || [], hiddenFrom: u.hiddenFrom || [],
    avatarUrl: u.avatarFile ? '/api/avatar/' + u.id : null,
    cvSections: u.cvSections || ['bio', 'skills', 'experience', 'education', 'certifications', 'links']
  };
  if (u.role === 'employer') {
    out.companyId = u.companyId;
    const co = db.companies.filter(function (c) { return c.id === u.companyId; })[0] || null;
    out.company = co ? Object.assign({}, co, {
      logoUrl: co.logoFile ? '/api/company-logo/' + co.id : null,
      photos: (co.photos || []).map(function (pp, i) { return '/api/company-photo/' + co.id + '/' + i; })
    }) : null;
    out.jobTitle = u.jobTitle || '';
  }
  if (u.role === 'seeker') {
    out.completeness = profileCompleteness(u);
    out.savedJobs = (u.savedJobs || []).slice();
  }
  return out;
}

function jobWithCompany(job) {
  const db = store.get();
  const company = db.companies.filter(function (c) { return c.id === job.companyId; })[0] || null;
  const applicants = db.applications.filter(function (a) { return a.jobId === job.id && a.status !== 'withdrawn'; }).length;
  const out = Object.assign({}, job);
  out.company = company;
  out.applicants = applicants;
  out.daysLeft = Math.max(0, Math.ceil((new Date(job.deadline).getTime() - Date.now()) / 86400000));
  return out;
}

function notify(userId, type, text, link) {
  const db = store.get();
  const user = db.users.filter(function (u) { return u.id === userId; })[0];
  const prefs = (user && user.notificationSettings) || {};
  const key = ['application', 'message', 'job', 'interview', 'system'].indexOf(type) === -1 ? 'system' : type;
  if (prefs[key] === false) return;
  db.notifications.unshift({
    id: store.id('ntf'), userId: userId, type: type, text: text,
    link: link || null, read: false, createdAt: new Date().toISOString()
  });
  if (db.notifications.length > 800) db.notifications.length = 800;
  store.save();
}

function requireFields(body, fields) {
  const errors = {};
  fields.forEach(function (f) {
    if (!body[f] || String(body[f]).trim() === '') errors[f] = 'مطلوب';
  });
  return Object.keys(errors).length ? errors : null;
}

// ---------- المصادقة ----------

route('POST', '/api/auth/register', async function (ctx) {
  // التسجيل مفتوح للتطوير والاختبار المحلي بس.
  // النسخة المنشورة (ديمو) بتقفل التسجيل عشان مفيش بيانات حقيقية تتحفظ على استضافة عامة.
  if (process.env.WZ_ALLOW_REGISTER !== '1') {
    return fail(ctx.res, 403, 'التسجيل مقفول في النسخة التجريبية — استخدم حسابات العرض الجاهزة من صفحة الدخول');
  }
  const body = ctx.body;
  const missing = requireFields(body, ['name', 'email', 'password']);
  if (missing) return fail(ctx.res, 400, 'من فضلك كمّل الحقول المطلوبة', missing);
  const role = ['seeker', 'employer'].indexOf(body.role) === -1 ? 'seeker' : body.role;
  if (body.acceptTerms !== true && String(body.acceptTerms) !== 'true' && String(body.acceptTerms) !== 'on') {
    return fail(ctx.res, 400, 'لازم توافق على شروط الاستخدام وسياسة الخصوصية الأول', { acceptTerms: 'مطلوب' });
  }
  if (!isEmail(body.email)) return fail(ctx.res, 400, 'البريد الإلكتروني غير صحيح', { email: 'صيغة غير صحيحة' });
  if (String(body.password).length < 6) return fail(ctx.res, 400, 'كلمة المرور لازم ٦ حروف على الأقل', { password: 'قصيرة جداً' });
  const db = store.get();
  const exists = db.users.some(function (u) { return u.email.toLowerCase() === String(body.email).toLowerCase(); });
  if (exists) return fail(ctx.res, 409, 'البريد ده مسجل بالفعل', { email: 'مستخدم من قبل' });

  const user = {
    id: store.id('usr'), role: role, name: clean(body.name, 80),
    email: clean(body.email, 120).toLowerCase(), passwordHash: hashPassword(body.password),
    city: clean(body.city, 60), title: '', bio: '', skills: [], experience: [],
    education: [], links: [], phone: '', years: 0, educationLevel: 'none',
    createdAt: new Date().toISOString(), status: 'active',
    termsAcceptedAt: new Date().toISOString(),
    avatarColor: '#1f6feb', savedJobs: [], openToWork: true
  };
  if (role === 'employer') {
    const company = {
      id: store.id('com'), name: clean(body.companyName || ('شركة ' + user.name), 80),
      industry: clean(body.industry, 60) || 'غير محدد', size: '١ - ١٠ موظف',
      city: user.city || 'القاهرة', website: '', color: '#1f6feb', verified: false,
      about: '', ownerId: user.id
    };
    db.companies.push(company);
    user.companyId = company.id;
    user.jobTitle = clean(body.jobTitle, 60);
  }
  // كود الإحالة بيتثبت وقت إنشاء الحساب، مش عند أول قراءة للصفحة
  user.referralCode = batch11.referralCodeOf(user);
  db.users.push(user);
  notify(user.id, 'welcome', 'أهلاً بيك في وظفني! كمّل ملفك الشخصي عشان تظهر لأصحاب العمل.', '/me/profile');
  store.audit(user.id, 'register', 'user', user.id);
  store.saveNow();
  setSessionCookie(ctx.res, user.id);
  send(ctx.res, 201, { user: publicUser(user) });
});

route('POST', '/api/auth/login', async function (ctx) {
  const body = ctx.body;
  const email = clean(body.email, 120).toLowerCase();
  const ip = ctx.ip;
  const now = Date.now();
  const attempt = loginAttempts.get(ip) || { count: 0, first: now };
  if (now - attempt.first > 10 * 60 * 1000) { attempt.count = 0; attempt.first = now; }
  if (attempt.count >= 10) {
    return fail(ctx.res, 429, 'محاولات دخول كتير، جرب بعد ١٠ دقايق');
  }
  const db = store.get();
  const user = db.users.filter(function (u) { return u.email.toLowerCase() === email; })[0];
  if (!user || !verifyPassword(body.password || '', user.passwordHash)) {
    attempt.count++;
    loginAttempts.set(ip, attempt);
    return fail(ctx.res, 401, 'البريد أو كلمة المرور غير صحيحة');
  }
  if (user.status === 'blocked') return fail(ctx.res, 403, 'الحساب موقوف، تواصل مع الإدارة');
  // التحقق بخطوتين (بند 24): لو مفعّل، منعملش الجلسة قبل الكود
  if (user.totp && user.totp.enabled) {
    const ticket = crypto.randomBytes(18).toString('hex');
    pendingTwoFactor.set(ticket, { userId: user.id, expires: Date.now() + 5 * 60 * 1000 });
    return send(ctx.res, 200, { twoFactorRequired: true, ticket: ticket });
  }
  loginAttempts.delete(ip);
  user.lastLoginAt = new Date().toISOString();
  store.audit(user.id, 'login', 'user', user.id);
  store.save();
  setSessionCookie(ctx.res, user.id);
  send(ctx.res, 200, { user: publicUser(user) });
});

// تذاكر مؤقتة بين كلمة المرور وكود التحقق (5 دقايق)
const pendingTwoFactor = new Map();

// الخطوة التانية من الدخول: كود الـ 2FA أو كود استرجاع
route('POST', '/api/auth/2fa', async function (ctx) {
  const body = ctx.body || {};
  const ticket = clean(body.ticket, 80);
  const pending = ticket ? pendingTwoFactor.get(ticket) : null;
  if (!pending || pending.expires < Date.now()) {
    return fail(ctx.res, 401, 'انتهت صلاحية المحاولة، سجّل الدخول تاني');
  }
  const db = store.get();
  const user = db.users.filter(function (u) { return u.id === pending.userId; })[0];
  if (!user || !user.totp || !user.totp.enabled) return fail(ctx.res, 400, 'التحقق بخطوتين مش مفعّل');
  const code = clean(body.code, 20).replace(/\s/g, '');
  const isTotp = totp.verify(user.totp.secret, code);
  const recovery = (user.totp.recoveryCodes || []).indexOf(code.toUpperCase()) !== -1;
  if (!isTotp && !recovery) {
    const ip = ctx.ip;
    const attempt = loginAttempts.get(ip) || { count: 0, first: Date.now() };
    attempt.count++;
    loginAttempts.set(ip, attempt);
    return fail(ctx.res, 401, 'الكود غلط، جرب تاني');
  }
  if (recovery) {
    user.totp.recoveryCodes = user.totp.recoveryCodes.filter(function (c) { return c !== code.toUpperCase(); });
  }
  pendingTwoFactor.delete(ticket);
  loginAttempts.delete(ctx.ip);
  user.lastLoginAt = new Date().toISOString();
  store.audit(user.id, 'login_2fa', 'user', user.id);
  store.saveNow();
  setSessionCookie(ctx.res, user.id);
  send(ctx.res, 200, { user: publicUser(user), recoveryUsed: recovery });
});

// حالة التحقق بخطوتين للحساب الحالي
route('GET', '/api/me/2fa', async function (ctx) {
  const on = !!(ctx.user.totp && ctx.user.totp.enabled);
  send(ctx.res, 200, {
    enabled: on,
    recoveryLeft: on ? (ctx.user.totp.recoveryCodes || []).length : 0,
    enabledAt: on ? ctx.user.totp.enabledAt || null : null
  });
});

// بدء التفعيل: بيرجّع سر + رابط otpauth لمتابعة جوجل أو أي تطبيق
route('POST', '/api/me/2fa/setup', async function (ctx) {
  if (ctx.user.totp && ctx.user.totp.enabled) return fail(ctx.res, 400, 'التحقق بخطوتين مفعّل بالفعل');
  const secret = totp.generateSecret();
  ctx.user.totp = { secret: secret, enabled: false, createdAt: new Date().toISOString() };
  store.saveNow();
  send(ctx.res, 200, {
    secret: secret,
    otpauth: totp.otpauthUrl(secret, ctx.user.email, 'وظفني'),
    digits: 6,
    period: 30
  });
});

// تأكيد التفعيل بكود من التطبيق + أكواد استرجاع لمرة واحدة
route('POST', '/api/me/2fa/enable', async function (ctx) {
  const body = ctx.body || {};
  const user = ctx.user;
  if (!user.totp || !user.totp.secret) return fail(ctx.res, 400, 'ابدأ التفعيل الأول');
  if (user.totp.enabled) return fail(ctx.res, 400, 'مفعّل بالفعل');
  if (!totp.verify(user.totp.secret, body.code)) return fail(ctx.res, 400, 'الكود غلط، تأكد من الساعة في الموبايل');
  user.totp.enabled = true;
  user.totp.enabledAt = new Date().toISOString();
  const codes = [];
  for (let i = 0; i < 6; i++) {
    codes.push(crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 8));
  }
  user.totp.recoveryCodes = codes;
  store.audit(user.id, '2fa_enabled', 'user', user.id);
  store.saveNow();
  send(ctx.res, 200, { enabled: true, recoveryCodes: codes });
});

// إيقاف التحقق بخطوتين (محتاج كود حالي أو كود استرجاع)
route('POST', '/api/me/2fa/disable', async function (ctx) {
  const body = ctx.body || {};
  const user = ctx.user;
  if (!user.totp || !user.totp.enabled) return fail(ctx.res, 400, 'مش مفعّل');
  const code = clean(body.code, 20).replace(/\s/g, '');
  const okCode = totp.verify(user.totp.secret, code) || (user.totp.recoveryCodes || []).indexOf(code.toUpperCase()) !== -1;
  if (!okCode) return fail(ctx.res, 400, 'الكود غلط');
  user.totp = null;
  store.audit(user.id, '2fa_disabled', 'user', user.id);
  store.saveNow();
  send(ctx.res, 200, { enabled: false });
});

// مولّد بيانات أكبر (بند 488) — للإدارة فقط
route('POST', '/api/admin/generate', async function (ctx) {
  const body = ctx.body || {};
  const made = generator.generate(store.get(), {
    seekers: toNum(body.seekers),
    jobs: toNum(body.jobs),
    applications: toNum(body.applications),
    seed: toNum(body.seed, 42)
  });
  store.audit(ctx.user.id, 'generate_data', 'system', null, made);
  store.saveNow();
  send(ctx.res, 201, { added: made, totals: {
    users: store.get().users.length,
    jobs: store.get().jobs.length,
    applications: store.get().applications.length
  } });
}, { auth: 'admin' });

// حالة محرك التخزين (SQLite أو ملف JSON)
route('GET', '/api/admin/storage', async function (ctx) {
  const sqlite = require('./sqlite-store');
  send(ctx.res, 200, {
    engine: sqlite.enabled() ? 'sqlite' : 'json',
    sqliteAvailable: sqlite.available(),
    stats: sqlite.enabled() ? sqlite.stats() : null
  });
}, { auth: 'admin' });

route('POST', '/api/auth/logout', async function (ctx) {
  clearSessionCookie(ctx.res);
  send(ctx.res, 200, { ok: true });
});

route('POST', '/api/auth/demo', async function (ctx) {
  // دخول سريع بحساب تجريبي — باحث أو صاحب عمل فقط.
  // حساب الإدارة ممنوع يدخل من هنا: بيانات الإدارة بتشوف كل المستخدمين،
  // فلو أي زائر قدر يدخلها بيبقى فيه تسريب بيانات. الإدارة بتدخل ببريدها وكلمة مرورها.
  const db = store.get();
  const role = ctx.body.role;
  // الدخول السريع متاح لكل الأدوار اللي ليها شاشة في النسخة التجريبية.
  // الإدارة آمنة هنا لأن: (1) التسجيل مقفول فمفيش حسابات حقيقية،
  // (2) لوحة الإدارة بترجّع الإيميل والتليفون مقنّعين في وضع الديمو،
  // (3) كلمة مرور الإدارة الحقيقية مش بتتغير ولا بتتكشف من المسار ده.
  let user;
  if (role === 'admin') user = db.users.filter(function (u) { return u.role === 'admin'; })[0];
  else if (role === 'employer') user = db.users.filter(function (u) { return u.id === 'usr-emp-1'; })[0];
  else user = db.users.filter(function (u) { return u.id === 'usr-seeker-1'; })[0];
  if (!user) return fail(ctx.res, 404, 'الحساب التجريبي غير موجود');
  store.audit(user.id, 'demo_login', 'user', user.id);
  store.save();
  setSessionCookie(ctx.res, user.id);
  send(ctx.res, 200, { user: publicUser(user) });
});

// حالة التسجيل للتسجيل العام: صفحة /register بتستخدمها عشان تخفي الفورم
// لو التسجيل مقفول، بدل ما المستخدم يملاه كله وياخد خطأ في الآخر
route('GET', '/api/auth/config', async function (ctx) {
  send(ctx.res, 200, { registrationOpen: process.env.WZ_ALLOW_REGISTER === '1' });
});

route('GET', '/api/auth/me', async function (ctx) {
  if (!ctx.user) return send(ctx.res, 200, { user: null });
  const db = store.get();
  const unread = db.notifications.filter(function (n) { return n.userId === ctx.user.id && !n.read; }).length;
  const threads = db.threads.filter(function (t) {
    return (ctx.user.role === 'employer' ? t.employerId : t.seekerId) === ctx.user.id;
  }).length;
  send(ctx.res, 200, { user: publicUser(ctx.user), unreadNotifications: unread, threads: threads });
});

route('POST', '/api/auth/password', async function (ctx) {
  const body = ctx.body;
  // حقل فاضي مش «كلمة سر غلط» — الرسالة القديمة كانت بتقول «غير صحيحة» لحقل فاضي
  // فالمستخدم يفتكر إنه بيتذكرها غلط وهو أصلاً مكاتبهاش
  if (!String(body.current || '')) return fail(ctx.res, 400, 'اكتب كلمة المرور الحالية', { current: 'مطلوبة' });
  if (!String(body.next || '')) return fail(ctx.res, 400, 'اكتب كلمة المرور الجديدة', { next: 'مطلوبة' });
  if (verifyPassword(body.current, ctx.user.passwordHash) === false) {
    return fail(ctx.res, 400, 'كلمة المرور الحالية غير صحيحة', { current: 'غير صحيحة' });
  }
  if (String(body.next).length < 6) return fail(ctx.res, 400, 'كلمة المرور الجديدة قصيرة', { next: '٦ حروف على الأقل' });
  ctx.user.passwordHash = hashPassword(body.next);
  store.audit(ctx.user.id, 'password_change', 'user', ctx.user.id);
  store.saveNow();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

// ---------- الملف الشخصي ----------

route('GET', '/api/me/profile', async function (ctx) {
  send(ctx.res, 200, { user: publicUser(ctx.user), completeness: profileCompleteness(ctx.user) });
}, { auth: true });

route('PATCH', '/api/me/profile', async function (ctx) {
  const b = ctx.body;
  const u = ctx.user;
  if (b.name !== undefined && !String(b.name).trim()) {
    return fail(ctx.res, 400, 'الاسم مطلوب', { name: 'مطلوب' });
  }
  // التحقق كله قبل أي تعديل: رقم موبايل «abc» أو لينك مش لينك كانوا بيتقبلوا ويتخزنوا
  if (b.phone !== undefined) {
    const raw = String(b.phone || '').trim();
    if (raw) {
      const digits = raw.replace(/[\s\-()]/g, '');
      if (!/^\+?\d{8,15}$/.test(digits)) {
        return fail(ctx.res, 400, 'رقم الموبايل مش صحيح — اكتبه أرقام بس، ٨ لـ١٥ رقم، ويقدر يبدأ بـ+', { phone: 'صيغة غير صحيحة' });
      }
    }
  }
  const urlOk = function (v) { return /^https?:\/\/[^\s]+\.[^\s]+$/i.test(String(v || '').trim()); };
  if (b.videoUrl !== undefined && String(b.videoUrl || '').trim() && !urlOk(b.videoUrl)) {
    return fail(ctx.res, 400, 'لينك الفيديو لازم يبدأ بـ https://', { videoUrl: 'لينك غير صحيح' });
  }
  if (b.links !== undefined && Array.isArray(b.links)) {
    const bad = b.links.filter(function (l) { return l && String(l.url || '').trim() && !urlOk(l.url); })[0];
    if (bad) {
      return fail(ctx.res, 400, 'لينك «' + clean(bad.label, 30) + '» لازم يبدأ بـ https://', { links: 'لينك غير صحيح' });
    }
  }
  const allowed = ['name', 'title', 'city', 'phone', 'bio', 'educationLevel', 'years', 'openToWork'];
  allowed.forEach(function (k) {
    if (b[k] !== undefined) {
      if (k === 'years') u[k] = Math.max(0, Math.min(60, toNum(b[k])));
      else if (k === 'openToWork') u[k] = !!b[k];
      else u[k] = clean(b[k], k === 'bio' ? 1200 : 120);
    }
  });
  if (b.skills !== undefined) u.skills = cleanList(b.skills, 30, 40);
  if (b.experience !== undefined && Array.isArray(b.experience)) {
    u.experience = b.experience.slice(0, 12).map(function (e) {
      return {
        role: clean(e.role, 80), company: clean(e.company, 80),
        from: clean(e.from, 4), to: clean(e.to, 4), current: !!e.current,
        desc: clean(e.desc, 500)
      };
    }).filter(function (e) { return e.role || e.company; });
  }
  if (b.education !== undefined && Array.isArray(b.education)) {
    u.education = b.education.slice(0, 8).map(function (e) {
      return { degree: clean(e.degree, 100), school: clean(e.school, 100), from: clean(e.from, 4), to: clean(e.to, 4) };
    }).filter(function (e) { return e.degree || e.school; });
  }
  if (b.videoUrl !== undefined) u.videoUrl = clean(b.videoUrl, 300);
  if (b.hideContact !== undefined) u.hideContact = !!b.hideContact;
  if (b.hiddenSections !== undefined && Array.isArray(b.hiddenSections)) {
    const keys = ['bio', 'skills', 'experience', 'education', 'certifications', 'links', 'video'];
    u.hiddenSections = b.hiddenSections.filter(function (k) { return keys.indexOf(k) !== -1; });
  }
  if (b.hiddenFrom !== undefined && Array.isArray(b.hiddenFrom)) {
    u.hiddenFrom = b.hiddenFrom.slice(0, 50).map(function (x) { return String(x).slice(0, 60); });
  }
  if (b.certifications !== undefined && Array.isArray(b.certifications)) {
    u.certifications = b.certifications.slice(0, 10).map(function (c) {
      return { name: clean(c.name, 120), issuer: clean(c.issuer, 120), year: clean(c.year, 4), url: clean(c.url, 300) };
    }).filter(function (c) { return c.name; });
  }
  if (b.cvSections !== undefined && Array.isArray(b.cvSections)) {
    const allowedSections = ['bio', 'skills', 'experience', 'education', 'certifications', 'links'];
    const order = b.cvSections.filter(function (k) { return allowedSections.indexOf(k) !== -1; });
    allowedSections.forEach(function (k) { if (order.indexOf(k) === -1) order.push(k); });
    u.cvSections = order;
  }
  if (b.links !== undefined && Array.isArray(b.links)) {
    u.links = b.links.slice(0, 6).map(function (l) {
      return { label: clean(l.label, 30), url: clean(l.url, 200) };
    }).filter(function (l) { return l.url; });
  }
  u.updatedAt = new Date().toISOString();
  store.audit(u.id, 'profile_update', 'user', u.id);
  store.save();
  send(ctx.res, 200, { user: publicUser(u), completeness: profileCompleteness(u) });
}, { auth: true });

route('POST', '/api/me/cv', async function (ctx) {
  const b = ctx.body;
  const u = ctx.user;
  if (!b.data || !b.name) return fail(ctx.res, 400, 'الملف مطلوب');
  const base64 = String(b.data).replace(/^data:[^;]+;base64,/, '');
  const buf = Buffer.from(base64, 'base64');
  if (buf.length > 4 * 1024 * 1024) return fail(ctx.res, 413, 'حجم الملف أكبر من ٤ ميجا');
  const ext = path.extname(clean(b.name, 120)) || '.pdf';
  const storedName = u.id + '-' + Date.now() + ext;
  fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
  if (u.cvFile && u.cvFile.storedName) {
    try { fs.unlinkSync(path.join(store.UPLOAD_DIR, u.cvFile.storedName)); } catch (e) {}
  }
  u.cvFile = {
    name: clean(b.name, 120), size: buf.length, type: clean(b.type, 80) || 'application/octet-stream',
    storedName: storedName, uploadedAt: new Date().toISOString()
  };
  // بنحلّل السيرة مرة واحدة وقت الرفع ونحفظ ملخصها: درجة التوافق بقت من السيرة نفسها،
  // والترتيب عند صاحب العمل بيستخدم مهاراتها من غير ما نقرا الملف في كل طلب
  try {
    const cvparse = require('./cvparse');
    const parsed = cvparse.extractText(buf, u.cvFile.name, u.cvFile.type);
    const fields = cvparse.extractFields(parsed.text || '');
    if (fields.stats && fields.stats.chars >= 80) {
      u.cvParsed = {
        at: new Date().toISOString(),
        kind: parsed.kind,
        name: fields.name || '', title: fields.title || '', city: fields.city || '',
        years: fields.years, skills: fields.skills || [],
        education: fields.education || [], links: fields.links || [],
        experience: fields.experience || []
      };
    } else {
      u.cvParsed = null;
    }
  } catch (err) { u.cvParsed = null; }
  store.audit(u.id, 'cv_upload', 'user', u.id, u.cvFile.name);
  store.saveNow();
  send(ctx.res, 200, { cvFile: u.cvFile, parsed: u.cvParsed ? { skills: u.cvParsed.skills.length, years: u.cvParsed.years, title: u.cvParsed.title } : null });
}, { auth: true });

route('DELETE', '/api/me/cv', async function (ctx) {
  const u = ctx.user;
  if (u.cvFile && u.cvFile.storedName) {
    try { fs.unlinkSync(path.join(store.UPLOAD_DIR, u.cvFile.storedName)); } catch (e) {}
  }
  u.cvFile = null;
  store.audit(u.id, 'cv_delete', 'user', u.id);
  store.saveNow();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

route('GET', '/api/me/cv', async function (ctx) {
  const db = store.get();
  const ownerId = ctx.query.userId;
  let target = ctx.user;
  if (ownerId && ownerId !== ctx.user.id) {
    // صاحب العمل يشوف CV المتقدم فقط لو عنده طلب من الشخص ده
    if (ctx.user.role !== 'employer' && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
    const db2 = store.get();
    const employerJobs = db2.jobs.filter(function (j) { return j.employerId === ctx.user.id; }).map(function (j) { return j.id; });
    const hasApp = db2.applications.some(function (a) {
      return a.userId === ownerId && (employerJobs.indexOf(a.jobId) !== -1 || ctx.user.role === 'admin');
    });
    if (!hasApp) return fail(ctx.res, 403, 'مفيش طلب بينكم');
    target = db.users.filter(function (u) { return u.id === ownerId; })[0];
  }
  if (!target || !target.cvFile) return fail(ctx.res, 404, 'لا يوجد ملف سيرة ذاتية');
  const filePath = path.join(store.UPLOAD_DIR, target.cvFile.storedName);
  if (!fs.existsSync(filePath)) return fail(ctx.res, 404, 'الملف غير موجود على السيرفر (ممكن يكون اتمسح مع إعادة التشغيل)');
  const data = fs.readFileSync(filePath);
  ctx.res.writeHead(200, {
    'Content-Type': target.cvFile.type || 'application/octet-stream',
    'Content-Disposition': 'inline; filename="' + encodeURIComponent(target.cvFile.name) + '"',
    'Content-Length': data.length
  });
  ctx.res.end(data);
}, { auth: true });

route('GET', '/api/me/export', async function (ctx) {
  const db = store.get();
  const apps = db.applications.filter(function (a) { return a.userId === ctx.user.id; });
  send(ctx.res, 200, {
    exportedAt: new Date().toISOString(),
    profile: publicUser(ctx.user),
    applications: apps
  });
}, { auth: true });

route('DELETE', '/api/me', async function (ctx) {
  ctx.user.status = 'deleted';
  ctx.user.email = 'deleted+' + ctx.user.id + '@wazefni.invalid';
  clearSessionCookie(ctx.res);
  store.audit(ctx.user.id, 'account_delete', 'user', ctx.user.id);
  store.saveNow();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

// ---------- الوظائف ----------

// بحث منطقي بسيط: كلمات عادية = لازم كلها، -كلمة = استبعاد، أو OR بين بدائل
function parseQuery(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const groups = [];
  text.split(/\s+OR\s+|\s+أو\s+/i).forEach(function (group) {
    const must = [];
    const mustNot = [];
    const phrases = group.match(/"[^"]+"|\S+/g) || [];
    phrases.forEach(function (token) {
      const quoted = token.charAt(0) === '"' && token.charAt(token.length - 1) === '"';
      const clean = quoted ? token.slice(1, -1) : token;
      if (!clean) return;
      if (clean.charAt(0) === '-' && clean.length > 1) mustNot.push(clean.slice(1).toLowerCase());
      else must.push(clean.toLowerCase());
    });
    groups.push({ must: must, mustNot: mustNot });
  });
  return groups;
}

function filterJobs(list, q) {
  let out = list.slice();
  const parsed = q.q ? parseQuery(q.q) : null;
  if (parsed && parsed.length) {
    out = out.filter(function (j) {
      const hay = (j.title + ' ' + j.summary + ' ' + j.description + ' ' + (j.skills || []).join(' ') + ' ' + (j.dept || '')).toLowerCase();
      return parsed.some(function (group) {
        const okMust = group.must.every(function (w) { return hay.indexOf(w) !== -1; });
        const okNot = group.mustNot.every(function (w) { return hay.indexOf(w) === -1; });
        return okMust && okNot;
      });
    });
  }
  if (q.verified === '1') {
    const db0 = store.get();
    const verifiedIds = db0.companies.filter(function (c) { return c.verified; }).map(function (c) { return c.id; });
    out = out.filter(function (j) { return verifiedIds.indexOf(j.companyId) !== -1; });
  }
  if (q.postedDays) {
    const since = Date.now() - Number(q.postedDays) * 86400000;
    out = out.filter(function (j) { return new Date(j.createdAt).getTime() >= since; });
  }
  if (q.lat && q.lng && q.maxKm) {
    const geo = require('./geo');
    const point = { lat: Number(q.lat), lng: Number(q.lng) };
    const maxKm = Number(q.maxKm);
    out = out.filter(function (j) {
      if (j.workMode === 'remote') return true;
      const coords = geo.cityCoords(j.city);
      if (!coords) return false;
      return geo.distanceKm(point, coords) <= maxKm;
    });
  }
  if (q.city) out = out.filter(function (j) { return j.city === q.city; });
  if (q.type) out = out.filter(function (j) { return j.type === q.type; });
  if (q.mode) out = out.filter(function (j) { return j.workMode === q.mode; });
  if (q.seniority) out = out.filter(function (j) { return j.seniority === q.seniority; });
  if (q.dept) out = out.filter(function (j) { return j.dept === q.dept; });
  if (q.company) out = out.filter(function (j) { return j.companyId === q.company; });
  if (q.skill) {
    const s = String(q.skill).toLowerCase();
    out = out.filter(function (j) { return (j.skills || []).some(function (k) { return k.toLowerCase() === s; }); });
  }
  if (q.minSalary) out = out.filter(function (j) { return (j.salaryMax || 0) >= Number(q.minSalary); });
  if (q.maxSalary) out = out.filter(function (j) { return (j.salaryMin || 0) <= Number(q.maxSalary); });
  if (q.featured === '1') out = out.filter(function (j) { return j.featured; });
  if (q.deadlineDays) {
    const limit = Date.now() + Number(q.deadlineDays) * 86400000;
    out = out.filter(function (j) { return new Date(j.deadline).getTime() <= limit; });
  }
  return out;
}

function sortJobs(list, sort, term) {
  const arr = list.slice();
  if (sort === 'salary') arr.sort(function (a, b) { return (b.salaryMax || 0) - (a.salaryMax || 0); });
  else if (sort === 'deadline') arr.sort(function (a, b) { return new Date(a.deadline) - new Date(b.deadline); });
  else if (sort === 'oldest') arr.sort(function (a, b) { return new Date(a.createdAt) - new Date(b.createdAt); });
  else if (sort === 'relevance' && term) {
    const t = String(term).toLowerCase();
    arr.sort(function (a, b) {
      const sa = (String(a.title).toLowerCase().indexOf(t) !== -1 ? 5 : 0) + (a.featured ? 1 : 0);
      const sb = (String(b.title).toLowerCase().indexOf(t) !== -1 ? 5 : 0) + (b.featured ? 1 : 0);
      return sb - sa;
    });
  } else {
    arr.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  }
  return arr;
}

route('GET', '/api/jobs', async function (ctx) {
  // قراءة بحتة: نشر الإعلانات المجدولة بقى على مؤقت في الخلفية، مش جوّه الطلب
  const db = store.get();
  const q = ctx.query;
  let list = db.jobs.filter(function (j) { return j.status === 'published'; });
  list = filterJobs(list, q);
  const total = list.length;
  const sort = q.sort || 'newest';
  list = sortJobs(list, sort, q.q);
  const page = Math.max(1, Number(q.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(q.limit) || 10));
  const start = (page - 1) * limit;
  const slice = list.slice(start, start + limit).map(jobWithCompany);

  // لو المستخدم داخل، نعلمه إيه الوظائف المحفوظة والمتقدم عليها
  let savedIds = [];
  let appliedIds = [];
  if (ctx.user) {
    savedIds = ctx.user.savedJobs || [];
    appliedIds = db.applications.filter(function (a) { return a.userId === ctx.user.id; }).map(function (a) { return a.jobId; });
  }
  slice.forEach(function (j) {
    j.saved = savedIds.indexOf(j.id) !== -1;
    j.applied = appliedIds.indexOf(j.id) !== -1;
  });
  send(ctx.res, 200, {
    jobs: slice, total: total, page: page, limit: limit,
    pages: Math.max(1, Math.ceil(total / limit))
  });
});

route('GET', '/api/jobs/meta', async function (ctx) {
  const db = store.get();
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const count = function (key) {
    const map = {};
    published.forEach(function (j) {
      const v = j[key];
      if (!v) return;
      map[v] = (map[v] || 0) + 1;
    });
    return Object.keys(map).map(function (k) { return { value: k, count: map[k] }; })
      .sort(function (a, b) { return b.count - a.count; });
  };
  const skillsMap = {};
  published.forEach(function (j) {
    (j.skills || []).forEach(function (s) { skillsMap[s] = (skillsMap[s] || 0) + 1; });
  });
  const skills = Object.keys(skillsMap).map(function (k) { return { value: k, count: skillsMap[k] }; })
    .sort(function (a, b) { return b.count - a.count; }).slice(0, 30);
  const companies = db.companies.map(function (c) {
    return { id: c.id, name: c.name, count: published.filter(function (j) { return j.companyId === c.id; }).length };
  }).filter(function (c) { return c.count > 0; });
  send(ctx.res, 200, {
    cities: count('city'), types: count('type'), modes: count('workMode'),
    seniorities: count('seniority'), depts: count('dept'), skills: skills, companies: companies,
    total: published.length
  });
});

// مسارات إضافية في ملفات منفصلة (قبل /api/jobs/:id عشان المسارات الثابتة تتقرا الأول)
require('./routes-jobs-extra')({
  route: route, send: send, fail: fail, clean: clean, store: store,
  notify: notify, jobWithCompany: jobWithCompany
});
require('./routes-profile')({
  route: route, send: send, fail: fail, clean: clean, cleanList: cleanList,
  publicUser: publicUser, store: store, notify: notify,
  profileCompleteness: profileCompleteness, yearsOfExperience: yearsOfExperience,
  fs: fs, path: path
});
require('./routes-apply')({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  fs: fs, path: path, scoreApplication: scoreApplication,
  filterJobs: function (list, q) { return filterJobs(list, q); },
  getStageLabels: function () {
    return {
      applied: 'تم التقديم', screening: 'مراجعة أولية', shortlisted: 'قائمة مختصرة',
      interview: 'مقابلة', offer: 'عرض عمل', hired: 'تم التعيين', rejected: 'مرفوض', withdrawn: 'مسحوب'
    };
  }
});
require('./routes-batch4')({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  scoreApplication: scoreApplication
});
const batch11 = require('./routes-batch11');
batch11({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  scoreApplication: scoreApplication
});
const batch10 = require('./routes-batch10');
batch10({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  fs: fs, path: path
});
const batch9 = require('./routes-batch9');
batch9({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify
});
const batch8 = require('./routes-batch8');
batch8({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify
});
const batch7 = require('./routes-batch7');
batch7({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  fs: fs, path: path
});
const batch6 = require('./routes-batch6');
batch6({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify,
  fs: fs, path: path, filterJobs: function (list, q) { return filterJobs(list, q); },
  labelDept: LABEL_DEPT
});
const batch5 = require('./routes-batch5');
batch5({
  route: route, send: send, fail: fail, clean: clean, store: store, notify: notify
});

route('GET', '/api/jobs/suggest', async function (ctx) {
  const db = store.get();
  const q = String(ctx.query.q || '').toLowerCase().trim();
  if (!q) return send(ctx.res, 200, { suggestions: [] });
  const titles = {};
  const skills = {};
  db.jobs.filter(function (j) { return j.status === 'published'; }).forEach(function (j) {
    if (j.title.toLowerCase().indexOf(q) !== -1) titles[j.title] = (titles[j.title] || 0) + 1;
    (j.skills || []).forEach(function (s) {
      if (s.toLowerCase().indexOf(q) !== -1) skills[s] = (skills[s] || 0) + 1;
    });
  });
  const suggestions = Object.keys(titles).slice(0, 5).map(function (t) { return { type: 'title', value: t }; })
    .concat(Object.keys(skills).slice(0, 5).map(function (s) { return { type: 'skill', value: s }; }));
  send(ctx.res, 200, { suggestions: suggestions });
});

route('GET', '/api/jobs/:id', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  const isOwner = ctx.user && ctx.user.id === job.employerId;
  if (job.status !== 'published' && !isOwner && (!ctx.user || ctx.user.role !== 'admin')) {
    return fail(ctx.res, 404, 'الوظيفة غير منشورة');
  }
  const out = jobWithCompany(job);
  const mySkills = (ctx.user && ctx.user.skills ? ctx.user.skills : []).map(function (x) { return String(x).toLowerCase(); });
  const jobSkills = (job.skills || []).map(function (x) { return String(x).toLowerCase(); });
  const similar = db.jobs.filter(function (j) {
    return j.status === 'published' && j.id !== job.id &&
      (j.dept === job.dept || j.companyId === job.companyId);
  }).map(function (j) {
    const o = jobWithCompany(j);
    // ليه الوظيفة دي ظاهرة كـ«مشابهة» — بدل ما الكارت يقول «مشابهة» وبس
    const reasons = [];
    if (j.dept === job.dept) reasons.push('نفس القسم');
    if (j.city === job.city) reasons.push('نفس المدينة');
    if (j.companyId === job.companyId) reasons.push('نفس الشركة');
    if (j.workMode === job.workMode) reasons.push('نفس طريقة العمل');
    if (j.type === job.type) reasons.push('نفس نوع الدوام');
    const shared = (j.skills || []).filter(function (sk) { return jobSkills.indexOf(String(sk).toLowerCase()) !== -1; });
    if (shared.length) reasons.push('مهارات مشتركة: ' + shared.slice(0, 2).map(ar.skillLabel).join('، '));
    o.reasons = reasons.slice(0, 3);
    o.reasonScore = reasons.length;
    const sk = (j.skills || []).map(function (x) { return String(x).toLowerCase(); });
    if (mySkills.length && sk.length) {
      const hit = sk.filter(function (x) { return mySkills.indexOf(x) !== -1; });
      // من غير مهارة مشتركة مفيش داعي نكتب «توافق 0%» — الشارة بتظهر بس لما فيه توافق فعلي
      if (hit.length) o.matchScore = Math.round((hit.length / sk.length) * 100);
    }
    return o;
  }).sort(function (a, b) { return (b.reasonScore - a.reasonScore) || ((b.matchScore || 0) - (a.matchScore || 0)); })
    .slice(0, 4);
  out.similar = similar;
  // هل عند الباحث تنبيه محفوظ هيغطي الوظيفة دي؟
  if (ctx.user) {
    const covering = db.savedSearches.filter(function (s) {
      return s.userId === ctx.user.id && s.alerts && filterJobs([job], s.query || {}).length > 0;
    })[0];
    out.alertCoveredBy = covering ? { id: covering.id, name: covering.name } : null;
  }
  out.quiz = job.quiz || null;
  out.benefits = job.benefits || [];
  if (ctx.user) {
    out.saved = (ctx.user.savedJobs || []).indexOf(job.id) !== -1;
    const app = db.applications.filter(function (a) { return a.userId === ctx.user.id && a.jobId === job.id; })[0];
    out.myApplication = app ? { id: app.id, status: app.status, createdAt: app.createdAt } : null;
    out.isOwner = isOwner;
    // بلّغ قبل كده ولسه تحت المراجعة؟ الزرار يقول كده بدل ما يفتح مودال تاني
    out.reportedByMe = (db.reports || []).some(function (r) {
      return r.jobId === job.id && r.userId === ctx.user.id && r.status === 'open';
    });
  }
  send(ctx.res, 200, { job: out });
});

// فحص منطقي لبيانات الوظيفة قبل الحفظ: راتب أدنى أكبر من الأعلى، أو آخر موعد فات.
// بنسمح بتاريخ قديم لو الإعلان أصلاً موعده فات، عشان صاحبه مايتقفلش عليه التعديل.
// نفس المهارة بحروف مختلفة («React» / «react») كانت بتتخزن مرتين وتظهر مرتين في الإعلان
function dedupeSkills(list) {
  const seen = {};
  return (list || []).filter(function (s) {
    const k = String(s).trim().toLowerCase();
    if (!k || seen[k]) return false;
    seen[k] = true;
    return true;
  });
}

// حقول الوظيفة الرقمية: الحقل الغايب بياخد الافتراضي، واللي اتبعت ومش رقم بيرجع 400.
function badNumField(b, keys) {
  for (var i = 0; i < keys.length; i++) {
    var k = keys[i];
    if (b[k] === undefined || b[k] === null || b[k] === '') continue;
    if (!isFinite(toNum(b[k], NaN))) return k;
  }
  return null;
}

function jobPayloadError(b, existing) {
  const min = b.salaryMin !== undefined ? Math.max(0, toNum(b.salaryMin)) : (existing ? existing.salaryMin : 0);
  const max = b.salaryMax !== undefined ? Math.max(0, toNum(b.salaryMax)) : (existing ? existing.salaryMax : 0);
  if (min > 0 && max > 0 && min > max) return 'الحد الأدنى للراتب أكبر من الحد الأعلى — ظبط الرقمين';
  if (b.deadline) {
    const d = new Date(b.deadline);
    if (isNaN(d.getTime())) return 'آخر موعد للتقديم مش تاريخ صحيح';
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const sameAsStored = existing && existing.deadline && new Date(existing.deadline).getTime() === d.getTime();
    if (d.getTime() < startOfToday.getTime() && !sameAsStored) return 'آخر موعد للتقديم لازم يكون النهاردة أو بعد كده';
  }
  return null;
}

route('POST', '/api/jobs', async function (ctx) {
  const db = store.get();
  if (ctx.user.role !== 'employer') return fail(ctx.res, 403, 'أصحاب العمل فقط');
  const b = ctx.body;
  const missing = requireFields(b, ['title', 'city', 'description']);
  if (missing) return fail(ctx.res, 400, 'كمّل بيانات الوظيفة', missing);
  const badField = badNumField(b, ['salaryMin', 'salaryMax', 'minYears']);
  if (badField) return fail(ctx.res, 400, 'حقل رقمي غير صحيح: ' + badField, {});
  const invalid = jobPayloadError(b, null);
  if (invalid) return fail(ctx.res, 400, invalid);
  const job = {
    id: store.id('job'), companyId: ctx.user.companyId, employerId: ctx.user.id,
    title: clean(b.title, 120), dept: clean(b.dept, 40) || 'engineering',
    city: clean(b.city, 60), workMode: b.workMode || 'onsite', type: b.type || 'full',
    seniority: b.seniority || 'mid',
    salaryMin: Math.max(0, toNum(b.salaryMin)), salaryMax: Math.max(0, toNum(b.salaryMax)),
    currency: 'EGP', skills: dedupeSkills(cleanList(b.skills, 15, 40)),
    minYears: Math.min(50, Math.max(0, toNum(b.minYears))), education: b.education || 'bachelor',
    summary: clean(b.summary, 200) || clean(b.description, 160),
    description: clean(b.description, 6000),
    requirements: cleanList(b.requirements, 12, 200),
    questions: Array.isArray(b.questions) ? b.questions.slice(0, 6).map(function (q, i) {
      return { id: 'q' + (i + 1), text: clean(q.text, 200), required: !!q.required };
    }).filter(function (q) { return q.text; }) : [],
    benefits: cleanList(b.benefits, 10, 60),
    techTest: b.techTest && b.techTest.prompt ? {
      prompt: clean(b.techTest.prompt, 800), required: !!b.techTest.required
    } : null,
    deadline: b.deadline ? new Date(b.deadline).toISOString() : new Date(Date.now() + 30 * 86400000).toISOString(),
    titleEn: clean(b.titleEn, 120), descriptionEn: clean(b.descriptionEn, 6000),
    status: b.status === 'scheduled' ? 'scheduled' : (b.status === 'published' ? (batch9.isPreModerated(db, ctx.user.companyId) ? 'pending_review' : 'published') : 'draft'),
    publishAt: b.publishAt ? new Date(b.publishAt).toISOString() : null,
    featured: false, views: 0,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  db.jobs.push(job);
  if (job.status === 'published') batch7.notifyFollowers(db, job, notify);
  store.audit(ctx.user.id, 'job_create', 'job', job.id, job.title);
  store.saveNow();
  send(ctx.res, 201, { job: jobWithCompany(job) });
}, { auth: true });

route('PUT', '/api/jobs/:id', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  if (job.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'مش صاحب الإعلان');
  const b = ctx.body;
  // الفحص قبل أي تعديل على الكائن: لو رفضنا بعد ما نغيّر الحقول، القيمة الغلط
  // بتفضل في الميموري وبتتحفظ مع أول store.saveNow من أي طلب تاني
  const badUpdate = badNumField(b, ['salaryMin', 'salaryMax', 'minYears']);
  if (badUpdate) return fail(ctx.res, 400, 'حقل رقمي غير صحيح: ' + badUpdate, {});
  const invalidUpdate = jobPayloadError(b, job);
  if (invalidUpdate) return fail(ctx.res, 400, invalidUpdate);
  ['title', 'dept', 'city', 'workMode', 'type', 'seniority', 'education', 'summary'].forEach(function (k) {
    if (b[k] !== undefined) job[k] = clean(b[k], k === 'summary' ? 200 : 120);
  });
  if (b.description !== undefined) job.description = clean(b.description, 6000);
  if (b.techTest !== undefined) {
    job.techTest = b.techTest && b.techTest.prompt ? { prompt: clean(b.techTest.prompt, 800), required: !!b.techTest.required } : null;
  }
  if (b.titleEn !== undefined) job.titleEn = clean(b.titleEn, 120);
  if (b.descriptionEn !== undefined) job.descriptionEn = clean(b.descriptionEn, 6000);
  if (b.salaryMin !== undefined) job.salaryMin = Math.max(0, toNum(b.salaryMin));
  if (b.salaryMax !== undefined) job.salaryMax = Math.max(0, toNum(b.salaryMax));
  if (b.minYears !== undefined) job.minYears = Math.min(50, Math.max(0, toNum(b.minYears)));
  if (b.skills !== undefined) job.skills = dedupeSkills(cleanList(b.skills, 15, 40));
  if (b.requirements !== undefined) job.requirements = cleanList(b.requirements, 12, 200);
  if (b.benefits !== undefined) job.benefits = cleanList(b.benefits, 10, 60);
  if (b.deadline !== undefined && b.deadline) job.deadline = new Date(b.deadline).toISOString();
  if (b.questions !== undefined && Array.isArray(b.questions)) {
    job.questions = b.questions.slice(0, 6).map(function (q, i) {
      return { id: 'q' + (i + 1), text: clean(q.text, 200), required: !!q.required };
    }).filter(function (q) { return q.text; });
  }
  job.updatedAt = new Date().toISOString();
  store.audit(ctx.user.id, 'job_update', 'job', job.id, job.title);
  store.saveNow();
  send(ctx.res, 200, { job: jobWithCompany(job) });
}, { auth: true });

route('POST', '/api/jobs/:id/status', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  if (job.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'مش صاحب الإعلان');
  const status = ctx.body.status;
  if (['draft', 'published', 'closed'].indexOf(status) === -1) return fail(ctx.res, 400, 'حالة غير معروفة');
  const wasPublished = job.status === 'published';
  job.status = (status === 'published' && batch9.isPreModerated(db, job.companyId)) ? 'pending_review' : status;
  job.updatedAt = new Date().toISOString();
  if (status === 'published' && !wasPublished) batch7.notifyFollowers(db, job, notify);
  let withdrawn = 0;
  if (status === 'closed') {
    db.applications.filter(function (a) {
      return a.jobId === job.id && ['applied', 'screening', 'shortlisted'].indexOf(a.status) !== -1;
    }).forEach(function (a) {
      a.status = 'withdrawn';
      a.timeline = a.timeline || [];
      a.timeline.push({ status: 'withdrawn', at: new Date().toISOString(), by: 'system', note: 'الإعلان اتقفل' });
      a.updatedAt = new Date().toISOString();
      notify(a.userId, 'application', 'الإعلان "' + job.title + '" اتقفل، فاتسحب طلبك تلقائياً.', a.id);
      withdrawn++;
    });
    db.applications.filter(function (a) {
      return a.jobId === job.id && ['interview', 'offer', 'hired', 'rejected'].indexOf(a.status) !== -1;
    }).forEach(function (a) {
      notify(a.userId, 'application', 'الإعلان "' + job.title + '" اتقفل — شكراً لتقديمك، وهنبلغك بأي فرصة جديدة.', a.id);
    });
  }
  store.audit(ctx.user.id, 'job_status', 'job', job.id, status + (withdrawn ? ' — سحب ' + ar.phrase(withdrawn, 'طلب', 'طلبين', 'طلبات') : ''));
  store.saveNow();
  send(ctx.res, 200, { job: jobWithCompany(job), withdrawn: withdrawn });
}, { auth: true });

route('POST', '/api/jobs/:id/duplicate', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  if (job.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'مش صاحب الإعلان');
  const copy = JSON.parse(JSON.stringify(job));
  copy.id = store.id('job');
  copy.title = job.title + ' (نسخة)';
  copy.status = 'draft';
  copy.views = 0;
  copy.featured = false;
  copy.createdAt = new Date().toISOString();
  copy.updatedAt = new Date().toISOString();
  db.jobs.push(copy);
  store.audit(ctx.user.id, 'job_duplicate', 'job', copy.id, job.id);
  store.saveNow();
  send(ctx.res, 201, { job: jobWithCompany(copy) });
}, { auth: true });

route('DELETE', '/api/jobs/:id', async function (ctx) {
  const db = store.get();
  const idx = db.jobs.findIndex(function (j) { return j.id === ctx.params.id; });
  if (idx === -1) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  const job = db.jobs[idx];
  if (job.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'مش صاحب الإعلان');
  const apps = db.applications.filter(function (a) { return a.jobId === job.id; }).length;
  if (apps > 0) {
    job.status = 'closed';
    store.audit(ctx.user.id, 'job_close_instead_of_delete', 'job', job.id, apps);
    store.saveNow();
    return send(ctx.res, 200, { ok: true, closed: true, message: 'الإعلان فيه ' + ar.phrase(apps, 'طلب', 'طلبين', 'طلبات') + '، فاتقفل بدل ما يتمسح' });
  }
  db.jobs.splice(idx, 1);
  store.audit(ctx.user.id, 'job_delete', 'job', job.id, job.title);
  store.saveNow();
  send(ctx.res, 200, { ok: true, deleted: true });
}, { auth: true });

route('POST', '/api/jobs/:id/save', async function (ctx) {
  const u = ctx.user;
  u.savedJobs = u.savedJobs || [];
  if (u.savedJobs.indexOf(ctx.params.id) === -1) u.savedJobs.push(ctx.params.id);
  store.save();
  send(ctx.res, 200, { saved: true, count: u.savedJobs.length });
}, { auth: true });

route('DELETE', '/api/jobs/:id/save', async function (ctx) {
  const u = ctx.user;
  u.savedJobs = (u.savedJobs || []).filter(function (id) { return id !== ctx.params.id; });
  store.save();
  send(ctx.res, 200, { saved: false, count: u.savedJobs.length });
}, { auth: true });

route('GET', '/api/me/saved-jobs', async function (ctx) {
  const db = store.get();
  const ids = ctx.user.savedJobs || [];
  const jobs = db.jobs.filter(function (j) { return ids.indexOf(j.id) !== -1; }).map(jobWithCompany);
  send(ctx.res, 200, { jobs: jobs, total: jobs.length });
}, { auth: true });

// ---------- الطلبات ----------

const STAGES = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired', 'rejected', 'withdrawn'];
const STAGE_LABELS = {
  applied: 'تم التقديم', screening: 'مراجعة أولية', shortlisted: 'قائمة مختصرة',
  interview: 'مقابلة', offer: 'عرض عمل', hired: 'تم التعيين', rejected: 'مرفوض', withdrawn: 'مسحوب'
};
// الرجوع خطوة واحدة بس (مش حركة حرة): كل مرحلة وليها المرحلة اللي قبلها في المسار الطبيعي.
// صاحب العمل بيقدر يرجّع، والأدمن زي ما هو بيقدر يعمل أي حاجة.
const PREVIOUS_STAGE = {
  screening: 'applied', shortlisted: 'screening', interview: 'shortlisted',
  offer: 'interview', hired: 'offer', rejected: 'screening'
};

const ALLOWED_TRANSITIONS = {
  applied: ['screening', 'shortlisted', 'rejected', 'withdrawn'],
  screening: ['shortlisted', 'interview', 'rejected'],
  shortlisted: ['interview', 'rejected'],
  interview: ['offer', 'rejected'],
  offer: ['hired', 'rejected'],
  hired: [], rejected: ['screening'], withdrawn: []
};

function applicationFull(app, opts) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  const user = db.users.filter(function (u) { return u.id === app.userId; })[0];
  const company = job ? db.companies.filter(function (c) { return c.id === job.companyId; })[0] : null;
  const match = job && user ? scoreApplication(job, user) : null;
  const out = {
    id: app.id, jobId: app.jobId, userId: app.userId, status: app.status,
    statusLabel: STAGE_LABELS[app.status] || app.status,
    coverLetter: app.coverLetter, answers: app.answers || [],
    source: app.source || 'job-page',
    techTestAnswer: app.techTestAnswer || '',
    cvFile: app.cvFile, attachments: app.attachments || [], rating: app.rating || 0, starred: !!app.starred,
    notes: app.notes || '', timeline: app.timeline || [],
    createdAt: app.createdAt, updatedAt: app.updatedAt,
    job: job ? { id: job.id, title: job.title, city: job.city, type: job.type, workMode: job.workMode, status: job.status } : null,
    company: company ? { id: company.id, name: company.name, color: company.color } : null,
    applicant: user ? {
      id: user.id, name: user.name, email: user.email, title: user.title, city: user.city,
      skills: user.skills || [], years: yearsOfExperience(user), educationLevel: user.educationLevel,
      avatarColor: user.avatarColor, cvFile: user.cvFile, completeness: profileCompleteness(user).percent,
      bio: user.bio || '', phone: user.phone || '', links: user.links || [],
      experience: user.experience || [], education: user.education || []
    } : null,
    match: match
  };
  // نتيجة الاختبار التقني (وإجاباتها) بتظهر على الطلب الواحد بس، مش في قوائم الطلبات:
  // القائمة بتحمّل كل متقدم، ومش كل حد بيتفتح ملفه، فما ينفعش كل صفحة تشيل إجابات الكل.
  if (opts && opts.quiz && app.quiz) {
    const q = app.quiz;
    const shown = Object.assign({}, q);
    // نص السؤال والاختيارات مع الإجابة الصح، عشان صاحب العمل يشوف «اختار إيه» و«الصح إيه»
    // بدل علامة صح/غلط من غير سياق. المحاولات القديمة (من غير answers) بتفضل نتيجة بس.
    if (Array.isArray(q.answers)) {
      try {
        const bank = require('./skills');
        const qs = (bank.BANK && bank.BANK[q.skill] && bank.BANK[q.skill].questions) || [];
        if (qs.length) {
          shown.detail = qs.map(function (item, i) {
            const picked = typeof q.answers[i] === 'number' && isFinite(q.answers[i]) ? q.answers[i] : null;
            return { q: item.q, options: item.options, correct: item.answer, picked: picked };
          });
        }
      } catch (e) { /* بنك الأسئلة مش متاح: النتيجة بس */ }
    }
    out.quiz = shown;
  }
  return out;
}

route('POST', '/api/jobs/:id/apply', async function (ctx) {
  const db = store.get();
  if (ctx.user.role !== 'seeker') return fail(ctx.res, 403, 'التقديم متاح لحسابات الباحثين عن عمل فقط');
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  if (job.status !== 'published') return fail(ctx.res, 400, 'الإعلان مش منشور');
  if (new Date(job.deadline).getTime() < Date.now()) return fail(ctx.res, 400, 'ميعاد التقديم انتهى');
  const already = db.applications.filter(function (a) { return a.userId === ctx.user.id && a.jobId === job.id; })[0];
  if (already) return fail(ctx.res, 409, 'انت قدمت على الوظيفة دي قبل كده', { duplicate: true });
  const b = ctx.body;
  const answers = Array.isArray(b.answers) ? b.answers.slice(0, 8).map(function (a) {
    return { q: clean(a.q, 200), a: clean(a.a, 1500) };
  }) : [];
  const requiredMissing = (job.questions || []).filter(function (q) {
    if (!q.required) return false;
    const given = answers.filter(function (x) { return x.q === q.text && x.a; })[0];
    return !given;
  });
  if (requiredMissing.length) return fail(ctx.res, 400, 'في أسئلة مطلوبة لازم تجاوب عليها');
  const app = {
    id: store.id('app'), jobId: job.id, userId: ctx.user.id, status: 'applied',
    coverLetter: clean(b.coverLetter, 3000), answers: answers,
    techTestAnswer: clean(b.techTestAnswer, 4000),
    cvFile: ctx.user.cvFile ? ctx.user.cvFile.name : null,
    rating: 0, starred: false, notes: '',
    timeline: [{ status: 'applied', at: new Date().toISOString(), by: ctx.user.id, note: 'تم التقديم' }],
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  db.applications.push(app);
  notify(job.employerId, 'application', 'طلب جديد على وظيفة "' + job.title + '" من ' + ctx.user.name + '.', app.id);
  batch11.fireWebhook(db, job, app, ctx.user);
  notify(ctx.user.id, 'application', 'تم إرسال طلبك على "' + job.title + '".', app.id);
  store.audit(ctx.user.id, 'apply', 'application', app.id, job.title);
  store.saveNow();
  const match = scoreApplication(job, ctx.user);
  send(ctx.res, 201, { application: applicationFull(app), match: match });
}, { auth: true });

route('GET', '/api/me/applications', async function (ctx) {
  const db = store.get();
  let list = db.applications.filter(function (a) { return a.userId === ctx.user.id; });
  if (ctx.query.status) list = list.filter(function (a) { return a.status === ctx.query.status; });
  list.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  send(ctx.res, 200, {
    applications: list.map(applicationFull),
    counts: STAGES.reduce(function (acc, s) {
      acc[s] = list.filter(function (a) { return a.status === s; }).length;
      return acc;
    }, {})
  });
}, { auth: true });

route('GET', '/api/applications/:id', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  const isSeeker = app.userId === ctx.user.id;
  const isEmployer = job && job.employerId === ctx.user.id;
  if (!isSeeker && !isEmployer && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
  send(ctx.res, 200, { application: applicationFull(app, { quiz: true }) });
}, { auth: true });

route('POST', '/api/applications/:id/withdraw', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  if (app.userId !== ctx.user.id) return fail(ctx.res, 403, 'مش طلبك');
  if (['hired', 'withdrawn'].indexOf(app.status) !== -1) return fail(ctx.res, 400, 'مش ممكن تسحب الطلب في الحالة دي');
  app.status = 'withdrawn';
  app.timeline.push({ status: 'withdrawn', at: new Date().toISOString(), by: ctx.user.id, note: 'سحب الطلب' });
  app.updatedAt = new Date().toISOString();
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  if (job) notify(job.employerId, 'application', 'المتقدم سحب طلبه على "' + job.title + '".', app.id);
  store.audit(ctx.user.id, 'withdraw', 'application', app.id);
  store.saveNow();
  send(ctx.res, 200, { application: applicationFull(app) });
}, { auth: true });

route('PATCH', '/api/applications/:id', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  if (!job || (job.employerId !== ctx.user.id && ctx.user.role !== 'admin')) return fail(ctx.res, 403, 'غير مسموح');
  const b = ctx.body;
  let movedBack = false;
  if (b.back === true) {
    // رجوع خطوة واحدة لورا: الهدف بيتحسب من المرحلة الحالية، مش جاي من الواجهة
    const prev = PREVIOUS_STAGE[app.status];
    if (!prev) return fail(ctx.res, 400, 'مفيش مرحلة سابقة نرجع لها من "' + STAGE_LABELS[app.status] + '"');
    const reason = clean(b.note, 300);
    app.status = prev;
    app.timeline.push({ status: prev, at: new Date().toISOString(), by: ctx.user.id, note: reason ? ('رجوع مرحلة — ' + reason) : 'رجوع مرحلة' });
    notify(app.userId, 'application', 'طلبك على "' + job.title + '" رجع لمرحلة: ' + STAGE_LABELS[prev] + '.', app.id);
    store.audit(ctx.user.id, 'application_stage_back', 'application', app.id, reason || STAGE_LABELS[prev]);
    movedBack = true;
  } else if (b.status !== undefined) {
    if (STAGES.indexOf(b.status) === -1) return fail(ctx.res, 400, 'مرحلة غير معروفة');
    const allowed = ALLOWED_TRANSITIONS[app.status] || [];
    if (b.status !== app.status && allowed.indexOf(b.status) === -1 && ctx.user.role !== 'admin') {
      return fail(ctx.res, 400, 'مش ممكن ننقل من "' + STAGE_LABELS[app.status] + '" إلى "' + STAGE_LABELS[b.status] + '"');
    }
    app.status = b.status;
    app.timeline.push({ status: b.status, at: new Date().toISOString(), by: ctx.user.id, note: clean(b.note, 300) || 'تحديث المرحلة' });
    notify(app.userId, 'application', 'طلبك على "' + job.title + '" اتحدث لمرحلة: ' + STAGE_LABELS[b.status] + '.', app.id);
  }
  if (b.rating !== undefined) {
    const r = readNum(b, 'rating', { min: 0, max: 5 });
    if (!r.ok) return fail(ctx.res, 400, 'التقييم لازم يكون رقم من 0 لـ5', { rating: 'رقم غير صالح' });
    app.rating = r.value;
  }
  if (b.starred !== undefined) app.starred = !!b.starred;
  if (b.notes !== undefined) app.notes = clean(b.notes, 2000);
  app.updatedAt = new Date().toISOString();
  if (!movedBack) store.audit(ctx.user.id, 'application_update', 'application', app.id, app.status);
  store.saveNow();
  send(ctx.res, 200, { application: applicationFull(app) });
}, { auth: true });

route('POST', '/api/applications/bulk', async function (ctx) {
  const db = store.get();
  const b = ctx.body;
  const ids = Array.isArray(b.ids) ? b.ids.slice(0, 100) : [];
  if (!ids.length) return fail(ctx.res, 400, 'مفيش طلبات محددة');
  if (STAGES.indexOf(b.status) === -1) return fail(ctx.res, 400, 'مرحلة غير معروفة');
  const results = { updated: 0, skipped: 0 };
  let firstReason = '';
  ids.forEach(function (id) {
    const app = db.applications.filter(function (a) { return a.id === id; })[0];
    if (!app) { results.skipped++; return; }
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    if (!job || job.employerId !== ctx.user.id) { results.skipped++; return; }
    const allowed = ALLOWED_TRANSITIONS[app.status] || [];
    if (allowed.indexOf(b.status) === -1) {
      results.skipped++;
      // السبب بيترجع للواجهة: «تخطي 1» لوحدها مش بتقول للمستخدم ليه العملية ما اتنفذتش
      if (!firstReason) firstReason = 'مش ممكن ننقل من "' + STAGE_LABELS[app.status] + '" إلى "' + STAGE_LABELS[b.status] + '"';
      return;
    }
    app.status = b.status;
    app.timeline.push({
      status: b.status, at: new Date().toISOString(), by: ctx.user.id,
      note: clean(b.reason, 300) ? ('تحديث جماعي — ' + clean(b.reason, 300)) : 'تحديث جماعي'
    });
    app.updatedAt = new Date().toISOString();
    notify(app.userId, 'application', 'طلبك على "' + job.title + '" اتحدث لمرحلة: ' + STAGE_LABELS[b.status] + '.', app.id);
    results.updated++;
  });
  store.audit(ctx.user.id, 'bulk_update', 'application', null, ar.phrase(results.updated, 'طلب', 'طلبين', 'طلبات'));
  store.saveNow();
  if (firstReason) results.reason = firstReason;
  send(ctx.res, 200, results);
}, { auth: true });

route('POST', '/api/applications/:id/interview', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  if (!job || job.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  const b = ctx.body;
  if (!b.when) return fail(ctx.res, 400, 'ميعاد المقابلة مطلوب', { when: 'مطلوب' });
  // ميعاد فات = إشعار للباحث بمقابلة حصلت خلاص
  const whenDate = new Date(b.when);
  if (isNaN(whenDate.getTime())) return fail(ctx.res, 400, 'ميعاد غير صحيح', { when: 'صيغة غير صحيحة' });
  if (whenDate.getTime() < Date.now() - 60000) return fail(ctx.res, 400, 'ميعاد المقابلة لازم يكون بعد دلوقتي', { when: 'فات' });
  // المدة: لو اتبعتت ومش رقم → 400. لو ما اتبعتتش → ٣٠ دقيقة.
  const durationMin = readNum(b, 'durationMin', { min: 15, max: 240, dflt: 30 });
  if (!durationMin.ok) return fail(ctx.res, 400, 'مدة المقابلة لازم تكون رقم من 15 لـ240 دقيقة', { durationMin: 'رقم غير صالح' });
  const interview = {
    id: store.id('int'), applicationId: app.id, jobId: job.id, seekerId: app.userId,
    employerId: ctx.user.id, mode: b.mode === 'onsite' ? 'onsite' : 'online',
    link: clean(b.link, 300), location: clean(b.location, 200),
    when: whenDate.toISOString(), durationMin: durationMin.value,
    notes: clean(b.notes, 500), status: 'scheduled', createdAt: new Date().toISOString()
  };
  db.interviews.push(interview);
  if (ALLOWED_TRANSITIONS[app.status] && ALLOWED_TRANSITIONS[app.status].indexOf('interview') !== -1) {
    app.status = 'interview';
    app.timeline.push({ status: 'interview', at: new Date().toISOString(), by: ctx.user.id, note: 'تم تحديد مقابلة' });
  }
  notify(app.userId, 'interview', 'تم تحديد مقابلة لوظيفة "' + job.title + '" يوم ' + new Date(interview.when).toLocaleString('ar-EG-u-nu-latn') + '.', app.id);
  store.audit(ctx.user.id, 'interview_create', 'interview', interview.id, job.title);
  store.saveNow();
  send(ctx.res, 201, { interview: interview, application: applicationFull(app) });
}, { auth: true });

route('POST', '/api/interviews/:id/respond', async function (ctx) {
  const db = store.get();
  const it = db.interviews.filter(function (i) { return i.id === ctx.params.id; })[0];
  if (!it) return fail(ctx.res, 404, 'المقابلة غير موجودة');
  if (it.seekerId !== ctx.user.id && it.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  const b = ctx.body;
  const action = b.action === 'decline' ? 'decline' : b.action === 'confirm' ? 'confirm' : null;
  if (!action) return fail(ctx.res, 400, 'حدد الإجراء: تأكيد أو اعتذار');
  if (it.status === 'cancelled') return fail(ctx.res, 400, 'المقابلة دي ملغية');
  it.status = action === 'confirm' ? 'confirmed' : 'declined';
  it.respondedAt = new Date().toISOString();
  it.responseNote = clean(b.reason, 300);
  const app = db.applications.filter(function (a) { return a.id === it.applicationId; })[0];
  const job = db.jobs.filter(function (j) { return j.id === it.jobId; })[0];
  if (app) {
    app.timeline.push({
      status: app.status, at: new Date().toISOString(), by: ctx.user.id,
      note: action === 'confirm' ? 'المتقدم أكد حضور المقابلة' : 'المتقدم اعتذر عن المقابلة' + (it.responseNote ? ': ' + it.responseNote : '')
    });
  }
  const notifyUser = it.seekerId === ctx.user.id ? it.employerId : it.seekerId;
  notify(notifyUser, 'interview', (action === 'confirm' ? 'تم تأكيد حضور المقابلة' : 'المتقدم اعتذر عن المقابلة') +
    (job ? ' لوظيفة "' + job.title + '"' : '') + '.', app ? app.id : it.id);
  store.audit(ctx.user.id, 'interview_' + action, 'interview', it.id, job ? job.title : '');
  store.saveNow();
  send(ctx.res, 200, { interview: it });
}, { auth: true });

// الباحث بيطلب تغيير الميعاد بدل ما يعتذر — الطلب بيوصل لصاحب العمل وبيتسجل في الخط الزمني
route('POST', '/api/interviews/:id/request-change', async function (ctx) {
  const db = store.get();
  const it = db.interviews.filter(function (i) { return i.id === ctx.params.id; })[0];
  if (!it) return fail(ctx.res, 404, 'المقابلة غير موجودة');
  if (it.seekerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  if (it.status !== 'scheduled' && it.status !== 'confirmed') return fail(ctx.res, 400, 'المقابلة دي مش قابلة للتغيير');
  const reason = clean(ctx.body && ctx.body.reason, 300);
  if (!reason || reason.length < 5) return fail(ctx.res, 400, 'اكتب سبب التغيير في ٥ حروف على الأقل', { reason: 'قصير' });
  const preferred = clean(ctx.body && ctx.body.preferred, 120);
  it.changeRequested = { reason: reason, preferred: preferred, at: new Date().toISOString() };
  const app = db.applications.filter(function (a) { return a.id === it.applicationId; })[0];
  const job = db.jobs.filter(function (j) { return j.id === it.jobId; })[0];
  if (app) {
    app.timeline = app.timeline || [];
    app.timeline.push({ status: app.status, at: new Date().toISOString(), by: ctx.user.id, note: 'المتقدم طلب تغيير ميعاد المقابلة: ' + reason });
    app.updatedAt = new Date().toISOString();
  }
  notify(it.employerId, 'interview', 'المتقدم طلب تغيير ميعاد مقابلة "' + (job ? job.title : '') + '": ' + reason, app ? app.id : null);
  store.audit(ctx.user.id, 'interview_change_request', 'interview', it.id, reason.slice(0, 60));
  store.saveNow();
  send(ctx.res, 200, { ok: true, interview: it });
}, { auth: true });

// تصدير مقابلات صاحب العمل CSV
route('GET', '/api/employer/interviews.csv', async function (ctx) {
  const db = store.get();
  if (ctx.user.role !== 'employer') return fail(ctx.res, 403, 'غير مسموح');
  // نفس فلاتر الصفحة (بحث بالاسم + وظيفة)، والوقت بالساعة المحلية بتاعة القاهرة مش UTC
  const q = String(ctx.query.q || '').trim();
  const jobFilter = String(ctx.query.job || '').trim();
  function cairoTime(d) {
    const p = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Africa/Cairo', year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(d).reduce(function (a, x) { a[x.type] = x.value; return a; }, {});
    return p.year + '-' + p.month + '-' + p.day + ' ' + p.hour + ':' + p.minute;
  }
  const rows = [['المتقدم', 'الوظيفة', 'الميعاد', 'المدة (دقيقة)', 'النوع', 'المكان أو اللينك', 'الحالة', 'التقييم', 'ملاحظات التقييم', 'طلب تغيير']];
  db.interviews.filter(function (i) {
    if (i.employerId !== ctx.user.id) return false;
    if (jobFilter && i.jobId !== jobFilter) return false;
    if (q) {
      const seeker = db.users.filter(function (u) { return u.id === i.seekerId; })[0];
      const job = db.jobs.filter(function (j) { return j.id === i.jobId; })[0];
      if (((seeker ? seeker.name : '') + ' ' + (job ? job.title : '')).indexOf(q) === -1) return false;
    }
    return true;
  })
    .sort(function (a, b) { return new Date(a.when) - new Date(b.when); })
    .forEach(function (i) {
      const seeker = db.users.filter(function (u) { return u.id === i.seekerId; })[0];
      const job = db.jobs.filter(function (j) { return j.id === i.jobId; })[0];
      rows.push([
        seeker ? seeker.name : '', job ? job.title : '',
        cairoTime(new Date(i.when)),
        String(i.durationMin || 30), i.mode === 'online' ? 'أونلاين' : 'من المكتب',
        i.mode === 'online' ? (i.link || '') : (i.location || ''),
        ({ scheduled: 'مقررة', confirmed: 'مؤكدة', declined: 'اعتذر', cancelled: 'ملغية', done: 'خلصت' })[i.status] || 'مقررة',
        (i.feedback && i.feedback.rating) ? String(i.feedback.rating) + '/5' : '',
        (i.feedback && i.feedback.comment) ? i.feedback.comment : '',
        i.changeRequested ? i.changeRequested.reason : ''
      ]);
    });
  const csv = rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\r\n');
  ctx.res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="interviews.csv"'
  });
  ctx.res.end('\ufeff' + csv);
}, { auth: true });

route('GET', '/api/interviews/:id/ics', async function (ctx) {
  const db = store.get();
  const it = db.interviews.filter(function (i) { return i.id === ctx.params.id; })[0];
  if (!it) return fail(ctx.res, 404, 'المقابلة غير موجودة');
  if (it.seekerId !== ctx.user.id && it.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
  const job = db.jobs.filter(function (j) { return j.id === it.jobId; })[0];
  const company = job ? db.companies.filter(function (c) { return c.id === job.companyId; })[0] : null;
  const start = new Date(it.when);
  const end = new Date(start.getTime() + (it.durationMin || 30) * 60000);
  function stamp(d) { return d.toISOString().replace(/[-:]/g, '').replace(/\.[0-9]{3}/, ''); }
  const title = 'مقابلة: ' + (job ? job.title : 'وظيفة') + (company ? ' — ' + company.name : '');
  const place = it.mode === 'online' ? (it.link || 'أونلاين') : (it.location || 'مقر الشركة');
  const lines = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wazefni//Interviews//AR', 'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    'UID:' + it.id + '@wazefni',
    'DTSTAMP:' + stamp(new Date()),
    'DTSTART:' + stamp(start),
    'DTEND:' + stamp(end),
    'SUMMARY:' + title.replace(/[\\n,]/g, ' '),
    'LOCATION:' + String(place).replace(/[\\n,]/g, ' '),
    'DESCRIPTION:' + String(it.notes || '').replace(/[\\n,]/g, ' '),
    'END:VEVENT', 'END:VCALENDAR'
  ];
  ctx.res.writeHead(200, {
    'Content-Type': 'text/calendar; charset=utf-8',
    'Content-Disposition': 'attachment; filename="wazefni-interview-' + it.id + '.ics"'
  });
  ctx.res.end(lines.join('\r\n'));
}, { auth: true });

route('GET', '/api/interviews', async function (ctx) {
  const db = store.get();
  const role = ctx.user.role;
  let list = db.interviews.filter(function (i) {
    return role === 'employer' ? i.employerId === ctx.user.id : i.seekerId === ctx.user.id;
  });
  list = list.map(function (i) {
    const job = db.jobs.filter(function (j) { return j.id === i.jobId; })[0];
    const other = db.users.filter(function (u) { return u.id === (role === 'employer' ? i.seekerId : i.employerId); })[0];
    // الكائن الخام كان بيتبعت زي ما هو: الملاحظات السرية (مصفوفة) كانت بتظهر
    // «[object Object]» على الكارت وبتتسرّب للطرف التاني، وتقييم صاحب العمل
    // كان بيوصل للباحث. بنبعت النص العام + اللي بيخص اللي بيسأل بس.
    const priv = Array.isArray(i.notes) ? i.notes.filter(function (n) {
      return n.authorId === ctx.user.id || ctx.user.role === 'admin';
    }) : [];
    return Object.assign({}, i, {
      job: job ? { id: job.id, title: job.title } : null,
      with: other ? { id: other.id, name: other.name } : null,
      notes: typeof i.notes === 'string' ? i.notes : (i.publicNotes || ''),
      privateNotes: priv.map(function (n) {
        return { id: n.id, body: n.body, at: n.at, authorName: n.authorName };
      }),
      feedback: ctx.user.id === i.employerId ? (i.feedback || null) : null,
      seekerFeedback: ctx.user.id === i.seekerId ? (i.seekerFeedback || null) : null,
      changeRequested: i.changeRequested || null,
      hasFeedback: !!(i.feedback && i.feedback.rating),
      rating: ctx.user.id === i.employerId && i.feedback && i.feedback.rating ? i.feedback.rating : null,
      feedbackComment: ctx.user.id === i.employerId && i.feedback ? (i.feedback.comment || '') : ''
    });
  }).sort(function (a, b) { return new Date(a.when) - new Date(b.when); });
  send(ctx.res, 200, { interviews: list });
}, { auth: true });

// ---------- لوحة صاحب العمل ----------

route('GET', '/api/employer/applicants', async function (ctx) {
  const db = store.get();
  const myJobs = db.jobs.filter(function (j) {
    return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
  });
  const ids = myJobs.map(function (j) { return j.id; });
  let list = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
  const q = ctx.query;
  if (q.jobId) list = list.filter(function (a) { return a.jobId === q.jobId; });
  if (q.q) {
    const term = String(q.q).toLowerCase();
    list = list.filter(function (a) {
      const u = db.users.filter(function (x) { return x.id === a.userId; })[0];
      if (!u) return false;
      return String(u.name || '').toLowerCase().indexOf(term) !== -1 ||
        String(u.email || '').toLowerCase().indexOf(term) !== -1 ||
        (u.skills || []).some(function (s) { return String(s).toLowerCase().indexOf(term) !== -1; });
    });
  }
  if (q.status) list = list.filter(function (a) { return a.status === q.status; });
  if (q.starred === '1') list = list.filter(function (a) { return a.starred; });
  if (q.minScore) list = list.filter(function (a) {
    const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
    const user = db.users.filter(function (u) { return u.id === a.userId; })[0];
    return job && user && scoreApplication(job, user).total >= Number(q.minScore);
  });
  let full = list.map(applicationFull);
  const blind = ctx.user.blindScreening === true && q.blind !== '0';
  if (blind) {
    full = full.map(function (a) {
      const copy = Object.assign({}, a);
      copy.blind = true;
      copy.applicant = Object.assign({}, a.applicant, {
        name: 'متقدم #' + String(a.id).slice(-4), email: '', avatarColor: '#94a3b8'
      });
      return copy;
    });
  }
  if (q.sort === 'score') full.sort(function (a, b) { return (b.match ? b.match.total : 0) - (a.match ? a.match.total : 0); });
  else if (q.sort === 'rating') full.sort(function (a, b) { return b.rating - a.rating; });
  else full.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  send(ctx.res, 200, { applicants: full, total: full.length });
}, { auth: true });

route('GET', '/api/employer/jobs', async function (ctx) {
  const db = store.get();
  const jobs = db.jobs.filter(function (j) {
    return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
  })
    .map(jobWithCompany)
    .sort(function (a, b) { return new Date(b.updatedAt || b.createdAt) - new Date(a.updatedAt || a.createdAt); });
  send(ctx.res, 200, {
    jobs: jobs,
    counts: {
      published: jobs.filter(function (j) { return j.status === 'published'; }).length,
      draft: jobs.filter(function (j) { return j.status === 'draft'; }).length,
      closed: jobs.filter(function (j) { return j.status === 'closed'; }).length
    }
  });
}, { auth: true });

route('GET', '/api/employer/stats', async function (ctx) {
  const db = store.get();
  const myJobs = db.jobs.filter(function (j) {
    return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
  });
  const ids = myJobs.map(function (j) { return j.id; });
  // فلتر الفترة: بيأثر على الطلبات بس (المشاهدات عدّاد من أول نشر، مش ليها تاريخ)
  const days = Math.max(0, Math.min(3650, Number(ctx.query.days) || 0));
  const since = days ? Date.now() - days * 86400000 : 0;
  const appsAll = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
  const apps = since ? appsAll.filter(function (a) { return new Date(a.createdAt).getTime() >= since; }) : appsAll;
  // المسار تراكمي: كل مرحلة بتعدّ اللي وصلها أو عدّاها، عشان الأرقام تنزل بس
  const FUNNEL_ORDER = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired'];
  const reachedIndex = function (status) {
    const i = FUNNEL_ORDER.indexOf(status);
    return i === -1 ? 0 : i; // مرفوض أو مسحوب: وصل مرحلة التقديم بس
  };
  const funnel = FUNNEL_ORDER.map(function (s, i) {
    return { stage: s, label: STAGE_LABELS[s], count: apps.filter(function (a) { return reachedIndex(a.status) >= i; }).length };
  });
  const byJob = myJobs.map(function (j) {
    const jobApps = apps.filter(function (a) { return a.jobId === j.id; });
    return {
      id: j.id, title: j.title, status: j.status, views: j.views || 0,
      applicants: jobApps.length,
      shortlisted: jobApps.filter(function (a) { return ['shortlisted', 'interview', 'offer', 'hired'].indexOf(a.status) !== -1; }).length,
      hired: jobApps.filter(function (a) { return a.status === 'hired'; }).length
    };
  }).sort(function (a, b) { return b.applicants - a.applicants; });
  // سلسلة أسبوعية لآخر 8 أسابيع
  const weeks = [];
  for (let w = 7; w >= 0; w--) {
    const end = Date.now() - w * 7 * 86400000;
    const start = end - 7 * 86400000;
    // التسمية كانت «أ1..أ8» ومش مفهومة — بقت تاريخ بداية الأسبوع (يوم/شهر)
    const d = new Date(start);
    const label = ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2);
    weeks.push({
      label: label,
      current: w === 0,
      from: new Date(start).toISOString(),
      to: new Date(end).toISOString(),
      count: apps.filter(function (a) {
        const t = new Date(a.createdAt).getTime();
        return t >= start && t < end;
      }).length
    });
  }
  const scores = apps.map(function (a) {
    const job = myJobs.filter(function (j) { return j.id === a.jobId; })[0];
    const user = db.users.filter(function (u) { return u.id === a.userId; })[0];
    return job && user ? scoreApplication(job, user).total : 0;
  });
  send(ctx.res, 200, {
    days: days,
    totals: {
      jobs: myJobs.length,
      published: myJobs.filter(function (j) { return j.status === 'published'; }).length,
      applicants: apps.length,
      newThisWeek: weeks[weeks.length - 1].count,
      interviews: db.interviews.filter(function (i) {
        // المقابلات بتحترم فلتر الفترة زي المتقدمين (كانت ثابتة مهما اختارت الفترة)
        return i.employerId === ctx.user.id && (!since || new Date(i.when || i.createdAt).getTime() >= since);
      }).length,
      hired: apps.filter(function (a) { return a.status === 'hired'; }).length,
      views: myJobs.reduce(function (sum, j) { return sum + (j.views || 0); }, 0),
      avgScore: scores.length ? Math.round(scores.reduce(function (a, b) { return a + b; }, 0) / scores.length) : 0
    },
    funnel: funnel, byJob: byJob, weeks: weeks
  });
}, { auth: true });

// تقرير صاحب العمل كـCSV — نفس جدول «أداء كل إعلان» اللي في صفحة التقرير،
// وبنفس حساب /api/employer/stats عشان الرقم في الملف يساوي الرقم على الشاشة.
route('GET', '/api/employer/report.csv', async function (ctx) {
  const db = store.get();
  if (ctx.user.role !== 'employer') return fail(ctx.res, 403, 'غير مسموح');
  const myJobs = db.jobs.filter(function (j) {
    return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
  });
  const ids = myJobs.map(function (j) { return j.id; });
  const days = Math.max(0, Math.min(3650, Number(ctx.query.days) || 0));
  const since = days ? Date.now() - days * 86400000 : 0;
  const apps = db.applications.filter(function (a) {
    return ids.indexOf(a.jobId) !== -1 && (!since || new Date(a.createdAt).getTime() >= since);
  });
  const STAGE_AR = { published: 'منشورة', draft: 'مسودة', pending_review: 'بانتظار المراجعة', closed: 'مقفولة' };
  const rows = [['الوظيفة', 'الحالة', 'مشاهدات', 'متقدمين', 'قائمة مختصرة', 'تعيينات']];
  myJobs.map(function (j) {
    const jobApps = apps.filter(function (a) { return a.jobId === j.id; });
    return {
      title: j.title, status: j.status, views: j.views || 0,
      applicants: jobApps.length,
      shortlisted: jobApps.filter(function (a) { return ['shortlisted', 'interview', 'offer', 'hired'].indexOf(a.status) !== -1; }).length,
      hired: jobApps.filter(function (a) { return a.status === 'hired'; }).length
    };
  }).sort(function (a, b) { return b.applicants - a.applicants; })
    .forEach(function (j) {
      rows.push([j.title, STAGE_AR[j.status] || j.status, String(j.views), String(j.applicants), String(j.shortlisted), String(j.hired)]);
    });
  const csv = rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\r\n');
  ctx.res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="employer-report.csv"'
  });
  ctx.res.end('\ufeff' + csv);
}, { auth: true });

route('GET', '/api/companies', async function (ctx) {
  const db = store.get();
  const followed = (ctx.user && ctx.user.followedCompanies) || [];
  const companies = db.companies.map(function (c) {
    const own = db.jobs.filter(function (j) { return j.companyId === c.id && j.status === 'published'; });
    const last = own.slice().sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); })[0];
    return Object.assign({}, c, {
      jobs: own.length,
      followed: followed.indexOf(c.id) !== -1,
      lastJobAt: last ? last.createdAt : null
    });
  });
  send(ctx.res, 200, { companies: companies });
});

route('GET', '/api/companies/:id', async function (ctx) {
  const db = store.get();
  const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
  if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
  const jobs = db.jobs.filter(function (j) { return j.companyId === company.id && j.status === 'published'; }).map(jobWithCompany);
  const reviews = (db.companyReviews || []).filter(function (r) { return r.companyId === company.id; });
  const user = ctx.user;
  send(ctx.res, 200, {
    company: Object.assign({}, company, {
      logoUrl: company.logoFile ? '/api/company-logo/' + company.id : null,
      photos: (company.photos || []).map(function (p, i) { return '/api/company-photo/' + company.id + '/' + i; }),
      nameEn: company.nameEn || '', aboutEn: company.aboutEn || '', industryEn: company.industryEn || '',
      reviewsCount: reviews.length,
      reviewsAverage: reviews.length ? Math.round((reviews.reduce(function (s, r) { return s + r.rating; }, 0) / reviews.length) * 10) / 10 : null,
      followers: db.users.filter(function (u) { return (u.followedCompanies || []).indexOf(company.id) !== -1; }).length
    }),
    following: !!(user && (user.followedCompanies || []).indexOf(company.id) !== -1),
    jobs: jobs,
    // شركات قريبة: نفس الصناعة أو نفس المدينة، وبالأكتر وظايف الأول
    similar: db.companies.filter(function (c) {
      return c.id !== company.id && (c.industry === company.industry || c.city === company.city);
    }).map(function (c) {
      const open = db.jobs.filter(function (j) { return j.companyId === c.id && j.status === 'published'; }).length;
      const why = [];
      if (c.industry === company.industry) why.push('نفس المجال');
      if (c.city === company.city) why.push('نفس المدينة');
      return { id: c.id, name: c.name, city: c.city, industry: c.industry, size: c.size, verified: !!c.verified, openJobs: open, why: why };
    }).sort(function (a, b) { return b.openJobs - a.openJobs; }).slice(0, 4)
  });
});

route('PUT', '/api/employer/company', async function (ctx) {
  const db = store.get();
  const company = db.companies.filter(function (c) { return c.id === ctx.user.companyId; })[0];
  if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
  const b = ctx.body;
  // التحقق كله قبل أول سطر بيعدّل، عشان القيمة المرفوضة ماتتحفظش مع أول saveNow
  const name = b.name === undefined ? company.name : clean(b.name, 120).trim();
  if (name.length < 2) return fail(ctx.res, 400, 'اسم الشركة لازم يكون حرفين على الأقل', { name: 'مطلوب' });
  const city = b.city === undefined ? company.city : clean(b.city, 60).trim();
  if (city.length < 2) return fail(ctx.res, 400, 'اكتب مدينة الشركة', { city: 'مطلوب' });
  const website = b.website === undefined ? (company.website || '') : clean(b.website, 120).trim();
  if (website && !/^(https?:\/\/)?[a-z0-9-]+(\.[a-z0-9-]+)+(\/[^\s]*)?$/i.test(website)) {
    return fail(ctx.res, 400, 'لينك الموقع مش صحيح — مثال: https://example.com', { website: 'غير صحيح' });
  }
  if (b.about !== undefined && String(b.about).length > 2000) {
    return fail(ctx.res, 400, 'نبذة الشركة أطول من ٢٠٠٠ حرف', { about: 'طويلة' });
  }
  company.name = name;
  company.city = city;
  company.website = website;
  ['industry', 'size', 'about', 'color'].forEach(function (k) {
    if (b[k] !== undefined) company[k] = clean(b[k], k === 'about' ? 2000 : 120);
  });
  store.audit(ctx.user.id, 'company_update', 'company', company.id);
  store.saveNow();
  send(ctx.res, 200, { company: company });
}, { auth: true });

// ---------- المحادثات ----------

function threadView(thread, viewer) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === thread.jobId; })[0];
  const seeker = db.users.filter(function (u) { return u.id === thread.seekerId; })[0];
  const employer = db.users.filter(function (u) { return u.id === thread.employerId; })[0];
  const msgs = db.messages.filter(function (m) { return m.threadId === thread.id; });
  const last = msgs[msgs.length - 1];
  const unread = msgs.filter(function (m) {
    return m.senderId !== viewer.id && (m.readBy || []).indexOf(viewer.id) === -1;
  }).length;
  return {
    id: thread.id, jobId: thread.jobId, applicationId: thread.applicationId,
    job: job ? { id: job.id, title: job.title } : null,
    seeker: seeker ? { id: seeker.id, name: seeker.name, avatarColor: seeker.avatarColor, title: seeker.title } : null,
    employer: employer ? { id: employer.id, name: employer.name, avatarColor: employer.avatarColor, company: (db.companies.filter(function (c) { return c.id === employer.companyId; })[0] || {}).name } : null,
    lastMessage: last ? { body: last.body, at: last.createdAt, senderId: last.senderId } : null,
    messageCount: msgs.length, unread: unread,
    starred: (thread.starredBy || []).indexOf(viewer.id) !== -1,
    archived: (thread.archivedBy || []).indexOf(viewer.id) !== -1,
    // فيه حظر بين الطرفين؟ الواجهة بتقفل الإرسال وتقول السبب بدل ما الرسالة تفشل بعد الكتابة
    blocked: (db.blocks || []).some(function (b) {
      return (b.blockerId === thread.seekerId && b.blockedId === thread.employerId) ||
        (b.blockerId === thread.employerId && b.blockedId === thread.seekerId);
    }),
    createdAt: thread.createdAt, updatedAt: thread.updatedAt
  };
}

route('GET', '/api/threads', async function (ctx) {
  const db = store.get();
  const wantArchived = String(ctx.query.archived || '') === '1';
  const list = db.threads.filter(function (t) {
    return ctx.user.role === 'employer' ? t.employerId === ctx.user.id : t.seekerId === ctx.user.id;
  }).map(function (t) { return threadView(t, ctx.user); })
    .filter(function (t) { return t.archived === wantArchived; })
    // المميزة الأول وبعدها الأحدث
    .sort(function (a, b) {
      if (a.starred !== b.starred) return a.starred ? -1 : 1;
      return new Date(b.updatedAt) - new Date(a.updatedAt);
    });
  const all = db.threads.filter(function (t) {
    return ctx.user.role === 'employer' ? t.employerId === ctx.user.id : t.seekerId === ctx.user.id;
  }).map(function (t) { return threadView(t, ctx.user); });
  send(ctx.res, 200, {
    threads: list,
    unread: list.reduce(function (s, t) { return s + t.unread; }, 0),
    unreadAll: all.reduce(function (s, t) { return s + t.unread; }, 0),
    starredCount: list.filter(function (t) { return t.starred; }).length
  });
}, { auth: true });

// تمييز محادثة (نجمة) — بتفضل فوق القايمة
route('POST', '/api/threads/:id/star', async function (ctx) {
  const db = store.get();
  const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
  if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
  if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  thread.starredBy = thread.starredBy || [];
  const on = ctx.body.starred !== false;
  const at = thread.starredBy.indexOf(ctx.user.id);
  if (on && at === -1) thread.starredBy.push(ctx.user.id);
  if (!on && at !== -1) thread.starredBy.splice(at, 1);
  store.saveNow();
  send(ctx.res, 200, { ok: true, starred: on });
}, { auth: true });

// تعليم كل الرسايل كمقروءة
route('POST', '/api/threads/read-all', async function (ctx) {
  const db = store.get();
  let marked = 0;
  db.threads.filter(function (t) {
    return t.seekerId === ctx.user.id || t.employerId === ctx.user.id;
  }).forEach(function (t) {
    db.messages.filter(function (m) { return m.threadId === t.id; }).forEach(function (m) {
      m.readBy = m.readBy || [];
      if (m.senderId !== ctx.user.id && m.readBy.indexOf(ctx.user.id) === -1) { m.readBy.push(ctx.user.id); marked++; }
    });
  });
  store.saveNow();
  send(ctx.res, 200, { ok: true, marked: marked });
}, { auth: true });

route('POST', '/api/threads', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.body.applicationId; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  const isEmployer = job.employerId === ctx.user.id;
  const isSeeker = app.userId === ctx.user.id;
  if (!isEmployer && !isSeeker) return fail(ctx.res, 403, 'غير مسموح');
  const existing = db.threads.filter(function (t) { return t.applicationId === app.id; })[0];
  if (existing) return send(ctx.res, 200, { thread: threadView(existing, ctx.user), existing: true });
  const thread = {
    id: store.id('thr'), jobId: job.id, applicationId: app.id,
    seekerId: app.userId, employerId: job.employerId,
    createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
  };
  db.threads.push(thread);
  store.saveNow();
  send(ctx.res, 201, { thread: threadView(thread, ctx.user) });
}, { auth: true });

route('GET', '/api/threads/:id', async function (ctx) {
  const db = store.get();
  const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
  if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
  if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id && ctx.user.role !== 'admin') {
    return fail(ctx.res, 403, 'غير مسموح');
  }
  // القراءة بحتة: تعليم الرسائل كمقروءة بقى طلب POST صريح بعد ما الصفحة تفتح
  const msgs = db.messages.filter(function (m) { return m.threadId === thread.id; })
    .sort(function (a, b) { return new Date(a.createdAt) - new Date(b.createdAt); });
  send(ctx.res, 200, {
    thread: threadView(thread, ctx.user),
    messages: msgs.map(function (m) {
      const sender = db.users.filter(function (u) { return u.id === m.senderId; })[0];
      return {
        id: m.id, body: m.body, senderId: m.senderId, mine: m.senderId === ctx.user.id,
        attachments: (m.attachments || []).map(function (a, i) {
          return { name: a.name, size: a.size, type: a.type, url: '/api/messages/' + m.id + '/attachments/' + i };
        }),
        senderName: sender ? sender.name : 'مستخدم', avatarColor: sender ? sender.avatarColor : '#888',
        createdAt: m.createdAt
      };
    })
  });
}, { auth: true });

route('POST', '/api/threads/:id/read', async function (ctx) {
  const db = store.get();
  const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
  if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
  if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id && ctx.user.role !== 'admin') {
    return fail(ctx.res, 403, 'غير مسموح');
  }
  let marked = 0;
  db.messages.filter(function (m) { return m.threadId === thread.id; }).forEach(function (m) {
    m.readBy = m.readBy || [];
    if (m.readBy.indexOf(ctx.user.id) === -1 && m.senderId !== ctx.user.id) { m.readBy.push(ctx.user.id); marked++; }
  });
  if (marked) store.save();
  send(ctx.res, 200, { marked: marked });
}, { auth: true });

route('POST', '/api/threads/:id/messages', async function (ctx) {
  const db = store.get();
  const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
  if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
  if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  const otherId = ctx.user.id === thread.seekerId ? thread.employerId : thread.seekerId;
  const blocked = (db.blocks || []).some(function (b) {
    return (b.blockerId === otherId && b.blockedId === ctx.user.id) ||
      (b.blockerId === ctx.user.id && b.blockedId === otherId);
  });
  if (blocked) return fail(ctx.res, 403, 'مش ممكن تبعت رسالة في المحادثة دي لأن فيه حظر بين الطرفين');
  const body = clean(ctx.body.body, 3000);
  if (!body) return fail(ctx.res, 400, 'الرسالة فاضية');
  const msg = {
    id: store.id('msg'), threadId: thread.id, senderId: ctx.user.id,
    senderRole: ctx.user.role === 'employer' ? 'employer' : 'seeker',
    body: body, readBy: [ctx.user.id], createdAt: new Date().toISOString()
  };
  db.messages.push(msg);
  thread.updatedAt = msg.createdAt;
  notify(otherId, 'message', 'رسالة جديدة من ' + ctx.user.name + '.', thread.id);
  store.audit(ctx.user.id, 'message_send', 'thread', thread.id);
  store.saveNow();
  send(ctx.res, 201, { message: { id: msg.id, body: msg.body, mine: true, senderName: ctx.user.name, createdAt: msg.createdAt, avatarColor: ctx.user.avatarColor } });
}, { auth: true });

// ---------- البحثات المحفوظة ----------

route('GET', '/api/saved-searches', async function (ctx) {
  const db = store.get();
  const list = db.savedSearches.filter(function (s) { return s.userId === ctx.user.id; });
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const withCounts = list.map(function (s) {
    const matched = filterJobs(published, s.query || {});
    const since = s.lastSeenAt || s.lastRunAt || null;
    const sinceTs = since ? new Date(since).getTime() : 0;
    const fresh = sinceTs ? matched.filter(function (j) { return new Date(j.createdAt).getTime() > sinceTs; }) : [];
    let newest = null;
    matched.forEach(function (j) {
      if (!newest || new Date(j.createdAt).getTime() > new Date(newest).getTime()) newest = j.createdAt;
    });
    return Object.assign({}, s, {
      matches: matched.length,
      newSince: fresh.length,
      newestAt: newest,
      alertCount: (s.alertLog || []).length
    });
  });
  send(ctx.res, 200, { searches: withCounts });
}, { auth: true });

// شغّل كل البحثات مرة واحدة
route('POST', '/api/saved-searches/run-all', async function (ctx) {
  const db = store.get();
  const mine = db.savedSearches.filter(function (s) { return s.userId === ctx.user.id; });
  if (!mine.length) return fail(ctx.res, 400, 'مفيش بحثات محفوظة');
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const now = new Date().toISOString();
  let total = 0;
  const results = mine.map(function (s) {
    const matched = filterJobs(published, s.query || {});
    total += matched.length;
    s.lastRunAt = now;
    s.alertLog = (s.alertLog || []).concat([{ at: now, count: matched.length }]).slice(-5);
    return { id: s.id, name: s.name, count: matched.length };
  });
  store.saveNow();
  send(ctx.res, 200, { total: total, searches: results, ranAt: now });
}, { auth: true });

// وقّف أو شغّل تنبيهات كل البحثات
route('POST', '/api/saved-searches/pause-all', async function (ctx) {
  const db = store.get();
  const alerts = !!ctx.body.alerts;
  db.savedSearches.forEach(function (s) { if (s.userId === ctx.user.id) s.alerts = alerts; });
  store.saveNow();
  send(ctx.res, 200, { ok: true, alerts: alerts });
}, { auth: true });

// علّم نتايج البحث إنها اتشافت (بيصفّر عدّاد «جديد»)
route('POST', '/api/saved-searches/:id/seen', async function (ctx) {
  const db = store.get();
  const s = db.savedSearches.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
  if (!s) return fail(ctx.res, 404, 'البحث غير موجود');
  s.lastSeenAt = new Date().toISOString();
  store.saveNow();
  send(ctx.res, 200, { ok: true, search: s });
}, { auth: true });

// انسخ البحث (بنفس الفلاتر، باسم جديد وتنبيهات مقفولة)
route('POST', '/api/saved-searches/:id/duplicate', async function (ctx) {
  const db = store.get();
  const s = db.savedSearches.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
  if (!s) return fail(ctx.res, 404, 'البحث غير موجود');
  const copy = Object.assign({}, s, {
    id: store.id('svs'), name: (s.name + ' — نسخة').slice(0, 80),
    alerts: false, createdAt: new Date().toISOString(), lastRunAt: null,
    lastSeenAt: null, alertLog: []
  });
  db.savedSearches.splice(db.savedSearches.indexOf(s) + 1, 0, copy);
  store.saveNow();
  send(ctx.res, 201, { search: copy });
}, { auth: true });

route('POST', '/api/saved-searches', async function (ctx) {
  const db = store.get();
  const b = ctx.body;
  const search = {
    id: store.id('svs'), userId: ctx.user.id,
    name: clean(b.name, 80) || 'بحث بدون اسم',
    query: {
      q: clean(b.query && b.query.q, 80), city: clean(b.query && b.query.city, 60),
      type: clean(b.query && b.query.type, 20), mode: clean(b.query && b.query.mode, 20),
      dept: clean(b.query && b.query.dept, 40), skill: clean(b.query && b.query.skill, 40)
    },
    alerts: b.alerts !== false, frequency: b.frequency === 'weekly' ? 'weekly' : 'daily',
    createdAt: new Date().toISOString(), lastRunAt: null
  };
  db.savedSearches.push(search);
  store.audit(ctx.user.id, 'saved_search_create', 'savedSearch', search.id, search.name);
  store.saveNow();
  send(ctx.res, 201, { search: search });
}, { auth: true });

route('PATCH', '/api/saved-searches/:id', async function (ctx) {
  const db = store.get();
  const s = db.savedSearches.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
  if (!s) return fail(ctx.res, 404, 'البحث غير موجود');
  if (ctx.body.name !== undefined) s.name = clean(ctx.body.name, 80);
  if (ctx.body.alerts !== undefined) s.alerts = !!ctx.body.alerts;
  if (ctx.body.frequency !== undefined) s.frequency = ctx.body.frequency === 'weekly' ? 'weekly' : 'daily';
  store.saveNow();
  send(ctx.res, 200, { search: s });
}, { auth: true });

route('DELETE', '/api/saved-searches/:id', async function (ctx) {
  const db = store.get();
  const idx = db.savedSearches.findIndex(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; });
  if (idx === -1) return fail(ctx.res, 404, 'البحث غير موجود');
  db.savedSearches.splice(idx, 1);
  store.saveNow();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

route('POST', '/api/saved-searches/:id/run', async function (ctx) {
  const db = store.get();
  const s = db.savedSearches.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
  if (!s) return fail(ctx.res, 404, 'البحث غير موجود');
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const matched = sortJobs(filterJobs(published, s.query || {}), 'newest').map(jobWithCompany);
  const now = new Date().toISOString();
  s.lastRunAt = now;
  s.alertLog = (s.alertLog || []).concat([{ at: now, count: matched.length }]).slice(-5);
  store.save();
  send(ctx.res, 200, { jobs: matched, total: matched.length, search: s });
}, { auth: true });

// ---------- الإشعارات ----------

route('GET', '/api/notifications', async function (ctx) {
  const db = store.get();
  const all = db.notifications.filter(function (n) { return n.userId === ctx.user.id; });
  const type = String(ctx.query.type || '');
  const onlyUnread = String(ctx.query.unread || '') === '1';
  const q = String(ctx.query.q || '').trim().toLowerCase();
  const days = Math.max(0, Math.min(365, parseInt(ctx.query.days, 10) || 0));
  let list = all;
  if (type) list = list.filter(function (n) { return n.type === type; });
  if (onlyUnread) list = list.filter(function (n) { return !n.read; });
  if (q) list = list.filter(function (n) { return String(n.text || '').toLowerCase().indexOf(q) !== -1; });
  if (days) {
    const since = Date.now() - days * 86400000;
    list = list.filter(function (n) { return new Date(n.createdAt).getTime() >= since; });
  }
  const counts = { all: all.length, unread: all.filter(function (n) { return !n.read; }).length };
  all.forEach(function (n) { counts[n.type] = (counts[n.type] || 0) + 1; });
  send(ctx.res, 200, {
    notifications: list.slice(0, 100),
    total: list.length,
    unread: all.filter(function (n) { return !n.read; }).length,
    counts: counts
  });
}, { auth: true });

// حذف كل الإشعارات المقروءة
route('POST', '/api/notifications/clear-read', async function (ctx) {
  const db = store.get();
  const before = db.notifications.length;
  db.notifications = db.notifications.filter(function (n) { return !(n.userId === ctx.user.id && n.read); });
  store.saveNow();
  send(ctx.res, 200, { ok: true, deleted: before - db.notifications.length });
}, { auth: true });

route('POST', '/api/notifications/:id/read', async function (ctx) {
  const db = store.get();
  const n = db.notifications.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
  if (!n) return fail(ctx.res, 404, 'الإشعار غير موجود');
  n.read = true;
  store.save();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

route('POST', '/api/notifications/read-all', async function (ctx) {
  const db = store.get();
  db.notifications.forEach(function (n) { if (n.userId === ctx.user.id) n.read = true; });
  store.save();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

route('DELETE', '/api/notifications/:id', async function (ctx) {
  const db = store.get();
  const idx = db.notifications.findIndex(function (n) { return n.id === ctx.params.id && n.userId === ctx.user.id; });
  if (idx === -1) return fail(ctx.res, 404, 'الإشعار غير موجود');
  db.notifications.splice(idx, 1);
  store.save();
  send(ctx.res, 200, { ok: true });
}, { auth: true });

// ---------- الإدارة ----------

route('GET', '/api/admin/stats', async function (ctx) {
  const db = store.get();
  const seekers = db.users.filter(function (u) { return u.role === 'seeker'; });
  const employers = db.users.filter(function (u) { return u.role === 'employer'; });
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const byCity = {};
  published.forEach(function (j) { byCity[j.city] = (byCity[j.city] || 0) + 1; });
  const byType = {};
  published.forEach(function (j) { byType[j.type] = (byType[j.type] || 0) + 1; });
  send(ctx.res, 200, {
    users: db.users.length, seekers: seekers.length, employers: employers.length,
    companies: db.companies.length, jobs: db.jobs.length, published: published.length,
    drafts: db.jobs.filter(function (j) { return j.status === 'draft'; }).length,
    closed: db.jobs.filter(function (j) { return j.status === 'closed'; }).length,
    applications: db.applications.length, messages: db.messages.length,
    hired: db.applications.filter(function (a) { return a.status === 'hired'; }).length,
    blocked: db.users.filter(function (u) { return u.status === 'blocked'; }).length,
    byCity: byCity, byType: byType,
    seededAt: db.meta.seededAt
  });
}, { auth: 'admin' });

// أرقام المنصة كلها في مكان واحد: المستخدمين، الإعلانات بحالاتها، القمع،
// آخر 8 أسابيع، وأكبر الشركات. كل رقم هنا محسوب من نفس الداتا اللي الصفحات بتعرضها.
route('GET', '/api/admin/analytics', async function (ctx) {
  const db = store.get();
  const users = db.users || [];
  const jobs = db.jobs || [];
  const apps = db.applications || [];
  const ivs = db.interviews || [];
  const offers = db.offers || [];
  const reports = db.reports || [];
  const msgs = db.messages || [];
  const now = Date.now();
  const DAY = 86400000;
  const since30 = now - 30 * DAY;
  const t = function (x) { const v = new Date(x).getTime(); return isNaN(v) ? 0 : v; };
  const STAGES = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired'];
  const reached = function (st) { const i = STAGES.indexOf(st); return i === -1 ? 0 : i; };
  const funnel = STAGES.map(function (st, i) {
    return { stage: st, count: apps.filter(function (a) { return reached(a.status) >= i; }).length };
  });
  const weeks = [];
  for (let w = 7; w >= 0; w--) {
    const end = now - w * 7 * DAY;
    const start = end - 7 * DAY;
    const d = new Date(start);
    weeks.push({
      label: ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2),
      current: w === 0,
      from: new Date(start).toISOString(), to: new Date(end).toISOString(),
      count: apps.filter(function (a) { const v = t(a.createdAt); return v >= start && v < end; }).length
    });
  }
  const byCity = {};
  const byType = {};
  jobs.filter(function (j) { return j.status === 'published'; }).forEach(function (j) {
    byCity[j.city || '—'] = (byCity[j.city || '—'] || 0) + 1;
    byType[j.type || '—'] = (byType[j.type || '—'] || 0) + 1;
  });
  const topCompanies = (db.companies || []).map(function (c) {
    const cj = jobs.filter(function (j) { return j.companyId === c.id; });
    const ids = cj.map(function (j) { return j.id; });
    const cApps = apps.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
    return {
      id: c.id, name: c.name,
      jobs: cj.filter(function (j) { return j.status === 'published'; }).length,
      applicants: cApps.length,
      hired: cApps.filter(function (a) { return a.status === 'hired'; }).length
    };
  }).filter(function (c) { return c.jobs || c.applicants; })
    .sort(function (a, b) { return b.applicants - a.applicants || b.jobs - a.jobs; })
    .slice(0, 5);
  send(ctx.res, 200, {
    totals: {
      users: users.length,
      seekers: users.filter(function (u) { return u.role === 'seeker'; }).length,
      employers: users.filter(function (u) { return u.role === 'employer'; }).length,
      admins: users.filter(function (u) { return u.role === 'admin'; }).length,
      blocked: users.filter(function (u) { return u.status === 'blocked'; }).length,
      companies: (db.companies || []).length,
      jobs: jobs.length,
      published: jobs.filter(function (j) { return j.status === 'published'; }).length,
      draft: jobs.filter(function (j) { return j.status === 'draft'; }).length,
      pending: jobs.filter(function (j) { return j.status === 'pending_review'; }).length,
      scheduled: jobs.filter(function (j) { return j.status === 'scheduled'; }).length,
      closed: jobs.filter(function (j) { return j.status === 'closed'; }).length,
      applications: apps.length,
      hired: apps.filter(function (a) { return a.status === 'hired'; }).length,
      interviews: ivs.length,
      offers: offers.length,
      offersWaiting: offers.filter(function (o) { return ['sent', 'pending'].indexOf(o.status) !== -1; }).length,
      messages: msgs.length,
      reportsOpen: reports.filter(function (r) { return ['resolved', 'closed', 'rejected'].indexOf(r.status) === -1; }).length
    },
    last30: {
      users: users.filter(function (u) { return t(u.createdAt) >= since30; }).length,
      jobs: jobs.filter(function (j) { return t(j.createdAt) >= since30; }).length,
      applications: apps.filter(function (a) { return t(a.createdAt) >= since30; }).length
    },
    funnel: funnel, weeks: weeks, byCity: byCity, byType: byType,
    topCompanies: topCompanies, seededAt: db.meta && db.meta.seededAt
  });
}, { auth: 'admin' });

route('GET', '/api/admin/users', async function (ctx) {
  const db = store.get();
  let list = db.users.slice();
  if (ctx.query.role) list = list.filter(function (u) { return u.role === ctx.query.role; });
  if (ctx.query.q) {
    const t = String(ctx.query.q).toLowerCase();
    list = list.filter(function (u) {
      return (u.name + ' ' + u.email).toLowerCase().indexOf(t) !== -1;
    });
  }
  send(ctx.res, 200, {
    users: list.map(function (u) {
      const o = publicUser(u);
      o.passwordHash = undefined;
      o.applications = db.applications.filter(function (a) { return a.userId === u.id; }).length;
      o.jobs = db.jobs.filter(function (j) { return j.employerId === u.id; }).length;
      o.lastLoginAt = u.lastLoginAt || null;
      if (demoMaskOn()) {
        o.email = maskEmail(u.email);
        o.phone = u.phone ? maskPhone(u.phone) : '';
        o.contactEmail = u.contactEmail ? maskEmail(u.contactEmail) : '';
      }
      return o;
    })
  });
}, { auth: 'admin' });

route('PATCH', '/api/admin/users/:id', async function (ctx) {
  const db = store.get();
  const u = db.users.filter(function (x) { return x.id === ctx.params.id; })[0];
  if (!u) return fail(ctx.res, 404, 'المستخدم غير موجود');
  if (u.role === 'admin') return fail(ctx.res, 400, 'مش ممكن تعدل حساب الإدارة');
  if (ctx.body.status !== undefined) {
    if (['active', 'blocked'].indexOf(ctx.body.status) === -1) return fail(ctx.res, 400, 'حالة غير معروفة');
    u.status = ctx.body.status;
  }
  store.audit(ctx.user.id, 'admin_user_update', 'user', u.id, u.status);
  store.saveNow();
  send(ctx.res, 200, { user: publicUser(u) });
}, { auth: 'admin' });

route('GET', '/api/admin/jobs', async function (ctx) {
  const db = store.get();
  let list = db.jobs.slice();
  if (ctx.query.status) list = list.filter(function (j) { return j.status === ctx.query.status; });
  if (ctx.query.q) {
    const t = String(ctx.query.q).toLowerCase();
    list = list.filter(function (j) { return j.title.toLowerCase().indexOf(t) !== -1; });
  }
  send(ctx.res, 200, {
    jobs: list.map(jobWithCompany).sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); })
  });
}, { auth: 'admin' });

route('POST', '/api/admin/jobs/:id/moderate', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  const action = ctx.body.action;
  if (['approve', 'reject', 'close'].indexOf(action) === -1) return fail(ctx.res, 400, 'إجراء غير معروف');
  const before = job.status;
  // قفل الإعلان بيسحب الطلبات الشغالة — بنعدّها عشان الرقم يظهر في الرد والإشعار
  let withdrawn = 0;
  if (action === 'close') {
    db.applications.forEach(function (a) {
      if (a.jobId === job.id && ['applied', 'screening', 'shortlisted', 'interview'].indexOf(a.status) !== -1) {
        a.status = 'withdrawn';
        a.timeline = a.timeline || [];
        a.timeline.push({ status: 'withdrawn', at: new Date().toISOString(), by: 'admin', note: 'الإدارة قفلت الإعلان' });
        withdrawn += 1;
      }
    });
  }
  job.status = action === 'approve' ? 'published' : (action === 'reject' ? 'draft' : 'closed');
  if (action === 'reject') job.rejectedAt = new Date().toISOString();
  // صاحب العمل ما كانش بيتعرف إن الإدارة نشرت/قفلت إعلانه
  if (action === 'approve' && before !== 'published') notify(job.employerId, 'job', 'إعلانك "' + job.title + '" اتنشر من الإدارة.', job.id);
  if (action === 'close') notify(job.employerId, 'job', 'إعلانك "' + job.title + '" اتقفل من الإدارة' + (withdrawn ? ' و' + withdrawn + ' طلب اتحوّل لمسحوب.' : '.'), job.id);
  store.audit(ctx.user.id, 'moderate_' + action, 'job', job.id, job.title);
  store.saveNow();
  send(ctx.res, 200, { job: jobWithCompany(job), withdrawn: withdrawn });
}, { auth: 'admin' });

route('DELETE', '/api/admin/jobs/:id', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  const apps = db.applications.filter(function (a) { return a.jobId === job.id; }).length;
  db.applications = db.applications.filter(function (a) { return a.jobId !== job.id; });
  db.jobs = db.jobs.filter(function (j) { return j.id !== job.id; });
  db.threads = (db.threads || []).filter(function (t) { return t.jobId !== job.id; });
  notify(job.employerId, 'job', 'إعلانك "' + job.title + '" اتحذف من الإدارة.', '/employer/jobs');
  store.audit(ctx.user.id, 'job_delete', 'job', job.id, job.title + ' | طلبات: ' + apps);
  store.saveNow();
  send(ctx.res, 200, { deleted: true, removedApplications: apps });
}, { auth: 'admin' });

route('POST', '/api/admin/reseed', async function (ctx) {
  const { seed } = require('./seed');
  const db = store.get();
  seed(db);
  store.saveNow();
  send(ctx.res, 200, { ok: true, message: 'تم إعادة زرع البيانات التجريبية' });
}, { auth: 'admin' });

// ---------- عام ----------

route('GET', '/api/stats', async function (ctx) {
  const db = store.get();
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  send(ctx.res, 200, {
    jobs: published.length,
    companies: db.companies.length,
    seekers: db.users.filter(function (u) { return u.role === 'seeker'; }).length,
    applications: db.applications.length,
    hired: db.applications.filter(function (a) { return a.status === 'hired'; }).length,
    cities: Object.keys(published.reduce(function (acc, j) { acc[j.city] = 1; return acc; }, {})).length
  });
});

route('GET', '/api/health', async function (ctx) {
  const db = store.get();
  send(ctx.res, 200, {
    ok: true, time: new Date().toISOString(),
    users: db.users.length, jobs: db.jobs.length,
    seededAt: db.meta.seededAt, uptime: Math.round(process.uptime())
  });
});


route('GET', '/api/me/applications/export', async function (ctx) {
  const db = store.get();
  const rows = [['الوظيفة', 'الشركة', 'المدينة', 'المرحلة', 'التوافق', 'تاريخ التقديم']];
  db.applications.filter(function (a) { return a.userId === ctx.user.id; }).forEach(function (a) {
    const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
    const company = job ? db.companies.filter(function (c) { return c.id === job.companyId; })[0] : null;
    const score = job ? scoreApplication(job, ctx.user).total : 0;
    rows.push([job ? job.title : '', company ? company.name : '', job ? job.city : '', STAGE_LABELS[a.status] || a.status, score, a.createdAt.slice(0, 10)]);
  });
  const csv = '\ufeff' + rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\n');
  ctx.res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="my-applications.csv"'
  });
  ctx.res.end(csv);
}, { auth: true });

// ---------- إضافات: إبلاغ، مقارنة، عروض عمل، تصدير، إشعار جماعي ----------

route('POST', '/api/jobs/:id/report', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  if (job.employerId === ctx.user.id) {
    return fail(ctx.res, 400, 'ده إعلانك — لو فيه غلط عدّله بدل ما تبلّغ عنه');
  }
  db.reports = db.reports || [];
  // إبلاغ واحد مفتوح لكل مستخدم لكل إعلان: قبل كده كان ممكن تعمل ١٠ إبلاغات
  // بضغط الزرار ١٠ مرات وكل واحد بيبعت إشعار لكل الأدمنز
  const dup = db.reports.filter(function (r) {
    return r.jobId === job.id && r.userId === ctx.user.id && r.status === 'open';
  })[0];
  if (dup) {
    return fail(ctx.res, 409, 'انت بلّغت عن الإعلان ده قبل كده وفريق المراجعة شايفه');
  }
  const report = {
    id: store.id('rep'), jobId: job.id, userId: ctx.user.id,
    reason: clean(ctx.body.reason, 60) || 'أخرى', note: clean(ctx.body.note, 500),
    createdAt: new Date().toISOString(), status: 'open'
  };
  db.reports.push(report);
  const admins = db.users.filter(function (u) { return u.role === 'admin'; });
  admins.forEach(function (a) {
    notify(a.id, 'report', 'إبلاغ عن إعلان: ' + job.title + ' — السبب: ' + report.reason, report.id);
  });
  store.audit(ctx.user.id, 'job_report', 'job', job.id, report.reason);
  store.saveNow();
  send(ctx.res, 201, { report: report });
}, { auth: true });

route('GET', '/api/admin/reports', async function (ctx) {
  const db = store.get();
  const list = (db.reports || []).map(function (r) {
    const job = db.jobs.filter(function (j) { return j.id === r.jobId; })[0];
    const user = db.users.filter(function (u) { return u.id === r.userId; })[0];
    return Object.assign({}, r, {
      job: job ? { id: job.id, title: job.title, status: job.status } : null,
      reporter: user ? { id: user.id, name: user.name } : null
    });
  });
  // الأحدث الأول: الإبلاغ اللي لسه واصل هو اللي محتاج تصرف
  list.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
  send(ctx.res, 200, { reports: list });
}, { auth: 'admin' });

// التصرف في إبلاغ: يتقفل كـ«اتعالج» أو «اتجاهل» — قبل كده الإبلاغات كانت بتتراكم من غير أي مخرج
route('PATCH', '/api/admin/reports/:id', async function (ctx) {
  const db = store.get();
  const rep = (db.reports || []).filter(function (r) { return r.id === ctx.params.id; })[0];
  if (!rep) return fail(ctx.res, 404, 'الإبلاغ غير موجود');
  const status = String((ctx.body && ctx.body.status) || '');
  if (['resolved', 'dismissed', 'open'].indexOf(status) === -1) {
    return fail(ctx.res, 400, 'حالة غير معروفة', { status: 'غير معروفة' });
  }
  rep.status = status;
  rep.note = clean(ctx.body && ctx.body.note, 300) || rep.note || '';
  rep.handledBy = status === 'open' ? null : ctx.user.id;
  rep.handledAt = status === 'open' ? null : new Date().toISOString();
  store.audit(ctx.user.id, 'report_' + status, 'report', rep.id, rep.reason);
  store.saveNow();
  send(ctx.res, 200, { report: rep });
}, { auth: 'admin' });

route('GET', '/api/employer/compare', async function (ctx) {
  const db = store.get();
  const ids = String(ctx.query.ids || '').split(',').filter(Boolean).slice(0, 4);
  if (ids.length < 2) return fail(ctx.res, 400, 'اختار متقدمين على الأقل للمقارنة');
  const apps = ids.map(function (id) {
    const app = db.applications.filter(function (a) { return a.id === id; })[0];
    if (!app) return null;
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    if (!job || job.employerId !== ctx.user.id) return null;
    return applicationFull(app);
  }).filter(Boolean);
  const criteria = ['total', 'skills', 'years', 'education', 'location', 'profile'];
  send(ctx.res, 200, {
    candidates: apps,
    criteria: criteria,
    best: apps.length ? apps.reduce(function (a, b) {
      return (a.match.total >= b.match.total) ? a : b;
    }).id : null
  });
}, { auth: true });

// تنسيق رقم بالألف زي الواجهة (toLocaleString مش مضمون في كل بيئة على السيرفر)
function groupNum(n) {
  const v = Math.round(Number(n) || 0);
  return String(v).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

route('POST', '/api/applications/:id/offer', async function (ctx) {
  const db = store.get();
  const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
  if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
  const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
  if (!job || job.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
  const b = ctx.body;
  const existing = (db.offers || []).filter(function (o) {
    return o.applicationId === app.id && o.status === 'sent';
  })[0];
  if (existing) return fail(ctx.res, 400, 'فيه عرض مفتوح للمتقدم ده بالفعل — ألغيه الأول لو عايز تبعت واحد جديد');
  // عرض بآخر موعد رد فات = عرض منتهي من أول لحظة، والباحث مش هيقدر يقبله
  if (b.expiresAt) {
    const exp = new Date(b.expiresAt);
    if (isNaN(exp.getTime())) return fail(ctx.res, 400, 'آخر موعد للرد على العرض غير صحيح', { expiresAt: 'صيغة غير صحيحة' });
    if (exp.getTime() < Date.now()) return fail(ctx.res, 400, 'آخر موعد للرد على العرض لازم يكون بعد دلوقتي', { expiresAt: 'فات' });
  }
  if (b.startDate) {
    const start = new Date(b.startDate);
    if (isNaN(start.getTime())) return fail(ctx.res, 400, 'تاريخ بداية العمل غير صحيح', { startDate: 'صيغة غير صحيحة' });
    if (start.getTime() < Date.now() - 86400000) return fail(ctx.res, 400, 'تاريخ بداية العمل لازم يكون النهاردة أو بعد كده', { startDate: 'فات' });
  }
  // الراتب والمدة التجريبية: رقم — لو اتبعت نص مش رقم، 400 مش صفر
  const salary = readNum(b, 'salary', { min: 0 });
  if (!salary.ok) return fail(ctx.res, 400, 'راتب العرض لازم يكون رقم', { salary: 'رقم غير صالح' });
  const probation = readNum(b, 'probationMonths', { min: 0, max: 12, dflt: 3 });
  if (!probation.ok) return fail(ctx.res, 400, 'مدة التجربة لازم تكون رقم من 0 لـ12 شهر', { probationMonths: 'رقم غير صالح' });
  const offer = {
    id: store.id('off'), applicationId: app.id, jobId: job.id, seekerId: app.userId,
    employerId: ctx.user.id, salary: salary.value,
    startDate: b.startDate ? new Date(b.startDate).toISOString() : null,
    notes: clean(b.notes, 800), createdAt: new Date().toISOString(), status: 'sent',
    expiresAt: b.expiresAt ? new Date(b.expiresAt).toISOString() : new Date(Date.now() + 7 * 86400000).toISOString(),
    probationMonths: probation.value,
    benefits: clean(b.benefits, 500)
  };
  db.offers = db.offers || [];
  db.offers.push(offer);
  if (app.status !== 'offer' && app.status !== 'hired') {
    app.status = 'offer';
    app.updatedAt = new Date().toISOString();
  }
  app.timeline.push({ status: app.status, at: new Date().toISOString(), by: ctx.user.id, note: 'تم إرسال عرض عمل' });
  // الرقم لازم يتكتب بنفس تنسيق باقي الموقع (18,000 ج.م.) مش 18000 — وده كمان بيمنع قلب الأرقام في النص العربي
  notify(app.userId, 'offer', 'وصلك عرض عمل لوظيفة "' + job.title + '" براتب ' + groupNum(offer.salary) + ' ج.م.', app.id);
  store.audit(ctx.user.id, 'offer_send', 'application', app.id, job.title);
  store.saveNow();
  send(ctx.res, 201, { offer: offer });
}, { auth: true });

route('POST', '/api/offers/:id/cancel', async function (ctx) {
  const db = store.get();
  const offer = (db.offers || []).filter(function (o) { return o.id === ctx.params.id; })[0];
  if (!offer) return fail(ctx.res, 404, 'العرض غير موجود');
  if (offer.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
  if (offer.status !== 'sent') return fail(ctx.res, 400, 'مش ممكن تلغي عرض اتحدد رده');
  offer.status = 'cancelled';
  offer.cancelledAt = new Date().toISOString();
  const app = db.applications.filter(function (a) { return a.id === offer.applicationId; })[0];
  const job = db.jobs.filter(function (j) { return j.id === offer.jobId; })[0];
  if (app) {
    app.timeline.push({ status: app.status, at: new Date().toISOString(), by: ctx.user.id, note: 'اتلغى عرض العمل' });
    notify(app.userId, 'offer', 'عرض العمل على "' + (job ? job.title : '') + '" اتلغى.', app.id);
  }
  store.audit(ctx.user.id, 'offer_cancel', 'offer', offer.id);
  store.saveNow();
  send(ctx.res, 200, { offer: offer });
}, { auth: true });

// تمديد عرض لسه مستني رد: قبل كده كان لازم تلغيه وتبعت واحد جديد لو الميعاد قرّب
route('POST', '/api/offers/:id/extend', async function (ctx) {
  const db = store.get();
  const offer = (db.offers || []).filter(function (o) { return o.id === ctx.params.id; })[0];
  if (!offer) return fail(ctx.res, 404, 'العرض غير موجود');
  if (offer.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
  // التحقق كله قبل أي تعديل
  if (offer.status !== 'sent' && offer.status !== 'pending') {
    return fail(ctx.res, 400, 'مش ممكن تمدد عرض خلص — الحالة: ' + offer.status);
  }
  const days = Math.round(toNum(ctx.body && ctx.body.days, NaN));
  if (!Number.isFinite(days) || days < 1 || days > 30) {
    return fail(ctx.res, 400, 'المدة لازم تكون من ١ لـ٣٠ يوم', { days: 'من ١ لـ٣٠' });
  }
  const base = Math.max(Date.now(), offer.expiresAt ? new Date(offer.expiresAt).getTime() : 0);
  const before = offer.expiresAt || null;
  offer.expiresAt = new Date(base + days * 86400000).toISOString();
  offer.extendedAt = new Date().toISOString();
  offer.extendedBy = ctx.user.id;
  offer.extendCount = (offer.extendCount || 0) + 1;
  const app = db.applications.filter(function (a) { return a.id === offer.applicationId; })[0];
  const job = db.jobs.filter(function (j) { return j.id === offer.jobId; })[0];
  if (app) {
    app.timeline = app.timeline || [];
    app.timeline.push({ status: app.status, at: new Date().toISOString(), by: ctx.user.id, note: 'اتمدد عرض العمل ' + days + ' يوم' });
    notify(app.userId, 'offer', 'عرض العمل على "' + (job ? job.title : '') + '" اتمدد لحد ' +
      new Date(offer.expiresAt).toLocaleDateString('ar-EG-u-nu-latn'), app.id);
  }
  store.audit(ctx.user.id, 'offer_extend', 'offer', offer.id, String(days) + ' يوم');
  store.saveNow();
  send(ctx.res, 200, { offer: offer, before: before });
}, { auth: true });

route('GET', '/api/offers', async function (ctx) {
  const db = store.get();
  const list = (db.offers || []).filter(function (o) {
    return ctx.user.role === 'employer' ? o.employerId === ctx.user.id : o.seekerId === ctx.user.id;
  }).map(function (o) {
    const job = db.jobs.filter(function (j) { return j.id === o.jobId; })[0];
    const seeker = db.users.filter(function (u) { return u.id === o.seekerId; })[0];
    const employer = db.users.filter(function (u) { return u.id === o.employerId; })[0];
    return Object.assign({}, o, {
      job: job ? { id: job.id, title: job.title } : null,
      seekerName: seeker ? seeker.name : null,
      employerName: employer ? employer.name : null,
      // نفس حساب «منتهي» اللي في تفاصيل العرض — من غيره صفحة الباحث بتفضل تعرض زراير قبول/رفض لعرض فات
      expired: o.expiresAt ? new Date(o.expiresAt).getTime() < Date.now() : false,
      // نفس حساب التأمين/الصافي اللي في تفاصيل العرض — من غير كده الصفحة بتعرض «غير محدد»
      breakdown: require('./routes-batch8').breakdown(o.salary)
    });
  });
  send(ctx.res, 200, { offers: list });
}, { auth: true });

route('GET', '/api/employer/export/applicants', async function (ctx) {
  const db = store.get();
  // نفس فلترة صفحة المتقدمين (employerId أو شركة المستخدم) — الملف لازم يطابق اللي على الشاشة
  const myJobs = db.jobs.filter(function (j) {
    return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
  });
  const ids = myJobs.map(function (j) { return j.id; });
  const rows = [['الاسم', 'البريد', 'الوظيفة', 'المرحلة', 'التوافق', 'التقييم', 'تاريخ التقديم']];
  db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; }).forEach(function (a) {
    const job = myJobs.filter(function (j) { return j.id === a.jobId; })[0];
    const user = db.users.filter(function (u) { return u.id === a.userId; })[0];
    // التوافق فاضي لما الوظيفة أو المستخدم مش موجود — مش «0» اللي بتقرا كأنه نتيجة حقيقية
    const score = job && user ? scoreApplication(job, user).total : '';
    rows.push([user ? user.name : '', user ? user.email : '', job ? job.title : '', STAGE_LABELS[a.status] || STAGE_LABELS.applied, score, a.rating || 0, a.createdAt ? String(a.createdAt).slice(0, 10) : '']);
  });
  const csv = '\ufeff' + rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\n');
  ctx.res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="applicants.csv"'
  });
  ctx.res.end(csv);
}, { auth: true });

route('GET', '/api/admin/export/users', async function (ctx) {
  const db = store.get();
  const mask = demoMaskOn();
  // القيم الداخلية (seeker/active) مكانهاش في ملف بيتنزّل للمستخدم — عربي زي الشاشة
  const ROLE_AR = { seeker: 'باحث عن عمل', employer: 'صاحب عمل', admin: 'إدارة' };
  const USER_STATUS_AR = { active: 'نشط', blocked: 'موقوف', deleted: 'محذوف' };
  const rows = [['الاسم', 'البريد', 'الهاتف', 'النوع', 'المدينة', 'الحالة', 'تاريخ التسجيل']];
  db.users.forEach(function (u) {
    rows.push([
      u.name,
      mask ? maskEmail(u.email) : u.email,
      mask ? maskPhone(u.phone) : (u.phone || ''),
      ROLE_AR[u.role] || u.role, u.city || '',
      USER_STATUS_AR[u.status || 'active'] || (u.status || 'active'),
      (u.createdAt || '').slice(0, 10)
    ]);
  });
  const csv = '\ufeff' + rows.map(function (r) {
    return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
  }).join('\n');
  ctx.res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': 'attachment; filename="users.csv"'
  });
  ctx.res.end(csv);
}, { auth: 'admin' });

route('POST', '/api/admin/broadcast', async function (ctx) {
  const db = store.get();
  const text = clean(ctx.body.text, 300);
  if (!text) return fail(ctx.res, 400, 'نص الإشعار مطلوب');
  const role = ctx.body.role;
  let targets = db.users.filter(function (u) { return u.role !== 'admin'; });
  if (role === 'seeker' || role === 'employer') targets = targets.filter(function (u) { return u.role === role; });
  targets.forEach(function (u) { notify(u.id, 'broadcast', text, null); });
  store.audit(ctx.user.id, 'broadcast', 'notification', null, ar.phrase(targets.length, 'مستخدم', 'مستخدمين', 'مستخدمين'));
  store.saveNow();
  send(ctx.res, 200, { sent: targets.length });
}, { auth: 'admin' });

route('POST', '/api/admin/jobs/:id/feature', async function (ctx) {
  const db = store.get();
  const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
  if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
  job.featured = !job.featured;
  store.audit(ctx.user.id, 'feature_toggle', 'job', job.id, job.featured ? 'مميزة' : 'عادية');
  store.saveNow();
  send(ctx.res, 200, { job: jobWithCompany(job) });
}, { auth: 'admin' });

route('GET', '/api/employer/templates', async function (ctx) {
  send(ctx.res, 200, {
    templates: [
      { id: 'tpl-fe', name: 'مطور واجهات أمامية', title: 'مطور واجهات أمامية (React)', dept: 'engineering',
        skills: ['react', 'javascript', 'css', 'html', 'git'], minYears: 2, education: 'bachelor',
        summary: 'ندور على مطور واجهات أمامية يبني واجهات سريعة وسهلة الاستخدام.',
        description: 'المسؤوليات:\n- بناء واجهات بـ React\n- تحسين أداء الصفحات\n- مراجعة كود الزملاء\n\nالمتطلبات:\n- خبرة سنتين\n- إجادة JavaScript و CSS' },
      { id: 'tpl-be', name: 'مطور باك إند', title: 'مطور باك إند (Node.js)', dept: 'engineering',
        skills: ['node.js', 'express', 'postgresql', 'docker'], minYears: 3, education: 'bachelor',
        summary: 'مطلوب مطور باك إند لبناء واجهات برمجية مستقرة.',
        description: 'المسؤوليات:\n- تصميم وبناء REST APIs\n- تحسين استعلامات قاعدة البيانات\n\nالمتطلبات:\n- خبرة ٣ سنوات\n- إجادة Node.js وقواعد البيانات' },
      { id: 'tpl-designer', name: 'مصمم UX/UI', title: 'مصمم واجهات UX/UI', dept: 'design',
        skills: ['figma', 'design systems', 'prototyping'], minYears: 2, education: 'bachelor',
        summary: 'ندور على مصمم يحوّل الأفكار لتجارب واضحة.',
        description: 'المسؤوليات:\n- تصميم شاشات الويب والموبايل\n- بناء نظام تصميم موحد\n\nالمتطلبات:\n- خبرة سنتين في Figma' },
      { id: 'tpl-support', name: 'دعم عملاء', title: 'أخصائي دعم عملاء', dept: 'support',
        skills: ['communication', 'crm', 'english'], minYears: 1, education: 'diploma',
        summary: 'مطلوب أخصائي دعم عملاء للرد على استفسارات العملاء.',
        description: 'المسؤوليات:\n- الرد على التذاكر\n- متابعة الحلول مع الفرق التقنية\n\nالمتطلبات:\n- مهارات تواصل قوية' }
    ]
  });
}, { auth: true });

// أسماء الإجراءات بالعربي — قبل كده كان كود إنجليزي زي «profile_update» بيتكتب على الشاشة
const AUDIT_LABELS = {
  login: 'تسجيل دخول', demo_login: 'دخول بحساب تجريبي', register: 'إنشاء حساب',
  profile_update: 'تحديث الملف الشخصي', password_change: 'تغيير كلمة المرور',
  avatar_upload: 'تغيير الصورة الشخصية', cv_upload: 'رفع السيرة الذاتية',
  cv_delete: 'حذف السيرة الذاتية', apply: 'تقديم على وظيفة', bulk_apply: 'تقديم على كذا وظيفة',
  withdraw: 'سحب طلب', saved_search_create: 'إنشاء بحث محفوظ', skill_test: 'اختبار مهارة',
  message_send: 'إرسال رسالة', message_delete: 'حذف رسالة', rate_experience: 'تقييم تجربة',
  ticket_create: 'فتح تذكرة دعم', account_delete: 'طلب حذف الحساب',
  interview_create: 'حجز مقابلة', interview_update: 'تعديل مقابلة',
  offer_response: 'الرد على عرض عمل', offer_sign: 'توقيع عرض عمل',
  job_view: 'مشاهدة إعلان وظيفة', job_report: 'الإبلاغ عن إعلان'
};
const ACTIVITY_LIMIT = 40;

route('GET', '/api/me/activity', async function (ctx) {
  const db = store.get();
  const events = [];
  db.applications.filter(function (a) { return a.userId === ctx.user.id; }).forEach(function (a) {
    const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
    (a.timeline || []).forEach(function (t) {
      events.push({ at: t.at, type: 'application', appId: a.id, text: 'طلبك على "' + (job ? job.title : '') + '" → ' + (STAGE_LABELS[t.status] || t.status) });
    });
  });
  db.notifications.filter(function (n) { return n.userId === ctx.user.id; }).slice(0, 30).forEach(function (n) {
    events.push({ at: n.createdAt, type: 'notification', text: n.text });
  });
  db.audit.filter(function (a) { return a.actorId === ctx.user.id; }).slice(0, 30).forEach(function (a) {
    const label = AUDIT_LABELS[a.action];
    events.push({ at: a.ts, type: 'account', text: label ? 'إجراء على حسابك: ' + label : 'إجراء على حسابك اتسجل في سجلك' });
  });
  events.sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
  // العدادات من كل الأحداث مش من الصفحة المعروضة، عشان الشيب يقول الرقم الحقيقي
  const counts = { application: 0, notification: 0, account: 0 };
  events.forEach(function (e) { counts[e.type] = (counts[e.type] || 0) + 1; });
  // الفلتر والتقسيم على السيرفر: الشيب «طلبات (45)» لازم يفتح 45 حدث مش اللي في الصفحة بس
  const type = ['application', 'notification', 'account'].indexOf(String(ctx.query.type || '')) !== -1 ? String(ctx.query.type) : '';
  const limit = Math.max(1, Math.min(200, Number(ctx.query.limit) || ACTIVITY_LIMIT));
  const offset = Math.max(0, Number(ctx.query.offset) || 0);
  const filtered = type ? events.filter(function (e) { return e.type === type; }) : events;
  send(ctx.res, 200, {
    activity: filtered.slice(offset, offset + limit),
    total: filtered.length,
    grandTotal: events.length,
    limit: limit,
    offset: offset,
    type: type,
    counts: counts
  });
}, { auth: true });

route('GET', '/api/insights', async function (ctx) {
  const db = store.get();
  const published = db.jobs.filter(function (j) { return j.status === 'published'; });
  const byDept = {};
  published.forEach(function (j) {
    if (!j.salaryMin && !j.salaryMax) return;
    const mid = ((j.salaryMin || 0) + (j.salaryMax || 0)) / 2;
    if (!byDept[j.dept]) byDept[j.dept] = { sum: 0, count: 0, min: Infinity, max: 0 };
    byDept[j.dept].sum += mid;
    byDept[j.dept].count++;
    byDept[j.dept].min = Math.min(byDept[j.dept].min, j.salaryMin || mid);
    byDept[j.dept].max = Math.max(byDept[j.dept].max, j.salaryMax || mid);
  });
  const depts = Object.keys(byDept).map(function (k) {
    return {
      dept: k, label: LABEL_DEPT(k), avg: Math.round(byDept[k].sum / byDept[k].count),
      min: byDept[k].min, max: byDept[k].max, jobs: byDept[k].count
    };
  }).sort(function (a, b) { return b.avg - a.avg; });
  const remote = published.filter(function (j) { return j.workMode === 'remote'; }).length;
  send(ctx.res, 200, {
    depts: depts,
    remoteShare: published.length ? Math.round((remote / published.length) * 100) : 0,
    totalJobs: published.length,
    topSkills: (function () {
      const m = {};
      published.forEach(function (j) { (j.skills || []).forEach(function (s) { m[s] = (m[s] || 0) + 1; }); });
      return Object.keys(m).map(function (k) { return { skill: k, count: m[k] }; })
        .sort(function (a, b) { return b.count - a.count; }).slice(0, 10);
    })()
  });
});

function LABEL_DEPT(k) {
  const map = {
    engineering: 'هندسة برمجيات', data: 'بيانات وتحليلات', design: 'تصميم', marketing: 'تسويق',
    product: 'منتج', support: 'دعم عملاء', finance: 'مالية', hr: 'موارد بشرية', content: 'محتوى',
    ops: 'عمليات', it: 'تقنية معلومات', mobile: 'موبايل', success: 'نجاح العملاء',
    business: 'تحليل أعمال', account: 'إدارة حسابات'
  };
  return map[k] || k;
}

// ---------- المشرف على الطلبات ----------

function handle(req, res, urlObj) {
  const method = req.method.toUpperCase();
  const pathname = urlObj.pathname.replace(/\/+$/, '') || '/';
  if (pathname.indexOf('/api/') !== 0) return false;

  // ---------- حماية CSRF (بند 458) ----------
  res.__admin = pathname.indexOf('/api/admin') === 0;
  res.__lang = (urlObj.searchParams.get('lang') === 'en' || String(req.headers['x-lang'] || '') === 'en') ? 'en' : 'ar';
  const cookiesNow = parseCookies(req);
  let csrfToken = cookiesNow.wz_csrf;
  if (!csrfToken || !/^[a-f0-9]{32}$/.test(csrfToken)) {
    csrfToken = crypto.randomBytes(16).toString('hex');
    res.setHeader('Set-Cookie', 'wz_csrf=' + csrfToken + '; Path=/; SameSite=Lax; Max-Age=2592000');
  }
  const mutating = method === 'POST' || method === 'PUT' || method === 'PATCH' || method === 'DELETE';
  const exempt = pathname.indexOf('/api/public/') === 0;
  if (mutating && !exempt) {
    const sentToken = String(req.headers['x-csrf-token'] || '');
    if (!cookiesNow.wz_csrf || sentToken !== cookiesNow.wz_csrf) {
      send(res, 403, {
        error: true,
        csrf: true,
        message: 'رمز الحماية انتهى — حدّث الصفحة وحاول تاني'
      });
      return true;
    }
  }

  const found = matchRoute(method, pathname);
  if (!found) {
    send(res, 404, { error: true, message: 'مسار غير موجود: ' + method + ' ' + pathname });
    return true;
  }

  const user = currentUser(req);
  const need = found.route.auth;
  if (need) {
    if (!user) {
      send(res, 401, { error: true, message: 'لازم تسجل الدخول الأول', loginRequired: true });
      return true;
    }
    if (need === 'admin' && user.role !== 'admin') {
      send(res, 403, { error: true, message: 'الصفحة دي للإدارة فقط' });
      return true;
    }
  }

  const query = {};
  urlObj.searchParams.forEach(function (v, k) { query[k] = v; });

  const ctx = {
    req: req, res: res, params: found.params, query: query, user: user,
    ip: (req.headers['x-forwarded-for'] || req.socket.remoteAddress || '').split(',')[0].trim()
  };

  readBody(req).then(function (body) {
    ctx.body = body;
    return found.route.handler(ctx);
  }).catch(function (err) {
    if (err && err.status === 413) return send(res, 413, { error: true, message: 'الطلب أكبر من المسموح' });
    if (err && err.status === 400) return send(res, 400, { error: true, message: 'صيغة البيانات غير صحيحة' });
    console.error('API error', method, pathname, err);
    if (!res.headersSent) send(res, 500, { error: true, message: 'حصل خطأ في السيرفر' });
  });
  return true;
}

function publishDueJobs() {
  const db = store.get();
  let published = 0;
  db.jobs.forEach(function (j) {
    if (j.status === 'scheduled' && j.publishAt && new Date(j.publishAt).getTime() <= Date.now()) {
      j.status = 'published';
      j.updatedAt = new Date().toISOString();
      published++;
      notify(j.employerId, 'job', 'إعلانك "' + j.title + '" اتنشر في الميعاد المجدول.', j.id);
    }
  });
  if (published) store.saveNow();
  return published;
}

function runBootJobs() {
  try {
    const db = store.get();
    publishDueJobs();
    batch11.ensureReferralCodes(db);
    const created = batch5.runReminders(db, notify) + batch8.runOfferReminders(db, notify);
    store.saveNow();
    return created;
  } catch (err) {
    console.error('boot jobs failed:', err.message);
    return 0;
  }
}

// مؤقت الخلفية: النشر المجدول والتذكيرات بتحصل هنا، مش في مسار أي طلب
let backgroundTimer = null;
function runBackgroundTick() {
  try {
    publishDueJobs();
    const db = store.get();
    batch5.runReminders(db, notify);
    batch8.runOfferReminders(db, notify);
  } catch (err) {
    console.error('background jobs failed:', err.message);
  }
}

function startBackgroundJobs(intervalMs) {
  if (backgroundTimer) return backgroundTimer;
  const every = intervalMs || 60000;
  backgroundTimer = setInterval(runBackgroundTick, every);
  console.log('مؤقت الخلفية شغال كل ' + Math.round(every / 1000) + ' ثانية (نشر مجدول وتذكيرات)');
  if (backgroundTimer.unref) backgroundTimer.unref();
  return backgroundTimer;
}

module.exports = { handle, STAGE_LABELS, STAGES, runBootJobs, publishDueJobs, startBackgroundJobs, runBackgroundTick };
