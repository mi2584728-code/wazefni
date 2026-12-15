// admin-dash-deep.js — تدقيق لوحة الإدارة: الأرقام، التصدير، إعادة الزرع، فشل الإحصائيات، الأقسام الفاضية
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3650';
const SHOTS = process.env.SHOTS || '/tmp/shots-admin';
const DL = process.env.DL || '/tmp/dl-admin';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.mkdirSync(DL, { recursive: true });

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 1000 });
  const client = await page.target().createCDPSession();
  await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('.toast, [class*=toast]'); return e ? e.innerText.replace(/\s+/g, ' ') : ''; };
  });
  await page.goto(BASE + '/login', { waitUntil: 'networkidle2' });
  out.login = await page.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'admin@wazefni.app', password: 'demo1234' }) });
    const st = await window.__j('/api/admin/stats');
    return { s: r.s, role: (r.d.user || {}).role, stats: st.d };
  });

  await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.render = await page.evaluate(function () {
    const m = document.querySelector('#main');
    const kpis = Array.prototype.slice.call(m.querySelectorAll('.kpis .stat')).map(function (s) {
      return { label: (s.querySelector('.label') || {}).innerText, value: (s.querySelector('.value') || {}).innerText, delta: (s.querySelector('.delta') || {}).innerText || '' };
    });
    const cards = Array.prototype.slice.call(m.querySelectorAll('.card')).map(function (c) { return c.innerText.replace(/\s+/g, ' ').slice(0, 70); });
    return {
      kpis: kpis, cards: cards,
      health: (m.querySelectorAll('.card')[2] || {}).innerText ? m.querySelectorAll('.card')[2].innerText.replace(/\s+/g, ' ') : '',
      exportBtn: !!document.getElementById('exportUsersBtn'),
      englishTypeCodes: /(full|part|contract|internship)\b/.test(m.innerText)
    };
  });
  await page.screenshot({ path: SHOTS + '/1-dash.png' });

  // تصدير المستخدمين
  await page.evaluate(function () { document.getElementById('exportUsersBtn').click(); });
  await sleep(1800);
  out.export = {
    toast: await page.evaluate(function () { return window.__toast(); }),
    files: fs.existsSync(DL) ? fs.readdirSync(DL) : [],
    url: page.url()
  };
  const csvFile = (out.export.files || []).filter(function (f) { return /\.csv$/i.test(f); })[0];
  if (csvFile) {
    const txt = fs.readFileSync(DL + '/' + csvFile, 'utf8');
    out.export.head = txt.split('\n')[0].slice(0, 80);
    out.export.lines = txt.split('\n').length;
  }

  // فشل تحميل الإحصائيات + «جرّب تاني»
  const flags = { stats: false, reseed: false };
  await page.setRequestInterception(true);
  page.on('request', function (r) {
    const u = r.url();
    if (flags.stats && /\/api\/admin\/stats/.test(u)) return r.abort();
    if (flags.reseed && /\/api\/admin\/reseed/.test(u)) return r.abort();
    return r.continue();
  });
  flags.stats = true;
  await page.goto(BASE + '/admin', { waitUntil: 'networkidle2' });
  await sleep(800);
  out.statsFail = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { retry: !!document.getElementById('statsRetry'), text: m.innerText.replace(/\s+/g, ' ').slice(0, 80) };
  });
  flags.stats = false;
  await page.evaluate(function () { document.getElementById('statsRetry').click(); });
  await sleep(1200);
  out.statsRetry = await page.evaluate(function () { return { kpis: document.querySelectorAll('.kpis .stat').length }; });

  // فشل إعادة الزرع
  flags.reseed = true;
  await page.evaluate(function () { document.getElementById('reseedBtn').click(); });
  await sleep(500);
  out.reseedConfirm = await page.evaluate(function () {
    const btns = Array.prototype.slice.call(document.querySelectorAll('button'));
    const ok = btns.filter(function (b) { return b.innerText.trim() === 'إعادة الزرع'; })[0];
    if (!ok) return { found: false };
    ok.click();
    return { found: true };
  });
  await sleep(1500);
  out.reseedFail = await page.evaluate(function () {
    return { toast: window.__toast(), disabled: document.getElementById('reseedBtn') ? document.getElementById('reseedBtn').disabled : null };
  });
  flags.reseed = false;

  // إعادة الزرع الحقيقية (داتا محلية بس)
  await page.evaluate(function () { document.getElementById('reseedBtn').click(); });
  await sleep(500);
  await page.evaluate(function () {
    const btns = Array.prototype.slice.call(document.querySelectorAll('button'));
    const ok = btns.filter(function (b) { return b.innerText.trim() === 'إعادة الزرع'; })[0];
    if (ok) ok.click();
  });
  await sleep(2500);
  out.reseedOk = await page.evaluate(function () {
    return { toast: window.__toast(), kpis: document.querySelectorAll('.kpis .stat').length, seededLine: (document.querySelector('#main p.muted') || {}).innerText || '' };
  });
  await page.screenshot({ path: SHOTS + '/2-after-reseed.png' });

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
