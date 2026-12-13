// ============================================================
// sqlite-store.js — تخزين على SQLite بدل ملف JSON (بند 435)
// بيستخدم وحدة node:sqlite المدمجة في Node 22+ (من غير أي مكتبة خارجية).
// كل مجموعة (users, jobs, ...) ليها جدول خاص بيها، وكل سجل صف واحد.
// لو الوحدة مش متاحة، التطبيق بيرجع تلقائي لملف JSON المشفّر.
// ============================================================

const fs = require('fs');
const path = require('path');

let DatabaseSync = null;
try {
  DatabaseSync = require('node:sqlite').DatabaseSync;
} catch (e) {
  DatabaseSync = null;
}

const DATA_DIR = process.env.WZ_DATA_DIR || path.join(__dirname, '..', 'data');
const DB_PATH = path.join(DATA_DIR, 'wazefni.db');

let handle = null;

function available() {
  return !!DatabaseSync;
}

function enabled() {
  if (process.env.WZ_DB !== 'sqlite') return false;
  return available();
}

function open() {
  if (handle) return handle;
  fs.mkdirSync(DATA_DIR, { recursive: true });
  handle = new DatabaseSync(DB_PATH);
  handle.exec('PRAGMA journal_mode = WAL');
  handle.exec('PRAGMA synchronous = NORMAL');
  handle.exec('CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL)');
  return handle;
}

function tableName(collection) {
  return 'c_' + String(collection).replace(/[^a-zA-Z0-9_]/g, '_');
}

function ensureTable(db, collection) {
  db.exec('CREATE TABLE IF NOT EXISTS ' + tableName(collection) + ' (id TEXT PRIMARY KEY, doc TEXT NOT NULL)');
}

function readMeta(db, key) {
  const row = db.prepare('SELECT v FROM meta WHERE k = ?').get(key);
  return row ? row.v : null;
}

// بيرجع كائن القاعدة كامل، أو null لو مفيش بيانات محفوظة
function load() {
  const db = open();
  const collections = readMeta(db, 'collections');
  if (!collections) return null;
  const names = JSON.parse(collections);
  const out = {};
  names.forEach(function (name) {
    const rows = db.prepare('SELECT doc FROM ' + tableName(name)).all();
    out[name] = rows.map(function (r) { return JSON.parse(r.doc); });
  });
  return out;
}

// بيحفظ القاعدة كاملة: كل مجموعة بتتكتب في جدولها جوه معاملة واحدة
function save(data) {
  const db = open();
  const names = Object.keys(data).filter(function (k) { return Array.isArray(data[k]); });
  const scalars = Object.keys(data).filter(function (k) { return !Array.isArray(data[k]); });

  db.exec('BEGIN');
  try {
    names.forEach(function (name) {
      ensureTable(db, name);
      db.exec('DELETE FROM ' + tableName(name));
      const stmt = db.prepare('INSERT OR REPLACE INTO ' + tableName(name) + ' (id, doc) VALUES (?, ?)');
      data[name].forEach(function (row, i) {
        const key = (row && (row.id || row.key)) || (name + '-' + i);
        stmt.run(String(key), JSON.stringify(row));
      });
    });
    // القيم المفردة (meta وإحصائيات) بتتخزن كـ JSON في جدول meta
    const setMeta = db.prepare('INSERT OR REPLACE INTO meta (k, v) VALUES (?, ?)');
    scalars.forEach(function (k) {
      setMeta.run('scalar:' + k, JSON.stringify(data[k]));
    });
    setMeta.run('collections', JSON.stringify(names));
    setMeta.run('savedAt', new Date().toISOString());
    db.exec('COMMIT');
  } catch (err) {
    try { db.exec('ROLLBACK'); } catch (e2) { /* تجاهل */ }
    throw err;
  }
}

function stats() {
  const db = open();
  const collections = readMeta(db, 'collections');
  if (!collections) return { tables: 0, rows: 0 };
  const names = JSON.parse(collections);
  let rows = 0;
  names.forEach(function (name) {
    const row = db.prepare('SELECT count(*) AS n FROM ' + tableName(name)).get();
    rows += row ? row.n : 0;
  });
  return { tables: names.length, rows: rows };
}

function close() {
  if (handle) { try { handle.close(); } catch (e) { /* تجاهل */ } handle = null; }
}

module.exports = { available, enabled, load, save, stats, close, DB_PATH };
