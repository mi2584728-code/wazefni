// ============================================================
// auth.js — تشفير كلمات المرور والجلسات
// كلمة المرور بتتخزن كـ salt + hash باستخدام scrypt (مدمج في Node).
// ============================================================

const crypto = require('crypto');

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 32).toString('hex');
  return salt + ':' + hash;
}

function verifyPassword(password, stored) {
  if (!stored || String(stored).indexOf(':') === -1) return false;
  const parts = String(stored).split(':');
  const salt = parts[0];
  const hash = parts[1];
  const calc = crypto.scryptSync(String(password), salt, 32).toString('hex');
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(calc, 'hex');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function newToken() {
  return crypto.randomBytes(24).toString('hex');
}

module.exports = { hashPassword, verifyPassword, newToken };
