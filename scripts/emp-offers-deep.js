// emp-offers-deep.js — /employer/offers: العرض المنتهي، فلتر «منتهي» وعدّاده،
// تمديد وإلغاء، والحفاظ على الفلتر، وفشل التحميل
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://127.0.0.1:3632';
const SHOTS = process.env.SHOTS || '/downloads/wz-emp-offers';
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
fs.mkdirSync(SHOTS, { recursive: true });
(async function () {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', function (e) { errs.push(e.message); });
  await p.setViewport({ width: 1400, height: 1000 });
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
    await window.__j('/api/auth/login', { method: 'POST', body: JSON.stringify({ email: 'noura@madatech.example', password: 'demo1234' }) });
    const offers = await window.__j('/api/offers');
    const apps = await window.__j('/api/employer/applicants');
    const rows = (apps.d || {}).applicants || [];
    const openOffers = ((offers.d || {}).offers || []).filter(function (o) { return o.status === 'sent'; }).map(function (o) { return o.applicationId; });
    const target = rows.filter(function (a) { return openOffers.indexOf(a.id) === -1; })[0];
    if (!target) return { offers: ((offers.d || {}).offers || []).length, made: null };
    const exp = new Date(Date.now() + 5000).toISOString();
    const made = await window.__j('/api/applications/' + target.id + '/offer', { method: 'POST', body: JSON.stringify({ salary: 12000, expiresAt: exp, notes: 'عرض للتجربة' }) });
    return { offers: ((offers.d || {}).offers || []).length, made: made.s, madeId: made.d && made.d.offer ? made.d.offer.id : null, expiresAt: exp };
  });
  if (!out.api.madeId) { console.log(JSON.stringify(out, null, 2)); await b.close(); return; }

  // نستنى العرض يعدّي ميعاده
  await sleep(6000);
  await p.goto(BASE + '/employer/offers', { waitUntil: 'networkidle2', timeout: 60000 });
  await sleep(900);
  out.ui = await p.evaluate(function () {
    return {
      kpis: Array.prototype.slice.call(document.querySelectorAll('.stat')).map(function (s) { return s.querySelector('.label').innerText + '=' + s.querySelector('.value').innerText; }),
      rows: document.querySelectorAll('#offerRows tr').length,
      chips: Array.prototype.slice.call(document.querySelectorAll('#offerRows .chip')).map(function (x) { return x.innerText.trim(); }),
      filterOptions: Array.prototype.slice.call(document.querySelectorAll('#offerFilter option')).map(function (o) { return o.value + ':' + o.innerText; })
    };
  });
  await p.screenshot({ path: SHOTS + '/1-list.png', fullPage: false });

  // فلتر «منتهي»
  await p.select('#offerFilter', 'expired');
  await sleep(500);
  out.expiredFilter = await p.evaluate(function () { return { rows: document.querySelectorAll('#offerRows tr').length, chips: Array.prototype.slice.call(document.querySelectorAll('#offerRows .chip')).map(function (x) { return x.innerText.trim(); }) }; });
  await p.screenshot({ path: SHOTS + '/2-expired.png', fullPage: false });

  // تمديد العرض (والفلتر يفضل زي ما هو)
  await p.evaluate(function () { document.querySelector('[data-extend-offer]').click(); });
  await sleep(600);
  await p.evaluate(function () { const b = document.querySelector('#doExtend'); if (b) b.click(); });
  await sleep(1800);
  out.extend = await p.evaluate(function () {
    return { toast: window.__toast(), filter: (document.getElementById('offerFilter') || {}).value, rows: document.querySelectorAll('#offerRows tr').length, emptyText: (document.querySelector('#offerRows') || {}).innerText || '' };
  });

  // إلغاء العرض (توست نجاح بلون صح)
  await p.select('#offerFilter', 'all');
  await sleep(400);
  await p.evaluate(function () {
    const b = document.querySelector('[data-cancel-offer]');
    if (b) b.click();
  });
  await sleep(600);
  await p.evaluate(function () { const y = document.querySelector('[data-yes]'); if (y) y.click(); });
  await sleep(1800);
  out.cancel = await p.evaluate(function () {
    const t = document.querySelector('#toasts .toast');
    return { toast: window.__toast(), cls: t ? t.className : '', chips: Array.prototype.slice.call(document.querySelectorAll('#offerRows .chip')).map(function (x) { return x.innerText.trim(); }) };
  });

  // فشل التحميل
  const flags = { blockList: false };
  await p.setRequestInterception(true);
  p.on('request', function (r) {
    if (flags.blockList && /\/api\/offers$/.test(r.url())) return r.abort();
    return r.continue();
  });
  flags.blockList = true;
  await p.goto(BASE + '/employer/offers?x=1', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await sleep(500);
  out.loadFail = await p.evaluate(function () { return { retry: !!document.getElementById('ofRetry'), text: (document.body.innerText || '').slice(0, 60) }; });
  flags.blockList = false;
  out.errors = errs.slice(0, 4);
  console.log(JSON.stringify(out, null, 2));
  await b.close();
})().catch(function (e) { console.error('FAIL', e && e.message); process.exit(1); });
