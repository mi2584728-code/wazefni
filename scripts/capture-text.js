// capture-text.js — بيطبع نص #main لمسارات معيّنة (مقارنة قبل/بعد أي تغيير نصوص)
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/companies').split(',');
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  if (process.env.LOGIN) {
    const [em, pw] = process.env.LOGIN.split(':');
    await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
    await p.waitForSelector('#email', { timeout: 15000 });
    await p.type('#email', em); await p.type('#password', pw);
    await p.click('button[type=submit]'); await sleep(3000);
  }
  for (const r of ROUTES) {
    await p.goto(BASE + r, { waitUntil: 'domcontentloaded' }); await sleep(1600);
    const txt = await p.evaluate(() => document.getElementById('main').innerText.replace(/\s+/g, ' ').trim());
    console.log('### ' + r + '\n' + txt);
    if (process.env.MODAL) {
      // بيدوس أول زرار [data-open] (ملف المتقدم) ويطبع نص المودال — المودال مش جزء من #main
      const btn = await p.$('[data-open]');
      if (!btn) { console.log('### MODAL\nNO BUTTON'); continue; }
      await btn.click();
      await p.waitForSelector('.modal', { timeout: 8000 }).catch(() => null);
      await sleep(700);
      const mtxt = await p.evaluate(() => {
        const m = document.querySelector('.modal');
        return m ? m.innerText.replace(/\s+/g, ' ').trim() : 'NO MODAL';
      });
      console.log('### MODAL\n' + mtxt);
    }
  }
  const bp = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (_) {}
})();
