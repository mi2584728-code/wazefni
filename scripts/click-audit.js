// ============================================================
// click-audit.js — مراجعة كل زرار ولينك بكليك حقيقي (بند المراجعة)
// بيلف على كل صفحة، بيلقط كل عنصر قابل للدوس، بيدوس عليه،
// وبيسجل: اتعمل إيه؟ (تنقل / نافذة / رسالة / تغيير / طلب شبكة / مفيش حاجة)
// وبياخد شاشة لكل عنصر.
//
// التشغيل:
//   BASE=http://localhost:3000 node scripts/click-audit.js
//   BASE=... PAGES=/jobs,/login node scripts/click-audit.js
// المخرجات: /downloads/audit/<page>/<i>-<slug>.png + scripts/click-audit.json
// ============================================================

const puppeteer = require('puppeteer');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE || 'http://localhost:3000';
const OUT_DIR = process.env.SHOTS || '/downloads/audit';
const REPORT = path.join(__dirname, 'click-audit.json');
const MAX_PER_PAGE = parseInt(process.env.MAX_PER_PAGE || '45', 10);
const sleep = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };

// كل صفحة: المسار + الدور المطلوب (null = بدون تسجيل)
const PAGES = [
  { url: '/', role: null },
  { url: '/jobs', role: null },
  { url: '/login', role: null },
  { url: '/register', role: null },
  { url: '/about', role: null },
  { url: '/faq', role: null },
  { url: '/salaries', role: null },
  { url: '/companies', role: null },
  { url: '/me/applications', role: 'seeker' },
  { url: '/me/profile', role: 'seeker' },
  { url: '/me/settings', role: 'seeker' },
  { url: '/me/saved', role: 'seeker' },
  { url: '/me/interviews', role: 'seeker' },
  { url: '/messages', role: 'seeker' },
  { url: '/employer', role: 'employer' },
  { url: '/employer/jobs', role: 'employer' },
  { url: '/employer/applicants', role: 'employer' },
  { url: '/employer/company', role: 'employer' },
  { url: '/employer/interviews', role: 'employer' },
  { url: '/employer/offers', role: 'employer' },
  { url: '/employer/settings', role: 'employer' },
  { url: '/employer/analytics', role: 'employer' },
  { url: '/admin', role: 'admin' },
  { url: '/admin/users', role: 'admin' }
];

function slug(text) {
  return String(text || '').replace(/[^\u0600-\u06FFa-zA-Z0-9]+/g, '-').slice(0, 28) || 'item';
}

