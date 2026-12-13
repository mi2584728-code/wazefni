const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://localhost:3123';
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const routes = ['/jobs', '/companies', '/', '/salaries'];
  for (const r of routes) {
    await p.goto(BASE + r, { waitUntil: 'domcontentloaded' }); await sleep(1800);
    const info = await p.evaluate(() => {
      const txt = document.getElementById('main') ? document.getElementById('main').innerText : document.body.innerText;
      const bad = [];
      const re = /[\u0660-\u0669]/;
      document.querySelectorAll('#main *').forEach(el => {
        if (el.children.length) return;
        const t = (el.textContent || '').trim();
        if (t && re.test(t)) bad.push(t.slice(0, 40));
      });
      const rc = document.getElementById('resultCount');
      return { resultCount: rc ? rc.textContent.trim() : null, arabicIndicInMain: bad.slice(0, 8), count: bad.length };
    });
    console.log(r, JSON.stringify(info));
  }
  const bproc = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bproc && !bproc.killed) bproc.kill('SIGKILL'); } catch (_) {}
})();
