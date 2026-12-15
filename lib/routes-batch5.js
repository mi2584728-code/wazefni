// ============================================================
// routes-batch5.js — المقابلات ولوحة صاحب العمل:
// إعادة جدولة/إلغاء، تقييم بعد المقابلة، ملاحظات سرية، مواعيد
// مقترحة، تصدير iCal، تذكير 24 ساعة، ومؤشرات اللوحة.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify;

  function findInterview(db, id) {
    return db.interviews.filter(function (i) { return i.id === id; })[0];
  }

  function isParty(iv, user) {
    return iv.seekerId === user.id || iv.employerId === user.id || user.role === 'admin';
  }

  function view(db, iv, user) {
    const job = db.jobs.filter(function (j) { return j.id === iv.jobId; })[0];
    const seeker = db.users.filter(function (u) { return u.id === iv.seekerId; })[0];
    const employer = db.users.filter(function (u) { return u.id === iv.employerId; })[0];
    const privateNotes = Array.isArray(iv.notes) ? iv.notes.filter(function (n) { return n.authorId === user.id || user.role === 'admin'; }) : [];
    const publicNotes = typeof iv.notes === 'string' ? iv.notes : (iv.publicNotes || '');
    return {
      id: iv.id, applicationId: iv.applicationId, jobId: iv.jobId,
      job: job ? { id: job.id, title: job.title } : null,
      seeker: seeker ? { id: seeker.id, name: seeker.name } : null,
      employer: employer ? { id: employer.id, name: employer.name } : null,
      when: iv.when, durationMin: iv.durationMin, mode: iv.mode, link: iv.link,
      location: iv.location, status: iv.status, notes: publicNotes,
      privateNotes: privateNotes.map(function (n) {
        return { id: n.id, body: n.body, at: n.at, authorId: n.authorId, authorName: n.authorName };
      }),
      feedback: iv.feedback || null,
      seekerFeedback: iv.seekerFeedback || null,
      remindedAt: iv.remindedAt || null,
      cancelReason: iv.cancelReason || null,
      cancelledAt: iv.cancelledAt || null,
      createdAt: iv.createdAt
    };
  }

  // ---------- تفاصيل مقابلة ----------

  route('GET', '/api/interviews/:id', async function (ctx) {
    const db = store.get();
    const iv = findInterview(db, ctx.params.id);
    if (!iv) return fail(ctx.res, 404, 'المقابلة غير موجودة');
    if (!isParty(iv, ctx.user)) return fail(ctx.res, 403, 'غير مسموح');
    send(ctx.res, 200, { interview: view(db, iv, ctx.user) });
  }, { auth: true });

  // ---------- إعادة جدولة أو إلغاء ----------

  route('PATCH', '/api/interviews/:id', async function (ctx) {
    const db = store.get();
    const iv = findInterview(db, ctx.params.id);
    if (!iv) return fail(ctx.res, 404, 'المقابلة غير موجودة');
    if (!isParty(iv, ctx.user)) return fail(ctx.res, 403, 'غير مسموح');
    const b = ctx.body;
    // التحقق كله قبل أي تعديل: طلب مرفوض مايسيبش أثر في الذاكرة يتخزن بعد كده
    let newWhen = null;
    if (b.when) {
      const when = new Date(b.when);
      if (isNaN(when.getTime())) return fail(ctx.res, 400, 'ميعاد غير صحيح', { when: 'صيغة غير صحيحة' });
      // ميعاد جديد في الماضي مرفوض، لكن الميعاد القديم المحفوظ بيعدّي (تعديل ملاحظات مثلاً)
      if (when.getTime() < Date.now() - 60000 && when.getTime() !== new Date(iv.when).getTime()) {
        return fail(ctx.res, 400, 'ميعاد المقابلة لازم يكون بعد دلوقتي', { when: 'فات' });
      }
      newWhen = when;
    }
    if (b.status !== undefined && ['cancelled', 'completed', 'scheduled'].indexOf(b.status) === -1) {
      return fail(ctx.res, 400, 'حالة غير معروفة', { status: 'غير معروفة' });
    }
    // أي نوع مش معروف كان بيتحول لـ«أونلاين» بالسكوت
    if (b.mode !== undefined && ['onsite', 'online'].indexOf(b.mode) === -1) {
      return fail(ctx.res, 400, 'نوع المقابلة لازم يكون أونلاين أو من المكتب', { mode: 'غير معروف' });
    }
    const before = { when: iv.when, mode: iv.mode, status: iv.status };
    if (b.status === 'cancelled') {
      iv.status = 'cancelled';
      iv.cancelledAt = new Date().toISOString();
      iv.cancelledBy = ctx.user.id;
      iv.cancelReason = clean(b.reason, 300);
    } else if (b.status === 'completed') {
      iv.status = 'completed';
      iv.completedAt = new Date().toISOString();
    } else if (b.status === 'scheduled') {
      iv.status = 'scheduled';
    }
    if (newWhen) {
      iv.when = newWhen.toISOString();
      iv.status = 'scheduled';
      iv.cancelledAt = null;
      iv.cancelledBy = null;
      iv.cancelReason = null;
      iv.remindedAt = null;
    }
    if (b.mode !== undefined) iv.mode = b.mode === 'onsite' ? 'onsite' : 'online';
    if (b.link !== undefined) iv.link = clean(b.link, 300);
    if (b.location !== undefined) iv.location = clean(b.location, 200);
    if (b.durationMin !== undefined) {
      const dm = readNum(b, 'durationMin', { min: 15, max: 240, dflt: 30 });
      if (!dm.ok) return fail(ctx.res, 400, 'مدة المقابلة لازم تكون رقم من 15 لـ240 دقيقة', { durationMin: 'رقم غير صالح' });
      iv.durationMin = dm.value;
    }
    iv.updatedAt = new Date().toISOString();
    iv.history = iv.history || [];
    iv.history.push({ at: new Date().toISOString(), by: ctx.user.id, before: before, after: { when: iv.when, mode: iv.mode, status: iv.status } });

    const otherId = ctx.user.id === iv.seekerId ? iv.employerId : iv.seekerId;
    const job = db.jobs.filter(function (j) { return j.id === iv.jobId; })[0];
    const label = job ? job.title : 'الوظيفة';
    if (iv.status === 'cancelled') {
      notify(otherId, 'interview', 'المقابلة على "' + label + '" اتلغت.' +
        (iv.cancelReason ? ' السبب: ' + iv.cancelReason : ''), iv.applicationId);
    } else if (newWhen) {
      notify(otherId, 'interview', 'ميعاد المقابلة على "' + label + '" اتغير لـ ' + new Date(iv.when).toLocaleString('ar-EG-u-nu-latn') + '.', iv.applicationId);
    }
    store.audit(ctx.user.id, 'interview_update', 'interview', iv.id, iv.status);
    store.saveNow();
    send(ctx.res, 200, { interview: view(db, iv, ctx.user) });
  }, { auth: true });

  // ---------- تقييم بعد المقابلة ----------

  route('POST', '/api/interviews/:id/feedback', async function (ctx) {
    const db = store.get();
    const iv = findInterview(db, ctx.params.id);
    if (!iv) return fail(ctx.res, 404, 'المقابلة غير موجودة');
    if (!isParty(iv, ctx.user)) return fail(ctx.res, 403, 'غير مسموح');
    // تقييم مقابلة لسه محصلتش كان بيتقبل ويتحفظ كأنه تقييم حقيقي
    if (iv.status !== 'completed' && new Date(iv.when).getTime() > Date.now()) {
      return fail(ctx.res, 400, 'التقييم بيفتح بعد ما المقابلة تخلص', { rating: 'المقابلة لسه' });
    }
    // 0 أو نص مش رقم كان بيتحوّل لـ1 ويتحفظ كأنه تقييم حقيقي
    const raw = toNum(ctx.body && ctx.body.rating, NaN);
    if (!isFinite(raw) || raw < 1 || raw > 5) return fail(ctx.res, 400, 'التقييم لازم يكون من 1 لـ5', { rating: 'من 1 لـ5' });
    const rating = Math.round(raw);
    const entry = {
      rating: rating, comment: clean(ctx.body.comment, 800),
      recommend: ctx.body.recommend === undefined ? null : !!ctx.body.recommend,
      at: new Date().toISOString(), by: ctx.user.id
    };
    if (ctx.user.id === iv.seekerId) iv.seekerFeedback = entry;
    else iv.feedback = entry;
    // التقييم ميحوّلش المقابلة لـ«خلصت» وهي لسه في المستقبل
    if (iv.status === 'scheduled' && new Date(iv.when).getTime() <= Date.now()) iv.status = 'completed';
    store.saveNow();
    send(ctx.res, 200, { interview: view(db, iv, ctx.user) });
  }, { auth: true });

  // ---------- ملاحظات سرية لكل عضو ----------

  route('POST', '/api/interviews/:id/notes', async function (ctx) {
    const db = store.get();
    const iv = findInterview(db, ctx.params.id);
    if (!iv) return fail(ctx.res, 404, 'المقابلة غير موجودة');
    if (!isParty(iv, ctx.user)) return fail(ctx.res, 403, 'غير مسموح');
    const body = clean(ctx.body.body, 1500);
    if (!body) return fail(ctx.res, 400, 'الملاحظة فاضية', { body: 'مطلوب' });
    // المقابلات القديمة عندها notes كنص — push عليه كان بيرمي 500
    if (typeof iv.notes === 'string') {
      if (iv.notes.trim() && !iv.publicNotes) iv.publicNotes = iv.notes;
      iv.notes = [];
    }
    iv.notes = iv.notes || [];
    const note = {
      id: store.id('inote'), body: body, authorId: ctx.user.id,
      authorName: ctx.user.name, at: new Date().toISOString()
    };
    iv.notes.push(note);
    store.saveNow();
    send(ctx.res, 201, { note: note });
  }, { auth: true });

  // ---------- مواعيد مقترحة من تقويم صاحب العمل ----------

  route('GET', '/api/employer/interview-slots', async function (ctx) {
    const db = store.get();
    const busy = db.interviews.filter(function (i) {
      return i.employerId === ctx.user.id && i.status === 'scheduled';
    }).map(function (i) { return new Date(i.when).getTime(); });
    const slots = [];
    const now = Date.now();
    for (let d = 1; d <= 5 && slots.length < 8; d++) {
      const day = new Date(now + d * 86400000);
      const dow = day.getDay();
      if (dow === 5 || dow === 6) continue; // الجمعة والسبت
      [10, 12, 14, 16].forEach(function (hour) {
        const t = new Date(day.getFullYear(), day.getMonth(), day.getDate(), hour, 0, 0, 0);
        const taken = busy.some(function (b) { return Math.abs(b - t.getTime()) < 45 * 60000; });
        if (!taken && slots.length < 8) slots.push({ at: t.toISOString(), label: t.toLocaleString('ar-EG-u-nu-latn') });
      });
    }
    send(ctx.res, 200, { slots: slots });
  }, { auth: true });

  // ---------- تصدير iCal ----------

  route('GET', '/api/me/interviews/ical', async function (ctx) {
    const db = store.get();
    const mine = db.interviews.filter(function (i) {
      if (i.status === 'cancelled') return false;
      return ctx.user.role === 'employer' ? i.employerId === ctx.user.id : i.seekerId === ctx.user.id;
    });
    function stamp(iso) {
      return new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    }
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Wazefni//Interviews//AR', 'CALSCALE:GREGORIAN'];
    mine.forEach(function (i) {
      const job = db.jobs.filter(function (j) { return j.id === i.jobId; })[0];
      const other = db.users.filter(function (u) { return u.id === (ctx.user.role === 'employer' ? i.seekerId : i.employerId); })[0];
      const start = new Date(i.when);
      const end = new Date(start.getTime() + (i.durationMin || 30) * 60000);
      lines.push('BEGIN:VEVENT');
      lines.push('UID:' + i.id + '@wazefni');
      lines.push('DTSTAMP:' + stamp(new Date().toISOString()));
      lines.push('DTSTART:' + stamp(start.toISOString()));
      lines.push('DTEND:' + stamp(end.toISOString()));
      lines.push('SUMMARY:' + 'مقابلة — ' + (job ? job.title : 'وظفني'));
      lines.push('DESCRIPTION:' + (other ? 'مع: ' + other.name : '') + (i.link ? ' | ' + i.link : ''));
      lines.push('LOCATION:' + (i.mode === 'onsite' ? (i.location || '') : (i.link || 'أونلاين')));
      lines.push('END:VEVENT');
    });
    lines.push('END:VCALENDAR');
    ctx.res.writeHead(200, {
      'Content-Type': 'text/calendar; charset=utf-8',
      'Content-Disposition': 'attachment; filename="wazefni-interviews.ics"'
    });
    ctx.res.end(lines.join('\r\n'));
  }, { auth: true });

  // ---------- تذكير 24 ساعة ----------

  route('POST', '/api/me/run-interview-reminders', async function (ctx) {
    const db = store.get();
    const created = runReminders(db, notify, ctx.user.id);
    store.saveNow();
    send(ctx.res, 200, { created: created });
  }, { auth: true });

  function runReminders(db, notifyFn, onlyUserId) {
    const now = Date.now();
    let created = 0;
    db.interviews.forEach(function (i) {
      if (i.status !== 'scheduled' || i.remindedAt) return;
      const t = new Date(i.when).getTime();
      if (t - now > 24 * 3600000 || t < now - 3600000) return;
      const job = db.jobs.filter(function (j) { return j.id === i.jobId; })[0];
      const title = job ? job.title : 'الوظيفة';
      [i.seekerId, i.employerId].forEach(function (uid) {
        if (onlyUserId && uid !== onlyUserId) return;
        notifyFn(uid, 'interview', 'فاضل أقل من 24 ساعة على مقابلتك على "' + title + '" — ' + new Date(i.when).toLocaleString('ar-EG-u-nu-latn') + '.', i.applicationId);
        created++;
      });
      i.remindedAt = new Date().toISOString();
    });
    return created;
  }

  // ---------- مؤشرات لوحة صاحب العمل ----------

  route('GET', '/api/employer/insights', async function (ctx) {
    const db = store.get();
    const myJobs = db.jobs.filter(function (j) { return j.employerId === ctx.user.id; });
    const ids = myJobs.map(function (j) { return j.id; });
    const apps = db.applications.filter(function (a) { return ids.indexOf(a.jobId) !== -1; });
    const now = new Date();
    const startThis = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const startLast = new Date(now.getFullYear(), now.getMonth() - 1, 1).getTime();
    const inRange = function (t, from, to) { return t >= from && t < to; };
    const thisMonth = apps.filter(function (a) { return inRange(new Date(a.createdAt).getTime(), startThis, Infinity); }).length;
    const lastMonth = apps.filter(function (a) { return inRange(new Date(a.createdAt).getTime(), startLast, startThis); }).length;

    // متوسط وقت الرد: من إنشاء الطلب لأول تغيير مرحلة
    const responseTimes = [];
    apps.forEach(function (a) {
      const firstMove = (a.timeline || []).filter(function (t) { return t.status !== 'applied'; })[0];
      if (firstMove) responseTimes.push((new Date(firstMove.at) - new Date(a.createdAt)) / 3600000);
    });
    const avgResponseHours = responseTimes.length
      ? Math.round(responseTimes.reduce(function (x, y) { return x + y; }, 0) / responseTimes.length)
      : null;

    // إعلانات عليها متقدمين ومش بيتراجعوا
    const stale = myJobs.filter(function (j) {
      if (j.status !== 'published') return false;
      const jobApps = apps.filter(function (a) { return a.jobId === j.id; });
      if (!jobApps.length) return false;
      return jobApps.some(function (a) {
        return a.status === 'applied' && (Date.now() - new Date(a.createdAt).getTime()) > 3 * 86400000;
      });
    }).map(function (j) {
      const jobApps = apps.filter(function (a) { return a.jobId === j.id; });
      return {
        id: j.id, title: j.title,
        waiting: jobApps.filter(function (a) { return a.status === 'applied'; }).length,
        oldestDays: Math.max.apply(null, jobApps.map(function (a) {
          return Math.floor((Date.now() - new Date(a.createdAt).getTime()) / 86400000);
        }))
      };
    });

    const hired = apps.filter(function (a) { return a.status === 'hired'; }).length;
    send(ctx.res, 200, {
      applicants: { thisMonth: thisMonth, lastMonth: lastMonth, delta: thisMonth - lastMonth },
      avgResponseHours: avgResponseHours,
      responseSampleSize: responseTimes.length,
      staleJobs: stale,
      goal: ctx.user.hiringGoal || null,
      hiredThisMonth: apps.filter(function (a) {
        const hiredAt = (a.timeline || []).filter(function (t) { return t.status === 'hired'; })[0];
        return a.status === 'hired' && hiredAt && new Date(hiredAt.at).getTime() >= startThis;
      }).length,
      hiredTotal: hired,
      interviews: db.interviews.filter(function (i) { return i.employerId === ctx.user.id && i.status === 'scheduled'; }).length
    });
  }, { auth: true });

  route('POST', '/api/employer/goal', async function (ctx) {
    const db = store.get();
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    if (!user) return fail(ctx.res, 404, 'المستخدم غير موجود');
    const n = toNum(ctx.body && ctx.body.monthlyHires, NaN);
    if (!n || n < 1 || n > 100) return fail(ctx.res, 400, 'اكتب هدف بين 1 و100', { monthlyHires: 'غير صحيح' });
    user.hiringGoal = { monthlyHires: Math.round(n), setAt: new Date().toISOString() };
    store.saveNow();
    send(ctx.res, 200, { goal: user.hiringGoal });
  }, { auth: true });

  // ---------- تحليل السيرة الذاتية بقواعد ذكية ----------

  const ACTION_VERBS = ['طورت', 'أدرت', 'بنيت', 'قدت', 'حسنت', 'أطلقت', 'نفذت', 'صممت', 'خفضت', 'زدت', 'أشرفت', 'درّبت', 'حللت', 'أتمتت'];

  route('POST', '/api/me/cv/analyze', async function (ctx) {
    const db = store.get();
    const u = ctx.user;
    const tips = [];
    let score = 0;

    const sections = [
      { key: 'bio', label: 'نبذة تعريفية', ok: !!(u.bio && u.bio.trim().length > 40), weight: 15 },
      { key: 'skills', label: 'مهارات', ok: (u.skills || []).length >= 4, weight: 15 },
      { key: 'experience', label: 'خبرة عملية', ok: (u.experience || []).length >= 1, weight: 20 },
      { key: 'education', label: 'تعليم', ok: (u.education || []).length >= 1, weight: 10 },
      { key: 'certifications', label: 'شهادات', ok: (u.certifications || []).length >= 1, weight: 10 },
      { key: 'links', label: 'روابط مهنية', ok: (u.links || []).length >= 1, weight: 5 },
      { key: 'photo', label: 'صورة شخصية', ok: !!u.avatarFile, weight: 5 },
      { key: 'video', label: 'فيديو تعريفي', ok: !!u.videoUrl, weight: 5 },
      { key: 'title', label: 'مسمى وظيفي واضح', ok: !!(u.title && u.title.trim()), weight: 10 }
    ];
    sections.forEach(function (s) {
      if (s.ok) score += s.weight;
      else tips.push('ناقص: ' + s.label + ' — ضيفه عشان يزود فرصك.');
    });

    const expText = (u.experience || []).map(function (e) { return (e.desc || '') + ' ' + (e.role || ''); }).join(' ');
    const words = expText.split(/\s+/).filter(Boolean).length;
    const verbs = ACTION_VERBS.filter(function (v) { return expText.indexOf(v) !== -1; });
    const numbers = (expText.match(/\d+/g) || []).length;

    if (words < 40) tips.push('وصف الخبرة قصير — اكتب 3-4 سطور لكل وظيفة عن مهامك ونتايجك.');
    if (!verbs.length) tips.push('ابدأ سطور الخبرة بأفعال قوية زي: طورت، أدرت، حسنت، أطلقت.');
    if (numbers < 2) tips.push('ضيف أرقام ملموسة: نسبة زيادة، عدد عملاء، حجم فريق، مدة المشروع.');

    const marketSkills = {};
    db.jobs.filter(function (j) { return j.status === 'published'; }).forEach(function (j) {
      (j.skills || []).forEach(function (s) { marketSkills[s.toLowerCase()] = (marketSkills[s.toLowerCase()] || 0) + 1; });
    });
    const mySkills = (u.skills || []).map(function (s) { return s.toLowerCase(); });
    const missing = Object.keys(marketSkills)
      .sort(function (a, b) { return marketSkills[b] - marketSkills[a]; })
      .filter(function (s) { return mySkills.indexOf(s) === -1; })
      .slice(0, 5);

    if (missing.length) tips.push('مهارات مطلوبة في السوق ومش في ملفك: ' + missing.join('، ') + '.');

    const finalScore = Math.max(0, Math.min(100, score));
    send(ctx.res, 200, {
      score: finalScore,
      grade: finalScore >= 80 ? 'قوية' : finalScore >= 60 ? 'متوسطة' : 'محتاجة شغل',
      sections: sections.map(function (s) { return { label: s.label, ok: s.ok }; }),
      tips: tips,
      stats: { experienceWords: words, actionVerbs: verbs.length, numbers: numbers, skills: mySkills.length },
      missingSkills: missing
    });
  }, { auth: true });

  // دالة مساعدة: تشغيل التذكيرات عند بدء السيرفر
  module.exports.runReminders = function (db, notifyFn) { return runReminders(db, notifyFn, null); };
};
