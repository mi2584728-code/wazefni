// ============================================================
// routes-jobs-extra.js — مقارنة الوظائف، أسئلة وأجوبة الإعلان،
// وتسجيل مشاهدات الباحث في سجل نشاطه.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify, jobWithCompany = h.jobWithCompany;

  route('GET', '/api/jobs/compare', async function (ctx) {
    const db = store.get();
    const ids = String(ctx.query.ids || '').split(',').filter(Boolean).slice(0, 3);
    if (ids.length < 2) return fail(ctx.res, 400, 'اختار وظيفتين على الأقل للمقارنة');
    const jobs = ids.map(function (id) {
      const j = db.jobs.filter(function (x) { return x.id === id && x.status === 'published'; })[0];
      return j ? jobWithCompany(j) : null;
    }).filter(Boolean);
    if (jobs.length < 2) return fail(ctx.res, 404, 'مفيش وظيفتين منشورتين بالمقارنة');
    const rows = [
      { key: 'title', label: 'المسمى' },
      { key: 'company', label: 'الشركة' },
      { key: 'city', label: 'المدينة' },
      { key: 'workMode', label: 'طريقة العمل' },
      { key: 'type', label: 'نوع الدوام' },
      { key: 'seniority', label: 'المستوى' },
      { key: 'salary', label: 'الراتب' },
      { key: 'minYears', label: 'سنوات الخبرة' },
      { key: 'education', label: 'المؤهل' },
      { key: 'skills', label: 'المهارات' },
      { key: 'applicants', label: 'عدد المتقدمين' },
      { key: 'daysLeft', label: 'فاضل (يوم)' }
    ];
    send(ctx.res, 200, { jobs: jobs, rows: rows });
  });

  route('GET', '/api/jobs/:id/questions', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const list = (db.jobQuestions || []).filter(function (q) { return q.jobId === job.id; }).map(function (q) {
      const asker = db.users.filter(function (u) { return u.id === q.userId; })[0];
      return Object.assign({}, q, { askerName: asker ? asker.name : 'مستخدم' });
    });
    send(ctx.res, 200, { questions: list });
  });

  route('POST', '/api/jobs/:id/questions', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const text = clean(ctx.body.text, 500);
    if (!text) return fail(ctx.res, 400, 'السؤال فاضي');
    db.jobQuestions = db.jobQuestions || [];
    const question = {
      id: store.id('jq'), jobId: job.id, userId: ctx.user.id, text: text,
      answer: '', answeredBy: null, answeredAt: null, createdAt: new Date().toISOString()
    };
    db.jobQuestions.push(question);
    notify(job.employerId, 'question', 'سؤال جديد على "' + job.title + '" من ' + ctx.user.name, job.id);
    store.audit(ctx.user.id, 'job_question', 'job', job.id);
    store.saveNow();
    send(ctx.res, 201, { question: question });
  }, { auth: true });

  route('POST', '/api/questions/:id/answer', async function (ctx) {
    const db = store.get();
    const question = (db.jobQuestions || []).filter(function (q) { return q.id === ctx.params.id; })[0];
    if (!question) return fail(ctx.res, 404, 'السؤال غير موجود');
    const job = db.jobs.filter(function (j) { return j.id === question.jobId; })[0];
    if (!job || (job.employerId !== ctx.user.id && ctx.user.role !== 'admin')) return fail(ctx.res, 403, 'غير مسموح');
    const answer = clean(ctx.body.answer, 1000);
    if (!answer) return fail(ctx.res, 400, 'الإجابة فاضية');
    question.answer = answer;
    question.answeredBy = ctx.user.id;
    question.answeredAt = new Date().toISOString();
    notify(question.userId, 'question', 'صاحب العمل رد على سؤالك في "' + job.title + '".', job.id);
    store.audit(ctx.user.id, 'job_answer', 'job', job.id);
    store.saveNow();
    send(ctx.res, 200, { question: question });
  }, { auth: true });

  // عدّ المشاهدات بقى هنا: طلب POST صريح، والزائر بيتحسب برضه.
  // قراءة الوظيفة نفسها بقت قراءة بحتة، مفيش أي كتابة جوّاها.
  route('POST', '/api/jobs/:id/view', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job || job.status !== 'published') return fail(ctx.res, 404, 'الوظيفة غير موجودة');
    const sid = String((ctx.body && ctx.body.sid) || '').slice(0, 40);
    let counted = false;
    if (sid) {
      job.viewSids = Array.isArray(job.viewSids) ? job.viewSids : [];
      if (job.viewSids.indexOf(sid) === -1) {
        job.viewSids.push(sid);
        if (job.viewSids.length > 400) job.viewSids = job.viewSids.slice(-400);
        job.views = (job.views || 0) + 1;
        counted = true;
      }
    } else {
      job.views = (job.views || 0) + 1;
      counted = true;
    }
    if (ctx.user) {
      db.jobViews = db.jobViews || [];
      db.jobViews.push({ userId: ctx.user.id, jobId: job.id, at: new Date().toISOString() });
      if (db.jobViews.length > 2000) db.jobViews.shift();
      store.audit(ctx.user.id, 'job_view', 'job', job.id, job.title);
    }
    store.save();
    send(ctx.res, 200, { ok: true, counted: counted, views: job.views || 0 });
  });

  route('GET', '/api/me/recent-views', async function (ctx) {
    const db = store.get();
    const seen = {};
    (db.jobViews || []).filter(function (v) { return v.userId === ctx.user.id; })
      .sort(function (a, b) { return new Date(b.at) - new Date(a.at); })
      .forEach(function (v) {
        if (seen[v.jobId]) return;
        const job = db.jobs.filter(function (j) { return j.id === v.jobId; })[0];
        if (job) seen[v.jobId] = { jobId: v.jobId, title: job.title, at: v.at };
      });
    send(ctx.res, 200, { views: Object.keys(seen).map(function (k) { return seen[k]; }).slice(0, 10) });
  }, { auth: true });
};
