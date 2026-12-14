// كل وحدة JS لازم تتحمّل — القوس الناقص بيكسر الصفحة كلها وnode --check مابيمسكوش.
const puppeteer = require('puppeteer');
const BASE = process.env.BASE || 'http://127.0.0.1:3390';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const FILES = ['core.js', 'i18n-keys.js', 'pages-public.js', 'pages-me.js', 'pages-employer.js', 'pages-admin.js', 'app.js'];
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox'] });
  const p = await b.newPage();
  await p.goto(BASE + '/', { waitUntil: 'domcontentloaded', timeout: 90000 });
  await sleep(1000);
  let bad = 0;
  for (const f of FILES) {
    const r = await p.evaluate(async (file) => { try { await import('/js/' + file + '?v=' + Math.random()); return 'ok'; } catch (e) { return String(e).slice(0, 160); } }, f);
    if (r !== 'ok') { bad++; console.log('✗ ' + f + ': ' + r); } else console.log('✓ ' + f);
  }
  await b.close();
  if (bad) { console.log('\nوحدات مكسورة: ' + bad); process.exit(1); }
  console.log('\nكل الوحدات بتتحمّل.');
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
