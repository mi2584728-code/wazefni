// الصفحات العامة: حاسبة الرواتب، بحث/فرز الشركات، والملف العام.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3402';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (...a) => console.log(...a);
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  p.on('pageerror', (e) => log('PAGEERROR: ' + String(e).slice(0, 160)));
  // 1) حاسبة الرواتب
  await p.goto(BASE + '/salaries', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await p.waitForFunction(() => document.querySelectorAll('#main input, #main select').length > 0, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(1000);
  const calc = await p.evaluate(() => {
    const ins = [...document.querySelectorAll('#main input')].map((i) => ({ name: i.name || i.id, type: i.type, value: i.value }));
    const outs = (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 12);
    return { inputs: ins.slice(0, 6), head: outs };
  });
  log('حاسبة: ' + JSON.stringify(calc).slice(0, 500));
  // 2) الشركات: بحث وفرز
  await p.goto(BASE + '/companies', { waitUntil: 'domcontentloaded' });
  await p.waitForFunction(() => document.querySelectorAll('#main .card').length > 2, { timeout: 20000, polling: 50 }).catch(() => {});
  await sleep(900);
  const before = await p.evaluate(() => document.querySelectorAll('#main .card').length);
  const search = await p.evaluate(() => { const i = document.querySelector('#main input[type=search], #main input'); return i ? (i.name || i.id || i.placeholder) : null; });
  if (search) {
    await p.click('#main input[type=search], #main input').catch(() => {});
    await p.keyboard.type('مدى');
    await sleep(1500);
  }
  const after = await p.evaluate(() => ({ cards: document.querySelectorAll('#main .card').length, text: (document.getElementById('main') || document.body).innerText.split('\n').filter(Boolean).slice(0, 6) }));
  log('بحث الشركات: قبل=' + before + ' بعد=' + JSON.stringify(after).slice(0, 300));
  // 3) الملف العام
  const profHref = await p.evaluate(async () => {
    const d = await (await fetch('/api/jobs?limit=1', { credentials: 'same-origin' })).json();
    const j = (d.jobs || [])[0];
    return j && j.company ? '/p/' + (j.company.id || '') : null;
  });
  log('رابط ملف عام: ' + profHref);
  await b.close();
})();
