// ============================================================
// routes-batch10.js — النسخ الاحتياطي وإعدادات العرض:
// نسخة يومية تلقائية من قاعدة البيانات + تنزيل نسخة،
// وإحصاءات سريعة للاستخدام في صفحة الإعدادات.
// ============================================================

module.exports = function register(h) {
  const route = h.route, send = h.send, fail = h.fail;
  const store = h.store, fs = h.fs, path = h.path;

  const BACKUP_DIR = path.join(__dirname, '..', 'data', 'backups');

  function ensureDir() {
    try { fs.mkdirSync(BACKUP_DIR, { recursive: true }); } catch (e) { /* موجودة */ }
  }

  function listBackups() {
    ensureDir();
    try {
      return fs.readdirSync(BACKUP_DIR)
        .filter(function (f) { return /^db-.*\.json$/.test(f); })
        .map(function (f) {
          const st = fs.statSync(path.join(BACKUP_DIR, f));
          return { name: f, size: st.size, at: st.mtime.toISOString() };
        })
        .sort(function (a, b) { return new Date(b.at) - new Date(a.at); });
    } catch (e) { return []; }
  }

  function createBackup() {
    ensureDir();
    const db = store.get();
    const name = 'db-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json';
    fs.writeFileSync(path.join(BACKUP_DIR, name), JSON.stringify(db));
    // نحتفظ بآخر ٧ نسخ بس
    const all = listBackups();
    all.slice(7).forEach(function (b) {
      try { fs.unlinkSync(path.join(BACKUP_DIR, b.name)); } catch (e) { /* تجاهل */ }
    });
    return { name: name, size: JSON.stringify(db).length };
  }

  route('GET', '/api/admin/backups', async function (ctx) {
    send(ctx.res, 200, { backups: listBackups() });
  }, { auth: 'admin' });

  route('POST', '/api/admin/backups', async function (ctx) {
    if ((ctx.user.adminLevel || 'owner') === 'viewer') return fail(ctx.res, 403, 'الصلاحية دي مش متاحة لمستواك');
    const info = createBackup();
    store.audit(ctx.user.id, 'backup_create', 'system', null, info.name);
    store.saveNow();
    send(ctx.res, 201, { backup: info, backups: listBackups() });
  }, { auth: 'admin' });

  route('GET', '/api/admin/backups/:name', async function (ctx) {
    // في وضع الديمو النسخة الاحتياطية فيها كل الإيميلات والهاشات، فممنوع تنزيلها
    if (process.env.WZ_UNMASK_ADMIN !== '1') {
      return fail(ctx.res, 403, 'تنزيل النسخة الاحتياطية مقفول في النسخة التجريبية (فيها بيانات تواصل غير مقنّعة)');
    }
    const name = String(ctx.params.name || '');
    if (!/^db-[\w.\-]+\.json$/.test(name)) return fail(ctx.res, 400, 'اسم ملف غير صحيح');
    const full = path.join(BACKUP_DIR, name);
    if (!fs.existsSync(full)) return fail(ctx.res, 404, 'النسخة غير موجودة');
    ctx.res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Content-Disposition': 'attachment; filename="' + name + '"'
    });
    ctx.res.end(fs.readFileSync(full));
  }, { auth: 'admin' });

  // نسخة يومية تلقائية عند التشغيل (بند ٤٣٦)
  module.exports.dailyBackup = function () {
    try {
      const all = listBackups();
      const today = new Date().toISOString().slice(0, 10);
      if (all.some(function (b) { return b.name.indexOf(today) !== -1; })) return null;
      return createBackup();
    } catch (e) {
      return null;
    }
  };
  module.exports.listBackups = listBackups;
  module.exports.createBackup = createBackup;
};
