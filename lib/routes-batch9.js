// ============================================================
// routes-batch9.js — الإدارة والتقارير:
// إدارة الشركات، مراجعة الإعلانات قبل النشر، تذاكر الدعم،
// فلترة سجل التغييرات، صلاحيات أدمن، تقارير شهرية ومصادر
// وتحليلات الزوار، ومقارنة الرواتب بين المدن.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify;

  function ensure(db) {
    if (!db.tickets) db.tickets = [];
    if (!db.traffic) db.traffic = {};
    return db;
  }

  function isAdmin(user) { return user && user.role === 'admin'; }
  function adminLevel(user) { return (user && user.adminLevel) || 'owner'; }
  function requireOwner(ctx) {
    if (!isAdmin(ctx.user)) return fail(ctx.res, 403, 'للإدارة فقط');
    if (adminLevel(ctx.user) !== 'owner') return fail(ctx.res, 403, 'الصلاحية دي للمالك بس');
    return null;
  }

  // ---------- إدارة الشركات (بند 361) ----------

  route('GET', '/api/admin/companies', async function (ctx) {
    const db = store.get();
    const list = db.companies.map(function (c) {
      const jobs = db.jobs.filter(function (j) { return j.companyId === c.id; });
      return {
        id: c.id, name: c.name, industry: c.industry, city: c.city, verified: !!c.verified,
        ownerId: c.ownerId, jobs: jobs.length,
        published: jobs.filter(function (j) { return j.status === 'published'; }).length,
        preModeration: !!c.preModeration,
        createdAt: c.createdAt || null
      };
    });
    send(ctx.res, 200, { companies: list });
  }, { auth: 'admin' });

  route('PATCH', '/api/admin/companies/:id', async function (ctx) {
    const db = store.get();
    const c = db.companies.filter(function (x) { return x.id === ctx.params.id; })[0];
    if (!c) return fail(ctx.res, 404, 'الشركة غير موجودة');
    if (ctx.body.verified !== undefined) c.verified = !!ctx.body.verified;
    if (ctx.body.preModeration !== undefined) c.preModeration = !!ctx.body.preModeration;
    store.audit(ctx.user.id, 'company_admin_update', 'company', c.id, JSON.stringify({ verified: c.verified, preModeration: c.preModeration }));
    store.saveNow();
    send(ctx.res, 200, { company: c });
  }, { auth: 'admin' });

  route('DELETE', '/api/admin/companies/:id', async function (ctx) {
    const denied = requireOwner(ctx);
    if (denied) return denied;
    const db = store.get();
    const c = db.companies.filter(function (x) { return x.id === ctx.params.id; })[0];
    if (!c) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const jobs = db.jobs.filter(function (j) { return j.companyId === c.id; }).map(function (j) { return j.id; });
    db.jobs = db.jobs.filter(function (j) { return j.companyId !== c.id; });
    db.applications = db.applications.filter(function (a) { return jobs.indexOf(a.jobId) === -1; });
    db.companies = db.companies.filter(function (x) { return x.id !== c.id; });
    // أصحاب العمل كانوا بيفضلوا مربطين بشركة اتحذفت — صفحاتهم بتتكسر ومش بيقدروا ينضموا لفريق تاني
    db.users.filter(function (u) { return u.companyId === c.id; }).forEach(function (u) {
      u.companyId = null;
      u.companyName = null;
      notify(u.id, 'system', 'شركة «' + c.name + '» اتشالت من المنصة. حسابك شغال لكن مش مرتبط بشركة دلوقتي.', '/employer');
    });
    store.audit(ctx.user.id, 'company_delete', 'company', c.id, c.name);
    store.saveNow();
    send(ctx.res, 200, { deleted: true, removedJobs: jobs.length });
  }, { auth: 'admin' });

  // ---------- مراجعة الإعلانات قبل النشر (بند 362) ----------

  route('GET', '/api/admin/moderation', async function (ctx) {
    const db = store.get();
    const pending = db.jobs.filter(function (j) { return j.status === 'pending_review'; }).map(function (j) {
      const c = db.companies.filter(function (x) { return x.id === j.companyId; })[0];
      return {
        id: j.id, title: j.title, city: j.city, createdAt: j.createdAt,
        company: c ? c.name : '', description: (j.description || '').slice(0, 300)
      };
    });
    send(ctx.res, 200, { pending: pending, total: pending.length });
  }, { auth: 'admin' });

  route('POST', '/api/admin/jobs/:id/review', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الإعلان غير موجود');
    const approve = ctx.body.approve !== false;
    job.status = approve ? 'published' : 'draft';
    job.reviewedAt = new Date().toISOString();
    job.reviewedBy = ctx.user.id;
    job.reviewNote = clean(ctx.body.note, 300);
    notify(job.employerId, 'job', approve
      ? 'إعلانك "' + job.title + '" اتوافق عليه واتنشر.'
      : 'إعلانك "' + job.title + '" اترفض في المراجعة' + (job.reviewNote ? ': ' + job.reviewNote : '.'), job.id);
    store.audit(ctx.user.id, 'job_review', 'job', job.id, approve ? 'approved' : 'rejected');
    store.saveNow();
    send(ctx.res, 200, { job: { id: job.id, status: job.status } });
  }, { auth: 'admin' });

  // ---------- تذاكر الدعم والشكاوى (بند 363) ----------

  route('POST', '/api/tickets', async function (ctx) {
    const db = ensure(store.get());
    const subject = clean(ctx.body.subject, 120);
    const body = clean(ctx.body.body, 2000);
    if (!subject || !body) return fail(ctx.res, 400, 'اكتب الموضوع والتفاصيل');
    const ticket = {
      id: store.id('tkt'), userId: ctx.user.id, userName: ctx.user.name,
      role: ctx.user.role, subject: subject, body: body,
      category: clean(ctx.body.category, 40) || 'عام',
      status: 'open', createdAt: new Date().toISOString(), replies: []
    };
    db.tickets.unshift(ticket);
    store.audit(ctx.user.id, 'ticket_create', 'ticket', ticket.id, subject);
    store.saveNow();
    send(ctx.res, 201, { ticket: ticket });
  }, { auth: true });

  route('GET', '/api/me/tickets', async function (ctx) {
    const db = ensure(store.get());
    send(ctx.res, 200, { tickets: db.tickets.filter(function (t) { return t.userId === ctx.user.id; }) });
  }, { auth: true });

  route('GET', '/api/admin/tickets', async function (ctx) {
    const db = ensure(store.get());
    let list = db.tickets.slice();
    if (ctx.query.status) list = list.filter(function (t) { return t.status === ctx.query.status; });
    const reports = (db.reports || []).map(function (r) {
      return { id: r.id, kind: 'report', subject: 'إبلاغ عن إعلان: ' + (r.reason || ''), userName: r.userName || '', status: r.status || 'open', createdAt: r.createdAt, jobId: r.jobId };
    });
    send(ctx.res, 200, { tickets: list, reports: reports, open: list.filter(function (t) { return t.status === 'open'; }).length });
  }, { auth: 'admin' });

  route('POST', '/api/admin/tickets/:id/reply', async function (ctx) {
    const db = ensure(store.get());
    const t = db.tickets.filter(function (x) { return x.id === ctx.params.id; })[0];
    if (!t) return fail(ctx.res, 404, 'التذكرة غير موجودة');
    const body = clean(ctx.body.body, 1500);
    if (!body) return fail(ctx.res, 400, 'اكتب الرد');
    t.replies.push({ by: 'admin', body: body, at: new Date().toISOString(), adminName: ctx.user.name });
    if (ctx.body.status) t.status = ['open', 'closed', 'pending'].indexOf(ctx.body.status) === -1 ? t.status : ctx.body.status;
    notify(t.userId, 'system', 'رد جديد على تذكرتك: ' + t.subject, t.id);
    store.saveNow();
    send(ctx.res, 200, { ticket: t });
  }, { auth: 'admin' });

  // ---------- سجل التغييرات بفلترة (بند 364) ----------

  route('GET', '/api/admin/audit', async function (ctx) {
    const db = store.get();
    let list = (db.audit || []).slice();
    const q = ctx.query;
    if (q.q) {
      const term = String(q.q).toLowerCase();
      list = list.filter(function (a) {
        return JSON.stringify(a).toLowerCase().indexOf(term) !== -1;
      });
    }
    if (q.action) list = list.filter(function (a) { return a.action === q.action; });
    if (q.actor) list = list.filter(function (a) { return a.actorId === q.actor || a.userId === q.actor; });
    // السجل بيخزّن الوقت في ts — الفلتر كان بيقرا at/createdAt (مش موجودين) فكان بيرجّع صفر دايمًا
    function auditTime(a) { return new Date(a.ts || a.at || a.createdAt || 0).getTime(); }
    if (q.from) {
      const from = new Date(q.from).getTime();
      list = list.filter(function (a) { return auditTime(a) >= from; });
    }
    if (q.to) {
      // «إلى تاريخ» شامل اليوم كله
      const to = new Date(q.to).getTime() + (String(q.to).length <= 10 ? 86399999 : 0);
      list = list.filter(function (a) { return auditTime(a) <= to; });
    }
    const actions = {};
    (db.audit || []).forEach(function (a) { actions[a.action] = (actions[a.action] || 0) + 1; });
    const byId = {};
    (db.users || []).forEach(function (u) { byId[u.id] = u.name; });
    const withActor = list.map(function (a) {
      return Object.assign({}, a, { actorName: byId[a.actorId] || 'زائر' });
    });
    send(ctx.res, 200, {
      audit: withActor.slice(0, 200),
      total: list.length,
      actions: Object.keys(actions).sort().map(function (k) { return { action: k, count: actions[k] }; })
    });
  }, { auth: 'admin' });

  // ---------- صلاحيات أدمن (بند 365) ----------

  route('GET', '/api/admin/roles', async function (ctx) {
    const db = store.get();
    const admins = db.users.filter(function (u) { return u.role === 'admin'; }).map(function (u) {
      return { id: u.id, name: u.name, email: u.email, adminLevel: u.adminLevel || 'owner' };
    });
    send(ctx.res, 200, {
      admins: admins,
      levels: [
        { key: 'owner', label: 'مالك', can: ['كل حاجة'] },
        { key: 'moderator', label: 'مشرف', can: ['مراجعة الإعلانات', 'إدارة الشركات', 'الرد على التذاكر'] },
        { key: 'viewer', label: 'مشاهدة', can: ['قراءة التقارير والسجل'] }
      ]
    });
  }, { auth: 'admin' });

  route('POST', '/api/admin/roles', async function (ctx) {
    const denied = requireOwner(ctx);
    if (denied) return denied;
    const db = store.get();
    const email = clean(ctx.body.email, 120).toLowerCase();
    const level = ['owner', 'moderator', 'viewer'].indexOf(ctx.body.level) === -1 ? 'viewer' : ctx.body.level;
    const user = db.users.filter(function (u) { return u.email === email; })[0];
    if (!user) return fail(ctx.res, 404, 'مفيش مستخدم بالبريد ده');
    user.role = 'admin';
    user.adminLevel = level;
    store.audit(ctx.user.id, 'admin_role_set', 'user', user.id, level);
    store.saveNow();
    send(ctx.res, 200, { user: { id: user.id, name: user.name, adminLevel: level } });
  }, { auth: 'admin' });

  // ---------- تقرير شهري (بند 376) ----------

  route('GET', '/api/employer/monthly-report', async function (ctx) {
    const db = store.get();
    const month = String(ctx.query.month || new Date().toISOString().slice(0, 7));
    const start = new Date(month + '-01T00:00:00').getTime();
    const end = new Date(new Date(start).getFullYear(), new Date(start).getMonth() + 1, 1).getTime();
    const myJobs = db.jobs.filter(function (j) {
      return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
    });
    const ids = myJobs.map(function (j) { return j.id; });
    const apps = db.applications.filter(function (a) {
      return ids.indexOf(a.jobId) !== -1 && new Date(a.createdAt).getTime() >= start && new Date(a.createdAt).getTime() < end;
    });
    const hires = db.applications.filter(function (a) {
      if (ids.indexOf(a.jobId) === -1) return false;
      const h = (a.timeline || []).filter(function (t) { return t.status === 'hired'; })[0];
      return h && new Date(h.at).getTime() >= start && new Date(h.at).getTime() < end;
    });
    const bySource = {};
    apps.forEach(function (a) { bySource[a.source || 'job-page'] = (bySource[a.source || 'job-page'] || 0) + 1; });
    send(ctx.res, 200, {
      month: month,
      applications: apps.length,
      hires: hires.length,
      interviews: db.interviews.filter(function (i) {
        return i.employerId === ctx.user.id && new Date(i.createdAt).getTime() >= start && new Date(i.createdAt).getTime() < end;
      }).length,
      byJob: myJobs.map(function (j) {
        return { title: j.title, applications: apps.filter(function (a) { return a.jobId === j.id; }).length };
      }).filter(function (r) { return r.applications > 0; }),
      bySource: Object.keys(bySource).map(function (k) { return { source: k, count: bySource[k] }; })
    });
  }, { auth: true });

  // ---------- مقارنة الرواتب بين المدن (بند 377) ----------

  route('GET', '/api/insights/salaries-by-city', async function (ctx) {
    const db = store.get();
    const published = db.jobs.filter(function (j) { return j.status === 'published' && j.salaryMax; });
    const map = {};
    published.forEach(function (j) {
      const avg = (Number(j.salaryMin || 0) + Number(j.salaryMax || 0)) / 2;
      if (!avg) return;
      map[j.city] = map[j.city] || { sum: 0, count: 0 };
      map[j.city].sum += avg;
      map[j.city].count++;
    });
    const REMOTE = ['عن بعد', 'أونلاين', 'online', 'remote'];
    const all = Object.keys(map).map(function (c) {
      return { city: c, average: Math.round(map[c].sum / map[c].count), jobs: map[c].count };
    }).sort(function (a, b) { return b.average - a.average; });
    const cities = all.filter(function (c) { return REMOTE.indexOf(c.city) === -1; });
    const remote = all.filter(function (c) { return REMOTE.indexOf(c.city) !== -1; })[0] || null;
    send(ctx.res, 200, { cities: cities, remote: remote });
  });

  // ---------- حاسبة الرواتب ----------

  route('GET', '/api/insights/salary-estimate', async function (ctx) {
    const db = store.get();
    const q = ctx.query;
    const years = Math.max(0, Math.min(40, Number(q.years) || 0));
    const city = String(q.city || '').trim();
    const skill = String(q.skill || '').trim().toLowerCase();
    let jobs = db.jobs.filter(function (j) { return j.status === 'published' && Number(j.salaryMax) > 0; });
    const all = jobs.length;
    if (city) jobs = jobs.filter(function (j) { return j.city === city; });
    if (skill) {
      jobs = jobs.filter(function (j) {
        return (j.skills || []).some(function (s) { return String(s).toLowerCase().indexOf(skill) !== -1; }) ||
          String(j.title || '').toLowerCase().indexOf(skill) !== -1;
      });
    }
    const avgs = jobs.map(function (j) {
      return (Number(j.salaryMin || 0) + Number(j.salaryMax || 0)) / 2;
    }).filter(function (v) { return v > 0; }).sort(function (a, b) { return a - b; });
    if (!avgs.length) {
      return send(ctx.res, 200, { sample: 0, low: 0, mid: 0, high: 0, factor: 1, city: city, skill: skill, years: years, note: 'مفيش إعلانات كفاية بالفلتر ده' });
    }
    const half = Math.floor(avgs.length / 2);
    const mid = avgs.length % 2 ? avgs[half] : (avgs[half - 1] + avgs[half]) / 2;
    const factor = years <= 1 ? 0.75 : years <= 4 ? 1 : years <= 8 ? 1.3 : 1.6;
    const low = Math.round((mid * factor * 0.85) / 500) * 500;
    const high = Math.round((mid * factor * 1.2) / 500) * 500;
    send(ctx.res, 200, {
      sample: avgs.length,
      total: all,
      median: Math.round(mid),
      low: low,
      mid: Math.round((mid * factor) / 500) * 500,
      high: high,
      factor: factor,
      city: city,
      skill: skill,
      years: years
    });
  });

  // ---------- تقرير مصادر المتقدمين (بند 378) ----------

  route('GET', '/api/employer/sources', async function (ctx) {
    const db = store.get();
    const myJobs = db.jobs.filter(function (j) {
      return j.employerId === ctx.user.id || (ctx.user.companyId && j.companyId === ctx.user.companyId);
    });
    const ids = myJobs.map(function (j) { return j.id; });
    const apps = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
    const labels = { 'job-page': 'من صفحة الوظيفة', bulk: 'تقديم جماعي', shared: 'بحث مشترك', embed: 'من نموذج مضمّن', import: 'استيراد', other: 'أخرى' };
    const counts = {};
    apps.forEach(function (a) {
      const key = a.source || 'job-page';
      counts[key] = (counts[key] || 0) + 1;
    });
    const total = apps.length || 1;
    send(ctx.res, 200, {
      total: apps.length,
      sources: Object.keys(counts).map(function (k) {
        return { source: k, label: labels[k] || k, count: counts[k], share: Math.round((counts[k] / total) * 100) };
      }).sort(function (a, b) { return b.count - a.count; })
    });
  }, { auth: true });

  // ---------- تحليلات الزوار (بند 379) ----------

  route('GET', '/api/admin/traffic', async function (ctx) {
    const db = ensure(store.get());
    const days = Object.keys(db.traffic).sort().slice(-14).map(function (d) {
      return { date: d, views: db.traffic[d].views || 0, visitors: (db.traffic[d].ips || []).length };
    });
    send(ctx.res, 200, { days: days });
  }, { auth: 'admin' });

  route('GET', '/api/public-stats', async function (ctx) {
    const db = store.get();
    const published = db.jobs.filter(function (j) { return j.status === 'published'; });
    send(ctx.res, 200, {
      jobs: published.length,
      companies: db.companies.length,
      seekers: db.users.filter(function (u) { return u.role === 'seeker'; }).length,
      hired: db.applications.filter(function (a) { return a.status === 'hired'; }).length
    });
  });

  module.exports.isPreModerated = function (db, companyId) {
    const c = db.companies.filter(function (x) { return x.id === companyId; })[0];
    return !!(c && c.preModeration);
  };
  module.exports.recordVisit = function (db, ip) {
    ensure(db);
    const day = new Date().toISOString().slice(0, 10);
    db.traffic[day] = db.traffic[day] || { views: 0, ips: [] };
    db.traffic[day].views++;
    if (db.traffic[day].ips.length < 5000 && db.traffic[day].ips.indexOf(ip) === -1) db.traffic[day].ips.push(ip);
  };
};
