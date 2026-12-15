// ============================================================
// routes-batch8.js — عروض العمل وفريق التوظيف:
// قبول/رفض العرض، التوقيع الإلكتروني، حساب البدلات والتأمين،
// تنبيه انتهاء العرض، إشعار المتقدمين عند الإغلاق، وزمن التعيين.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify;

  const OFFER_DAYS = 7;

  function findOffer(db, id) {
    return (db.offers || []).filter(function (o) { return o.id === id; })[0];
  }

  // حساب تقديري مبسط (بند 339): تأمين اجتماعي + ضريبة + بدل إجازة
  function breakdown(gross) {
    const g = Math.max(0, Number(gross) || 0);
    const insurance = Math.round(g * 0.11);
    const taxable = Math.max(0, g - insurance - 4000); // إعفاء شخصي تقديري
    let tax = 0;
    if (taxable > 0) {
      const brackets = [[30000, 0.1], [15000, 0.15], [15000, 0.2], [100000, 0.225], [Infinity, 0.25]];
      let left = taxable;
      brackets.forEach(function (b) {
        if (left <= 0) return;
        const part = Math.min(left, b[0]);
        tax += part * b[1];
        left -= part;
      });
    }
    tax = Math.round(tax);
    const net = g - insurance - tax;
    return {
      gross: g,
      insuranceEmployee: insurance,
      insuranceEmployer: Math.round(g * 0.1875),
      incomeTax: tax,
      net: net,
      annualLeaveDays: 21,
      monthlyLeaveAccrual: Math.round((21 / 12) * 10) / 10,
      note: 'حساب تقديري للاسترشاد فقط — الأرقام النهائية حسب قانون العمل والتأمينات الساري.'
    };
  }

  function offerView(db, o) {
    const job = db.jobs.filter(function (j) { return j.id === o.jobId; })[0];
    const company = job ? db.companies.filter(function (c) { return c.id === job.companyId; })[0] : null;
    const seeker = db.users.filter(function (u) { return u.id === o.seekerId; })[0];
    const expired = o.expiresAt ? new Date(o.expiresAt).getTime() < Date.now() : false;
    return Object.assign({}, o, {
      job: job ? { id: job.id, title: job.title, city: job.city, type: job.type } : null,
      company: company ? { id: company.id, name: company.name } : null,
      seeker: seeker ? { id: seeker.id, name: seeker.name, email: seeker.email } : null,
      expired: expired,
      breakdown: breakdown(o.salary)
    });
  }

  // ---------- تفاصيل العرض + التوقيع ----------

  route('GET', '/api/offers/:id', async function (ctx) {
    const db = store.get();
    const o = findOffer(db, ctx.params.id);
    if (!o) return fail(ctx.res, 404, 'العرض غير موجود');
    if (o.seekerId !== ctx.user.id && o.employerId !== ctx.user.id && ctx.user.role !== 'admin') {
      return fail(ctx.res, 403, 'غير مسموح');
    }
    send(ctx.res, 200, { offer: offerView(db, o) });
  }, { auth: true });

  route('POST', '/api/offers/:id/respond', async function (ctx) {
    const db = store.get();
    const o = findOffer(db, ctx.params.id);
    if (!o) return fail(ctx.res, 404, 'العرض غير موجود');
    if (o.seekerId !== ctx.user.id) return fail(ctx.res, 403, 'القرار للباحث صاحب العرض');
    // كل الرفض قبل أول تعديل: عرض ملغي أو منتهي مينفعش يتقبل
    if (o.status === 'cancelled') return fail(ctx.res, 400, 'العرض ده اتلغى من صاحب العمل — مفيش رد عليه');
    if (o.status === 'accepted' || o.status === 'declined') return fail(ctx.res, 400, 'العرض اترد عليه خلاص');
    if (o.expiresAt && new Date(o.expiresAt).getTime() < Date.now()) {
      return fail(ctx.res, 400, 'العرض انتهى يوم ' + new Date(o.expiresAt).toLocaleDateString('ar-EG-u-nu-latn') + ' — كلّم صاحب العمل يمدده قبل ما ترد');
    }
    const accept = !!ctx.body.accept;
    o.status = accept ? 'accepted' : 'declined';
    o.respondedAt = new Date().toISOString();
    o.declineReason = accept ? '' : clean(ctx.body.reason, 400);
    const app = db.applications.filter(function (a) { return a.id === o.applicationId; })[0];
    const job = db.jobs.filter(function (j) { return j.id === o.jobId; })[0];
    if (app) {
      app.timeline = app.timeline || [];
      if (accept) {
        app.status = 'hired';
        app.timeline.push({ status: 'hired', at: new Date().toISOString(), by: ctx.user.id, note: 'الباحث قبل العرض' });
      } else {
        app.timeline.push({ status: app.status, at: new Date().toISOString(), by: ctx.user.id, note: 'الباحث رفض العرض' });
      }
      app.updatedAt = new Date().toISOString();
    }
    if (job) {
      notify(o.employerId, 'offer', 'الباحث ' + (accept ? 'قبل' : 'رفض') + ' عرض العمل على "' + job.title + '".', o.applicationId);
    }
    store.audit(ctx.user.id, 'offer_response', 'offer', o.id, o.status);
    store.saveNow();
    send(ctx.res, 200, { offer: offerView(db, o) });
  }, { auth: true });

  route('POST', '/api/offers/:id/sign', async function (ctx) {
    const db = store.get();
    const o = findOffer(db, ctx.params.id);
    if (!o) return fail(ctx.res, 404, 'العرض غير موجود');
    if (o.seekerId !== ctx.user.id && o.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
    // مينفعش توقّع عرض اترفض أو اتلغى، ولا عرض سايبه انتهى
    if (o.status === 'cancelled') return fail(ctx.res, 400, 'العرض ده اتلغى — مفيش توقيع عليه');
    if (o.status === 'declined') return fail(ctx.res, 400, 'العرض ده اترفض — مفيش توقيع عليه');
    if (o.status === 'sent' && o.expiresAt && new Date(o.expiresAt).getTime() < Date.now()) {
      return fail(ctx.res, 400, 'العرض انتهى — التوقيع محتاج تمديد من صاحب العمل الأول');
    }
    const name = clean(ctx.body.name, 80);
    if (!name) return fail(ctx.res, 400, 'اكتب اسمك للتوقيع', { name: 'مطلوب' });
    if (ctx.body.agree !== true) return fail(ctx.res, 400, 'لازم توافق على بنود العرض الأول');
    o.signatures = o.signatures || {};
    const side = ctx.user.id === o.seekerId ? 'seeker' : 'employer';
    o.signatures[side] = { name: name, at: new Date().toISOString(), userId: ctx.user.id };
    if (o.signatures.seeker && o.signatures.employer) o.status = 'signed';
    store.audit(ctx.user.id, 'offer_sign', 'offer', o.id, side);
    store.saveNow();
    send(ctx.res, 200, { offer: offerView(db, o) });
  }, { auth: true });

  // ---------- تنبيه انتهاء العرض (بند 340) ----------

  route('POST', '/api/me/run-offer-reminders', async function (ctx) {
    const db = store.get();
    const created = runOfferReminders(db, notify, ctx.user.id);
    store.saveNow();
    send(ctx.res, 200, { created: created });
  }, { auth: true });

  function runOfferReminders(db, notifyFn, onlyUserId) {
    let created = 0;
    (db.offers || []).forEach(function (o) {
      if (o.status !== 'sent' || o.remindedAt) return;
      if (!o.expiresAt) return;
      const left = new Date(o.expiresAt).getTime() - Date.now();
      if (left > 2 * 86400000) return;
      if (onlyUserId && o.seekerId !== onlyUserId && o.employerId !== onlyUserId) return;
      const job = db.jobs.filter(function (j) { return j.id === o.jobId; })[0];
      notifyFn(o.seekerId, 'offer', 'العرض على "' + (job ? job.title : 'الوظيفة') + '" قرب ينتهي — رُد عليه قبل ' + new Date(o.expiresAt).toLocaleDateString('ar-EG-u-nu-latn') + '.', o.applicationId);
      o.remindedAt = new Date().toISOString();
      created++;
    });
    return created;
  }

  // ---------- زمن الوصول للتعيين (بند 342) ----------

  route('GET', '/api/employer/time-to-hire', async function (ctx) {
    const db = store.get();
    const myJobs = db.jobs.filter(function (j) {
      return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
    });
    const ids = myJobs.map(function (j) { return j.id; });
    const hired = db.applications.filter(function (a) {
      return ids.indexOf(a.jobId) !== -1 && a.status === 'hired';
    });
    const rows = hired.map(function (a) {
      const hiredAt = (a.timeline || []).filter(function (t) { return t.status === 'hired'; })[0];
      const days = hiredAt ? Math.round((new Date(hiredAt.at) - new Date(a.createdAt)) / 86400000) : null;
      const job = myJobs.filter(function (j) { return j.id === a.jobId; })[0];
      return { applicationId: a.id, job: job ? job.title : '', days: days };
    }).filter(function (r) { return r.days !== null; });
    const avg = rows.length ? Math.round(rows.reduce(function (s, r) { return s + r.days; }, 0) / rows.length) : null;
    const byStage = ['applied', 'screening', 'shortlisted', 'interview', 'offer', 'hired'].map(function (stage) {
      const times = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; })
        .map(function (a) {
          const t = (a.timeline || []).filter(function (x) { return x.status === stage; })[0];
          return t ? (new Date(t.at) - new Date(a.createdAt)) / 86400000 : null;
        }).filter(function (x) { return x !== null; });
      return {
        stage: stage,
        avgDays: times.length ? Math.round((times.reduce(function (s, x) { return s + x; }, 0) / times.length) * 10) / 10 : null
      };
    });
    send(ctx.res, 200, { averageDays: avg, hiredCount: rows.length, rows: rows.slice(0, 50), byStage: byStage });
  }, { auth: true });

  // ---------- فريق التوظيف (بند 259) ----------

  route('GET', '/api/employer/team', async function (ctx) {
    const db = store.get();
    if (!ctx.user.companyId) return send(ctx.res, 200, { members: [] });
    const members = db.users.filter(function (u) {
      return u.companyId === ctx.user.companyId && u.role === 'employer';
    }).map(function (u) {
      return { id: u.id, name: u.name, email: u.email, jobTitle: u.jobTitle || '', isOwner: u.id === ctx.user.id };
    });
    send(ctx.res, 200, { members: members });
  }, { auth: true });

  route('POST', '/api/employer/team', async function (ctx) {
    const db = store.get();
    if (!ctx.user.companyId) return fail(ctx.res, 400, 'مفيش شركة على حسابك');
    const email = clean(ctx.body.email, 120).toLowerCase();
    if (!email) return fail(ctx.res, 400, 'اكتب بريد العضو', { email: 'مطلوب' });
    const user = db.users.filter(function (u) { return u.email === email && u.role === 'employer'; })[0];
    if (!user) return fail(ctx.res, 404, 'مفيش حساب صاحب عمل بالبريد ده — لازم يعمل حساب الأول');
    if (user.companyId === ctx.user.companyId) return fail(ctx.res, 409, 'العضو ده في الفريق بالفعل');
    // كان بياخده من شركة تانية بصمت — فريق الشركة التانية يتفضّى من غير ما حد يعرف.
    // بس لو الشركة القديمة اتحذفت خلاص، الحساب مش «مرتبط» فعليًا فنسمح.
    const oldCompany = user.companyId ? db.companies.filter(function (c) { return c.id === user.companyId; })[0] : null;
    if (oldCompany && oldCompany.id !== ctx.user.companyId) {
      return fail(ctx.res, 409, 'الحساب ده مرتبط بشركة تانية — لازم يتفصل منها الأول');
    }
    user.companyId = ctx.user.companyId;
    user.jobTitle = clean(ctx.body.jobTitle, 60) || user.jobTitle;
    store.audit(ctx.user.id, 'team_add', 'company', ctx.user.companyId, email);
    store.saveNow();
    send(ctx.res, 201, { member: { id: user.id, name: user.name, email: user.email } });
  }, { auth: true });

  route('DELETE', '/api/employer/team/:id', async function (ctx) {
    const db = store.get();
    const user = db.users.filter(function (u) { return u.id === ctx.params.id; })[0];
    if (!user || user.companyId !== ctx.user.companyId) return fail(ctx.res, 404, 'العضو غير موجود في فريقك');
    if (user.id === ctx.user.id) return fail(ctx.res, 400, 'مش ممكن تشيل نفسك');
    user.companyId = null;
    store.audit(ctx.user.id, 'team_remove', 'company', ctx.user.companyId, user.email);
    store.saveNow();
    send(ctx.res, 200, { removed: true });
  }, { auth: true });

  module.exports.runOfferReminders = function (db, notifyFn) { return runOfferReminders(db, notifyFn, null); };
  module.exports.breakdown = breakdown;
  module.exports.OFFER_DAYS = OFFER_DAYS;
};
