#!/usr/bin/env node
// ============================================================
// build-i18n.js — بيبني قاموس الواجهة الإنجليزية (بند ٤٠١)
// ١) بيستخرج كل النصوص العربية من ملفات الواجهة
// ٢) بيترجمها لالإنجليزية (مع كاش على القرص عشان ما يتكررش)
// ٣) بيكتب public/js/i18n-dict.js
// الاستخدام: node scripts/build-i18n.js
// ============================================================

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const JS_DIR = path.join(ROOT, 'public', 'js');
const CACHE_FILE = path.join(__dirname, 'i18n-cache.json');
const OUT_FILE = path.join(JS_DIR, 'i18n-dict.js');
const API = 'https://api.mymemory.translated.net/get';
const SEP = ' ||| ';

function extractStrings() {
  const files = fs.readdirSync(JS_DIR).filter(function (f) { return f.endsWith('.js') && f !== 'i18n-dict.js'; });
  const seen = [];
  const index = new Set();
  files.forEach(function (f) {
    const src = fs.readFileSync(path.join(JS_DIR, f), 'utf8');
    const re = /'([^'\\\n]*[\u0600-\u06FF][^'\\\n]*)'/g;
    let m;
    while ((m = re.exec(src))) {
      const text = m[1].trim();
      if (!text || index.has(text)) continue;
      index.add(text);
      seen.push(text);
    }
  });
  return seen;
}

function loadCache() {
  try { return JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')); } catch (e) { return {}; }
}

function sleep(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }

async function translateBatch(items) {
  const q = items.join(SEP);
  const url = API + '?q=' + encodeURIComponent(q) + '&langpair=ar|en';
  const res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  const data = await res.json();
  if (!data || !data.responseData) throw new Error('رد غير متوقع');
  if (data.quotaFinished) throw new Error('QUOTA');
  const text = String(data.responseData.translatedText || '');
  const parts = text.split(/\s*\|\|\|\s*/);
  if (parts.length !== items.length) throw new Error('عدد الأجزاء مش مطابق: ' + parts.length + '/' + items.length);
  return parts;
}

async function main() {
  const strings = extractStrings();
  const cache = loadCache();
  const todo = strings.filter(function (s) { return !cache[s]; });
  console.log('إجمالي النصوص: ' + strings.length + ' — محتاج ترجمة: ' + todo.length);

  const offline = process.argv.indexOf('--offline') !== -1;
  let quota = offline;
  if (offline) console.log('وضع بدون شبكة: بنكتب القاموس من الكاش فقط');
  for (let i = 0; i < todo.length && !quota; i += 15) {
    const batch = todo.slice(i, i + 15);
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const out = await translateBatch(batch);
        batch.forEach(function (src, k) {
          const tr = String(out[k] || '').trim();
          if (tr && tr !== src) cache[src] = tr;
        });
        break;
      } catch (err) {
        if (err.message === 'QUOTA') { quota = true; console.log('خلصت حصة الترجمة المجانية عند ' + i); break; }
        if (attempt === 2) console.log('فشل جزء عند ' + i + ': ' + err.message);
        else await sleep(1200 * (attempt + 1));
      }
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache, null, 0));
    process.stdout.write('.');
    if (i % 150 === 0 && i) process.stdout.write(' ' + i);
    await sleep(350);
  }
  console.log('');

  const missing = strings.filter(function (s) { return !cache[s]; });
  const lines = ['// قاموس الواجهة الإنجليزية — مولّد آليًا من scripts/build-i18n.js', '// عربي: إنجليزي. الترجمة بتتطبق على النص المعروض بالطول أولًا.', 'export const DICT = {'];
  Object.keys(cache).forEach(function (s) {
    const tr = cache[s];
    if (!tr) return;
    lines.push('  ' + JSON.stringify(s) + ': ' + JSON.stringify(tr) + ',');
  });
  lines.push('};');
  lines.push('');
  lines.push('export const DICT_SIZE = ' + Object.keys(cache).length + ';');
  fs.writeFileSync(OUT_FILE, lines.join('\n'));
  console.log('اتكتب ' + OUT_FILE + ' بعدد ' + (strings.length - missing.length) + ' مدخل');
  if (missing.length) {
    fs.writeFileSync(path.join(__dirname, 'i18n-missing.json'), JSON.stringify(missing, null, 1));
    console.log('ناقص ' + missing.length + ' — اتسجلوا في scripts/i18n-missing.json');
  }
}

main().catch(function (err) { console.error(err); process.exit(1); });
