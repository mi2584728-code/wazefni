// messages-deep.js — /messages: عدّاد بصيغة عربية، أعداد الفلاتر، مرفق بيتنزّل،
// فشل فتح محادثة، حظر بيقفل الإرسال، وأكتر من 3 ملفات
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3611';
const SHOTS = process.env.SHOTS || '/downloads/wz-msg';
const DL = '/tmp/dl-msg';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });
for (let i = 1; i <= 4; i++) fs.writeFileSync('/tmp/msg-f' + i + '.txt', 'file ' + i);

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
    window.__toast = function () {
      const list = Array.prototype.slice.call(document.querySelectorAll('.toast, [class*=toast]'));
      return list.map(function (e) { return e.innerText.replace(/\s+/g, ' ').trim(); }).join(' | ');
    };
  });
  await p.goto(BASE + '/login', { waitUntil: 'networkidle2', timeout: 60000 });
  const prep = await p.evaluate(async function () {
    const r = await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'ahmed@example.com', password: 'demo1234' }) });
    let t = await window.__j('/api/threads');
    let threads = (t.d || {}).threads || [];
    if (!threads.length) {
      const apps = await window.__j('/api/me/applications');
      const list = (apps.d || {}).applications || [];
      for (const a of list) {
        const made = await window.__j('/api/threads', { method: 'POST', body: JSON.stringify({ applicationId: a.id }) });
        if (made.s === 201 || made.s === 200) break;
      }
      t = await window.__j('/api/threads');
      threads = (t.d || {}).threads || [];
    }
    return { login: r.s, threads: threads.length, first: threads[0] ? { id: threads[0].id, employer: (threads[0].employer || {}).id } : null };
  });
  const out = { prep: prep };
  if (!prep.first) { console.log(JSON.stringify(out, null, 2)); await b.close(); return; }
  const tid = prep.first.id;

  // مرفق حقيقي في المحادثة (عشان نجرّب التنزيل)
  const made = await p.evaluate(async function (tid) {
    const data = 'data:text/plain;base64,' + btoa('hello attachment');
    return window.__j('/api/threads/' + tid + '/attachments', { method: 'POST', body: JSON.stringify({ body: 'مرفق تجربة', files: [{ name: 'note.txt', type: 'text/plain', data: data }] }) });
  }, tid);
  out.attachMade = made.s;

  // 1) القايمة: العدّاد والفلاتر
  await p.goto(BASE + '/messages', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(700);
  out.list = await p.evaluate(function () {
    return {
      count: (document.querySelector('h1') && document.querySelector('h1').parentElement.querySelector('p').innerText) || '',
      chips: Array.prototype.slice.call(document.querySelectorAll('[data-mfilter]')).map(function (x) { return x.innerText.trim(); }),
      items: document.querySelectorAll('#threadList [data-thread]').length
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // 2) تمييز محادثة → عدد «المميزة» يتحدث
  const starBefore = out.list.chips.slice();
  await p.evaluate(function () { document.querySelector('[data-star]').click(); });
  await sleep(900);
  out.star = await p.evaluate(function (before) {
    return {
      before: before,
      after: Array.prototype.slice.call(document.querySelectorAll('[data-mfilter]')).map(function (x) { return x.innerText.trim(); }),
      toast: window.__toast()
    };
  }, starBefore);

  // 3) فتح محادثة
  await p.goto(BASE + '/messages/' + tid, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(800);
  out.thread = await p.evaluate(function () {
    return {
      url: location.pathname,
      bubbles: document.querySelectorAll('#chatMessages .bubble').length,
      attBtns: document.querySelectorAll('[data-att]').length,
      composer: !!document.querySelector('#msgForm [name=body]'),
      sendDisabled: !!(document.querySelector('#msgForm button[type=submit]') || {}).disabled
    };
  });

  // 4) تنزيل المرفق
  await p.evaluate(function () { document.querySelector('[data-att]').click(); });
  await sleep(1600);
  out.download = await p.evaluate(function () {
    return { url: location.pathname, toast: window.__toast() };
  });
  out.download.files = fs.readdirSync(DL).map(function (f) { return { name: f, size: fs.statSync(DL + '/' + f).size }; });

  // 5) فشل التنزيل: الشاشة تفضل مكانها + توست عربي
  const flags = { block: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.block && /\/api\/messages\/[^/]+\/attachments\//.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.block = true;
  await p.evaluate(function () { document.querySelector('[data-att]').click(); });
  await sleep(1400);
  out.downloadFail = await p.evaluate(function () {
    return { url: location.pathname, toast: window.__toast(), body: (document.body.innerText || '').slice(0, 60) };
  });
  // اعتراض الطلبات يفضل شغال (بـflag مقفول) — إطفاؤه وسط التشغيل بيرمي
  // "Request Interception is not enabled!"
  flags.block = false;

  // 6) أكتر من 3 ملفات: بيقول اللي مش هيتبعت
  await p.evaluate(function () { document.querySelector('#msgForm [name=body]').value = 'تجربة ملفات'; });
  const fi = await p.$('#msgFiles');
  await fi.uploadFile('/tmp/msg-f1.txt', '/tmp/msg-f2.txt', '/tmp/msg-f3.txt', '/tmp/msg-f4.txt');
  await sleep(500);
  out.files = await p.evaluate(function () {
    return { bar: (document.getElementById('attachNames') || {}).innerText || '', visible: (document.getElementById('attachBar') || {}).style.display };
  });

  // 7) محادثة مش موجودة
  await p.goto(BASE + '/messages/thr-nope', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  out.missing = await p.evaluate(function () {
    const panel = document.getElementById('chatPanel');
    return { text: panel ? panel.innerText.replace(/\s+/g, ' ').trim().slice(0, 120) : '', back: !!document.querySelector('#chatPanel a[href="/messages"]') };
  });

  // 8) حظر: البانر + الإرسال مقفول + السيرفر يرفض مرفق
  await p.evaluate(async function (uid) { return window.__j('/api/me/blocks', { method: 'POST', body: JSON.stringify({ userId: uid, reason: 'تجربة' }) }); }, prep.first.employer);
  await p.goto(BASE + '/messages/' + tid, { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  out.blocked = await p.evaluate(function () {
    return {
      banner: (document.getElementById('blockedBanner') || {}).innerText || '',
      inputDisabled: !!(document.querySelector('#msgForm [name=body]') || {}).disabled,
      sendDisabled: !!(document.querySelector('#msgForm button[type=submit]') || {}).disabled
    };
  });
  await p.screenshot({ path: SHOTS + '/2-blocked.png', fullPage: false });
  out.blockedApi = await p.evaluate(async function (tid) {
    const data = 'data:text/plain;base64,' + btoa('blocked');
    return window.__j('/api/threads/' + tid + '/attachments', { method: 'POST', body: JSON.stringify({ body: 'مرفق', files: [{ name: 'x.txt', type: 'text/plain', data: data }] }) });
  }, tid);
  // فك الحظر
  out.unblock = await p.evaluate(async function (uid) { return window.__j('/api/me/blocks/' + uid, { method: 'DELETE' }); }, prep.first.employer);

  // 9) تعليم الكل كمقروء → العدّاد
  await p.goto(BASE + '/messages', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(700);
  await p.evaluate(function () { document.getElementById('readAllMessages').click(); });
  await sleep(1400);
  out.readAll = await p.evaluate(function () {
    return {
      chips: Array.prototype.slice.call(document.querySelectorAll('[data-mfilter]')).map(function (x) { return x.innerText.trim(); }),
      unreadBadge: document.querySelectorAll('#threadList .chip-brand').length,
      toast: window.__toast()
    };
  });
  await p.screenshot({ path: SHOTS + '/3-list-after.png', fullPage: false });

  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
