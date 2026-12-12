// ============================================================
// store.js — التخزين: قاعدة بيانات JSON بسيطة على القرص
// الفكرة: كل البيانات في الذاكرة (كائن واحد)، وكل تعديل بيتحفظ
// على الملف بعد لحظة صغيرة. لو الملف مش موجود (استضافة بتمسح
// القرص) بنزرع بيانات تجريبية من أول تشغيل.
// ============================================================

const fs = require('fs');
const path = require('path');

const DATA_DIR = path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

let db = null;
let saveTimer = null;

function emptyDb() {
  return {
    users: [],
    companies: [],
    jobs: [],
    applications: [],
    threads: [],
    messages: [],
    savedSearches: [],
    notifications: [],
    interviews: [],
    blocks: [],
    messageTemplates: [],
    audit: [],
    meta: { seededAt: null, version: 1 }
  };
}

function init(seedFn) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  if (fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'));
    } catch (err) {
      console.error('db.json تالف، إعادة زرع:', err.message);
      db = null;
    }
  }
  if (!db || !Array.isArray(db.users) || db.users.length === 0) {
    db = emptyDb();
    seedFn(db);
    db.meta.seededAt = new Date().toISOString();
    saveNow();
  }
  return db;
}

function get() {
  return db;
}

// حفظ مؤجل: بيجمع كل التعديلات في الكتابة الواحدة
function save() {
  if (saveTimer) return;
  saveTimer = setTimeout(() => {
    saveTimer = null;
    saveNow();
  }, 250);
}

function saveNow() {
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(db));
  fs.renameSync(tmp, DB_FILE);
}

// معرف فريد بسيط: بادئة + وقت + عشوائي
function id(prefix) {
  const t = Date.now().toString(36);
  const r = Math.random().toString(36).slice(2, 8);
  return prefix + '-' + t + r;
}

// سجل التغييرات (من عمل إيه على إيه)
function audit(actorId, action, entity, entityId, extra) {
  db.audit.unshift({
    id: id('aud'),
    actorId: actorId || null,
    action,
    entity,
    entityId: entityId || null,
    extra: extra || null,
    ts: new Date().toISOString()
  });
  if (db.audit.length > 500) db.audit.length = 500;
  save();
}

module.exports = { init, get, save, saveNow, id, audit, DB_FILE, UPLOAD_DIR, emptyDb };
