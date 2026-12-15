// صيد الأزرار الميتة: بندوس كل كنترول ونشوف حصل أي حاجة ولا لأ.
// يشتغل على النسخة التجريبية بس (بيسمح بالكتابة) ومش بيعمل أي حاجة على الموقع الحقيقي.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-dead-buttons';
const routes = (process.env.ROUTES || '/employer/jobs').split(',').map(s => s.trim());
const role = process.env.ROLE || 'employer';
const max = Number(process.env.MAX || 40);
const start = Number(process.env.START || 0);
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const sel = '#main button, #main a[href], #main [role=button], #main summary, #main select';

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  for (const route of routes) {
    let ctx = await browser.createBrowserContext();
    let p = await ctx.newPage();
    const dlDir = fs.mkdtempSync('/tmp/wz-dl-');
    const hook = async () => {
      await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
      const vp = (process.env.VIEWPORT || '1280x900').split('x').map(Number);
      await p.setViewport({ width: vp[0] || 1280, height: vp[1] || 900 });
      try {
        const cdp = await p.createCDPSession();
        await cdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dlDir });
      } catch (e) {}
    };
    await hook();
    await p.goto(base + '/login', { waitUntil: 'networkidle2' });
    await p.evaluate(async role => {
      const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
      await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role }) });
    }, role);
    const go = async () => {
      await p.goto(base + route, { waitUntil: process.env.WAIT_UNTIL || 'networkidle2', timeout: 15000 });
      await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
      await sleep(400);
    };
    await go();
    const items = await p.evaluate(sel => {
      const nodes = [...document.querySelectorAll(sel)].filter(el => el.getClientRects().length);
      const seen = new Map();
      return nodes.map(el => {
        const label = (el.innerText || el.getAttribute('aria-label') || el.title || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 60);
        const sig = [el.localName, el.id, label, el.getAttribute('href')].join('|');
        const n = seen.get(sig) || 0; seen.set(sig, n + 1);
        return { key: sig + '|' + n, label, tag: el.localName, href: el.getAttribute('href') };
      });
    }, sel);
    // START: نقدر نقسّم صفحة كبيرة على أكتر من تشغيل من غير ما نعيد اللي خلص
    for (let i = start; i < Math.min(items.length, start + max); i++) {
      const item = items[i];
      // سياق جديد لكل كنترول: أي ضغطة بتفتح تاب أو بتعمل تنقّل مش هتأثر على اللي بعده
      try { await ctx.close(); } catch (e) {}
      ctx = await browser.createBrowserContext();
      p = await ctx.newPage();
      await hook();
      await p.goto(base + '/login', { waitUntil: 'networkidle2' });
      await p.evaluate(async role => {
        const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
        await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role }) });
      }, role);
      await go();
      const before = await p.evaluate(sel => ({
        url: location.pathname + location.search,
        html: document.getElementById('main').innerHTML.length,
        text: document.getElementById('main').innerText.slice(0, 400)
      }), sel);
      const clicked = await p.evaluate(({ sel, item }) => {
        const nodes = [...document.querySelectorAll(sel)].filter(el => el.getClientRects().length);
        const seen = new Map();
        for (const el of nodes) {
          const label = (el.innerText || el.getAttribute('aria-label') || el.title || el.id || '').trim().replace(/\s+/g, ' ').slice(0, 60);
          const sig = [el.localName, el.id, label, el.getAttribute('href')].join('|');
          const n = seen.get(sig) || 0; seen.set(sig, n + 1);
          if (sig + '|' + n === item.key) { el.setAttribute('data-hunt', '1'); return true; }
        }
        return false;
      }, { sel, item });
      if (!clicked) { out.push({ route, ...item, result: 'gone' }); continue; }
      const kind = await p.$eval('[data-hunt="1"]', el => el.localName === 'select' ? 'select' : (el.getAttribute('target') === '_blank' ? 'newtab' : 'click'));
      if (kind === 'select') {
        const changed = await p.$eval('[data-hunt="1"]', el => {
          const other = [...el.options].find(o => o.value !== el.value);
          if (!other) return false;
          el.value = other.value;
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        });
        await sleep(400);
        out.push({ route, ...item, result: changed ? 'select-changed' : 'select-only-option' });
        continue;
      }
      if (kind === 'newtab') { out.push({ route, ...item, result: 'new-tab-link' }); continue; }
      await p.click('[data-hunt="1"]').catch(() => {});
      await sleep(500);
      let after = null;
      try {
        after = await p.evaluate(() => {
        const vis = el => !!(el && el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
        return {
          url: location.pathname + location.search,
          html: document.getElementById('main').innerHTML.length,
          dialog: [...document.querySelectorAll('.modal,.modal-backdrop,[role=dialog],dialog[open]')].some(vis),
          toast: [...document.querySelectorAll('.toast,.toast-wrap,.snackbar')].some(vis),
          text: document.getElementById('main').innerText.slice(0, 400)
        };
        });
      } catch (e) {
        out.push({ route, ...item, result: 'page-replaced' });
        continue;
      }
      let result = 'nothing';
      const downloaded = fs.readdirSync(dlDir).filter(f => !f.endsWith('.crdownload'));
      if (downloaded.length) { result = 'download'; fs.rmSync(dlDir, { recursive: true, force: true }); fs.mkdirSync(dlDir, { recursive: true }); }
      if (after.url !== before.url) result = 'navigated';
      else if (after.dialog) result = 'dialog';
      else if (after.toast) result = 'toast';
      else if (Math.abs(after.html - before.html) > 40 || after.text !== before.text) result = 'dom-change';
      out.push({ route, ...item, result });
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(shots, 'hunt.json'), JSON.stringify(out, null, 2));
  const dead = out.filter(x => x.result === 'nothing');
  const counts = out.reduce((a, x) => { a[x.result] = (a[x.result] || 0) + 1; return a; }, {});
  console.log(JSON.stringify({ total: out.length, dead: dead.length, counts, deadList: dead.map(d => d.route + ' :: ' + d.label) }, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