const COLLECT = function () {
  const seen = [];
  const nodes = Array.prototype.slice.call(document.querySelectorAll(
    '#main button, #main a[href], #main [role="button"], #main select, #main input[type="checkbox"], ' +
    'header button, header a[href], #tabbar a[href]'
  )).filter(function (x) {
    const r = x.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  });
  const seenSig = {};
  return nodes.map(function (el, i) {
    const rect = el.getBoundingClientRect();
    const text = (el.innerText || el.value || el.getAttribute('aria-label') || el.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
    const sig = el.tagName.toLowerCase() + '|' + (el.getAttribute('href') || '') + '|' + text.slice(0, 25);
    seenSig[sig] = (seenSig[sig] || 0) + 1;
    return {
      i: i,
      sig: sig,
      occ: seenSig[sig] - 1,
      tag: el.tagName.toLowerCase(),
      type: el.getAttribute('type') || '',
      text: text.slice(0, 60),
      href: el.getAttribute('href') || '',
      disabled: !!el.disabled,
      visible: rect.width > 0 && rect.height > 0,
      cls: (el.className || '').toString().slice(0, 60),
      inForm: !!el.closest('form'),
      formHasEmptyRequired: !!el.closest('form') && Array.prototype.some.call(
        el.closest('form').querySelectorAll('[required]'),
        function (f) { return !String(f.value || '').trim(); }
      )
    };
  });
};

function roleFor(url) {
  if (url.indexOf('/admin') === 0) return 'admin';
  if (url.indexOf('/employer') === 0) return 'employer';
  if (url.indexOf('/me/') === 0 || url.indexOf('/messages') === 0) return 'seeker';
  return null;
}

async function main() {
  let pages = PAGES;
  if (process.env.PAGES) {
    pages = process.env.PAGES.split(',').map(function (u) {
      const url = u.trim();
      return { url: url, role: roleFor(url) };
    });
  }
  const only = null;
  const browser = await puppeteer.launch({ headless: 'new', args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  let netCount = 0;
  const consoleErrors = [];
  let page;
  async function freshPage() {
    try { if (page) await page.close(); } catch (e) {}
    page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    await page.evaluateOnNewDocument(function () { window.__WZ_NO_SSE = true; window.__WZ_NO_SW = true; });
    page.on('request', function (r) { if (r.url().indexOf('/api/') !== -1) netCount++; });
    page.on('console', function (m) { if (m.type() === 'error') consoleErrors.push(m.text().slice(0, 160)); });
  }
  await freshPage();

  async function ready() {
    await page.waitForFunction(function () {
      return !document.querySelector('.spinner') && document.querySelector('#main') && document.querySelector('#main').children.length > 0;
    }, { timeout: 20000 }).catch(function () {});
    await sleep(450);
  }

  async function goto(url) {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await page.goto(BASE + url, { waitUntil: 'load', timeout: 45000 });
        await ready();
        return true;
      } catch (e) {
        await sleep(500);
        if (attempt === 1) { try { await freshPage(); } catch (err) {} }
      }
    }
    return false;
  }

  async function loginAs(role) {
    if (!role) return;
    await goto('/login');
    await page.evaluate(function (r) {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      return fetch('/api/auth/demo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' },
        body: JSON.stringify({ role: r }), credentials: 'same-origin'
      }).then(function (x) { return x.status; });
    }, role);
    await sleep(250);
  }

  const report = [];
  let currentRole = 'none';

  for (const spec of pages) {
    if (only && only.indexOf(spec.url) === -1) continue;
    const role = spec.role || null;
    if ((role || 'none') !== currentRole) {
      await loginAs(role);
      currentRole = role || 'none';
    }
    await goto(spec.url).catch(function () { return false; });
    const items = await page.evaluate(COLLECT).catch(function () { return []; });
    const dir = path.join(OUT_DIR, slug(spec.url.replace(/\//g, '_') || 'home'));
    fs.mkdirSync(dir, { recursive: true });

    let skipped = 0;
    for (const item of items.slice(0, MAX_PER_PAGE)) {
      // نفتح الصفحة من جديد قبل كل عنصر: الصفحة بتتعاد بنفس الشكل،
      // فالبصمة بتطابق من غير مشاكل حتى لو العنصر اللي قبله غيّر الصفحة.
      await goto(spec.url).catch(function () { return null; });
      const stamp = async function () {
        return page.evaluate(function (it) {
        const sel = '#main button, #main a[href], #main [role="button"], #main select, #main input[type="checkbox"], header button, header a[href], #tabbar a[href]';
        const nodes = Array.prototype.slice.call(document.querySelectorAll(sel)).filter(function (x) {
          const r = x.getBoundingClientRect();
          return r.width > 0 && r.height > 0;
        });
        document.querySelectorAll('[data-audit-id]').forEach(function (e) { e.removeAttribute('data-audit-id'); });
        const hit = nodes[it.i];
        if (hit) hit.setAttribute('data-audit-id', String(it.i));
        return !!hit;
        }, { i: item.i });
      };
      let stamped = false;
      try {
        stamped = await stamp();
        for (let attempt = 0; !stamped && attempt < 3; attempt++) { await sleep(600); stamped = await stamp(); }
      } catch (e) {
        stamped = false;
      }
      await page.keyboard.press('Escape').catch(function () {});
      const before = await page.evaluate(function (i) {
        const el = document.querySelector('[data-audit-id="' + i + '"]');
        if (!el) return null;
        return {
          url: location.pathname + location.search,
          html: document.getElementById('main').innerHTML.length,
          root: document.documentElement.className + '|' + document.documentElement.dir + '|' + (document.body.className || ''),
          panels: ['notifPanel', 'mobileMenu', 'accountMenu'].map(function (id) {
            const el = document.getElementById(id);
            return el ? (el.hidden ? 'h' : 'v') : '-';
          }).join(''),
          ls: (function () { try { return String(localStorage.length) + ':' + Object.keys(localStorage).map(function (k) { return k + '=' + String(localStorage.getItem(k)).slice(0, 20); }).join(','); } catch (e) { return ''; } })(),
          inputs: Array.prototype.slice.call(document.querySelectorAll('#main input, #main select, #main textarea')).map(function (e) {
            return (e.type || e.tagName) + ':' + (e.type === 'checkbox' || e.type === 'radio' ? e.checked : String(e.value).slice(0, 12));
          }).join('|')
        };
      }, item.i).catch(function () { return null; });
      if (!before) { skipped++; if (process.env.DEBUG_SKIP) console.log('\n  تخطّي: ' + item.tag + ' "' + item.text + '" occ=' + item.occ); continue; }

      netCount = 0;
      consoleErrors.length = 0;
      const clicked = await page.evaluate(function (i) {
        const el = document.querySelector('[data-audit-id="' + i + '"]');
        if (!el) return false;
        el.scrollIntoView({ block: 'center' });
        if (el.tagName === 'SELECT') {
          const other = Array.prototype.slice.call(el.options).find(function (o) { return o.value !== el.value; });
          if (other) {
            el.value = other.value;
            el.dispatchEvent(new Event('change', { bubbles: true }));
            return true;
          }
        }
        el.click();
        return true;
      }, item.i).catch(function () { return false; });
      if (!clicked) { skipped++; if (process.env.DEBUG_SKIP) console.log('\n  مش قادر يدوس: ' + item.tag + ' "' + item.text + '"'); continue; }
      await sleep(650);

      const after = await page.evaluate(function () {
        return {
          url: location.pathname + location.search,
          html: document.getElementById('main') ? document.getElementById('main').innerHTML.length : 0,
          root: document.documentElement.className + '|' + document.documentElement.dir + '|' + (document.body.className || ''),
          panels: ['notifPanel', 'mobileMenu', 'accountMenu'].map(function (id) {
            const el = document.getElementById(id);
            return el ? (el.hidden ? 'h' : 'v') : '-';
          }).join(''),
          ls: (function () { try { return String(localStorage.length) + ':' + Object.keys(localStorage).map(function (k) { return k + '=' + String(localStorage.getItem(k)).slice(0, 20); }).join(','); } catch (e) { return ''; } })(),
          modal: document.querySelectorAll('.modal, [role="dialog"], .sheet, .drawer').length,
          toast: document.querySelectorAll('.toast, .toast-wrap > *, .snackbar').length,
          inputs: Array.prototype.slice.call(document.querySelectorAll('#main input, #main select, #main textarea')).map(function (e) {
            return (e.type || e.tagName) + ':' + (e.type === 'checkbox' || e.type === 'radio' ? e.checked : String(e.value).slice(0, 12));
          }).join('|')
        };
      }).catch(function () { return { url: null, html: -1, root: null, panels: null, ls: null, inputs: null, modal: 0, toast: 0 }; });

      let result = 'noop';
      if (after.url !== before.url) result = 'navigated';
      else if (after.modal > 0) result = 'modal';
      else if (after.toast > 0) result = 'toast';
      else if (after.panels !== before.panels) result = 'panel';
      else if (after.root !== before.root) result = 'style';
      else if (after.ls !== before.ls) result = 'storage';
      else if (after.inputs !== before.inputs) result = 'toggle';
      else if (netCount > 0) result = 'request';
      else if (Math.abs(after.html - before.html) > 40) result = 'dom';
      if (result === 'noop' && item.inForm && item.formHasEmptyRequired) result = 'requires-input';
      if (result === 'noop' && consoleErrors.length) result = 'error';

      const shot = path.join(dir, String(item.i).padStart(2, '0') + '-' + slug(item.text) + '.png');
      await page.screenshot({ path: shot, fullPage: false }).catch(function () {});

      // لو العنصر فتح نافذة: نلف على أزرار النافذة نفسها وندوس عليها
      if (result === 'modal' && process.env.MODALS !== '0') {
        const modalButtons = await page.evaluate(function () {
          const box = document.querySelector('.modal, [role="dialog"], .sheet, .drawer');
          if (!box) return [];
          return Array.prototype.slice.call(box.querySelectorAll('button, a[href]')).map(function (b) {
            return (b.innerText || b.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 40);
          });
        });
        for (let mi = 0; mi < modalButtons.length; mi++) {
          const label = modalButtons[mi];
          if (!label) continue;
          const opened = await page.evaluate(function (i) {
            const el = document.querySelector('[data-audit-id="' + i + '"]');
            if (el) { el.click(); return true; }
            return false;
          }, item.i);
          if (!opened) break;
          await sleep(500);
          const modalBefore = await page.evaluate(function () {
            const box = document.querySelector('.modal, [role="dialog"], .sheet, .drawer');
            return box ? box.innerText.length : 0;
          });
          const clickedInside = await page.evaluate(function (idx) {
            const box = document.querySelector('.modal, [role="dialog"], .sheet, .drawer');
            if (!box) return false;
            const btns = Array.prototype.slice.call(box.querySelectorAll('button, a[href]'));
            if (!btns[idx]) return false;
            btns[idx].click();
            return true;
          }, mi);
          if (!clickedInside) continue;
          await sleep(700);
          const modalAfter = await page.evaluate(function () {
            return {
              stillOpen: !!document.querySelector('.modal, [role="dialog"], .sheet, .drawer'),
              toast: document.querySelectorAll('.toast, .toast-wrap > *, .snackbar').length,
              url: location.pathname,
              len: (function () { const b = document.querySelector('.modal, [role="dialog"], .sheet, .drawer'); return b ? b.innerText.length : 0; })()
            };
          });
          let mres = 'noop';
          if (!modalAfter.stillOpen) mres = 'closed';
          else if (modalAfter.toast > 0) mres = 'toast';
          else if (modalAfter.len !== modalBefore) mres = 'dom';
          const mshot = path.join(dir, String(item.i).padStart(2, '0') + '-modal-' + mi + '-' + slug(label) + '.png');
          await page.screenshot({ path: mshot, fullPage: false }).catch(function () {});
          report.push({
            page: spec.url, role: role || 'guest', i: item.i + '.modal' + mi,
            tag: 'modal-button', text: label, href: '', cls: 'modal', result: mres,
            urlAfter: modalAfter.url, requests: 0, errors: [], shot: mshot
          });
          await page.keyboard.press('Escape').catch(function () {});
          if (modalAfter.url !== spec.url) await goto(spec.url);
        }
      }

      report.push({
        page: spec.url,
        role: role || 'guest',
        i: item.i,
        tag: item.tag,
        text: item.text,
        href: item.href,
        cls: item.cls,
        result: result,
        urlAfter: after.url,
        requests: netCount,
        errors: consoleErrors.slice(0, 2),
        shot: shot
      });
      process.stdout.write('.');
    }
    process.stdout.write(' [' + spec.url + ' ' + items.length + ' عنصر، اتخطّى ' + skipped + ']\n');
  }

  fs.writeFileSync(REPORT, JSON.stringify(report, null, 1));
  const counts = {};
  report.forEach(function (r) { counts[r.result] = (counts[r.result] || 0) + 1; });
  console.log('\nالملخص: ' + JSON.stringify(counts));
  const dead = report.filter(function (r) { return r.result === 'noop' || r.result === 'error'; });
  console.log('عناصر مش شغالة: ' + dead.length);
  dead.forEach(function (d) { console.log('  - ' + d.page + ' | ' + d.tag + ' "' + d.text + '" | ' + d.result + (d.errors.length ? ' | ' + d.errors[0] : '')); });
  await browser.close();
}

main().catch(function (e) { console.error(e); process.exit(1); });
