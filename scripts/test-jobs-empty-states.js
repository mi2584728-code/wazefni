// صفحة الوظائف: بحث بدون نتايج، وزرار المقارنة من غير اختيار — لازم رسالة واضحة مش صفحة فاضية أو زرار ساكت.
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-jobs-empty';
const fs = require('node:fs');
const path = require('node:path');
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const out = [];
  const p = await b.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));

  await p.goto(base + '/jobs', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#jobList .job-card', { visible: true, timeout: 12000 });

  // ١) بحث بدون نتايج
  const inputSel = await p.evaluate(() => {
    const el = [...document.querySelectorAll('#main input[type=search], #main input.input')].find(x => /بحث|search/i.test(x.placeholder || ''));
    if (!el) return null;
    if (!el.id) el.id = 'jobSearchInput';
    return '#' + el.id;
  });
  out.push({ step: 'search-input-found', ok: !!inputSel, detail: String(inputSel) });
  if (inputSel) {
    await p.type(inputSel, 'زززززززز');
    await p.keyboard.press('Enter');
    await sleep(1800);
    const empty = await p.evaluate(() => ({
      list: (document.getElementById('jobList') || {}).innerText || '',
      count: (document.getElementById('resultCount') || {}).textContent || '',
      cards: document.querySelectorAll('#jobList .job-card').length
    }));
    await p.screenshot({ path: path.join(shots, '1-no-results.png') });
    out.push({ step: 'no-results-state', ok: empty.cards === 0 && empty.list.trim().length > 5, detail: JSON.stringify(empty).slice(0, 160) });
  }

  // ٢) مقارنة من غير اختيار
  await p.goto(base + '/jobs', { waitUntil: 'networkidle2' });
  await p.waitForSelector('#jobList .job-card', { visible: true, timeout: 12000 });
  const cmp = await p.evaluate(() => {
    const b2 = [...document.querySelectorAll('#main button')].find(x => /مقارنة/.test(x.textContent || ''));
    if (!b2) return null;
    b2.setAttribute('data-test-cmp', '1');
    return b2.textContent.trim().slice(0, 30);
  });
  out.push({ step: 'compare-button', ok: !!cmp, detail: String(cmp) });
  if (cmp) {
    await p.click('[data-test-cmp]');
    await sleep(900);
    const state = await p.evaluate(() => ({
      toast: (document.getElementById('toasts') || {}).innerText || '',
      modal: !!document.querySelector('.modal, [role=dialog]')
    }));
    await p.screenshot({ path: path.join(shots, '2-compare-empty.png') });
    out.push({ step: 'compare-without-selection-says-so', ok: state.toast.trim().length > 3 || state.modal, detail: JSON.stringify(state).slice(0, 140) });
  }

  out.push({ step: 'no-page-errors', ok: errors.length === 0, detail: errors.slice(0, 2).join(' | ') });
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(out, null, 1));
  console.log(JSON.stringify(out, null, 1));
  await b.close();
})();
