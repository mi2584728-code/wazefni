// ============================================================
// routes-batch7.js — صفحة الشركة والمتقدمون:
// شعار وصور مكتب وتقييمات ومتابعة ونسخة إنجليزية،
// وتقييم أعمى للمتقدمين.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail, clean = h.clean;
  const store = h.store, notify = h.notify, fs = h.fs, path = h.path;

  function myCompany(db, user) {
    return db.companies.filter(function (c) { return c.id === user.companyId; })[0];
  }

  // الصور بس: قبل كده أي ملف (PDF مثلًا) كان بيتخزن كشعار وبيتعرض كصورة مكسورة
  function sniffImage(buf) {
    if (buf.length < 12) return null;
    if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return '.png';
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return '.jpg';
    if (buf.slice(0, 4).toString('ascii') === 'GIF8') return '.gif';
    if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return '.webp';
    return null;
  }

  function saveImage(file, prefix) {
    if (!file || !file.data) return null;
    const buf = Buffer.from(String(file.data).replace(/^data:[^;]+;base64,/, ''), 'base64');
    if (buf.length > 2 * 1024 * 1024) return null;
    const sniffed = sniffImage(buf);
    if (!sniffed) return null;
    const ext = sniffed;
    const storedName = prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6) + ext;
    fs.writeFileSync(path.join(store.UPLOAD_DIR, storedName), buf);
    return storedName;
  }

  // ---------- شعار الشركة (بند 325) ----------

  route('POST', '/api/employer/company/logo', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const stored = saveImage(ctx.body.logo, 'logo');
    if (!stored) return fail(ctx.res, 400, 'الملف مش صورة صالحة أو أكبر من ٢ ميجا (PNG/JPG/WEBP/GIF)');
    company.logoFile = stored;
    company.updatedAt = new Date().toISOString();
    store.saveNow();
    send(ctx.res, 200, { logoUrl: '/api/company-logo/' + company.id });
  }, { auth: true });

  // شيل الشعار — مفيش طريقة نشيل بيه شعار غلط بعد ما يترفع
  route('DELETE', '/api/employer/company/logo', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    if (!company.logoFile) return fail(ctx.res, 400, 'مفيش شعار أصلاً');
    company.logoFile = null;
    company.updatedAt = new Date().toISOString();
    store.audit(ctx.user.id, 'company_logo_remove', 'company', company.id);
    store.saveNow();
    send(ctx.res, 200, { logoUrl: null });
  }, { auth: true });

  route('GET', '/api/company-logo/:id', async function (ctx) {
    const db = store.get();
    const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
    if (!company || !company.logoFile) return fail(ctx.res, 404, 'مفيش شعار');
    const full = path.join(store.UPLOAD_DIR, company.logoFile);
    if (!fs.existsSync(full)) return fail(ctx.res, 404, 'الملف مش موجود');
    ctx.res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600' });
    ctx.res.end(fs.readFileSync(full));
  });

  // ---------- معرض صور المكتب (بند 326) ----------

  route('POST', '/api/employer/company/photos', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    // ممنوع القص قبل الحلقة: الزيادة عن 6 كانت تختفي قبل ما تتسجل في «ماترفعتش»
    const files = Array.isArray(ctx.body.photos) ? ctx.body.photos.slice(0, 12) : [];
    if (!files.length) return fail(ctx.res, 400, 'مفيش صور');
    company.photos = company.photos || [];
    // كل صورة بتترمي كانت بتختفي بالسكوت — بنرجّع أسماء اللي ماترفعتش
    const skipped = [];
    files.forEach(function (f) {
      const name = clean((f && f.name) || '', 120) || 'صورة';
      if (company.photos.length >= 6) { skipped.push(name); return; }
      const stored = saveImage(f, 'office');
      if (stored) company.photos.push(stored); else skipped.push(name);
    });
    store.saveNow();
    send(ctx.res, 200, {
      photos: company.photos.map(function (p, i) { return '/api/company-photo/' + company.id + '/' + i; }),
      skipped: skipped
    });
  }, { auth: true });

  route('DELETE', '/api/employer/company/photos/:index', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const idx = Number(ctx.params.index);
    if (!company.photos || !company.photos[idx]) return fail(ctx.res, 404, 'الصورة غير موجودة');
    company.photos.splice(idx, 1);
    store.saveNow();
    send(ctx.res, 200, { photos: company.photos.map(function (p, i) { return '/api/company-photo/' + company.id + '/' + i; }) });
  }, { auth: true });

  route('GET', '/api/company-photo/:id/:index', async function (ctx) {
    const db = store.get();
    const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
    const name = company && company.photos ? company.photos[Number(ctx.params.index)] : null;
    if (!name) return fail(ctx.res, 404, 'الصورة غير موجودة');
    const full = path.join(store.UPLOAD_DIR, name);
    if (!fs.existsSync(full)) return fail(ctx.res, 404, 'الملف مش موجود');
    ctx.res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'public, max-age=600' });
    ctx.res.end(fs.readFileSync(full));
  });

  // ---------- تقييمات موظفين سابقين (بند 327) ----------

  route('GET', '/api/companies/:id/reviews', async function (ctx) {
    const db = store.get();
    const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const reviews = db.companyReviews ? db.companyReviews.filter(function (r) { return r.companyId === company.id; }) : [];
    const avg = reviews.length
      ? Math.round((reviews.reduce(function (s, r) { return s + r.rating; }, 0) / reviews.length) * 10) / 10
      : null;
    // توزيع النجوم: كام مراجعة على كل نجمة
    const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    reviews.forEach(function (r) { distribution[r.rating] = (distribution[r.rating] || 0) + 1; });
    const sort = String(ctx.query.sort || 'newest');
    const sorted = reviews.slice().sort(function (a, b) {
      if (sort === 'highest') return (b.rating - a.rating) || (new Date(b.createdAt) - new Date(a.createdAt));
      if (sort === 'lowest') return (a.rating - b.rating) || (new Date(b.createdAt) - new Date(a.createdAt));
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    const mine = ctx.user ? reviews.filter(function (r) { return r.authorId === ctx.user.id; })[0] : null;
    send(ctx.res, 200, {
      reviews: sorted.slice(0, 30).map(function (r) {
        return { id: r.id, rating: r.rating, text: r.text, role: r.role, at: r.createdAt, author: r.authorName, mine: !!(mine && mine.id === r.id) };
      }),
      average: avg, count: reviews.length, distribution: distribution, sort: sort,
      myReviewId: mine ? mine.id : null
    });
  });

  route('POST', '/api/companies/:id/reviews', async function (ctx) {
    const db = store.get();
    if (!db.companyReviews) db.companyReviews = [];
    const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const rating = Math.max(1, Math.min(5, toNum(ctx.body && ctx.body.rating, 0)));
    if (!rating) return fail(ctx.res, 400, 'اختار تقييم من 1 لـ 5', { rating: 'مطلوب' });
    const text = clean(ctx.body.text, 800);
    if (text.length < 10) return fail(ctx.res, 400, 'اكتب تجربتك في 10 حروف على الأقل', { text: 'قصير' });
    const existing = db.companyReviews.filter(function (r) {
      return r.companyId === company.id && r.authorId === ctx.user.id;
    })[0];
    if (existing) return fail(ctx.res, 409, 'انت قيّمت الشركة دي قبل كده');
    const review = {
      id: store.id('rev'), companyId: company.id, authorId: ctx.user.id,
      authorName: ctx.user.name, role: clean(ctx.body.role, 80),
      rating: rating, text: text, createdAt: new Date().toISOString()
    };
    db.companyReviews.push(review);
    store.audit(ctx.user.id, 'company_review', 'company', company.id, rating + '/5');
    store.saveNow();
    send(ctx.res, 201, { review: review });
  }, { auth: true });

  // ---------- متابعة الشركة (بند 328) ----------

  route('POST', '/api/companies/:id/follow', async function (ctx) {
    const db = store.get();
    const company = db.companies.filter(function (c) { return c.id === ctx.params.id; })[0];
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    user.followedCompanies = user.followedCompanies || [];
    if (user.followedCompanies.indexOf(company.id) === -1) user.followedCompanies.push(company.id);
    store.saveNow();
    send(ctx.res, 200, { following: true, count: user.followedCompanies.length });
  }, { auth: true });

  route('DELETE', '/api/companies/:id/follow', async function (ctx) {
    const db = store.get();
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    user.followedCompanies = (user.followedCompanies || []).filter(function (id) { return id !== ctx.params.id; });
    store.saveNow();
    send(ctx.res, 200, { following: false });
  }, { auth: true });

  route('GET', '/api/me/following', async function (ctx) {
    const db = store.get();
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    const ids = user.followedCompanies || [];
    send(ctx.res, 200, {
      companies: ids.map(function (id) {
        const c = db.companies.filter(function (x) { return x.id === id; })[0];
        if (!c) return null;
        return {
          id: c.id, name: c.name, industry: c.industry, city: c.city,
          jobs: db.jobs.filter(function (j) { return j.companyId === c.id && j.status === 'published'; }).length
        };
      }).filter(Boolean)
    });
  }, { auth: true });

  // ---------- النسخة الإنجليزية لصفحة الشركة (بند 329) ----------

  route('PUT', '/api/employer/company/i18n', async function (ctx) {
    const db = store.get();
    const company = myCompany(db, ctx.user);
    if (!company) return fail(ctx.res, 404, 'الشركة غير موجودة');
    company.nameEn = clean(ctx.body.nameEn, 120);
    company.aboutEn = clean(ctx.body.aboutEn, 2000);
    company.industryEn = clean(ctx.body.industryEn, 120);
    store.saveNow();
    send(ctx.res, 200, { company: company });
  }, { auth: true });

  // ---------- التقييم الأعمى للمتقدمين (بند 313) ----------

  route('POST', '/api/employer/blind-screening', async function (ctx) {
    const db = store.get();
    const user = db.users.filter(function (u) { return u.id === ctx.user.id; })[0];
    user.blindScreening = !!ctx.body.enabled;
    store.saveNow();
    send(ctx.res, 200, { blindScreening: user.blindScreening });
  }, { auth: true });

  route('GET', '/api/employer/blind-screening', async function (ctx) {
    send(ctx.res, 200, { blindScreening: ctx.user.blindScreening === true });
  }, { auth: true });

  // ---------- إشعار المتابعين عند نشر إعلان ----------

  module.exports.notifyFollowers = function (db, job, notifyFn) {
    (db.users || []).forEach(function (u) {
      if ((u.followedCompanies || []).indexOf(job.companyId) === -1) return;
      if (u.id === job.employerId) return;
      const company = db.companies.filter(function (c) { return c.id === job.companyId; })[0];
      notifyFn(u.id, 'job', 'شركة "' + (company ? company.name : '') + '" اللي بتتابعها نشرت وظيفة: ' + job.title, job.id);
    });
  };
};
