const assert = require('node:assert/strict');
const fs = require('node:fs');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3677';
const shots = process.env.SHOTS || '/downloads/wz-emp-settings';
fs.mkdirSync(shots, { recursive: true });
(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  try {
    const p = await b.newPage();
    const errors = [];
    const writes = [];
    let mode = 'load-error';
    let fixture = null;
    p.on('pageerror', e => errors.push(e.message));
    await p.setViewport({width: 390, height: 844});
    await p.setRequestInterception(true);
    const json = (r, status, data) => r.respond({status, contentType: 'application/json', body: JSON.stringify(data)});
    p.on('request', r => {
      const url = new URL(r.url());
      if (url.origin === base && url.pathname === '/api/me/run-alerts') return json(r, 200, {created: 0, skipped: true});
      if (url.origin === base && url.pathname === '/api/me/notification-settings') {
        if (r.method() === 'PATCH') {
          const updates = JSON.parse(r.postData());
          writes.push(updates);
          // Never forward a test preference write, even if run against production.
          if (mode !== 'save-ok' || !fixture) return json(r, 500, {error: 'test error'});
          fixture = {...fixture, ...updates};
          return setTimeout(() => json(r, 200, {settings: fixture}), 650);
        }
        if (mode === 'load-error' || mode === 'save-unverified') return json(r, 503, {});
        if (fixture) return json(r, 200, {settings: fixture});
      }
      return r.continue();
    });
    await p.goto(base + '/login', {waitUntil: 'networkidle2'});
    await p.evaluate(async () => {
      const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
      const result = await fetch('/api/auth/login', {method: 'POST', credentials: 'same-origin', headers: {'Content-Type': 'application/json', 'X-CSRF-Token': csrf}, body: JSON.stringify({email: 'noura@madatech.example', password: 'demo1234'})});
      if (!result.ok) throw new Error('Demo login failed: ' + result.status);
    });
    await p.goto(base + '/employer/settings', {waitUntil: 'domcontentloaded'});
    const shot = n => p.screenshot({path: `${shots}/${n}.png`});
    const ready = x => p.waitForSelector(x, {visible: true, timeout: 10000});
    await ready('#empPrefsRetry');
    await shot('1-load-error');
    mode = 'read-ok';
    await p.click('#empPrefsRetry');
    await ready('#saveEmpPrefs');
    const read = () => p.evaluate(() => ({
      keys: Array.from(document.querySelectorAll('[data-pref]'), e => [e.dataset.pref, e.checked]),
      all: document.querySelector('#allPrefs').checked,
      mixed: document.querySelector('#allPrefs').indeterminate,
      locked: document.querySelector('#allPrefs').disabled,
      disabled: document.querySelector('#saveEmpPrefs').disabled,
      status: document.querySelector('#prefsState').textContent,
      width: document.documentElement.scrollWidth
    }));
    const initial = await read();
    assert.equal(initial.keys.length, 5);
    assert.equal(initial.disabled, true);
    assert.equal(initial.width, 390);
    fixture = Object.fromEntries(initial.keys);
    const first = initial.keys[0][0];
    const pref = `[data-pref="${first}"]`;
    await p.click(pref);
    const edit = await read();
    assert.equal(edit.disabled, false);
    assert.match(edit.status, /لسه ماتحفظتش/);
    await shot('2-unsaved');
    await p.click('#resetEmpPrefs');
    assert.deepEqual((await read()).keys, initial.keys);
    await p.click('#allPrefs');
    const all = await read();
    assert(all.keys.every(([, checked]) => checked === all.all));
    await p.click('#resetEmpPrefs');
    mode = 'save-ok';
    await p.click(pref);
    await p.click('#saveEmpPrefs');
    assert.equal((await read()).locked, true);
    await p.waitForFunction(() => document.querySelector('#prefsState').textContent.includes('آخر حفظ'));
    const committed = await read();
    assert.equal(committed.keys[0][1], !initial.keys[0][1]);
    assert.equal(committed.mixed, committed.keys.some(([, v]) => v) && !committed.all);
    assert.deepEqual(writes[0], {[first]: !initial.keys[0][1]});
    await shot('3-saved-fixture');
    for (const failure of ['save-error', 'save-unverified']) {
      mode = failure;
      await p.click(pref);
      await p.click('#saveEmpPrefs');
      await p.waitForFunction(() => /في مشكلة في الحفظ|مقدرناش نتأكد/.test(document.querySelector('#prefsState').textContent));
      const failed = await read();
      assert.deepEqual(failed.keys, committed.keys);
      assert.match(failed.status, failure === 'save-error' ? /الإعدادات الموجودة دلوقتي/ : /آخر إعدادات اتحقّقنا منها/);
      await shot(failure);
    }
    assert.equal(writes.length, 3);
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({initial, edit, committed, writesIntercepted: writes.length, errors}));
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
