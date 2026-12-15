// قبول عرض عمل على نسخة تجريبية: العرض يبقى accepted، والطلب يتحرك لـhired، وصاحب العمل يشوفه.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-offer-accept';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function signIn(browser, role) {
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.goto(base + '/login', { waitUntil: 'networkidle2' });
  await p.evaluate(async r => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: r }) });
  }, role);
  return p;
}

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const seek = await signIn(b, 'seeker');
  const emp = await signIn(b, 'employer');

  const before = await seek.evaluate(async () => {
    const d = await fetch('/api/offers').then(r => r.json());
    const list = d.offers || [];
    const pending = list.filter(o => o.status === 'pending' || o.status === 'sent');
    return { total: list.length, pending: pending.length, first: pending[0] ? { id: pending[0].id, appId: pending[0].applicationId, status: pending[0].status } : null };
  });
  out.push({ step: 'pending-offer-exists', ok: !!before.first, detail: JSON.stringify(before) });
  if (!before.first) {
    fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
    console.log(JSON.stringify(out, null, 1));
    await b.close();
    return;
  }

  await seek.goto(base + '/me/offers', { waitUntil: 'networkidle2' });
  await seek.waitForSelector('#main h1', { visible: true, timeout: 10000 });
  const clicked = await seek.evaluate(id => {
    const btn = document.querySelector('[data-accept="' + id + '"]');
    if (!btn) return false;
    btn.setAttribute('data-test-accept', '1');
    return true;
  }, before.first.id);
  out.push({ step: 'accept-button-present', ok: clicked, detail: 'accept btn=' + clicked });
  if (clicked) {
    await seek.click('[data-test-accept]');
    await sleep(700);
    const yes = await seek.$('[data-yes]');
    if (yes) await yes.click();
    await sleep(2000);
    await seek.screenshot({ path: path.join(shots, '1-after-accept.png') });

    const after = await seek.evaluate(async id => {
      const d = await fetch('/api/offers').then(r => r.json());
      const o = (d.offers || []).find(x => x.id === id);
      return o ? { status: o.status } : null;
    }, before.first.id);
    out.push({ step: 'offer-accepted', ok: !!after && after.status === 'accepted', detail: JSON.stringify(after) });

    const app = await seek.evaluate(async id => {
      const r = await fetch('/api/applications/' + id).then(x => x.json());
      return ((r.application || r).status) || null;
    }, before.first.appId);
    out.push({ step: 'application-hired', ok: app === 'hired', detail: 'app status=' + app });

    const empSees = await emp.evaluate(async id => {
      const d = await fetch('/api/employer/applicants').then(r => r.json());
      const a = (d.applicants || []).find(x => x.id === id);
      return a ? a.status : null;
    }, before.first.appId);
    out.push({ step: 'employer-sees-hired', ok: empSees === 'hired', detail: 'employer view=' + empSees });
  }

  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
