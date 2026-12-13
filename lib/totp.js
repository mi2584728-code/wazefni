// ============================================================
// totp.js — تحقق بخطوتين (TOTP) بدون مكتبات خارجية
// بيولّد سر Base32 ويتحقق من الكود كل ٣٠ ثانية.
// ============================================================

const crypto = require('crypto');

const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

function base32Encode(buf) {
  let bits = 0, value = 0, out = '';
  for (let i = 0; i < buf.length; i++) {
    value = (value << 8) | buf[i];
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

function base32Decode(str) {
  const clean = String(str).toUpperCase().replace(/[^A-Z2-7]/g, '');
  let bits = 0, value = 0;
  const out = [];
  for (let i = 0; i < clean.length; i++) {
    const idx = ALPHABET.indexOf(clean[i]);
    if (idx === -1) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

function generateSecret(bytes) {
  return base32Encode(crypto.randomBytes(bytes || 20));
}

function hotp(secret, counter) {
  const key = base32Decode(secret);
  const buf = Buffer.alloc(8);
  buf.writeUInt32BE(Math.floor(counter / 0x100000000), 0);
  buf.writeUInt32BE(counter % 0x100000000, 4);
  const hmac = crypto.createHmac('sha1', key).update(buf).digest();
  const offset = hmac[hmac.length - 1] & 0xf;
  const code = ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(code % 1000000).padStart(6, '0');
}

function currentCounter(step) {
  return Math.floor(Date.now() / 1000 / (step || 30));
}

function codeFor(secret, step) {
  return hotp(secret, currentCounter(step));
}

function verify(secret, code, window) {
  const input = String(code || '').replace(/\s/g, '');
  if (!/^\d{6}$/.test(input)) return false;
  const counter = currentCounter();
  const w = window === undefined ? 1 : window;
  for (let i = -w; i <= w; i++) {
    if (hotp(secret, counter + i) === input) return true;
  }
  return false;
}

function otpauthUrl(secret, email, issuer) {
  const label = encodeURIComponent((issuer || 'Wazefni') + ':' + (email || 'user'));
  const params = 'secret=' + secret + '&issuer=' + encodeURIComponent(issuer || 'Wazefni') + '&algorithm=SHA1&digits=6&period=30';
  return 'otpauth://totp/' + label + '?' + params;
}

module.exports = { generateSecret, codeFor, verify, otpauthUrl, base32Encode, base32Decode };
