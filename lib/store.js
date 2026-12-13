// ============================================================
// store.js — التخزين: قاعدة بيانات JSON بسيطة على القرص
// الفكرة: كل البيانات في الذاكرة (كائن واحد)، وكل تعديل بيتحفظ
// على الملف بعد لحظة صغيرة. لو الملف مش موجود (استضافة بتمسح
// القرص) بنزرع بيانات تجريبية من أول تشغيل.
// ============================================================

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sqliteStore = require('./sqlite-store');

const DATA_DIR = process.env.WZ_DATA_DIR || path.join(__dirname, '..', 'data');
const DB_FILE = path.join(DATA_DIR, 'db.json');
const UPLOAD_DIR = path.join(DATA_DIR, 'uploads');

let db = null;
let saveTimer = null;

// ---------- تشفير قاعدة البيانات عند التخزين (بند 457) ----------
const KEY_FILE = path.join(DATA_DIR, '.key');
const ENC_PREFIX = 'WZENC1:';

function encryptionKey() {
  if (process.env.WZ_SECRET) {
    return crypto.createHash('sha256').update(String(process.env.WZ_SECRET)).digest();
  }
  try {
    if (fs.existsSync(KEY_FILE)) {
      return Buffer.from(fs.readFileSync(KEY_FILE, 'utf8').trim(), 'hex');
    }
  } catch (e) { /* تجاهل */ }
  const key = crypto.randomBytes(32);
  try {
    fs.mkdirSync(path.dirname(KEY_FILE), { recursive: true });
    fs.writeFileSync(KEY_FILE, key.toString('hex'), { mode: 0o600 });
  } catch (e) { /* مش قادر أكتب المفتاح */ }
  return key;
}

function encrypt(text) {
  const key = encryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const enc = Buffer.concat([cipher.update(text, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ENC_PREFIX + Buffer.concat([iv, tag, enc]).toString('base64');
}

function decrypt(raw) {
  const key = encryptionKey();
  const buf = Buffer.from(raw.slice(ENC_PREFIX.length), 'base64');
  const iv = buf.slice(0, 12);
  const tag = buf.slice(12, 28);
  const data = buf.slice(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8');
}

function readDbFile() {
  const raw = fs.readFileSync(DB_FILE, 'utf8');
  if (raw.indexOf(ENC_PREFIX) === 0) return decrypt(raw);
  return raw;
}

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
  // لو التخزين على SQLite مفعّل، نقرأ من قاعدة SQLite الأول
  if (sqliteStore.enabled()) {
    try {
      db = sqliteStore.load();
    } catch (err) {
      console.error('تعذر قراءة قاعدة SQLite، رجوع لملف JSON:', err.message);
      db = null;
    }
  }
  if (!db && fs.existsSync(DB_FILE)) {
    try {
      db = JSON.parse(readDbFile());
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
  if (sqliteStore.enabled()) {
    try {
      sqliteStore.save(db);
      return;
    } catch (err) {
      console.error('فشل الحفظ في SQLite، الحفظ في ملف JSON:', err.message);
    }
  }
  const tmp = DB_FILE + '.tmp';
  fs.writeFileSync(tmp, encrypt(JSON.stringify(db)), { mode: 0o600 });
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
