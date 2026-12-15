// me-interviews-deep.js — /me/interviews: عدّاد الفلاتر، حماية التحميل،
// تصدير التقويم (fetch+blob)، قفل التقييم لمقابلة لسه محصلتش، الملاحظات السرية، والعدّاد
// NO_WRITES=1 يمنع أي كتابة (اعتذار/ملاحظة) — للايف
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3673';
const SHOTS = process.env.SHOTS || '/downloads/wz-me-iv';
const NO_WRITES = !!process.env.NO_WRITES;
const DL = process.env.DL || '/tmp/wz-iv-dl';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const checks = [];
function chk(name, pass, detail) {
  checks.push({ name: name, pass: !!pass, detail: detail });
  console.log((pass ? 'PASS ' : 'FAIL ') + name + (detail === undefined ? '' : ' :: ' + JSON.stringify(detail)));
}

(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1000 });
  const cdp = await p.createCDPSession();
  await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL });
  await p.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__toasts = function () {
      return Array.prototype.slice.call(document.querySelectorAll('#toasts .toast')).map(function (e) { return e.innerText.replace(/\s+/g, ' ').trim(); });
    };
    window.__chips = function () {
      const o = {};
      document.querySelectorAll('[data-ivfilter]').forEach(function (x) {
        const m = (x.innerText.match(/\d+/) || [''])[0];
        o[x.getAttribute('data-ivfilter')] = m === '' ? -1 : Number(m);
      });
      return o;
    };
    window.__cards = function () {
      function vis(sel) {
        return Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (c) { return !c.classList.contains('hidden'); });
      }
      return {
        up: vis('#ivUpcoming .card').length,
        past: vis('#ivPast .card').length,
        pastHidden: Array.prototype.slice.call(document.querySelectorAll('#ivPast .card')).filter(function (c) { return c.classList.contains('hidden'); }).length,
        emptyMsg: (document.querySelector('#ivPast .iv-filter-empty') || {}).innerText || ''
      };
    };
  });

  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const meId = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    return ((r.d || {}).user || {}).id || '';
  });
  let list = await p.evaluate(async function () {
    const r = await window.__j('/api/interviews');
    return (r.d.interviews || []).map(function (i) { return { id: i.id, when: i.when, status: i.status, title: i.job ? i.job.title : '' }; });
  });
  console.log('interviews: ' + JSON.stringify(list) + ' me=' + meId);

  // محتاج مقابلة تانية عشان أجرّب الاعتذار وعدّاد «السابقة»
  if (!NO_WRITES && list.length < 2) {
    const c2 = await b.createBrowserContext();
    const q = await c2.newPage();
    await q.evaluateOnNewDocument(function () {
      window.__j = function (u, o) {
        const cc = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
        return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': cc } }, o || {}))
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
      };
    });
    await q.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
    await q.evaluate(async function () {
      await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    });
    const made = await q.evaluate(async function (a) {
      const r = await window.__j('/api/employer/applicants');
      const apps = ((r.d || {}).applicants || []);
      const mine = apps.filter(function (x) { return x.userId === a[0]; })[0];
      if (!mine) return { err: 'no app' };
      const mk = await window.__j('/api/applications/' + mine.id + '/interview', { method: 'POST', body: JSON.stringify({ when: a[1], mode: 'onsite', location: 'المقر الرئيسي — سموحة' }) });
      return { s: mk.s, err: mk.d && mk.d.error, id: mk.d && mk.d.interview && mk.d.interview.id };
    }, [meId, new Date(Date.now() + 2 * 86400000).toISOString()]);
    console.log('second interview: ' + JSON.stringify(made));
    await c2.close();
    list = await p.evaluate(async function () {
      const r = await window.__j('/api/interviews');
      return (r.d.interviews || []).map(function (i) { return { id: i.id, when: i.when, status: i.status, title: i.job ? i.job.title : '' }; });
    });
    console.log('interviews now: ' + JSON.stringify(list));
  }

  await p.goto(BASE + '/me/interviews', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1600);
  const out = { n: list.length, errors: errs };

  // ---- ١) العدّادات: لازم كل رقم يساوي اللي القايمة بتعرضه فعلاً
  out.base = await p.evaluate(function () { return { chips: window.__chips(), cards: window.__cards() }; });
  chk('عدّاد «الجاية» = كروت القسم', out.base.chips.upcoming === out.base.cards.up, out.base);
  await p.evaluate(function () { document.querySelector('[data-ivfilter="past"]').click(); });
  await sleep(400);
  out.pastView = await p.evaluate(function () { return window.__cards(); });
  chk('عدّاد «السابقة» = اللي الفلتر بيعرضه', out.base.chips.past === out.pastView.past, { chip: out.base.chips.past, shown: out.pastView.past });
  await p.evaluate(function () { document.querySelector('[data-ivfilter="cancelled"]').click(); });
  await sleep(400);
  out.cancView = await p.evaluate(function () { return window.__cards(); });
  chk('عدّاد «الملغية» = اللي الفلتر بيعرضه', out.base.chips.cancelled === out.cancView.past, { chip: out.base.chips.cancelled, shown: out.cancView.past });
  await p.screenshot({ path: SHOTS + '/1-interviews.png', fullPage: false });

  // ---- ٢) العدّاد التنازلي: مقابلة بعد ٤٥ ثانية لازم تقول «أقل من دقيقة» مش «بعد 0 دقيقة»
  const soonId = list[0] && list[0].id;
  if (soonId && !NO_WRITES) {
    const soonIso = new Date(Date.now() + 45000).toISOString();
    await p.evaluate(async function (a) {
      await window.__j('/api/interviews/' + a[0], { method: 'PATCH', body: JSON.stringify({ when: a[1] }) });
    }, [soonId, soonIso]);
    await p.goto(BASE + '/me/interviews', { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(1500);
    out.soon = await p.evaluate(function () {
      const c = document.querySelector('#ivUpcoming .card');
      if (!c) return '';
      const cd = c.querySelector('.small.muted.mt-1');
      return cd ? cd.innerText.replace(/\s+/g, ' ').trim() : '';
    });
    chk('العدّاد بيقول «أقل من دقيقة»', out.soon.indexOf('أقل من دقيقة') !== -1, out.soon.slice(-80));
    chk('مفيش «بعد 0 دقيقة»', out.soon.indexOf('0 دقيقة') === -1, out.soon.slice(-80));
    await p.screenshot({ path: SHOTS + '/2-countdown.png', fullPage: false });
    // نرجّع الميعاد
    const backIso = new Date(Date.now() + 3 * 86400000).toISOString();
    await p.evaluate(async function (a) {
      await window.__j('/api/interviews/' + a[0], { method: 'PATCH', body: JSON.stringify({ when: a[1] }) });
    }, [soonId, backIso]);
    await p.goto(BASE + '/me/interviews', { waitUntil: 'networkidle2', timeout: 60000 });
    await sleep(1500);
  }

  // ---- ٣) التقييم مقفول لمقابلة لسه محصلتش
  out.locked = await p.evaluate(function () {
    const b = document.querySelector('#ivUpcoming [data-detail]');
    if (!b) return { noCard: true };
    b.click();
    return null;
  });
  await sleep(900);
  out.locked = await p.evaluate(function () {
    const m = document.querySelector('.modal-backdrop');
    if (!m) return { noModal: true };
    return {
      stars: m.querySelectorAll('[data-star]').length,
      saveFb: !!m.querySelector('#saveFb'),
      lockedText: m.innerText.indexOf('التقييم بيفتح بعد ما المقابلة تخلص') !== -1,
      saveNote: !!m.querySelector('#saveNote')
    };
  });
  chk('نجوم التقييم مخفية لمقابلة جاية', out.locked.stars === 0 && out.locked.saveFb === false, out.locked);
  chk('فيه سطر بيقول التقييم بيفتح امتى', out.locked.lockedText === true, out.locked);
  chk('زرار الملاحظة لسه موجود', out.locked.saveNote === true, out.locked);
  await p.screenshot({ path: SHOTS + '/3-rate-locked.png', fullPage: false });
  await p.evaluate(function () { const c = document.querySelector('.modal-backdrop [data-close]'); if (c) c.click(); });
  await sleep(400);

  // السيرفر كمان بيرفض تقييم مقابلة لسه محصلتش
  if (soonId) {
    out.fbFuture = await p.evaluate(async function (id) {
      const r = await window.__j('/api/interviews/' + id + '/feedback', { method: 'POST', body: JSON.stringify({ rating: 5 }) });
      return { s: r.s, msg: (r.d && r.d.error) || '' };
    }, soonId);
    chk('السيرفر بيرفض تقييم مقابلة جاية', out.fbFuture.s === 400, out.fbFuture);
  }

  // ---- ٤) تصدير التقويم: نجاح بينزّل ملف، وفشل بيطلع توست عربي من غير ما الصفحة تتبدل
  let mode = 'ok';
  await p.setRequestInterception(true);
  p.on('request', function (req) {
    const u = req.url();
    if (mode === 'icsfail' && /\/api\/(me\/interviews\/ical|interviews\/[^/]+\/ics)/.test(u)) {
      return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    }
    if (mode === 'loadfail' && /\/api\/interviews$/.test(u) && req.method() === 'GET') {
      return req.respond({ status: 500, contentType: 'application/json', body: '{"error":"boom"}' });
    }
    req.continue();
  });
  await p.evaluate(function () { const b = document.querySelector('#ivIcal'); if (b) b.click(); });
  await sleep(1800);
  const files1 = fs.readdirSync(DL).filter(function (f) { return /\.ics$/.test(f); });
  out.ics = { files: files1, all: fs.readdirSync(DL), path: p.url().replace(BASE, '') };
  chk('زر iCal نزّل ملف .ics', files1.length > 0, out.ics);
  chk('اسم الملف فيه امتداد .ics', files1.length > 0 && files1.every(function (f) { return /\.ics$/.test(f); }), files1);
  chk('الصفحة ما اتبدلتش بملف خام', /\/me\/interviews$/.test(out.ics.path), out.ics.path);
  await p.evaluate(function () { document.querySelector('[data-moreiv]').click(); });
  await sleep(300);
  await p.evaluate(function () { const b = document.querySelector('[data-ics]'); if (b) b.click(); });
  await sleep(1800);
  const files2 = fs.readdirSync(DL).filter(function (f) { return /\.ics$/.test(f); });
  chk('زر «أضف للتقويم» نزّل ملف تاني', files2.length > files1.length, files2);
  chk('مفيش ملف اسمه download', fs.readdirSync(DL).indexOf('download') === -1, fs.readdirSync(DL));

  mode = 'icsfail';
  await p.evaluate(function () { const b = document.querySelector('#ivIcal'); if (b) b.click(); });
  await sleep(1500);
  out.icsFail = await p.evaluate(function () { return { toasts: window.__toasts(), path: location.pathname }; });
  chk('فشل التصدير: توست عربي', out.icsFail.toasts.some(function (t) { return t.indexOf('ملف التقويم مانزلش') !== -1; }), out.icsFail);
  chk('فشل التصدير: الصفحة زي ما هي', out.icsFail.path === '/me/interviews', out.icsFail.path);
  chk('فشل التصدير: مفيش JSON خام على الشاشة', out.icsFail.toasts.length > 0, out.icsFail);
  await p.screenshot({ path: SHOTS + '/4-ics-fail.png', fullPage: false });
  mode = 'ok';

  // ---- ٥) ملاحظة سرية: بتظهر في مكانها والمودال بيفضل مفتوح، والدبل كليك مايكرّرش
  if (!NO_WRITES) {
    await p.evaluate(function () { const b = document.querySelector('#ivUpcoming [data-detail]'); if (b) b.click(); });
    await sleep(900);
    out.noteBefore = await p.evaluate(function () {
      return { notes: document.querySelectorAll('.modal-backdrop [data-note]').length, hidden: (document.querySelector('.modal-backdrop #ivNotes') || {}).className || 'none' };
    });
    await p.evaluate(function () {
      const t = document.querySelector('.modal-backdrop #noteBody');
      t.value = 'ملاحظة تجربة ' + Date.now();
      t.dispatchEvent(new Event('input', { bubbles: true }));
      const btn = document.querySelector('.modal-backdrop #saveNote');
      btn.click(); btn.click();
    });
    await sleep(1800);
    out.noteAfter = await p.evaluate(function () {
      const m = document.querySelector('.modal-backdrop');
      return {
        open: !!m,
        notes: document.querySelectorAll('.modal-backdrop [data-note]').length,
        hidden: m ? (m.querySelector('#ivNotes') || {}).className || 'none' : '',
        text: m ? (m.querySelector('#ivNotes') || {}).innerText || '' : '',
        cleared: m ? m.querySelector('#noteBody').value : 'x',
        toasts: window.__toasts()
      };
    });
    chk('الملاحظة ظهرت في القايمة', out.noteAfter.notes === out.noteBefore.notes + 1, { before: out.noteBefore, after: out.noteAfter.notes });
    chk('الدبل كليك ما عملش ملاحظة زيادة', out.noteAfter.notes <= out.noteBefore.notes + 1, out.noteAfter.notes);
    chk('المودال فضل مفتوح بعد الحفظ', out.noteAfter.open === true, out.noteAfter.open);
    chk('خانة الملاحظة اتفضّت', out.noteAfter.cleared === '', out.noteAfter.cleared);
    chk('رسالة «اتحفظت»', out.noteAfter.toasts.some(function (t) { return t.indexOf('اتحفظت') !== -1; }), out.noteAfter.toasts);
    await p.screenshot({ path: SHOTS + '/5-note.png', fullPage: false });
    await p.evaluate(function () { const c = document.querySelector('.modal-backdrop [data-close]'); if (c) c.click(); });
    await sleep(300);

    // ---- ٦) اعتذار عن مقابلة: عدّاد «السابقة» ما يعدّهاش والفلتر يخفيها
    const second = list[1] && list[1].id;
    if (second) {
      out.decline = await p.evaluate(async function (id) {
        const r = await window.__j('/api/interviews/' + id + '/respond', { method: 'POST', body: JSON.stringify({ action: 'decline', reason: 'ظرف طارئ في التجربة' }) });
        return { s: r.s, status: r.d && r.d.interview ? r.d.interview.status : '' };
      }, second);
      await p.goto(BASE + '/me/interviews', { waitUntil: 'networkidle2', timeout: 60000 });
      await sleep(1600);
      out.afterDecline = await p.evaluate(function () { return { chips: window.__chips(), cards: window.__cards() }; });
      await p.evaluate(function () { document.querySelector('[data-ivfilter="past"]').click(); });
      await sleep(400);
      out.afterDeclinePast = await p.evaluate(function () { return window.__cards(); });
      await p.evaluate(function () { document.querySelector('[data-ivfilter="cancelled"]').click(); });
      await sleep(400);
      out.afterDeclineCanc = await p.evaluate(function () { return window.__cards(); });
      chk('بعد الاعتذار: «السابقة» ما زادش', out.afterDecline.chips.past === out.base.chips.past, { before: out.base.chips.past, after: out.afterDecline.chips.past });
      chk('بعد الاعتذار: «الملغية» زاد واحد', out.afterDecline.chips.cancelled === out.base.chips.cancelled + 1, { before: out.base.chips.cancelled, after: out.afterDecline.chips.cancelled });
      chk('عدّاد «السابقة» = المعروض', out.afterDecline.chips.past === out.afterDeclinePast.past, { chip: out.afterDecline.chips.past, shown: out.afterDeclinePast.past });
      chk('عدّاد «الملغية» = المعروض', out.afterDecline.chips.cancelled === out.afterDeclineCanc.past, { chip: out.afterDecline.chips.cancelled, shown: out.afterDeclineCanc.past });
      await p.screenshot({ path: SHOTS + '/6-declined.png', fullPage: false });
    }
  }

  // ---- ٧) فشل تحميل الصفحة: كارت عربي وزرار «جرّب تاني» بيرجّع الصفحة
  mode = 'loadfail';
  await p.goto(BASE + '/me/interviews', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(2000);
  out.loadFail = await p.evaluate(function () {
    return { h2: (document.querySelector('main .empty h2') || {}).innerText || '', retry: !!document.getElementById('ivRetry'), body: (document.querySelector('main .empty p') || {}).innerText || '' };
  });
  chk('فشل التحميل: عنوان عربي', out.loadFail.h2.indexOf('مش قادر أجيب مقابلاتك') !== -1, out.loadFail.h2);
  chk('فشل التحميل: زرار «جرّب تاني»', out.loadFail.retry === true, out.loadFail);
  await p.screenshot({ path: SHOTS + '/7-load-fail.png', fullPage: false });
  mode = 'ok';
  await p.evaluate(function () { const b = document.getElementById('ivRetry'); if (b) b.click(); });
  await sleep(1800);
  out.retried = await p.evaluate(function () {
    return { cards: document.querySelectorAll('#ivUpcoming .card').length, retryGone: !document.getElementById('ivRetry'), chips: window.__chips() };
  });
  chk('«جرّب تاني» رجّع الصفحة', out.retried.cards > 0 && out.retried.retryGone, out.retried);
  await p.screenshot({ path: SHOTS + '/8-retried.png', fullPage: false });

  // ---- ٨) باقي التحميلات اللي كان اسمها عربي (كروم بيرميها ويسميها download)
  const dlBefore = fs.readdirSync(DL).length;
  await p.goto(BASE + '/me/cv', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1500);
  await p.evaluate(function () { const b = document.getElementById('docxBtn'); if (b) b.click(); });
  await sleep(2500);
  out.cvDl = fs.readdirSync(DL);
  chk('السيرة Word نزلت بامتداد .docx', out.cvDl.some(function (f) { return /\.docx$/.test(f); }), out.cvDl);
  await p.goto(BASE + '/me/notifications', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(1500);
  await p.evaluate(function () { const b = document.getElementById('notifCsv'); if (b) b.click(); });
  await sleep(2000);
  out.notifDl = fs.readdirSync(DL);
  chk('ملف الاشعارات CSV نزل بامتداد .csv', out.notifDl.some(function (f) { return /\.csv$/.test(f); }), out.notifDl);
  chk('مفيش ملف اسمه download (بعد كل التحميلات)', fs.readdirSync(DL).indexOf('download') === -1, fs.readdirSync(DL));
  chk('عدد الملفات زاد', fs.readdirSync(DL).length >= dlBefore + 2, fs.readdirSync(DL));

  out.errors = errs;
  chk('صفر أخطاء JS', errs.length === 0, errs);
  const bad = checks.filter(function (c) { return !c.pass; });
  console.log('\n== ' + (checks.length - bad.length) + '/' + checks.length + ' PASS ==');
  if (bad.length) console.log('FAILED: ' + bad.map(function (c) { return c.name; }).join(' | '));
  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 1));
  await b.close();
  process.exit(bad.length ? 1 : 0);
})().catch(function (e) { console.error('CRASH ' + e.message); process.exit(2); });
