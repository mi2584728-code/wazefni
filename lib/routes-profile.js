// ============================================================
// routes-profile.js — مسارات الملف الشخصي المتقدم:
// الصورة، الملف العام، اختبار المهارات، جاهزية الملف،
// مطابقة السيرة، الخطاب التعريفي، وتصدير DOCX.
// ============================================================

const ar = require('./ar.js');

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, fs = h.fs, path = h.path, notify = h.notify;
  const publicUser = h.publicUser, yearsOfExperience = h.yearsOfExperience;
  const profileCompleteness = h.profileCompleteness;

  route('POST', '/api/me/avatar', async function (ctx) {
    const b = ctx.body;
    if (!b.data) return fail(ctx.res, 400, 'الصورة مطلوبة');
    const base64 = String(b.data).replace(/^data:[^;]+;base64,/, '');
    const buf = Buffer.from(base64, 'base64');
    if (buf.length > 2 * 1024 * 1024) return fail(ctx.res, 413, 'الصورة أكبر من 2 ميجا');
    const ext = /png/i.test(b.type || '') ? '.png' : (/jpe?g/i.test(b.type || '') ? '.jpg' : '.png');
    const storedName = 'avatar-' + ctx.user.id + ext;
    fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
    ctx.user.avatarFile = { storedName: storedName, type: b.type || 'image/png', size: buf.length, uploadedAt: new Date().toISOString() };
    store.audit(ctx.user.id, 'avatar_upload', 'user', ctx.user.id);
    store.saveNow();
    send(ctx.res, 200, { avatarUrl: '/api/avatar/' + ctx.user.id });
  }, { auth: true });

  route('GET', '/api/avatar/:userId', async function (ctx) {
    const db = store.get();
    const u = db.users.filter(function (x) { return x.id === ctx.params.userId; })[0];
    if (!u || !u.avatarFile) return fail(ctx.res, 404, 'مفيش صورة');
    const filePath = path.join(store.UPLOAD_DIR, u.avatarFile.storedName);
    if (!fs.existsSync(filePath)) return fail(ctx.res, 404, 'الصورة غير موجودة على السيرفر');
    const data = fs.readFileSync(filePath);
    ctx.res.writeHead(200, { 'Content-Type': u.avatarFile.type || 'image/png', 'Cache-Control': 'public, max-age=300', 'Content-Length': data.length });
    ctx.res.end(data);
  });

  route('GET', '/api/p/:id', async function (ctx) {
    const db = store.get();
    const u = db.users.filter(function (x) { return x.id === ctx.params.id && x.role === 'seeker'; })[0];
    if (!u) return fail(ctx.res, 404, 'الملف غير موجود');
    const viewer = ctx.user;
    const isOwnerOrAdmin = viewer && (viewer.role === 'admin' || viewer.id === u.id);
    const isEmployer = viewer && viewer.role === 'employer';
    const canSeeContact = isOwnerOrAdmin || (isEmployer && !u.hideContact);
    // إخفاء أقسام معينة عن أصحاب العمل (بند 49)
    const hidden = (u.hiddenSections || []).slice();
    const blockedViewer = isEmployer && (u.hiddenFrom || []).indexOf(viewer.id) !== -1;
    if (blockedViewer) ['bio', 'experience', 'education', 'certifications', 'links', 'video'].forEach(function (k) {
      if (hidden.indexOf(k) === -1) hidden.push(k);
    });
    const hide = function (k) { return !isOwnerOrAdmin && hidden.indexOf(k) !== -1; };
    send(ctx.res, 200, {
      profile: {
        id: u.id, name: u.name, title: u.title, city: u.city, bio: hide('bio') ? '' : u.bio,
        skills: hide('skills') ? [] : (u.skills || []),
        experience: hide('experience') ? [] : (u.experience || []),
        education: hide('education') ? [] : (u.education || []),
        certifications: hide('certifications') ? [] : (u.certifications || []),
        links: hide('links') ? [] : (u.links || []),
        videoUrl: hide('video') ? '' : (u.videoUrl || ''),
        hiddenSections: isOwnerOrAdmin ? hidden : undefined,
        restricted: blockedViewer,
        avatarUrl: u.avatarFile ? '/api/avatar/' + u.id : null,
        years: yearsOfExperience(u), openToWork: u.openToWork !== false,
        completeness: profileCompleteness(u).percent,
        contact: canSeeContact ? { email: u.email, phone: u.phone } : null,
        contactHidden: !!u.hideContact
      }
    });
  });

  route('GET', '/api/skills', async function (ctx) {
    const bank = require('./skills');
    send(ctx.res, 200, { skills: bank.skills() });
  });

  route('GET', '/api/skills/test/:skill', async function (ctx) {
    const bank = require('./skills');
    const questions = bank.publicQuestions(ctx.params.skill);
    if (!questions) return fail(ctx.res, 404, 'المهارة مش موجودة في بنك الأسئلة');
    const previous = (ctx.user && ctx.user.skillTests && ctx.user.skillTests[ctx.params.skill]) || null;
    send(ctx.res, 200, { skill: ctx.params.skill, questions: questions, previous: previous });
  });

  route('POST', '/api/skills/test', async function (ctx) {
    const bank = require('./skills');
    const result = bank.grade(ctx.body.skill, ctx.body.answers || {});
    if (!result) return fail(ctx.res, 400, 'المهارة مش موجودة');
    ctx.user.skillTests = ctx.user.skillTests || {};
    const prev = ctx.user.skillTests[ctx.body.skill];
    const best = prev ? Math.max(prev.score, result.score) : result.score;
    ctx.user.skillTests[ctx.body.skill] = { score: best, lastScore: result.score, at: new Date().toISOString(), passed: best >= 75 };
    store.audit(ctx.user.id, 'skill_test', 'user', ctx.user.id, ctx.body.skill + ' ' + result.score + '%');
    store.saveNow();
    send(ctx.res, 200, { result: result, best: best });
  }, { auth: true });

  route('GET', '/api/me/readiness', async function (ctx) {
    const u = ctx.user;
    const comp = profileCompleteness(u);
    const tips = [];
    if (!u.title) tips.push('ضيف مسمى وظيفي واضح في أول الملف');
    if ((u.skills || []).length < 5) tips.push('ضيف 5 مهارات على الأقل — الترتيب بيعتمد عليها');
    if (!(u.experience || []).length) tips.push('ضيف خبرة عملية ولو تدريب أو مشروع');
    if (!(u.education || []).length) tips.push('ضيف مؤهلك الدراسي');
    if (!u.bio || u.bio.length < 80) tips.push('اكتب نبذة 3-4 سطور عن خبرتك');
    if (!u.cvFile) tips.push('ارفع سيرة ذاتية أو ابنِها من الموقع');
    if (!(u.links || []).length) tips.push('ضيف رابط GitHub أو أعمالك');
    if (!(u.certifications || []).length) tips.push('ضيف شهادة أو دورة خلصتها');
    if (!Object.keys(u.skillTests || {}).length) tips.push('اختبر مهاراتك عشان تظهر موثقة لأصحاب العمل');
    send(ctx.res, 200, {
      score: Math.max(0, 100 - tips.length * 9), completeness: comp, tips: tips,
      verifiedSkills: Object.keys(u.skillTests || {})
    });
  }, { auth: true });

  // ---------- قراءة السيرة: بنستخرج نص الملف ونقترح بيانات المستخدم ----------
  // مفيش أي كتابة هنا: اللي بيتحفظ هو اللي المستخدم يوافق عليه في الواجهة.
  route('POST', '/api/me/cv/parse', async function (ctx) {
    const cvparse = require('./cvparse');
    const f = ctx.body && ctx.body.file;
    let buf = null;
    let name = '';
    let type = '';
    if (f && f.data) {
      buf = Buffer.from(String(f.data).replace(/^data:[^;]+;base64,/, ''), 'base64');
      name = clean(f.name, 120);
      type = clean(f.type, 80);
      if (buf.length > 2 * 1024 * 1024) return fail(ctx.res, 413, 'الملف أكبر من ٢ ميجا');
      if (!buf.length) return fail(ctx.res, 400, 'الملف فاضي');
    } else if (ctx.user.cvFile && ctx.user.cvFile.storedName) {
      const full = path.join(store.UPLOAD_DIR, ctx.user.cvFile.storedName);
      if (!fs.existsSync(full)) return fail(ctx.res, 404, 'ملف السيرة مش موجود على السيرفر — ارفعه تاني');
      buf = fs.readFileSync(full);
      name = ctx.user.cvFile.name || ctx.user.cvFile.storedName;
      type = ctx.user.cvFile.type || '';
    } else {
      return fail(ctx.res, 400, 'ارفع ملف سيرتك الأول');
    }
    let parsed;
    try {
      parsed = cvparse.extractText(buf, name, type);
    } catch (err) {
      return fail(ctx.res, 422, 'مقدرناش نقرا الملف ده');
    }
    const text = String(parsed.text || '');
    if (text.replace(/\s/g, '').length < 80) {
      return fail(ctx.res, 422, 'مفيش نص مقروء في الملف — لو السيرة صورة ممسوحة، ارفع نسخة PDF نصية أو Word أو TXT');
    }
    const fields = cvparse.extractFields(text);
    // بنقارن اللي لقيناه باللي في الملف الشخصي عشان الواجهة تعرض الفرق بس
    const current = {
      name: ctx.user.name || '', title: ctx.user.title || '', phone: ctx.user.phone || '',
      city: ctx.user.city || '', years: ctx.user.years || 0, skills: ctx.user.skills || []
    };
    send(ctx.res, 200, {
      kind: parsed.kind,
      source: { name: name, size: buf.length },
      fields: fields,
      current: current,
      textChars: text.length
    });
  }, { auth: true });

  route('POST', '/api/me/cv/match', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.body.jobId; })[0];
    if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const u = ctx.user;
    const cvParsed = u.cvParsed || null;
    const jobText = (job.title + ' ' + job.description + ' ' + (job.skills || []).join(' ')).toLowerCase();
    const cvText = [u.bio,
      cvParsed ? (cvParsed.skills || []).join(' ') : '',
      cvParsed ? (cvParsed.title || '') : '',
      (u.experience || []).map(function (e) { return (e.role || '') + ' ' + (e.desc || ''); }).join(' '),
      (u.education || []).map(function (e) { return e.degree || ''; }).join(' '),
      (u.certifications || []).map(function (c) { return c.name || ''; }).join(' '),
      (u.skills || []).join(' ')].join(' ').toLowerCase();
    const jobSkills = (job.skills || []).map(function (x) { return String(x).toLowerCase(); });
    const matched = jobSkills.filter(function (x) { return cvText.indexOf(x) !== -1; });
    const missing = jobSkills.filter(function (x) { return cvText.indexOf(x) === -1; });
    const words = Array.from(new Set(jobText.split(/[\s,،.()\-]+/).filter(function (w) { return w.length > 3; })));
    const covered = words.filter(function (w) { return cvText.indexOf(w) !== -1; }).length;
    const textScore = words.length ? Math.round((covered / words.length) * 100) : 0;
    const skillScore = jobSkills.length ? Math.round((matched.length / jobSkills.length) * 100) : 100;
    // لو فيه سيرة مرفوعة، الدرجة بقت من السيرة نفسها — وبنقول للمستخدم المصدر
    const fromCv = !!(cvParsed && (cvParsed.skills || []).length);
    const years = Math.max(yearsOfExperience(u), (cvParsed && cvParsed.years) || 0);
    const needYears = job.minYears || 0;
    const yearsGap = needYears && years < needYears ? needYears - years : 0;
    send(ctx.res, 200, {
      skillScore: skillScore, textScore: textScore,
      overall: Math.round(skillScore * (fromCv ? 0.85 : 0.7) + textScore * (fromCv ? 0.15 : 0.3)),
      fromCv: fromCv, cvSkills: fromCv ? cvParsed.skills.length : 0, years: years, yearsGap: yearsGap,
      matched: matched, missing: missing,
      advice: missing.length ? 'الكلمات دي مذكورة في الإعلان ومش في سيرتك: ' + missing.join('، ') : 'سيرتك متوافقة مع الإعلان'
    });
  }, { auth: true });

  route('POST', '/api/me/cover-letter', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.body.jobId; })[0];
    if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const u = ctx.user;
    const company = db.companies.filter(function (c) { return c.id === job.companyId; })[0];
    const skills = (job.skills || []).slice(0, 3).join('، ');
    const years = yearsOfExperience(u);
    const lines = [
      'السيد/ة مسؤول التوظيف في ' + (company ? company.name : 'شركتكم') + '،',
      '',
      'أكتب لكم بخصوص وظيفة "' + job.title + '" المعلنة على وظفني. أنا ' + (u.title || 'متخصص') +
        (years ? ' بخبرة ' + ar.phrase(years, 'سنة', 'سنتين', 'سنوات') : '') + (u.city ? ' ومقيم في ' + u.city : '') + '.',
      '',
      'أرى أن الوظيفة تناسب خبرتي في ' + (skills || 'المجال المطلوب') +
        '، واشتغلت على مهام قريبة من المسؤوليات المذكورة في الإعلان.',
      u.bio ? u.bio.split('.').slice(0, 2).join('.') + '.' : '',
      '',
      'يسعدني ننتقل لمرحلة المقابلة في أي وقت يناسبكم، وأنا جاهز للبدء خلال أسبوعين من العرض.',
      '',
      'شكراً لوقتكم،',
      u.name
    ];
    send(ctx.res, 200, { text: lines.join('\n') });
  }, { auth: true });

  route('GET', '/api/me/cv/docx', async function (ctx) {
    const docx = require('./docx');
    const buf = docx.cvDocx(ctx.user);
    ctx.res.writeHead(200, {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'Content-Disposition': 'attachment; filename="cv.docx"',
      'Content-Length': buf.length
    });
    ctx.res.end(buf);
  }, { auth: true });

  route('GET', '/api/me/profile-full', async function (ctx) {
    send(ctx.res, 200, { user: publicUser(ctx.user) });
  }, { auth: true });
};
