// ============================================================
// routes-apply.js — التقديم المتقدم: تقديم جماعي، مرفقات،
// تقييم تجربة التقديم، والتذكيرات (مواعيد + متابعة).
// ============================================================

const ar = require('./ar.js');

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify, fs = h.fs, path = h.path;
  const STAGE_LABELS = h.getStageLabels();
  const scoreApplication = h.scoreApplication;

  route('POST', '/api/applications/bulk-apply', async function (ctx) {
    const db = store.get();
    const ids = Array.isArray(ctx.body.jobIds) ? ctx.body.jobIds.slice(0, 10) : [];
    if (!ids.length) return fail(ctx.res, 400, 'اختار وظيفة واحدة على الأقل');
    const results = { created: 0, skipped: 0, details: [] };
    ids.forEach(function (jobId) {
      const job = db.jobs.filter(function (j) { return j.id === jobId; })[0];
      if (!job || job.status !== 'published' || new Date(job.deadline).getTime() < Date.now()) {
        results.skipped++;
        results.details.push({ jobId: jobId, reason: 'الإعلان مش متاح' });
        return;
      }
      const dup = db.applications.filter(function (a) { return a.userId === ctx.user.id && a.jobId === jobId; })[0];
      if (dup) {
        results.skipped++;
        results.details.push({ jobId: jobId, reason: 'قدمت قبل كده' });
        return;
      }
      const app = {
        id: store.id('app'), jobId: jobId, userId: ctx.user.id, status: 'applied',
        coverLetter: clean(ctx.body.coverLetter, 3000), answers: [],
        cvFile: ctx.user.cvFile ? ctx.user.cvFile.name : null,
        attachments: [], rating: 0, starred: false, notes: '',
        source: clean(ctx.body.source, 40) || 'bulk',
        timeline: [{ status: 'applied', at: new Date().toISOString(), by: ctx.user.id, note: 'تقديم جماعي' }],
        createdAt: new Date().toISOString(), updatedAt: new Date().toISOString()
      };
      db.applications.push(app);
      notify(job.employerId, 'application', 'طلب جديد على "' + job.title + '" من ' + ctx.user.name + '.', app.id);
      results.created++;
    });
    notify(ctx.user.id, 'application', 'تم إرسال ' + ar.phrase(results.created, 'طلب', 'طلبين', 'طلبات') + (results.skipped ? ' وتخطي ' + results.skipped : '') + '.', null);
    store.audit(ctx.user.id, 'bulk_apply', 'application', null, ar.phrase(results.created, 'طلب', 'طلبين', 'طلبات'));
    store.saveNow();
    send(ctx.res, 201, results);
  }, { auth: true });

  route('POST', '/api/applications/:id/attachments', async function (ctx) {
    const db = store.get();
    const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
    if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
    if (app.userId !== ctx.user.id) return fail(ctx.res, 403, 'مش طلبك');
    const files = Array.isArray(ctx.body.files) ? ctx.body.files.slice(0, 3) : [];
    if (!files.length) return fail(ctx.res, 400, 'مفيش ملفات');
    app.attachments = app.attachments || [];
    let added = 0;
    for (const file of files) {
      if (!file.data || !file.name) continue;
      const buf = Buffer.from(String(file.data).replace(/^data:[^;]+;base64,/, ''), 'base64');
      if (buf.length > 2 * 1024 * 1024) continue;
      const storedName = app.id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + path.extname(clean(file.name, 120));
      fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
      app.attachments.push({ name: clean(file.name, 120), size: buf.length, type: clean(file.type, 80), storedName: storedName });
      added++;
    }
    if (!added) return fail(ctx.res, 400, 'الملفات مش اترفعت — اتأكد من النوع والحجم (٢ ميجا للملف)');
    app.updatedAt = new Date().toISOString();
    // صاحب العمل لازم يعرف إن ملف ناقص وصل بعد الإرسال، وإلا الطلب يفضل ناقص في نظره
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    if (job && job.employerId) {
      notify(job.employerId, 'application', 'المتقدم أضاف ' + ar.phrase(added, 'ملف', 'ملفين', 'ملفات') + ' على طلبه على "' + job.title + '".', app.id);
    }
    store.saveNow();
    send(ctx.res, 200, { attachments: app.attachments, added: added });
  }, { auth: true });

  route('GET', '/api/applications/:id/attachments/:index', async function (ctx) {
    const db = store.get();
    const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
    if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
    const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
    const allowed = app.userId === ctx.user.id || (job && job.employerId === ctx.user.id) || ctx.user.role === 'admin';
    if (!allowed) return fail(ctx.res, 403, 'غير مسموح');
    const file = (app.attachments || [])[Number(ctx.params.index)];
    if (!file) return fail(ctx.res, 404, 'المرفق غير موجود');
    const filePath = path.join(store.UPLOAD_DIR, file.storedName);
    if (!fs.existsSync(filePath)) return fail(ctx.res, 404, 'الملف مش على السيرفر');
    const data = fs.readFileSync(filePath);
    ctx.res.writeHead(200, {
      'Content-Type': file.type || 'application/octet-stream',
      'Content-Disposition': 'inline; filename="' + encodeURIComponent(file.name) + '"',
      'Content-Length': data.length
    });
    ctx.res.end(data);
  }, { auth: true });

  route('POST', '/api/applications/:id/rate', async function (ctx) {
    const db = store.get();
    const app = db.applications.filter(function (a) { return a.id === ctx.params.id; })[0];
    if (!app) return fail(ctx.res, 404, 'الطلب غير موجود');
    if (app.userId !== ctx.user.id) return fail(ctx.res, 403, 'مش طلبك');
    // 0 أو نص مش رقم كان بيتحول لـ3 ويتحفظ كأنه تقييم حقيقي
    const raw = toNum(ctx.body && ctx.body.rating, NaN);
    if (!isFinite(raw) || raw < 1 || raw > 5) return fail(ctx.res, 400, 'التقييم لازم يكون من 1 لـ5', { rating: 'من 1 لـ5' });
    app.experience = {
      rating: Math.round(raw),
      feedback: clean(ctx.body.feedback, 600),
      at: new Date().toISOString()
    };
    store.audit(ctx.user.id, 'rate_experience', 'application', app.id, String(app.experience.rating));
    store.saveNow();
    send(ctx.res, 200, { experience: app.experience });
  }, { auth: true });

  route('GET', '/api/me/reminders', async function (ctx) {
    const db = store.get();
    const reminders = [];
    const soon = Date.now() + 3 * 86400000;
    (ctx.user.savedJobs || []).forEach(function (jobId) {
      const job = db.jobs.filter(function (j) { return j.id === jobId; })[0];
      if (!job || job.status !== 'published') return;
      const deadline = new Date(job.deadline).getTime();
      if (deadline > Date.now() && deadline <= soon) {
        reminders.push({
          type: 'deadline', jobId: job.id,
          text: 'آخر ميعاد للتقديم على "' + job.title + '" فاضل عليه ' + ar.phrase(Math.max(1, Math.ceil((deadline - Date.now()) / 86400000)), 'يوم', 'يومين', 'أيام'),
          at: job.deadline
        });
      }
    });
    db.applications.filter(function (a) { return a.userId === ctx.user.id && a.status === 'applied'; }).forEach(function (a) {
      const days = Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000);
      if (days >= 14) {
        const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
        reminders.push({
          type: 'followup', applicationId: a.id,
          text: 'طلبك على "' + (job ? job.title : '') + '" من ' + days + ' يوم ومفيش رد — جرّب تراسل صاحب العمل',
          at: a.createdAt
        });
      }
    });
    send(ctx.res, 200, { reminders: reminders });
  }, { auth: true });

  route('GET', '/api/me/applications/compare', async function (ctx) {
    const db = store.get();
    const ids = String(ctx.query.ids || '').split(',').filter(Boolean).slice(0, 3);
    if (ids.length < 2) return fail(ctx.res, 400, 'اختار طلبين على الأقل');
    const apps = ids.map(function (id) {
      const app = db.applications.filter(function (a) { return a.id === id && a.userId === ctx.user.id; })[0];
      if (!app) return null;
      const job = db.jobs.filter(function (j) { return j.id === app.jobId; })[0];
      return {
        id: app.id, status: app.status, statusLabel: STAGE_LABELS[app.status] || app.status,
        createdAt: app.createdAt, title: job ? job.title : '', city: job ? job.city : '',
        salary: job ? (job.salaryMin || 0) : 0, score: job ? scoreApplication(job, ctx.user).total : 0,
        steps: (app.timeline || []).length
      };
    }).filter(Boolean);
    if (apps.length < 2) return fail(ctx.res, 404, 'مفيش طلبين للمقارنة');
    send(ctx.res, 200, { applications: apps });
  }, { auth: true });

  route('POST', '/api/me/run-alerts', async function (ctx) {
    const db = store.get();
    const u = ctx.user;
    u.alertsLastRun = u.alertsLastRun || null;
    const last = u.alertsLastRun ? new Date(u.alertsLastRun).getTime() : 0;
    if (Date.now() - last < 6 * 3600000) return send(ctx.res, 200, { created: 0, skipped: true });
    let created = 0;
    db.savedSearches.filter(function (s) { return s.userId === u.id && s.alerts; }).forEach(function (s) {
      const published = db.jobs.filter(function (j) { return j.status === 'published'; });
      const matched = h.filterJobs(published, s.query || {}).filter(function (j) {
        return new Date(j.createdAt).getTime() > last;
      });
      if (matched.length) {
        notify(u.id, 'saved_search', ar.phrase(matched.length, 'وظيفة جديدة تطابق بحثك', 'وظيفتين جديدتين تطابقان بحثك', 'وظائف جديدة تطابق بحثك') + ' "' + s.name + '".', s.id);
        created++;
      }
      s.lastRunAt = new Date().toISOString();
    });
    (u.savedJobs || []).forEach(function (jobId) {
      const job = db.jobs.filter(function (j) { return j.id === jobId; })[0];
      if (!job) return;
      const left = Math.ceil((new Date(job.deadline).getTime() - Date.now()) / 86400000);
      if (left >= 0 && left <= 2) {
        notify(u.id, 'deadline', 'آخر ميعاد للتقديم على "' + job.title + '" فاضل عليه ' + ar.phrase(left, 'يوم', 'يومين', 'أيام') + '.', job.id);
        created++;
      }
    });
    const week = 7 * 86400000;
    if (Date.now() - last > week) {
      const skills = (u.skills || []).map(function (s) { return String(s).toLowerCase(); });
      const suggested = require('./suggest.js').suggestJobs(db, u, h.scoreApplication);
      if (suggested.length) {
        notify(u.id, 'suggestion', ar.phrase(suggested.length, 'وظيفة مقترحة عليك', 'وظيفتان مقترحتان عليك', 'وظائف مقترحة عليك') + ': ' + suggested.map(function (j) { return j.title; }).join('، '), 'jobs');
        created++;
      }
    }
    u.alertsLastRun = new Date().toISOString();
    store.saveNow();
    send(ctx.res, 200, { created: created });
  }, { auth: true });
};
