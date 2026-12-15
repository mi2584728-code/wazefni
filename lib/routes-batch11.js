// ============================================================
// routes-batch11.js — التكاملات والمزايا الذكية:
// تضمين نموذج التقديم، Webhook، API عام بمفاتيح، توصيات وظائف،
// تحليل سيرة، اختبارات تقنية مؤتمتة، مزايا ورواتب، وبرنامج إحالة.
// ============================================================

const crypto = require('crypto');
const https = require('https');
const fs = require('fs');
const path = require('path');

const ar = require('./ar.js');
const { toNum } = require('./num');

// مهارات عامة بتتكرر في كل وظيفة، مش سبب مقنع للترشيح
const GENERIC_SKILLS = ['git', 'agile', 'scrum', 'jira', 'excel', 'english', 'arabic', 'communication', 'teamwork'];

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify;
  const scoreApplication = h.scoreApplication;
  const skillsBank = require('./skills');

  function ensure(db) {
    if (!db.referrals) db.referrals = [];
    return db;
  }

  const SKILL_WORDS = ['javascript', 'typescript', 'react', 'node', 'python', 'java', 'php', 'sql', 'excel',
    'figma', 'photoshop', 'seo', 'marketing', 'sales', 'accounting', 'docker', 'git', 'agile', 'power bi',
    'data analysis', 'ui', 'ux', 'testing', 'english', 'arabic', 'communication', 'leadership'];

  function myCompany(db, user) {
    return db.companies.filter(function (c) { return c.id === user.companyId; })[0];
  }

  // ---------- تضمين نموذج التقديم (بند 471) ----------

  route('GET', '/api/employer/embed-code', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const base = 'https://wazefni.onrender.com';
    const jobs = db.jobs.filter(function (j) { return j.companyId === company.id && j.status === 'published'; });
    send(ctx.res, 200, {
      base: base,
      company: { id: company.id, name: company.name },
      jobs: jobs.map(function (j) {
        return {
          id: j.id, title: j.title,
          iframe: '<iframe src="' + base + '/embed/' + j.id + '" width="100%" height="620" style="border:1px solid #e4e7ec;border-radius:12px" title="' + j.title + '"></iframe>',
          link: base + '/embed/' + j.id
        };
      })
    });
  }, { auth: true });

  route('GET', '/api/public/jobs/:id', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job || job.status !== 'published') return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const company = db.companies.filter(function (c) { return c.id === job.companyId; })[0];
    send(ctx.res, 200, {
      job: {
        id: job.id, title: job.title, city: job.city, type: job.type, workMode: job.workMode,
        summary: job.summary, description: job.description, skills: job.skills || [],
        salaryMin: job.salaryMin, salaryMax: job.salaryMax,
        company: company ? { name: company.name, logoUrl: company.logoFile ? '/api/company-logo/' + company.id : null } : null
      }
    });
  });

  route('POST', '/api/public/apply', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.body.jobId; })[0];
    if (!job || job.status !== 'published') return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const name = clean(ctx.body.name, 80);
    const email = clean(ctx.body.email, 120).toLowerCase();
    // رسالة محددة لكل خانة — «الاسم والبريد مطلوبين» كانت بتطلع حتى لو الاسم مكتوب والبريد غلط
    if (!name) return fail(ctx.res, 400, 'اكتب اسمك الأول', { name: 'مطلوب' });
    if (!email) return fail(ctx.res, 400, 'اكتب بريدك الإلكتروني', { email: 'مطلوب' });
    if (email.indexOf('@') === -1 || email.indexOf('.') === -1) return fail(ctx.res, 400, 'البريد الإلكتروني شكله غير صحيح', { email: 'صيغة غير صحيحة' });
    let user = db.users.filter(function (u) { return u.email === email; })[0];
    let created = false;
    if (!user) {
      const { hashPassword } = require('./auth');
      user = {
        id: store.id('usr'), role: 'seeker', name: name, email: email,
        passwordHash: hashPassword(crypto.randomBytes(8).toString('hex')),
        city: clean(ctx.body.city, 60), title: '', bio: '', skills: [], experience: [],
        education: [], links: [], phone: clean(ctx.body.phone, 30), years: 0,
        educationLevel: 'none', createdAt: new Date().toISOString(), status: 'active',
        avatarColor: '#1f6feb', savedJobs: [], openToWork: true, source: 'embed'
      };
      db.users.push(user);
      created = true;
    }
    const already = db.applications.filter(function (a) { return a.userId === user.id && a.jobId === job.id; })[0];
    if (already) return fail(ctx.res, 409, 'البريد ده قدم على الوظيفة قبل كده');
    const app = {
      id: store.id('app'), jobId: job.id, userId: user.id, status: 'applied',
      coverLetter: clean(ctx.body.coverLetter, 3000), answers: [], cvFile: user.cvFile ? user.cvFile.name : null,
      rating: 0, starred: false, notes: '', source: 'embed',
      timeline: [{ status: 'applied', at: new Date().toISOString(), by: user.id, note: 'تقديم من موقع الشركة' }],
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
    };
    // مرفقات التقديم: نفس قواعد /api/applications/:id/attachments بالظبط
    // (٣ ملفات كحد أقصى، ٢ ميجا للملف، ونفس مجلد التخزين)
    const files = Array.isArray(ctx.body.files) ? ctx.body.files.slice(0, 3) : [];
    if (files.length) {
      app.attachments = app.attachments || [];
      for (const file of files) {
        if (!file.data || !file.name) continue;
        const buf = Buffer.from(String(file.data).replace(/^data:[^;]+;base64,/, ''), 'base64');
        if (buf.length > 2 * 1024 * 1024) continue;
        const storedName = app.id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + path.extname(clean(file.name, 120));
        fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
        app.attachments.push({ name: clean(file.name, 120), size: buf.length, type: clean(file.type, 80), storedName: storedName });
      }
    }
    db.applications.push(app);
    notify(job.employerId, 'application', 'طلب جديد على "' + job.title + '" من موقع الشركة (' + name + ').', app.id);
    fireWebhook(db, job, app, user);
    store.saveNow();
    send(ctx.res, 201, { ok: true, created: created, applicationId: app.id, trackUrl: '/login' });
  });

  // ---------- Webhook (بند 472) ----------

  function fireWebhook(db, job, app, user) {
    const company = db.companies.filter(function (c) { return c.id === job.companyId; })[0];
    if (!company || !company.webhookUrl) return;
    const payload = JSON.stringify({
      event: 'application.created', jobId: job.id, jobTitle: job.title,
      applicationId: app.id, applicant: { name: user.name, email: user.email, city: user.city },
      at: new Date().toISOString()
    });
    const headers = { 'Content-Type': 'application/json', 'X-Wazefni-Event': 'application.created' };
    if (company.webhookSecret) {
      headers['X-Wazefni-Signature'] = crypto.createHmac('sha256', company.webhookSecret).update(payload).digest('hex');
    }
    company.webhookLast = { at: new Date().toISOString(), event: 'application.created' };
    try {
      const url = new URL(company.webhookUrl);
      if (url.protocol !== 'https:') return;
      const req = https.request({
        hostname: url.hostname, path: url.pathname + url.search, method: 'POST', headers: headers, timeout: 5000
      }, function (res) {
        company.webhookLast.status = res.statusCode;
        store.save();
        res.resume();
      });
      req.on('error', function (e) {
        company.webhookLast.status = 'error: ' + e.message.slice(0, 60);
        store.save();
      });
      req.on('timeout', function () { req.destroy(); });
      req.write(payload);
      req.end();
    } catch (e) { /* رابط غير صالح */ }
  }

  route('GET', '/api/employer/integrations', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    send(ctx.res, 200, {
      webhookUrl: company.webhookUrl || '',
      // السر كان بيتقنّع هنا وبيترجع True بس بعد التدوير — يعني صاحب العمل
      // يقدر يدوّر سر وميشوفهوش أبدًا، فمستحيل يتحقق من توقيع الـwebhook
      webhookSecret: company.webhookSecret || '',
      webhookLast: company.webhookLast || null,
      apiKey: company.apiKey || null,
      embedAvailable: true
    });
  }, { auth: true });

  route('PUT', '/api/employer/integrations', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    if (ctx.body.webhookUrl !== undefined) {
      const url = clean(ctx.body.webhookUrl, 300);
      if (url && url.indexOf('https://') !== 0) return fail(ctx.res, 400, 'الرابط لازم يبدأ بـ https://');
      company.webhookUrl = url;
    }
    if (ctx.body.rotateSecret) company.webhookSecret = crypto.randomBytes(16).toString('hex');
    if (ctx.body.generateKey) {
      company.apiKey = 'wz_' + crypto.randomBytes(18).toString('hex');
    }
    if (ctx.body.revokeKey) company.apiKey = null;
    store.saveNow();
    send(ctx.res, 200, {
      webhookUrl: company.webhookUrl || '',
      webhookSecretSet: !!company.webhookSecret,
      webhookSecret: company.webhookSecret || '',
      apiKey: company.apiKey || null
    });
  }, { auth: true });

  // ---------- API عام بمفاتيح (بند 473) ----------

  route('GET', '/api/public/v1/jobs', async function (ctx) {
    const db = store.get();
    const key = String(ctx.req.headers['x-api-key'] || ctx.query.key || '');
    const company = db.companies.filter(function (c) { return c.apiKey && c.apiKey === key; })[0];
    if (!company) return fail(ctx.res, 401, 'مفتاح API غير صحيح');
    const jobs = db.jobs.filter(function (j) { return j.companyId === company.id; });
    send(ctx.res, 200, {
      company: company.name,
      jobs: jobs.map(function (j) {
        return {
          id: j.id, title: j.title, status: j.status, city: j.city,
          applicants: db.applications.filter(function (a) { return a.jobId === j.id; }).length,
          createdAt: j.createdAt
        };
      })
    });
  });

  // ---------- توصيات وظائف (بند 490) ----------

  route('GET', '/api/me/recommended-jobs', async function (ctx) {
    const db = store.get();
    const u = ctx.user;
    const applied = db.applications.filter(function (a) { return a.userId === u.id; })
      .map(function (a) { return a.jobId; });
    const viewed = (u.recentViews || []).map(function (v) { return v.jobId; });
    const published = db.jobs.filter(function (j) {
      return j.status === 'published' && applied.indexOf(j.id) === -1;
    });
    const suggestedIds = require('./suggest.js').suggestJobs(db, u, scoreApplication).map(function (j) { return j.id; });
    const scored = published.map(function (j) {
      const score = scoreApplication(j, u).total;
      let reason = 'توافق ' + score + '%';
      const mySkills = (u.skills || []).map(function (s) { return String(s).toLowerCase(); });
      const matched = (j.skills || []).filter(function (s) { return mySkills.indexOf(String(s).toLowerCase()) !== -1; });
      const useful = matched.filter(function (s) { return GENERIC_SKILLS.indexOf(String(s).toLowerCase()) === -1; });
      if (matched.length && useful.length) reason = 'مطلوب ' + useful.slice(0, 2).map(ar.skillLabel).join(' و ');
      else if (matched.length && suggestedIds.indexOf(j.id) !== -1) reason = 'مطلوب ' + matched.slice(0, 2).map(ar.skillLabel).join(' و ');
      else if (String(j.city) === String(u.city)) reason = 'في مدينتك (' + j.city + ')';
      else if (viewed.indexOf(j.id) !== -1) reason = 'شوفتها قبل كده';
      const company = db.companies.filter(function (c) { return c.id === j.companyId; })[0];
      return {
        id: j.id, title: j.title, city: j.city, type: j.type, workMode: j.workMode, createdAt: j.createdAt,
        salaryMin: j.salaryMin, salaryMax: j.salaryMax, score: score, reason: reason,
        company: company ? { name: company.name, color: company.color } : null
      };
    }).sort(function (a, b) {
      const ai = suggestedIds.indexOf(a.id); const bi = suggestedIds.indexOf(b.id);
      if (ai !== -1 || bi !== -1) return (ai === -1 ? 99 : ai) - (bi === -1 ? 99 : bi);
      return b.score - a.score;
    }).slice(0, 8);
    send(ctx.res, 200, { jobs: scored });
  }, { auth: true });

  // ---------- تحليل سيرة لاستخراج المهارات (بند 491) ----------

  route('POST', '/api/me/cv/parse', async function (ctx) {
    const text = String(ctx.body.text || '').toLowerCase();
    if (text.length < 40) return fail(ctx.res, 400, 'الصق نص السيرة الأول (40 حرف على الأقل)');
    const skills = SKILL_WORDS.filter(function (s) { return text.indexOf(s) !== -1; });
    const cities = ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'أسيوط', 'طنطا', 'بورسعيد', 'أسوان', 'الأقصر', 'عن بعد'];
    const city = cities.filter(function (c) { return text.indexOf(c) !== -1; })[0] || '';
    const yearsMatch = text.match(/(\d{1,2})\s*(?:سنة|سنين|سنوات|years?)/);
    const years = yearsMatch ? Number(yearsMatch[1]) : 0;
    const edu = /دكتور|phd/i.test(text) ? 'phd' : /ماجستير|master/i.test(text) ? 'master'
      : /بكالوريوس|bachelor|ليسانس/i.test(text) ? 'bachelor' : /دبلوم|diploma/i.test(text) ? 'diploma' : 'none';
    const emailMatch = text.match(/[\w.+-]+@[\w-]+\.[\w.]+/);
    const phoneMatch = text.match(/(\+?\d[\d\s-]{8,})/);
    send(ctx.res, 200, {
      parsed: {
        skills: skills.slice(0, 15), city: city, years: years, educationLevel: edu,
        email: emailMatch ? emailMatch[0] : '', phone: phoneMatch ? phoneMatch[0].trim() : ''
      },
      note: 'راجع النتايج قبل ما تطبقها على ملفك.'
    });
  }, { auth: true });

  route('POST', '/api/me/cv/import', async function (ctx) {
    const db = store.get();
    const u = db.users.filter(function (x) { return x.id === ctx.user.id; })[0];
    const p = ctx.body.parsed || {};
    if (Array.isArray(p.skills) && p.skills.length) {
      const merged = (u.skills || []).slice();
      p.skills.forEach(function (s) { if (merged.indexOf(s) === -1) merged.push(clean(s, 40)); });
      u.skills = merged.slice(0, 30);
    }
    if (p.city) u.city = clean(p.city, 60);
    if (p.years !== undefined && p.years !== null && p.years !== '') {
      const py = toNum(p.years, NaN);
      if (!isFinite(py)) return fail(ctx.res, 400, 'حقل رقمي غير صحيح: years', {});
      u.years = Math.max(0, Math.min(60, py));
    }
    if (p.educationLevel) u.educationLevel = p.educationLevel;
    if (p.phone && !u.phone) u.phone = clean(p.phone, 30);
    store.saveNow();
    send(ctx.res, 200, { ok: true, skills: u.skills, city: u.city, years: u.years });
  }, { auth: true });

  // ---------- اختبار تقني مؤتمت (بند 493) ----------

  route('GET', '/api/skills/bank', async function (ctx) {
    send(ctx.res, 200, { skills: skillsBank.skills() });
  });

  route('POST', '/api/employer/jobs/:id/quiz', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الإعلان غير موجود');
    if (job.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
    const skill = String(ctx.body.skill || '').toLowerCase();
    if (!skillsBank.BANK || !skillsBank.BANK[skill]) return fail(ctx.res, 400, 'مهارة غير مدعومة للاختبار');
    job.quiz = { skill: skill, questions: skillsBank.BANK[skill].questions.length };
    store.saveNow();
    send(ctx.res, 200, { quiz: job.quiz });
  }, { auth: true });

  route('POST', '/api/jobs/:id/quiz/submit', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job || !job.quiz) return fail(ctx.res, 404, 'مفيش اختبار على الإعلان ده');
    const app = db.applications.filter(function (a) {
      return a.jobId === job.id && a.userId === ctx.user.id;
    })[0];
    if (!app) return fail(ctx.res, 404, 'لازم تقدّم على الوظيفة الأول');
    const answers = Array.isArray(ctx.body.answers) ? ctx.body.answers : [];
    const questions = skillsBank.BANK[job.quiz.skill].questions;
    let correct = 0;
    questions.forEach(function (q, i) { if (toNum(answers[i], NaN) === q.answer) correct++; });
    const score = Math.round((correct / questions.length) * 100);
    // بنحفظ الإجابات اللي اتسلّمت مع النتيجة، عشان أي درجة تبقى قابلة لإعادة الحساب من السجل
    // بدل ما تتحسب على ثقة الكود اللي كتبها. المحاولات القديمة بتفضل زي ما هي (من غير إجابات).
    const picked = answers.slice(0, questions.length).map(function (a) { return toNum(a, NaN); });
    app.quiz = { skill: job.quiz.skill, correct: correct, total: questions.length, score: score, answers: picked, at: new Date().toISOString() };
    app.updatedAt = new Date().toISOString();
    notify(job.employerId, 'application', 'المتقدم ' + ctx.user.name + ' خلّص الاختبار التقني بدرجة ' + score + '%.', app.id);
    store.saveNow();
    send(ctx.res, 200, { result: app.quiz });
  }, { auth: true });

  // ---------- مزايا ورواتب تفصيلية (بند 494) ----------

  route('GET', '/api/jobs/:id/benefits', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const gross = Math.round(((Number(job.salaryMin || 0) + Number(job.salaryMax || 0)) / 2) || 0);
    const insurance = Math.round(gross * 0.11);
    const taxable = Math.max(0, gross - insurance - 4000);
    const tax = Math.round(taxable > 0 ? taxable * 0.15 : 0);
    send(ctx.res, 200, {
      benefits: job.benefits || [],
      salary: { min: job.salaryMin || 0, max: job.salaryMax || 0, average: gross },
      estimate: { insurance: insurance, tax: tax, net: gross - insurance - tax },
      note: 'تقدير استرشادي حسب شرائح ضريبية مبسطة.'
    });
  });

  // ---------- برنامج الإحالة (بند 495) ----------

  // كود الإحالة لازم يكون ASCII: الكود القديم كان بياخد أول 3 حروف من الاسم،
  // فأحمد كان كوده «أحم0c76fd» — بيتحول لـ%D8%A3... في اللينك ومش ينفع يتكتب ولا يتقال في التليفون.
  // كود الإحالة بقى بيتحسب من غير ما نكتب في قاعدة البيانات:
  // لو المستخدم عنده كود صالح بنستخدمه، وإلا بنشتق كود ثابت من الـid.
  // قبل كده كانت القراءة بتعمل كود وتكتبه، فكل زيارة للصفحة كانت كتابة.
  function referralCodeOf(user) {
    const cur = user && user.referralCode;
    if (cur && /^[A-Za-z0-9]+$/.test(cur)) return cur;
    const ascii = String((user && user.name) || '').replace(/[^A-Za-z0-9]/g, '').slice(0, 3).toLowerCase() || 'wz';
    const h = crypto.createHash('sha1').update(String((user && user.id) || '')).digest('hex').slice(0, 6);
    return ascii + h;
  }

  // تثبيت الأكواد مرة واحدة عند التشغيل، مش عند القراءة
  function ensureReferralCodes(db) {
    let changed = 0;
    (db.users || []).forEach(function (u) {
      const code = referralCodeOf(u);
      if (u.referralCode !== code) { u.referralCode = code; changed++; }
    });
    return changed;
  }

  route('GET', '/api/me/referrals', async function (ctx) {
    const db = ensure(store.get());
    const u = db.users.filter(function (x) { return x.id === ctx.user.id; })[0];
    const code = referralCodeOf(u);
    const mine = db.referrals.filter(function (r) { return r.referrerId === u.id; });
    send(ctx.res, 200, {
      code: code,
      // اللينك بيتقري من الدومين اللي الصفحة شغالة عليه مش دومين مثبّت،
      // والصفحة بتحط الـorigin بتاعها بنفسها
      link: '/register?ref=' + code,
      invited: mine.length,
      joined: mine.filter(function (r) { return r.joinedAt; }).length,
      points: mine.filter(function (r) { return r.joinedAt; }).length * 50,
      pointsPerJoin: 50,
      // التسجيل في الديمو مقفول — لازم الصفحة تقول ده بدل ما تدعي إن اللينك جاهز
      registrationOpen: process.env.WZ_ALLOW_REGISTER === '1',
      referrals: mine.map(function (r) {
        return { email: r.emailMasked, at: r.createdAt, joinedAt: r.joinedAt || null, joined: !!r.joinedAt };
      })
    });
  }, { auth: true });

  route('POST', '/api/referrals/track', async function (ctx) {
    const db = ensure(store.get());
    const code = clean(ctx.body.code, 20);
    if (!code) return fail(ctx.res, 400, 'كود غير صحيح');
    const owner = db.users.filter(function (u) { return referralCodeOf(u) === code; })[0];
    if (!owner) return fail(ctx.res, 404, 'كود الإحالة غير موجود');
    const email = clean(ctx.body.email, 120).toLowerCase();
    const masked = email ? email.replace(/^(.{2}).*(@.*)$/, '$1***$2') : 'صديق';
    db.referrals.push({
      id: store.id('ref'), referrerId: owner.id, code: code, emailMasked: masked,
      createdAt: new Date().toISOString(), joinedAt: email ? new Date().toISOString() : null
    });
    notify(owner.id, 'system', 'حد سجل بكود الإحالة بتاعك! (+50 نقطة)', null);
    store.saveNow();
    send(ctx.res, 201, { ok: true });
  });

  module.exports.fireWebhook = fireWebhook;
  module.exports.ensureReferralCodes = ensureReferralCodes;
  module.exports.referralCodeOf = referralCodeOf;
};
