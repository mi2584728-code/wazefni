// emp-interviews-deep.js — /employer/interviews: تسريب الملاحظات والتقييم،
// [object Object] على الكارت، فاليديشن التقييم والنوع، تصدير CSV، ملف ics،
// فلتر من غير نتايج، وتعديل التقييم بيفتح القيمة المحفوظة
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3614';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-iv';
const DL = '/tmp/dl-iv';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1400, height: 1000 });
  const c = await p.target().createCDPSession();
  await c.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toast = function () { const e = document.querySelector('#toasts .toast'); return e ? e.innerText.replace(/\s+/g, ' ').trim() : ''; };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const out = {};
  out.api = await p.evaluate(async function () {
    const login = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const list = await window.__j('/api/interviews');
    const ivs = (list.d || {}).interviews || [];
    const first = ivs[0];
    const res = { login: login.s, n: ivs.length, firstId: first ? first.id : null, notesType: first ? typeof first.notes : null, notesValue: first ? String(first.notes).slice(0, 40) : '' };
    if (!first) return res;
    // ملاحظة سرية على مقابلة عندها notes كنص (كانت بترمي 500)
    res.note = await window.__j('/api/interviews/' + first.id + '/notes', { method: 'POST', body: JSON.stringify({ body: 'ملاحظة سرية للتجربة' }) });
    const after = await window.__j('/api/interviews');
    const one = ((after.d || {}).interviews || []).filter(function (x) { return x.id === first.id; })[0] || {};
    res.afterNote = { notesType: typeof one.notes, notes: String(one.notes).slice(0, 40), privateNotes: (one.privateNotes || []).length };
    // فاليديشن التقييم
    res.rating0 = await window.__j('/api/interviews/' + first.id + '/feedback', { method: 'POST', body: JSON.stringify({ rating: 0, comment: 'صفر' }) });
    res.rating9 = await window.__j('/api/interviews/' + first.id + '/feedback', { method: 'POST', body: JSON.stringify({ rating: 9 }) });
    res.ratingTxt = await window.__j('/api/interviews/' + first.id + '/feedback', { method: 'POST', body: JSON.stringify({ rating: 'abc' }) });
    res.rating4 = await window.__j('/api/interviews/' + first.id + '/feedback', { method: 'POST', body: JSON.stringify({ rating: 4, comment: 'كان كويس' }) });
    // النوع الغلط
    const beforeMode = (await window.__j('/api/interviews/' + first.id)).d.interview.mode;
    res.modeBad = await window.__j('/api/interviews/' + first.id, { method: 'PATCH', body: JSON.stringify({ mode: 'telepathy' }) });
    res.modeAfter = (await window.__j('/api/interviews/' + first.id)).d.interview.mode;
    res.modeBefore = beforeMode;
    return res;
  });

  // الواجهة
  await p.goto(BASE + '/employer/interviews', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1000);
  out.ui = await p.evaluate(function () {
    return {
      kpis: Array.prototype.slice.call(document.querySelectorAll('.stat .value')).map(function (x) { return x.innerText.trim(); }),
      cards: document.querySelectorAll('[data-ivjob]').length,
      objectObject: (document.body.innerText.match(/\[object Object\]/g) || []).length,
      icsButtons: document.querySelectorAll('[data-ics]').length,
      count: (document.getElementById('ivCount') || {}).textContent || ''
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // فلتر من غير نتايج
  await p.type('#ivSearch', 'zzzz');
  await sleep(400);
  out.filter = await p.evaluate(function () {
    return {
      shown: (document.getElementById('ivCount') || {}).textContent || '',
      notice: (document.getElementById('ivNoResults') || {}).style.display,
      noticeText: (document.getElementById('ivNoResults') || {}).innerText || ''
    };
  });
  await p.evaluate(function () { const s = document.getElementById('ivSearch'); s.value = ''; s.dispatchEvent(new Event('input')); });
  await sleep(400);
  out.filterCleared = await p.evaluate(function () {
    return { notice: (document.getElementById('ivNoResults') || {}).style.display, shown: (document.getElementById('ivCount') || {}).textContent || '' };
  });

  // تصدير CSV
  await p.click('#ivExport');
  await sleep(1800);
  out.csv = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
  const csvFile = fs.readdirSync(DL).filter(function (f) { return /\.csv$/.test(f); })[0];
  if (csvFile) {
    const head = fs.readFileSync(DL + '/' + csvFile);
    out.csv.bytes = head.length;
    out.csv.head = head.slice(0, 3).toString('hex');
    out.csv.firstLine = head.toString('utf8').split('\r\n')[0].slice(0, 60);
  }
  // فشل التصدير
  const flags = { block: false, blockIv: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.block && /interviews\.csv/.test(r.url())) return r.abort();
    if (flags.blockIv && /\/api\/interviews$/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  await p.click('#ivExport');
  await sleep(1500);
  out.csvFail = await p.evaluate(function () { return { url: location.pathname, toast: window.__toast() }; });
  flags.block = false;

  // ملف التقويم
  await p.evaluate(function () { document.querySelector('[data-ics]').click(); });
  await sleep(1600);
  out.ics = { files: fs.readdirSync(DL), toast: await p.evaluate(function () { return window.__toast(); }) };
  const icsFile = fs.readdirSync(DL).filter(function (f) { return /\.ics$/.test(f); })[0];
  if (icsFile) {
    const txt = fs.readFileSync(DL + '/' + icsFile, 'utf8');
    out.ics.bytes = txt.length;
    out.ics.hasBegin = txt.indexOf('BEGIN:VCALENDAR') !== -1;
  }

  // تعديل التقييم بيفتح القيمة المحفوظة
  await p.evaluate(function () { document.querySelector('[data-feedback]').click(); });
  await sleep(600);
  out.feedbackPrefill = await p.evaluate(function () {
    const sel = document.querySelector('#fbScore');
    const note = document.querySelector('#fbNote');
    return { score: sel ? sel.value : null, note: note ? note.value : null };
  });
  await p.screenshot({ path: SHOTS + '/2-feedback.png', fullPage: false });
  await p.evaluate(function () { const b = document.querySelector('[data-close]'); if (b) b.click(); });
  await sleep(300);

  // فشل تحميل الصفحة
  flags.blockIv = true;
  await p.goto(BASE + '/employer/interviews?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(300);
  out.loadFail = await p.evaluate(function () { return { hasRetry: !!document.getElementById('ivRetry'), text: (document.body.innerText || '').slice(0, 80) }; });
  flags.blockIv = false;

  // الطرف التاني (الباحث) مايشوفش تقييم صاحب العمل ولا الملاحظات السرية
  out.seeker = await p.evaluate(async function () {
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    const list = await window.__j('/api/interviews');
    const ivs = (list.d || {}).interviews || [];
    const one = ivs[0] || {};
    return {
      n: ivs.length,
      rating: one.rating === undefined ? 'undefined' : one.rating,
      feedback: one.feedback === undefined ? 'undefined' : one.feedback,
      notesType: typeof one.notes,
      privateNotes: (one.privateNotes || []).length
    };
  });

  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
