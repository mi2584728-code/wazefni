// ============================================================
// routes-batch4.js — الرسائل والإشعارات: بحث في الرسائل، قوالب،
// حذف رسالة وأرشفة محادثة، حظر مستخدم، وإعدادات الإشعارات.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify;
  const scoreApplication = h.scoreApplication;

  function ensure(db) {
    if (!db.blocks) db.blocks = [];
    if (!db.messageTemplates) db.messageTemplates = [];
    return db;
  }

  function myThread(db, user, threadId) {
    const thread = db.threads.filter(function (t) { return t.id === threadId; })[0];
    if (!thread) return null;
    if (thread.seekerId !== user.id && thread.employerId !== user.id) return null;
    return thread;
  }

  function otherOf(thread, userId) {
    return thread.seekerId === userId ? thread.employerId : thread.seekerId;
  }

  // ---------- بحث داخل الرسائل ----------

  route('GET', '/api/messages/search', async function (ctx) {
    const db = ensure(store.get());
    const q = String(ctx.query.q || '').trim().toLowerCase();
    if (q.length < 2) return send(ctx.res, 200, { results: [], query: q });
    const mine = {};
    db.threads.forEach(function (t) {
      if (t.seekerId === ctx.user.id || t.employerId === ctx.user.id) mine[t.id] = t;
    });
    const results = db.messages.filter(function (m) {
      if (!mine[m.threadId] || m.deleted) return false;
      return String(m.body || '').toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); })
      .slice(0, 50)
      .map(function (m) {
        const t = mine[m.threadId];
        const other = db.users.filter(function (u) { return u.id === otherOf(t, ctx.user.id); })[0];
        return {
          threadId: t.id, messageId: m.id, body: m.body, createdAt: m.createdAt,
          mine: m.senderId === ctx.user.id, otherName: other ? other.name : '',
          jobTitle: (db.jobs.filter(function (j) { return j.id === t.jobId; })[0] || {}).title || ''
        };
      });
    send(ctx.res, 200, { results: results, query: q, total: results.length });
  }, { auth: true });

  // ---------- قوالب الرسائل ----------

  const DEFAULT_TEMPLATES = [
    { title: 'طلب تفاصيل أكتر', body: 'أهلاً، شكراً على اهتمامك بطلبي. ممكن تبعتلي تفاصيل أكتر عن طبيعة الشغل ومواعيد العمل؟' },
    { title: 'تأكيد موعد مقابلة', body: 'أهلاً، بأكد حضوري للمقابلة في الموعد المتفق عليه. لو حصل أي تغيير هبلغك على طول.' },
    { title: 'متابعة بعد المقابلة', body: 'شكراً على وقتك في المقابلة. مهتم جداً بالوظيفة ومستني أسمع الخطوة الجاية.' },
    { title: 'اعتذار عن عرض', body: 'شكراً على العرض، لكني هكمّل في مسار تاني دلوقتي. أتمنى ليكم التوفيق.' }
  ];

  route('GET', '/api/me/message-templates', async function (ctx) {
    const db = ensure(store.get());
    const mine = db.messageTemplates.filter(function (t) { return t.userId === ctx.user.id; });
    send(ctx.res, 200, { templates: mine, defaults: DEFAULT_TEMPLATES });
  }, { auth: true });

  route('POST', '/api/me/message-templates', async function (ctx) {
    const db = ensure(store.get());
    const title = clean(ctx.body.title, 60);
    const body = clean(ctx.body.body, 800);
    if (!title || !body) return fail(ctx.res, 400, 'اكتب اسم القالب ونصه');
    const count = db.messageTemplates.filter(function (t) { return t.userId === ctx.user.id; }).length;
    if (count >= 20) return fail(ctx.res, 400, 'الحد الأقصى 20 قالب');
    const tpl = { id: store.id('tpl'), userId: ctx.user.id, title: title, body: body, createdAt: new Date().toISOString() };
    db.messageTemplates.push(tpl);
    store.saveNow();
    send(ctx.res, 201, { template: tpl });
  }, { auth: true });

  route('DELETE', '/api/me/message-templates/:id', async function (ctx) {
    const db = ensure(store.get());
    const before = db.messageTemplates.length;
    db.messageTemplates = db.messageTemplates.filter(function (t) {
      return !(t.id === ctx.params.id && t.userId === ctx.user.id);
    });
    if (db.messageTemplates.length === before) return fail(ctx.res, 404, 'القالب غير موجود');
    store.saveNow();
    send(ctx.res, 200, { deleted: true });
  }, { auth: true });

  // ---------- حذف رسالة وأرشفة محادثة ----------

  route('DELETE', '/api/messages/:id', async function (ctx) {
    const db = ensure(store.get());
    const msg = db.messages.filter(function (m) { return m.id === ctx.params.id; })[0];
    if (!msg) return fail(ctx.res, 404, 'الرسالة غير موجودة');
    const thread = myThread(db, ctx.user, msg.threadId);
    if (!thread) return fail(ctx.res, 403, 'غير مسموح');
    if (msg.senderId !== ctx.user.id) return fail(ctx.res, 403, 'تقدر تحذف رسائلك بس');
    msg.deleted = true;
    msg.deletedAt = new Date().toISOString();
    msg.body = 'اتحذفت الرسالة';
    store.audit(ctx.user.id, 'message_delete', 'thread', thread.id);
    store.saveNow();
    send(ctx.res, 200, { deleted: true, id: msg.id });
  }, { auth: true });

  route('POST', '/api/threads/:id/archive', async function (ctx) {
    const db = ensure(store.get());
    const thread = myThread(db, ctx.user, ctx.params.id);
    if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
    thread.archivedBy = thread.archivedBy || [];
    const want = ctx.body.archived === undefined ? true : !!ctx.body.archived;
    const idx = thread.archivedBy.indexOf(ctx.user.id);
    if (want && idx === -1) thread.archivedBy.push(ctx.user.id);
    if (!want && idx !== -1) thread.archivedBy.splice(idx, 1);
    store.saveNow();
    send(ctx.res, 200, { archived: want, threadId: thread.id });
  }, { auth: true });

  // ---------- حظر مستخدم ----------

  route('GET', '/api/me/blocks', async function (ctx) {
    const db = ensure(store.get());
    const list = db.blocks.filter(function (b) { return b.blockerId === ctx.user.id; })
      .map(function (b) {
        const u = db.users.filter(function (x) { return x.id === b.blockedId; })[0];
        return {
          userId: b.blockedId, name: u ? u.name : 'مستخدم', reason: b.reason || '',
          createdAt: b.createdAt,
          company: u && u.companyId ? (db.companies.filter(function (c) { return c.id === u.companyId; })[0] || {}).name || '' : ''
        };
      });
    send(ctx.res, 200, { blocks: list });
  }, { auth: true });

  route('POST', '/api/me/blocks', async function (ctx) {
    const db = ensure(store.get());
    const userId = String(ctx.body.userId || '');
    if (!userId || userId === ctx.user.id) return fail(ctx.res, 400, 'مستخدم غير صحيح');
    const target = db.users.filter(function (u) { return u.id === userId; })[0];
    if (!target) return fail(ctx.res, 404, 'المستخدم غير موجود');
    const existing = db.blocks.filter(function (b) { return b.blockerId === ctx.user.id && b.blockedId === userId; })[0];
    if (existing) return send(ctx.res, 200, { blocked: true, existing: true });
    db.blocks.push({
      id: store.id('blk'), blockerId: ctx.user.id, blockedId: userId,
      reason: clean(ctx.body.reason, 200), createdAt: new Date().toISOString()
    });
    store.audit(ctx.user.id, 'block_user', 'user', userId);
    store.saveNow();
    send(ctx.res, 201, { blocked: true });
  }, { auth: true });

  route('DELETE', '/api/me/blocks/:userId', async function (ctx) {
    const db = ensure(store.get());
    const before = db.blocks.length;
    db.blocks = db.blocks.filter(function (b) {
      return !(b.blockerId === ctx.user.id && b.blockedId === ctx.params.userId);
    });
    if (db.blocks.length === before) return fail(ctx.res, 404, 'مفيش حظر للمستخدم ده');
    store.saveNow();
    send(ctx.res, 200, { unblocked: true });
  }, { auth: true });

  // ---------- إعدادات الإشعارات ----------

  const SETTING_KEYS = ['application', 'message', 'job', 'interview', 'system'];

  route('GET', '/api/me/notification-settings', async function (ctx) {
    const defaults = { application: true, message: true, job: true, interview: true, system: true };
    send(ctx.res, 200, { settings: Object.assign({}, defaults, ctx.user.notificationSettings || {}) });
  }, { auth: true });

  route('PATCH', '/api/me/notification-settings', async function (ctx) {
    const db = ensure(store.get());
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    if (!user) return fail(ctx.res, 404, 'المستخدم غير موجود');
    user.notificationSettings = user.notificationSettings || {};
    SETTING_KEYS.forEach(function (k) {
      if (ctx.body[k] !== undefined) user.notificationSettings[k] = !!ctx.body[k];
    });
    store.saveNow();
    send(ctx.res, 200, { settings: Object.assign({ application: true, message: true, job: true, interview: true, system: true }, user.notificationSettings) });
  }, { auth: true });

  // ---------- تصدير نتائج الفرز (CSV) ----------
  // مراحل الطلب بتتكتب بالعربي في الملف — العمود كان بيطلّع «interview» إنجليزي
  const STAGE_AR = {
    applied: 'تم التقديم', screening: 'مراجعة أولية', shortlisted: 'قائمة مختصرة',
    interview: 'مقابلة', offer: 'عرض عمل', hired: 'تم التعيين', rejected: 'مرفوض', withdrawn: 'مسحوب'
  };

  route('GET', '/api/employer/applicants/export', async function (ctx) {
    const db = ensure(store.get());
    const jobId = String(ctx.query.jobId || '');
    const qq = ctx.query;
    // نفس فلترة صفحة المتقدمين بالحرف (employerId أو شركة المستخدم) — وإلا الـCSV بيطلع أقل من اللي على الشاشة
    const myJobs = db.jobs.filter(function (j) {
      return (j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId)) &&
        (!jobId || j.id === jobId);
    });
    const ids = myJobs.map(function (j) { return j.id; });
    const rows = [['الوظيفة', 'الاسم', 'البريد', 'المرحلة', 'التقييم', 'التوافق', 'تاريخ التقديم']];
    // الفلاتر اللي على الشاشة (بحث/مرحلة/أقل توافق/المميّزين) لازم تنزل في الملف كمان
    let exportList = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
    if (qq.q) {
      const term = String(qq.q).toLowerCase();
      exportList = exportList.filter(function (a) {
        const u = db.users.filter(function (x) { return x.id === a.userId; })[0];
        if (!u) return false;
        return String(u.name || '').toLowerCase().indexOf(term) !== -1 ||
          String(u.email || '').toLowerCase().indexOf(term) !== -1 ||
          (u.skills || []).some(function (sk) { return String(sk).toLowerCase().indexOf(term) !== -1; });
      });
    }
    if (qq.status) exportList = exportList.filter(function (a) { return a.status === qq.status; });
    if (qq.starred === '1') exportList = exportList.filter(function (a) { return a.starred; });
    if (qq.minScore) exportList = exportList.filter(function (a) {
      const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
      const user = db.users.filter(function (u) { return u.id === a.userId; })[0];
      return job && user && scoreApplication(job, user).total >= Number(qq.minScore);
    });
    if (qq.sort === 'score') exportList.sort(function (a, b) {
      const ja = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
      const ua = db.users.filter(function (u) { return u.id === a.userId; })[0];
      const jb = db.jobs.filter(function (j) { return j.id === b.jobId; })[0];
      const ub = db.users.filter(function (u) { return u.id === b.userId; })[0];
      return ((jb && ub ? scoreApplication(jb, ub).total : 0) - (ja && ua ? scoreApplication(ja, ua).total : 0));
    });
    else if (qq.sort === 'rating') exportList.sort(function (a, b) { return (b.rating || 0) - (a.rating || 0); });
    else exportList.sort(function (a, b) { return new Date(b.createdAt) - new Date(a.createdAt); });
    exportList.forEach(function (a) {
      const u = db.users.filter(function (x) { return x.id === a.userId; })[0] || {};
      const j = myJobs.filter(function (x) { return x.id === a.jobId; })[0] || {};
      rows.push([
        j.title || '', u.name || '', u.email || '', STAGE_AR[a.status] || STAGE_AR.applied,
        a.rating || 0, (j && u.id) ? scoreApplication(j, u).total : '', a.createdAt ? String(a.createdAt).slice(0, 10) : ''
      ]);
    });
    const csv = rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="applicants.csv"'
    });
    ctx.res.end('\ufeff' + csv);
  }, { auth: true });
};
