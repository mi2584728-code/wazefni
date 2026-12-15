// ============================================================
// routes-batch6.js — البحثات المحفوظة والتنبيهات والرسائل والإعلانات:
// ترتيب البحثات، مشاركتها، اقتراحها، تصديرها، إشعارات فورية (SSE)،
// مرفقات ومؤشر كتابة في المحادثة، واستيراد/جدولة/نسخة إنجليزية للإعلان.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify, fs = h.fs, path = h.path;
  const filterJobs = h.filterJobs;
  const labelDept = h.labelDept || function (k) { return k; };

  function ensure(db) {
    if (!db.sharedSearches) db.sharedSearches = [];
    return db;
  }

  // ---------- ترتيب البحثات المحفوظة ----------

  route('POST', '/api/saved-searches/reorder', async function (ctx) {
    const db = store.get();
    const ids = Array.isArray(ctx.body.ids) ? ctx.body.ids : [];
    if (!ids.length) return fail(ctx.res, 400, 'مفيش ترتيب مبعوت');
    const mine = db.savedSearches.filter(function (s) { return s.userId === ctx.user.id; });
    ids.forEach(function (id, index) {
      const s = mine.filter(function (x) { return x.id === id; })[0];
      if (s) s.order = index;
    });
    mine.forEach(function (s, i) { if (s.order === undefined) s.order = ids.length + i; });
    store.saveNow();
    send(ctx.res, 200, {
      searches: mine.sort(function (a, b) { return (a.order || 0) - (b.order || 0); })
    });
  }, { auth: true });

  // ---------- مشاركة البحث المحفوظ كرابط ----------

  route('POST', '/api/saved-searches/:id/share', async function (ctx) {
    const db = ensure(store.get());
    const s = db.savedSearches.filter(function (x) { return x.id === ctx.params.id && x.userId === ctx.user.id; })[0];
    if (!s) return fail(ctx.res, 404, 'البحث غير موجود');
    let share = db.sharedSearches.filter(function (x) { return x.searchId === s.id; })[0];
    if (!share) {
      share = {
        id: store.id('shr'), searchId: s.id, token: Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 6),
        ownerId: ctx.user.id, name: s.name, query: s.query, createdAt: new Date().toISOString(), views: 0
      };
      db.sharedSearches.push(share);
    }
    store.saveNow();
    send(ctx.res, 200, { token: share.token, path: '/s/' + share.token });
  }, { auth: true });

  route('GET', '/api/shared-searches/:token', async function (ctx) {
    const db = ensure(store.get());
    const share = db.sharedSearches.filter(function (x) { return x.token === ctx.params.token; })[0];
    if (!share) return fail(ctx.res, 404, 'الرابط غير موجود');
    // عدّ المشاهدات بقى طلب POST صريح، مش جزء من القراءة
    const published = db.jobs.filter(function (j) { return j.status === 'published'; });
    const matched = filterJobs(published, share.query || {});
    send(ctx.res, 200, {
      name: share.name, query: share.query, total: matched.length,
      jobs: matched.slice(0, 20).map(function (j) {
        const company = db.companies.filter(function (c) { return c.id === j.companyId; })[0];
        return {
          id: j.id, title: j.title, city: j.city, type: j.type, workMode: j.workMode,
          salaryMin: j.salaryMin, salaryMax: j.salaryMax,
          company: company ? { name: company.name, color: company.color } : null
        };
      })
    });
  });

  route('POST', '/api/shared-searches/:token/view', async function (ctx) {
    const db = ensure(store.get());
    const share = db.sharedSearches.filter(function (x) { return x.token === ctx.params.token; })[0];
    if (!share) return fail(ctx.res, 404, 'الرابط غير موجود');
    const sid = String((ctx.body && ctx.body.sid) || '').slice(0, 40);
    share.viewSids = Array.isArray(share.viewSids) ? share.viewSids : [];
    if (sid && share.viewSids.indexOf(sid) !== -1) {
      return send(ctx.res, 200, { counted: false, views: share.views || 0 });
    }
    if (sid) {
      share.viewSids.push(sid);
      if (share.viewSids.length > 400) share.viewSids = share.viewSids.slice(-400);
    }
    share.views = (share.views || 0) + 1;
    store.saveNow();
    send(ctx.res, 200, { counted: true, views: share.views });
  });

  // ---------- اقتراح بحث محفوظ من السلوك ----------

  route('GET', '/api/me/saved-search-suggestions', async function (ctx) {
    const db = store.get();
    const u = ctx.user;
    const counts = {};
    const bump = function (key) { if (key) counts[key] = (counts[key] || 0) + 1; };
    (u.recentViews || []).forEach(function (v) {
      const job = db.jobs.filter(function (j) { return j.id === v.jobId; })[0];
      if (!job) return;
      bump('dept:' + job.dept);
      bump('city:' + job.city);
      (job.skills || []).slice(0, 3).forEach(function (s) { bump('skill:' + s); });
    });
    db.applications.filter(function (a) { return a.userId === u.id; }).forEach(function (a) {
      const job = db.jobs.filter(function (j) { return j.id === a.jobId; })[0];
      if (!job) return;
      bump('dept:' + job.dept);
      bump('city:' + job.city);
    });
    const existing = db.savedSearches.filter(function (s) { return s.userId === u.id; });
    const suggestions = Object.keys(counts)
      .sort(function (a, b) { return counts[b] - counts[a]; })
      .slice(0, 6)
      .map(function (key) {
        const parts = key.split(':');
        const query = {};
        query[parts[0]] = parts[1];
        const dup = existing.some(function (s) {
          return (s.query || {})[parts[0]] === parts[1];
        });
        return {
          label: (parts[0] === 'dept' ? 'قسم: ' + labelDept(parts[1]) : parts[0] === 'city' ? 'مدينة: ' : 'مهارة: ') + (parts[0] === 'dept' ? '' : parts[1]),
          query: query, count: counts[key], alreadySaved: dup
        };
      });
    send(ctx.res, 200, { suggestions: suggestions });
  }, { auth: true });

  // ---------- تصدير المحفوظات ----------

  route('GET', '/api/me/saved-searches/export', async function (ctx) {
    const db = store.get();
    // القيم الداخلية (remote/full) مكانهاش في ملف بيتنزّل — عربي زي اللي على الشاشة
    const TYPE_AR = { full: 'دوام كامل', part: 'دوام جزئي', contract: 'عقد', internship: 'تدريب' };
    const MODE_AR = { onsite: 'من المكتب', remote: 'عن بعد', hybrid: 'هجين' };
    const rows = [['الاسم', 'كلمة البحث', 'المدينة', 'النوع', 'طريقة العمل', 'القسم', 'المهارة', 'تنبيهات', 'التكرار']];
    db.savedSearches.filter(function (s) { return s.userId === ctx.user.id; }).forEach(function (s) {
      const q = s.query || {};
      rows.push([s.name, q.q || '', q.city || '', TYPE_AR[q.type] || q.type || '', MODE_AR[q.mode] || q.mode || '',
        q.dept || '', q.skill || '',
        s.alerts ? 'نعم' : 'لا', s.frequency === 'weekly' ? 'أسبوعي' : 'يومي']);
    });
    const csv = rows.map(function (r) {
      return r.map(function (c) { return '"' + String(c).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': 'attachment; filename="saved-searches.csv"'
    });
    ctx.res.end('\ufeff' + csv);
  }, { auth: true });

  // ---------- إشعارات فورية (SSE) ----------

  const streams = new Map();

  route('GET', '/api/notifications/stream', async function (ctx) {
    const res = ctx.res;
    const userId = ctx.user.id;
    res.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no'
    });
    res.write('retry: 5000\n\n');
    const db = store.get();
    const push = function () {
      const fresh = store.get();
      const list = fresh.notifications.filter(function (n) { return n.userId === userId; }).slice(0, 10);
      const payload = {
        unread: list.filter(function (n) { return !n.read; }).length,
        latest: list.slice(0, 3).map(function (n) {
          return { id: n.id, type: n.type, text: n.text, link: n.link, createdAt: n.createdAt };
        })
      };
      try { res.write('data: ' + JSON.stringify(payload) + '\n\n'); } catch (e) { /* الاتصال اتقفل */ }
    };
    const startUnread = db.notifications.filter(function (n) { return n.userId === userId && !n.read; }).length;
    res.write('data: ' + JSON.stringify({ unread: startUnread, latest: [] }) + '\n\n');
    const timer = setInterval(push, 15000);
    streams.set(userId, (streams.get(userId) || 0) + 1);
    ctx.req.on('close', function () {
      clearInterval(timer);
      const left = (streams.get(userId) || 1) - 1;
      if (left <= 0) streams.delete(userId); else streams.set(userId, left);
    });
  }, { auth: true });

  // ---------- مرفقات المحادثة ----------

  route('POST', '/api/threads/:id/attachments', async function (ctx) {
    const db = store.get();
    const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
    if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
    if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
    // نفس فحص الحظر اللي في إرسال النص — من غيره كان ممكن تبعت مرفقات لطرف حاظرك.
    // بيتحسب قبل أي كتابة على الديسك عشان مايفضلش ملفات يتيمة.
    const blockedOther = ctx.user.id === thread.seekerId ? thread.employerId : thread.seekerId;
    const blocked = (db.blocks || []).some(function (b) {
      return (b.blockerId === blockedOther && b.blockedId === ctx.user.id) ||
        (b.blockerId === ctx.user.id && b.blockedId === blockedOther);
    });
    if (blocked) return fail(ctx.res, 403, 'مش ممكن تبعت رسالة في المحادثة دي لأن فيه حظر بين الطرفين');
    const files = Array.isArray(ctx.body.files) ? ctx.body.files.slice(0, 3) : [];
    if (!files.length) return fail(ctx.res, 400, 'مفيش ملفات');
    const stored = [];
    const skipped = [];
    files.forEach(function (file) {
      if (!file.data || !file.name) return;
      const buf = Buffer.from(String(file.data).replace(/^data:[^;]+;base64,/, ''), 'base64');
      if (buf.length > 2 * 1024 * 1024) { skipped.push(clean(file.name, 120)); return; }
      const storedName = 'msg-' + thread.id + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + path.extname(clean(file.name, 120));
      fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
      stored.push({ name: clean(file.name, 120), size: buf.length, type: clean(file.type, 80), storedName: storedName });
    });
    if (!stored.length) return fail(ctx.res, 400, 'الملفات كبيرة أو غير صالحة');
    const body = clean(ctx.body.body, 2000) || ('مرفق: ' + stored.map(function (s) { return s.name; }).join('، '));
    const msg = {
      id: store.id('msg'), threadId: thread.id, senderId: ctx.user.id,
      senderRole: ctx.user.role === 'employer' ? 'employer' : 'seeker',
      body: body, attachments: stored, readBy: [ctx.user.id], createdAt: new Date().toISOString()
    };
    db.messages.push(msg);
    thread.updatedAt = msg.createdAt;
    const otherId = ctx.user.id === thread.seekerId ? thread.employerId : thread.seekerId;
    notify(otherId, 'message', 'رسالة جديدة من ' + ctx.user.name + '.', thread.id);
    store.saveNow();
    send(ctx.res, 201, { message: { id: msg.id, body: msg.body, mine: true, attachments: stored, createdAt: msg.createdAt, senderName: ctx.user.name }, skipped: skipped });
  }, { auth: true });

  route('GET', '/api/messages/:id/attachments/:index', async function (ctx) {
    const db = store.get();
    const msg = db.messages.filter(function (m) { return m.id === ctx.params.id; })[0];
    if (!msg) return fail(ctx.res, 404, 'الرسالة غير موجودة');
    const thread = db.threads.filter(function (t) { return t.id === msg.threadId; })[0];
    if (!thread || (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id)) return fail(ctx.res, 403, 'غير مسموح');
    const file = (msg.attachments || [])[Number(ctx.params.index)];
    if (!file) return fail(ctx.res, 404, 'المرفق غير موجود');
    const full = path.join(store.UPLOAD_DIR, file.storedName);
    if (!fs.existsSync(full)) return fail(ctx.res, 404, 'الملف مش موجود على السيرفر');
    ctx.res.writeHead(200, {
      'Content-Type': file.type || 'application/octet-stream',
      'Content-Disposition': 'attachment; filename="' + encodeURIComponent(file.name) + '"'
    });
    ctx.res.end(fs.readFileSync(full));
  }, { auth: true });

  // ---------- مؤشر يكتب الآن ----------

  route('POST', '/api/threads/:id/typing', async function (ctx) {
    const db = store.get();
    const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
    if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
    if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
    thread.typing = thread.typing || {};
    thread.typing[ctx.user.id] = Date.now();
    store.save();
    send(ctx.res, 200, { ok: true });
  }, { auth: true });

  route('GET', '/api/threads/:id/typing', async function (ctx) {
    const db = store.get();
    const thread = db.threads.filter(function (t) { return t.id === ctx.params.id; })[0];
    if (!thread) return fail(ctx.res, 404, 'المحادثة غير موجودة');
    if (thread.seekerId !== ctx.user.id && thread.employerId !== ctx.user.id) return fail(ctx.res, 403, 'غير مسموح');
    const otherId = ctx.user.id === thread.seekerId ? thread.employerId : thread.seekerId;
    const at = (thread.typing || {})[otherId] || 0;
    send(ctx.res, 200, { typing: Date.now() - at < 6000 });
  }, { auth: true });

  // ---------- الإعلانات: استيراد من نص ----------

  route('POST', '/api/employer/jobs/import', async function (ctx) {
    if (ctx.user.role !== 'employer') return fail(ctx.res, 403, 'أصحاب العمل فقط');
    const text = String(ctx.body.text || '').trim();
    if (text.length < 20) return fail(ctx.res, 400, 'النص قصير جداً — الصق نص الإعلان كامل');
    const lines = text.split(/\r?\n/).map(function (l) { return l.trim(); }).filter(Boolean);
    const db = store.get();
    const knownSkills = {};
    db.jobs.forEach(function (j) { (j.skills || []).forEach(function (s) { knownSkills[s.toLowerCase()] = s; }); });
    const found = [];
    Object.keys(knownSkills).forEach(function (k) {
      if (text.toLowerCase().indexOf(k) !== -1) found.push(knownSkills[k]);
    });
    const cities = ['القاهرة', 'الجيزة', 'الإسكندرية', 'المنصورة', 'أسيوط', 'طنطا', 'بورسعيد', 'أسوان', 'الأقصر', 'شرم الشيخ', 'عن بعد'];
    const city = cities.filter(function (c) { return text.indexOf(c) !== -1; })[0] || 'القاهرة';
    const salaryMatch = text.match(/(\d{3,6})\s*(?:-|إلى|الى|~)\s*(\d{3,6})/);
    const draft = {
      title: lines[0].slice(0, 120),
      city: city,
      description: lines.slice(1).join('\n').slice(0, 4000) || text.slice(0, 2000),
      summary: lines.slice(1, 3).join(' ').slice(0, 180),
      skills: found.slice(0, 10),
      salaryMin: salaryMatch ? Number(salaryMatch[1]) : 0,
      salaryMax: salaryMatch ? Number(salaryMatch[2]) : 0,
      workMode: /remote|عن بعد|من المنزل/i.test(text) ? 'remote' : /hybrid|هجين|هايبرد/i.test(text) ? 'hybrid' : 'onsite',
      type: /part|جزء|بارت/i.test(text) ? 'part' : /intern|تدريب/i.test(text) ? 'intern' : 'full',
      status: 'draft'
    };
    send(ctx.res, 200, { draft: draft, detectedSkills: draft.skills });
  }, { auth: true });

  // ---------- نسخ إعلان لشركة تانية (أدمن) ----------

  route('POST', '/api/admin/jobs/:id/copy-to', async function (ctx) {
    if (ctx.user.role !== 'admin') return fail(ctx.res, 403, 'للإدارة فقط');
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الإعلان غير موجود');
    const company = db.companies.filter(function (c) { return c.id === ctx.body.companyId; })[0];
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const copy = JSON.parse(JSON.stringify(job));
    copy.id = store.id('job');
    copy.companyId = company.id;
    copy.employerId = company.ownerId;
    copy.title = clean(ctx.body.title, 120) || job.title;
    copy.status = 'draft';
    copy.featured = false;
    copy.views = 0;
    copy.createdAt = new Date().toISOString();
    copy.updatedAt = copy.createdAt;
    db.jobs.push(copy);
    store.audit(ctx.user.id, 'job_copy_company', 'job', copy.id, company.name);
    store.saveNow();
    send(ctx.res, 201, { job: { id: copy.id, title: copy.title, companyId: company.id } });
  }, { auth: true });

  // ---------- جدولة نشر الإعلان ----------

  route('POST', '/api/jobs/:id/schedule', async function (ctx) {
    const db = store.get();
    const job = db.jobs.filter(function (j) { return j.id === ctx.params.id; })[0];
    if (!job) return fail(ctx.res, 404, 'الإعلان غير موجود');
    if (job.employerId !== ctx.user.id && ctx.user.role !== 'admin') return fail(ctx.res, 403, 'غير مسموح');
    const at = ctx.body.at ? new Date(ctx.body.at) : null;
    if (!at || isNaN(at.getTime())) return fail(ctx.res, 400, 'تاريخ غير صحيح', { at: 'مطلوب' });
    job.publishAt = at.toISOString();
    job.status = 'scheduled';
    job.updatedAt = new Date().toISOString();
    store.saveNow();
    send(ctx.res, 200, { job: { id: job.id, status: job.status, publishAt: job.publishAt } });
  }, { auth: true });

  // ---------- اقتراح مهارات من وصف الوظيفة ----------

  route('POST', '/api/employer/suggest-skills', async function (ctx) {
    if (ctx.user.role !== 'employer') return fail(ctx.res, 403, 'أصحاب العمل فقط');
    const text = String(ctx.body.text || '').toLowerCase();
    if (text.length < 10) return fail(ctx.res, 400, 'اكتب وصف الوظيفة الأول');
    const db = store.get();
    const counts = {};
    db.jobs.forEach(function (j) {
      (j.skills || []).forEach(function (s) { counts[s.toLowerCase()] = (counts[s.toLowerCase()] || 0) + 1; });
    });
    const bank = ['javascript', 'typescript', 'react', 'node', 'python', 'sql', 'excel', 'figma', 'seo', 'marketing',
      'sales', 'customer service', 'accounting', 'photoshop', 'java', 'php', 'docker', 'git', 'agile', 'leadership',
      'communication', 'english', 'arabic', 'power bi', 'data analysis', 'ui', 'ux', 'testing'];
    const all = Object.keys(counts).concat(bank.filter(function (s) { return !counts[s]; }));
    const suggestions = all
      .filter(function (s) { return text.indexOf(s) !== -1; })
      .slice(0, 10)
      .map(function (s) { return { skill: s, usedInJobs: counts[s] || 0 }; });
    send(ctx.res, 200, { suggestions: suggestions });
  }, { auth: true });
};
