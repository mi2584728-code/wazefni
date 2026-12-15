// ============================================================
// وظفني / Wazefni — سيرفر التطبيق
// Node.js فقط، بدون أي مكتبات خارجية.
// بيقدم ملفات الواجهة من public/ وكل الـ API من lib/api.js
// ============================================================

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');
const store = require('./lib/store');
const { seed } = require('./lib/seed');
const api = require('./lib/api');
const batch9 = require('./lib/routes-batch9');
const batch10 = require('./lib/routes-batch10');

const PORT = process.env.PORT || 3000;
const PUBLIC_DIR = path.join(__dirname, 'public');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json'
};

// البيانات بتتزرع أول تشغيل أو لو الاستضافة مسحت القرص
store.init(seed);

// كاش بسيط للملفات الثابتة (ETag + gzip)
const assetCache = new Map();

function securityHeaders(res) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
}

function sendFile(req, res, filePath, statusCode) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch (e) {
    return false;
  }
  if (stat.isDirectory()) return false;
  const ext = path.extname(filePath).toLowerCase();
  const type = MIME[ext] || 'application/octet-stream';
  const isAsset = ext !== '.html';
  const etag = '"' + crypto.createHash('sha1').update(filePath + ':' + stat.mtimeMs + ':' + stat.size).digest('hex').slice(0, 16) + '"';

  res.setHeader('Content-Type', type);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', isAsset ? 'public, max-age=300' : 'no-cache');

  if (req.headers['if-none-match'] === etag) {
    res.writeHead(304);
    res.end();
    return true;
  }

  let buf = assetCache.get(filePath);
  if (!buf || buf.mtime !== stat.mtimeMs) {
    buf = { mtime: stat.mtimeMs, data: fs.readFileSync(filePath) };
    assetCache.set(filePath, buf);
  }

  const acceptsGzip = String(req.headers['accept-encoding'] || '').indexOf('gzip') !== -1;
  const compressible = /^(text\/|application\/(json|javascript|manifest))/ .test(type);
  if (acceptsGzip && compressible && buf.data.length > 1024) {
    const gz = zlib.gzipSync(buf.data);
    res.setHeader('Content-Encoding', 'gzip');
    res.setHeader('Vary', 'Accept-Encoding');
    res.writeHead(statusCode || 200);
    res.end(req.method === 'HEAD' ? undefined : gz);
    return true;
  }
  res.setHeader('Content-Length', buf.data.length);
  res.writeHead(statusCode || 200);
  res.end(req.method === 'HEAD' ? undefined : buf.data);
  return true;
}

// حد أعلى لعدد الطلبات لكل IP في الدقيقة (حماية بسيطة)
const rateBuckets = new Map();
const RATE_LIMIT = 900; // طلب في الدقيقة
const RATE_WINDOW = 60000;

function rateLimited(ip) {
  const now = Date.now();
  let bucket = rateBuckets.get(ip);
  if (!bucket || now - bucket.start > RATE_WINDOW) {
    bucket = { start: now, count: 0 };
    rateBuckets.set(ip, bucket);
  }
  bucket.count++;
  if (rateBuckets.size > 5000) rateBuckets.clear();
  return bucket.count > RATE_LIMIT;
}

