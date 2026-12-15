// me-offers-deep.js — تدقيق /me/offers: عرض بيخلص، تمديد، قبول، توقيع، رفض بسبب، وعرض ملغي
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3611';
const SHOTS = process.env.SHOTS || '/tmp/shots-offers';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });

const day = 86400000;
const emailByUser = {
  'usr-seeker-1': 'ahmed@example.com', 'usr-seeker-2': 'mariam@example.com',
  'usr-seeker-3': 'youssef@example.com', 'usr-seeker-4': 'dina@example.com',
  'usr-seeker-5': 'omar@example.com', 'usr-seeker-6': 'heba@example.com',
  'usr-seeker-7': 'tarek@example.com', 'usr-seeker-8': 'sara@example.com'
};

(async function () {
  const out = {};
  global.__out = out;
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1280, height: 950 });

  await page.evaluateOnNewDocument(function () {
    window.__j = function (u, o) {
      const c = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1] || '';
      return fetch(u, Object.assign({ credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': c } }, o || {}))
        .then(function (r) { return r.json().catch(function () { return {}; }).then(function (d) { return { s: r.status, d: d }; }); });
    };
    window.__login = function (email) {
      return window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: email, password: 'demo1234' }) });
    };
    window.__toast = function () {
      const el = document.querySelector('.toast, [class*=toast]');
      return el ? el.innerText.replace(/\s+/g, ' ') : '';
    };
  });

  await page.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });

  // ---------- تجهيز: صاحب العمل يبعت عروض ----------
  out.setup = await page.evaluate(async function (dayMs, emails) {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const apps = (await window.__j('/api/employer/applicants?sort=score')).d.applicants || [];
    const seen = {};
    const picks = [];
    apps.forEach(function (a) { if (!seen[a.userId]) { seen[a.userId] = 1; picks.push(a); } });
    const future = new Date(Date.now() + 5 * dayMs).toISOString();
    // عرض بيخلص بعد 5 ثواني — بدل ما نعمل عرض منتهي من الأول (السيرفر بيرفض ده صح)
    const soon = new Date(Date.now() + 5000).toISOString();
    const made = [];
    async function mk(a, exp, salary) {
      const r = await window.__j('/api/applications/' + a.id + '/offer', { method: 'POST', body: JSON.stringify({ salary: salary, expiresAt: exp }) });
      return { s: r.s, msg: r.d.message, id: r.d.offer && r.d.offer.id, exp: r.d.offer && r.d.offer.expiresAt, app: a.id, name: a.name, email: a.email, userId: a.userId };
    }
    const o1 = await mk(picks[0], soon, 21000);
    for (let i = 1; i < picks.length && made.length < 2; i++) {
      const r = await mk(picks[i], future, 18000 + i * 1000);
      if (r.s === 201) made.push(r);
    }
    return {
    count: picks.length, o1: o1, made: made,
    o1email: emails[o1.userId] || null,
    madeEmails: made.map(function (m) { return emails[m.userId] || null; })
  };
}, day, emailByUser);
  const o1id = out.setup.o1.id;
  const o2 = out.setup.made[0];
  const o3 = out.setup.made[1];
  await sleep(6000); // العرض الأول بقى منتهي

  // ---------- 1) أحمد/صاحب العرض الأول: العرض المنتهي ----------
  await page.evaluate(function (e) { return window.__login(e); }, out.setup.o1email);
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
  await sleep(700);
  out.expiredCard = await page.evaluate(function (id) {
    const m = document.querySelector('#main');
    const card = Array.prototype.slice.call(m.querySelectorAll('.card')).filter(function (x) { return /منتهي/.test(x.innerText); })[0];
    return {
      sub: (m.querySelector('p.muted') || {}).innerText || '',
      found: !!card,
      cardText: card ? card.innerText.replace(/\s+/g, ' ').slice(0, 220) : '',
      acceptBtn: !!document.querySelector('[data-accept="' + id + '"]'),
      declineBtn: !!document.querySelector('[data-decline="' + id + '"]'),
      signBtn: !!document.querySelector('[data-sign="' + id + '"]'),
      letterBtn: !!document.querySelector('[data-letter="' + id + '"]'),
      hint: card ? (card.innerText.match(/العرض ده انتهى[^\n]*/) || [''])[0] : ''
    };
  }, o1id);
  await page.screenshot({ path: SHOTS + '/1-expired.png' });

  // القبول/التوقيع على عرض منتهي عبر الـAPI (الزرار اللي كان موجود)
  out.expiredApi = await page.evaluate(async function (id) {
    const r1 = await window.__j('/api/offers/' + id + '/respond', { method: 'POST', body: JSON.stringify({ accept: true }) });
    const r2 = await window.__j('/api/offers/' + id + '/sign', { method: 'POST', body: JSON.stringify({ name: 'تجربة', agree: true }) });
    const o = (await window.__j('/api/offers/' + id)).d.offer;
    return { respond: r1.s, respondMsg: r1.d.message, sign: r2.s, signMsg: r2.d.message, status: o && o.status, signed: !!(o && o.signatures && o.signatures.seeker) };
  }, o1id);

  // خطاب العرض لازم يفتح برغم إن العرض منتهي
  await page.evaluate(function (id) { document.querySelector('[data-letter="' + id + '"]').click(); }, o1id);
  await sleep(700);
  out.letter = await page.evaluate(function () {
    const box = document.querySelector('#offerLetter');
    const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
    const close = document.querySelector('[data-close]');
    if (close) close.click();
    return { open: !!box, len: txt.length, head: txt.slice(0, 90) };
  });
  await sleep(400);

  // ---------- 2) صاحب العمل يمدد العرض ----------
  out.extend = await page.evaluate(async function (id) {
    await window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) });
    const r = await window.__j('/api/offers/' + id + '/extend', { method: 'POST', body: JSON.stringify({ days: 7 }) });
    return { status: r.s, msg: r.d.message, newExp: r.d.offer && r.d.offer.expiresAt, before: r.d.before };
  }, o1id);

  // ---------- 3) صاحب العرض: الزراير رجعت، ويقبل بالكليك ----------
  await page.evaluate(function (e) { return window.__login(e); }, out.setup.o1email);
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
  await sleep(700);
  out.afterExtend = await page.evaluate(function (id) {
    const m = document.querySelector('#main');
    return { acceptBtn: !!document.querySelector('[data-accept="' + id + '"]'), hintGone: !/انتهى يوم/.test(m.innerText), sub: (m.querySelector('p.muted') || {}).innerText || '' };
  }, o1id);
  await page.evaluate(function (id) { document.querySelector('[data-accept="' + id + '"]').click(); }, o1id);
  await sleep(500);
  out.acceptConfirm = await page.evaluate(function () {
    const btns = Array.prototype.slice.call(document.querySelectorAll('button'));
    const ok = btns.filter(function (b) { return b.innerText.trim() === 'قبول'; })[0];
    if (!ok) return { found: false };
    ok.click();
    return { found: true };
  });
  await sleep(1200);
  out.afterAccept = await page.evaluate(async function (id) {
    const m = document.querySelector('#main');
    const o = (await window.__j('/api/offers/' + id)).d.offer;
    return {
      toast: window.__toast(), chipAccepted: /مقبول/.test(m.innerText),
      serverStatus: o && o.status, signBtn: !!document.querySelector('[data-sign="' + id + '"]'),
      acceptBtn: !!document.querySelector('[data-accept="' + id + '"]')
    };
  }, o1id);
  await page.screenshot({ path: SHOTS + '/2-accepted.png' });

  // ---------- 4) توقيع العرض المقبول ----------
  await page.evaluate(function (id) { document.querySelector('[data-sign="' + id + '"]').click(); }, o1id);
  await sleep(500);
  out.signModal = await page.evaluate(function () {
    const name = document.querySelector('#signName');
    const agree = document.querySelector('#signAgree');
    return { open: !!name, nameVal: name ? name.value : '', agreeDefault: agree ? agree.checked : null };
  });
  await page.evaluate(function () { document.querySelector('#doSign').click(); });
  await sleep(600);
  out.signNoAgree = await page.evaluate(function () {
    return { toast: window.__toast(), modalOpen: !!document.querySelector('#signAgree') };
  });
  await page.evaluate(function () { document.querySelector('#signAgree').click(); document.querySelector('#doSign').click(); });
  await sleep(1200);
  out.afterSign = await page.evaluate(function (id) {
    const m = document.querySelector('#main');
    return { signedLine: (m.innerText.match(/وقّعت العرض في[^\n]*/) || [''])[0], signBtnGone: !document.querySelector('[data-sign="' + id + '"]'), toast: window.__toast() };
  }, o1id);
  await page.screenshot({ path: SHOTS + '/3-signed.png' });

  // ---------- 5) عرض تاني: رفض بسبب، وصاحب العمل يشوف السبب ----------
  if (o2) {
    await page.evaluate(function (e) { return window.__login(e); }, out.setup.madeEmails[0]);
    await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
    await sleep(700);
    await page.evaluate(function (id) { document.querySelector('[data-decline="' + id + '"]').click(); }, o2.id);
    await sleep(500);
    await page.evaluate(function () { document.querySelector('#declReason').value = 'قبلت عرض تاني'; document.querySelector('#doDecline').click(); });
    await sleep(1200);
    out.declined = await page.evaluate(async function (id) {
      const m = document.querySelector('#main');
      const o = (await window.__j('/api/offers/' + id)).d.offer;
      return { serverStatus: o && o.status, reason: o && o.declineReason, chipDeclined: /مرفوض/.test(m.innerText), signBtnGone: !document.querySelector('[data-sign="' + id + '"]'), toast: window.__toast() };
    }, o2.id);
    out.declinedSign = await page.evaluate(async function (id) {
      const r = await window.__j('/api/offers/' + id + '/sign', { method: 'POST', body: JSON.stringify({ name: 'تجربة', agree: true }) });
      const o = (await window.__j('/api/offers/' + id)).d.offer;
      return { status: r.s, msg: r.d.message, signed: !!(o && o.signatures && o.signatures.seeker) };
    }, o2.id);
    await page.evaluate(function () { return window.__j('/api/auth/demo', { method: 'POST', body: JSON.stringify({ role: 'employer' }) }); });
    await page.goto(BASE + '/employer/offers', { waitUntil: 'networkidle2' });
    await sleep(900);
    await page.evaluate(function (id) { document.querySelector('[data-offer="' + id + '"]').click(); }, o2.id);
    await sleep(700);
    out.empModal = await page.evaluate(function () {
      const box = document.querySelector('[class*=modal]');
      const txt = box ? box.innerText.replace(/\s+/g, ' ') : '';
      return { hasReason: /قبلت عرض تاني/.test(txt), line: (txt.match(/سبب الرفض[^·]{0,60}/) || [''])[0] };
    });
    await page.screenshot({ path: SHOTS + '/4-emp-reason.png' });
    await page.evaluate(function () { const b = document.querySelector('[data-close]'); if (b) b.click(); });
    await sleep(400);
  }

  // ---------- 6) عرض ملغي: مفيش قبول ولا توقيع ----------
  if (o3) {
    out.cancel = await page.evaluate(async function (id) {
      const r = await window.__j('/api/offers/' + id + '/cancel', { method: 'POST', body: JSON.stringify({}) });
      return { status: r.s, msg: r.d.message };
    }, o3.id);
    await page.evaluate(function (e) { return window.__login(e); }, out.setup.madeEmails[1]);
    await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
    await sleep(700);
    out.cancelledUI = await page.evaluate(function (id) {
      const m = document.querySelector('#main');
      return { accept: !!document.querySelector('[data-accept="' + id + '"]'), sign: !!document.querySelector('[data-sign="' + id + '"]'), chipCancelled: /اتلغى/.test(m.innerText), letter: !!document.querySelector('[data-letter="' + id + '"]') };
    }, o3.id);
    out.cancelledApi = await page.evaluate(async function (id) {
      const r1 = await window.__j('/api/offers/' + id + '/respond', { method: 'POST', body: JSON.stringify({ accept: true }) });
      const r2 = await window.__j('/api/offers/' + id + '/sign', { method: 'POST', body: JSON.stringify({ name: 'تجربة', agree: true }) });
      const o = (await window.__j('/api/offers/' + id)).d.offer;
      return { respond: r1.s, respondMsg: r1.d.message, sign: r2.s, signMsg: r2.d.message, status: o && o.status, signed: !!(o && o.signatures && o.signatures.seeker) };
    }, o3.id);
  }

  // ---------- 7) زيرو عروض مستنية: الصيغة ----------
  out.zeroPick = await page.evaluate(async function (cands) {
    for (let i = 0; i < cands.length; i++) {
      await window.__login(cands[i]);
      const r = await window.__j('/api/offers');
      if (r.s === 200 && (r.d.offers || []).length === 0) return cands[i];
    }
    return null;
  }, ['heba@example.com', 'dina@example.com', 'omar@example.com', 'sara@example.com', 'tarek@example.com']);
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
  await sleep(700);
  out.zero = await page.evaluate(function () {
    const m = document.querySelector('#main');
    return { sub: (m.querySelector('p.muted') || {}).innerText || '', empty: !!m.querySelector('.empty') };
  });
  await page.screenshot({ path: SHOTS + '/5-zero.png' });

  // ---------- 8) فشل تحميل خطاب العرض ----------
  await page.evaluate(function (e) { return window.__login(e); }, out.setup.o1email);
  await page.goto(BASE + '/me/offers', { waitUntil: 'networkidle2' });
  await sleep(700);
  await page.setRequestInterception(true);
  page.on('request', function (r) {
    if (/\/api\/offers\/[^/?]+$/.test(r.url())) return r.abort();
    return r.continue();
  });
  await page.evaluate(function (id) { document.querySelector('[data-letter="' + id + '"]').click(); }, o1id);
  await sleep(900);
  out.letterFail = await page.evaluate(function () {
    return { toast: window.__toast(), modal: !!document.querySelector('#offerLetter') };
  });
  await page.setRequestInterception(false);

  fs.writeFileSync(SHOTS + '/result.json', JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out, null, 2));
  await browser.close();
})().catch(function (e) {
  try { console.log('PARTIAL', JSON.stringify(global.__out || {}, null, 2)); } catch (x) {}
  console.error('FAIL', e && e.message); process.exit(1);
});