const server = http.createServer(function (req, res) {
  const started = Date.now();
  const urlObj = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  securityHeaders(res);

  // الـ API الأول
  if (urlObj.pathname.indexOf('/api/') === 0) {
    const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      (req.socket && req.socket.remoteAddress) || 'unknown';
    if (rateLimited(ip)) {
      res.setHeader('Retry-After', '60');
      res.writeHead(429, { 'Content-Type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify({ error: 'طلبات كتير في وقت قصير، استنى دقيقة وحاول تاني' }));
      return;
    }
    api.handle(req, res, urlObj);
    return;
  }

  // robots و sitemap
  if (urlObj.pathname === '/robots.txt') {
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('User-agent: *\nAllow: /\nSitemap: /sitemap.xml\n');
    return;
  }
  if (urlObj.pathname === '/sitemap.xml') {
    const db = store.get();
    const base = 'https://' + (req.headers.host || 'wazefni.onrender.com');
    const jobs = db.jobs.filter(function (j) { return j.status === 'published'; })
      .map(function (j) { return '<url><loc>' + base + '/jobs/' + j.id + '</loc></url>'; }).join('');
    res.writeHead(200, { 'Content-Type': 'application/xml; charset=utf-8' });
    res.end('<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
      '<url><loc>' + base + '/</loc></url>' + jobs + '</urlset>');
    return;
  }

  // مسارات الواجهة (نفس قائمة الراوتر في public/js/app.js)
const SPA_ROUTES = [
  /^\/$/, /^\/jobs$/, /^\/jobs\/[\w-]+$/, /^\/companies$/, /^\/companies\/[\w-]+$/,
  /^\/p\/[\w-]+$/, /^\/compare$/, /^\/s\/[\w-]+$/, /^\/about$/, /^\/terms$/,
  /^\/privacy$/, /^\/salaries$/, /^\/embed\/[\w-]+$/, /^\/login$/, /^\/register$/,
  /^\/me\/(profile|cv|applications|saved|activity|settings|interviews|offers|referrals|notifications)$/, /^\/me\/applications\/[\w-]+$/,
  /^\/messages$/, /^\/messages\/[\w-]+$/,
  /^\/employer$/, /^\/employer\/jobs$/, /^\/employer\/jobs\/new$/, /^\/employer\/jobs\/[\w-]+\/edit$/,
  /^\/employer\/jobs\/[\w-]+\/applicants$/, /^\/employer\/applicants\/[\w-]+$/, /^\/employer\/(applicants|company|report|team|interviews|offers|settings|analytics|compare)$/,
  /^\/admin$/, /^\/admin\/(users|jobs|audit|manage|reports)$/
];

function isSpaRoute(pathname) {
  return SPA_ROUTES.some(function (re) { return re.test(pathname); });
}

// الملفات الثابتة
  let rel = decodeURIComponent(urlObj.pathname);
  if (rel === '/') rel = '/index.html';
  const safeRel = path.normalize(rel).replace(/^(\.\.[\/\\])+/, '');
  const filePath = path.join(PUBLIC_DIR, safeRel);

  if (filePath.indexOf(PUBLIC_DIR) === 0 && sendFile(req, res, filePath)) {
    if (process.env.LOG_REQUESTS) console.log(req.method, rel, Date.now() - started + 'ms');
    return;
  }

  // تسجيل زيارة صفحة (تحليلات الزوار)
  if (req.method === 'GET' && path.extname(safeRel) === '') {
    try {
      const db = store.get();
      const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || (req.socket && req.socket.remoteAddress) || 'unknown';
      batch9.recordVisit(db, ip);
      store.save();
    } catch (e) { /* تجاهل */ }
  }

  // مسارات الواجهة المعروفة بس هي اللي بترجّع الصفحة بحالة 200.
  // أي مسار تاني بيرجّع نفس الواجهة بحالة 404 (والواجهة بتعرض صفحة «مش موجودة»)
  // عشان مسارات زي /docs أو /.git/HEAD أو /IDEAS.md ما تبانش كأنها موجودة.
  if (path.extname(safeRel) === '') {
    const clean = safeRel.replace(/\/+$/, '') || '/';
    if (isSpaRoute(clean)) {
      if (sendFile(req, res, path.join(PUBLIC_DIR, 'index.html'))) return;
    } else {
      try {
        const html = fs.readFileSync(path.join(PUBLIC_DIR, 'index.html'));
        res.writeHead(404, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          'X-Content-Type-Options': 'nosniff'
        });
        res.end(html);
        return;
      } catch (e) { /* لو الملف مش موجود نكمل للـ404 العادي */ }
    }
  }

  res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end('<h1>404 — الصفحة غير موجودة</h1><a href="/">العودة للرئيسية</a>');
});

server.listen(PORT, function () {
  try {
    const backup = batch10.dailyBackup();
    if (backup) console.log('نسخة احتياطية: ' + backup.name);
  } catch (e) { /* تجاهل */ }
  const reminders = api.runBootJobs();
  if (reminders) console.log('تذكيرات مقابلات: ' + reminders);
  // من هنا ورايح: النشر المجدول والتذكيرات على مؤقت، مش على أول قراءة للوظائف
  api.startBackgroundJobs(60000);
  const db = store.get();
  console.log('وظفني شغال على المنفذ ' + PORT);
  console.log('مستخدمين: ' + db.users.length + ' | وظائف: ' + db.jobs.length + ' | طلبات: ' + db.applications.length);
});

// إغلاق نظيف
['SIGTERM', 'SIGINT'].forEach(function (sig) {
  process.on(sig, function () {
    console.log('جاري الإغلاق...');
    store.saveNow();
    server.close(function () { process.exit(0); });
  });
});
