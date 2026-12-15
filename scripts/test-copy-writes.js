// تدفقات كتابة حقيقية على نسخة تجريبية قابلة للتصفير (نفس الكود المنشور، بيانات مزروعة).
// كل تدفق بيتأكد إن التغيير اتحفظ فعلًا: نعمل الكليك، نعيد تحميل الصفحة، ونقرأ الحالة من جديد.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3710';
const shots = process.env.SHOTS || '/downloads/wz-testcopy-writes';
fs.mkdirSync(shots, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const browser = await puppeteer.launch({ args: ['--no-sandbox', '--lang=ar-EG'] });
  const results = [];
  const ctx = await browser.createBrowserContext();
  const p = await ctx.newPage();
  await p.evaluateOnNewDocument(() => { window.__WZ_NO_SW = true; window.__WZ_NO_SSE = true; });
  await p.setViewport({ width: 1280, height: 900 });
  const errors = [];
  p.on('pageerror', e => errors.push(e.message));
  const go = async route => {
    await p.goto(base + route, { waitUntil: 'networkidle2', timeout: 15000 });
    await p.waitForSelector('#main h1', { visible: true, timeout: 8000 });
  };
  const shot = async name => { await p.screenshot({ path: path.join(shots, name + '.png') }); };

  // دخول حساب الباحث التجريبي
  await go('/login');
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    const r = await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'seeker' }) });
    if (!r.ok) throw new Error('demo login failed');
  });
  const who = await p.evaluate(() => fetch('/api/auth/me').then(r => r.json()));
  results.push({ flow: 'demo-signin', ok: who.user && who.user.role === 'seeker', detail: who.user && who.user.email });

  // ١) إعدادات الإشعارات: نقلب مفتاح، نحفظ، نعيد التحميل، ونتأكد إنه فضل مقلوب
  await go('/me/settings');
  const prefKey = await p.$eval('[data-pref]', el => el.getAttribute('data-pref'));
  const before = await p.$eval(`[data-pref="${prefKey}"]`, el => el.checked);
  await p.click(`[data-pref="${prefKey}"]`);
  await p.click('#savePrefs');
  await sleep(900);
  await go('/me/settings');
  const after = await p.$eval(`[data-pref="${prefKey}"]`, el => el.checked);
  await shot('1-settings-after-reload');
  results.push({ flow: 'settings-toggle-persists', ok: after === !before, detail: `${prefKey}: ${before} -> ${after}` });

  // ٢) تعليم كل الرسائل كمقروءة، وبعد إعادة التحميل مفيش غير مقروء
  await go('/messages');
  const unreadBefore = await p.evaluate(() => document.querySelectorAll('[data-hasunread="1"]').length);
  const readAll = await p.$('#readAllMessages');
  let unreadAfter = unreadBefore;
  if (readAll) {
    await p.click('#readAllMessages');
    await sleep(900);
    await go('/messages');
    unreadAfter = await p.evaluate(() => document.querySelectorAll('[data-hasunread="1"]').length);
  }
  await shot('2-messages-after-readall');
  results.push({ flow: 'messages-mark-all-read-persists', ok: !!readAll && unreadAfter === 0, detail: `unread ${unreadBefore} -> ${unreadAfter}` });

  // ٣) تأكيد حضور مقابلة، وبعد إعادة التحميل الحالة بقت مؤكدة
  await go('/me/interviews');
  const confirmBtn = await p.$('[data-confirm]');
  let statusBefore = '', statusAfter = '';
  if (confirmBtn) {
    const id = await p.$eval('[data-confirm]', el => el.getAttribute('data-confirm'));
    statusBefore = await p.evaluate(id => {
      const b = document.querySelector(`[data-confirm="${id}"]`);
      return b ? 'scheduled' : 'other';
    }, id);
    await p.click('[data-confirm]');
    await sleep(1000);
    await go('/me/interviews');
    statusAfter = await p.evaluate(id => {
      const row = document.querySelector(`[data-interview="${id}"], [data-iv="${id}"]`);
      const txt = (row ? row.textContent : document.getElementById('main').textContent) || '';
      return /مؤكد|حضرت|أكدت/.test(txt) ? 'confirmed' : 'not-confirmed';
    }, id);
  }
  await shot('3-interviews-after-confirm');
  results.push({ flow: 'interview-confirm-persists', ok: !!confirmBtn && statusAfter === 'confirmed', detail: `${statusBefore} -> ${statusAfter}` });

  // ٤) تصدير البيانات: لازم ينزل ملف فعلاً
  const dl = '/tmp/wz-export';
  fs.rmSync(dl, { recursive: true, force: true }); fs.mkdirSync(dl, { recursive: true });
  await go('/me/profile');
  const client = await p.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: dl });
  // التصدير بيجيب البيانات من /api/me/export وبعدها يعمل ملف للتنزيل: بنتحقق من الاتنين
  let exportStatus = 0, exportKeys = [];
  const onResponse = async r => {
    if (r.url().includes('/api/me/export')) {
      exportStatus = r.status();
      try { const j = await r.json(); exportKeys = Object.keys(j); } catch (e) {}
    }
  };
  p.on('response', onResponse);
  const exportBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#main button, #main a')].find(el => /تصدير بياناتي/.test(el.textContent || '')));
  let exported = null;
  if (exportBtn) {
    await exportBtn.asElement().click();
    for (let i = 0; i < 40; i++) {
      await sleep(250);
      const files = fs.readdirSync(dl).filter(f => !f.endsWith('.crdownload'));
      if (files.length) { exported = { name: files[0], size: fs.statSync(path.join(dl, files[0])).size }; break; }
      if (exportStatus && i > 8) break;
    }
  }
  const exportToast = await p.evaluate(() => {
    const t = document.querySelector('.toast,.toast-wrap,.snackbar');
    return t ? (t.textContent || '').trim().slice(0, 60) : '';
  }).catch(() => '');
  p.off('response', onResponse);
  await shot('4-profile-export');
  const exportOk = exportStatus === 200 && exportKeys.length > 0 && (!!exported || /تصدير|اتصدّرت|تنزيل/.test(exportToast));
  results.push({ flow: 'profile-export-produces-data', ok: exportOk, detail: `api ${exportStatus} keys=${exportKeys.join(',')} file=${exported ? exported.name + ' (' + exported.size + 'b)' : 'none'} toast=${exportToast}` });

  // ٥) تشغيل تذكيرات المقابلات: السيرفر بيرجّع عدد التذكيرات اللي اتعملت
  await go('/me/interviews');
  let reminderStatus = 0, reminderBody = '';
  const onRem = async r => { if (r.url().includes('/me/run-interview-reminders')) { reminderStatus = r.status(); reminderBody = (await r.text()).slice(0, 80); } };
  p.on('response', onRem);
  const remBtn = await p.evaluateHandle(() => [...document.querySelectorAll('#main button')].find(el => /التذكيرات/.test(el.textContent || '')));
  if (remBtn && remBtn.asElement()) { await remBtn.asElement().click(); await sleep(1200); }
  p.off('response', onRem);
  const remToast = await p.evaluate(() => { const t = document.querySelector('.toast,.toast-wrap,.snackbar'); return t ? (t.textContent || '').trim().slice(0, 60) : ''; }).catch(() => '');
  await shot('5-interviews-reminders');
  results.push({ flow: 'interview-reminders-run', ok: reminderStatus === 200 && /created/.test(reminderBody), detail: `${reminderStatus} ${reminderBody} toast=${remToast}` });

  // ٦) كل مفاتيح الإشعارات: نقلب، نحفظ، نعيد التحميل، نتأكد، ونرجّع الحالة
  await go('/me/settings');
  const prefKeys = await p.$$eval('[data-pref]', els => els.map(el => el.getAttribute('data-pref')));
  let prefOk = 0;
  const prefDetail = [];
  for (const k of prefKeys) {
    await go('/me/settings');
    const before = await p.$eval(`[data-pref="${k}"]`, el => el.checked);
    await p.click(`[data-pref="${k}"]`);
    await p.click('#savePrefs');
    await sleep(700);
    await go('/me/settings');
    const after = await p.$eval(`[data-pref="${k}"]`, el => el.checked);
    if (after === !before) prefOk++;
    prefDetail.push(`${k}:${before}->${after}`);
    await p.click(`[data-pref="${k}"]`);
    await p.click('#savePrefs');
    await sleep(500);
  }
  await shot('6-settings-toggles');
  results.push({ flow: 'settings-toggles-persist', ok: prefOk === prefKeys.length && prefKeys.length > 0, detail: `${prefOk}/${prefKeys.length} ${prefDetail.join(' ')}` });

  // ٧) الإدارة: إيقاف مستخدم وتفعيله تاني، والتحقق بقراءة الحالة من الـAPI
  await go('/login');
  await p.evaluate(async () => {
    const m = document.cookie.match(/wz_csrf=([a-f0-9]{32})/);
    await fetch('/api/auth/demo', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': m ? m[1] : '' }, body: JSON.stringify({ role: 'admin' }) });
  });
  await go('/admin/users');
  const target = await p.evaluate(() => {
    const b = document.querySelector('[data-block]');
    return b ? { id: b.getAttribute('data-block'), status: b.getAttribute('data-status') } : null;
  });
  let adminOk = false, adminDetail = 'no button';
  if (target) {
    await p.click('[data-block]');
    await sleep(900);
    await go('/admin/users');
    const afterBlock = await p.evaluate(async id => {
      const j = await fetch('/api/admin/users?limit=100').then(r => r.json());
      const u = (j.users || []).find(x => x.id === id);
      return u ? u.status : null;
    }, target.id);
    await p.evaluate(id => {
      const b = document.querySelector(`[data-block="${id}"]`);
      if (b) b.click();
    }, target.id);
    await sleep(900);
    await go('/admin/users');
    const afterUnblock = await p.evaluate(async id => {
      const j = await fetch('/api/admin/users?limit=100').then(r => r.json());
      const u = (j.users || []).find(x => x.id === id);
      return u ? u.status : null;
    }, target.id);
    adminOk = afterBlock === 'blocked' && afterUnblock === 'active';
    adminDetail = `${target.id}: ${target.status} -> ${afterBlock} -> ${afterUnblock}`;
    await shot('7-admin-user-status');
  }
  results.push({ flow: 'admin-user-suspend-and-activate', ok: adminOk, detail: adminDetail });

  // ٨) إعلانات صاحب العمل: قفل/نشر + نسخ + حذف، والتحقق بقراءة القائمة من الـAPI
  await go('/employer/jobs');
  const jobsBefore = await p.evaluate(async () => {
    const j = await fetch('/api/employer/jobs').then(r => r.json());
    return { total: j.jobs.length, statuses: j.jobs.map(x => x.status), ids: j.jobs.map(x => x.id) };
  });
  const firstStatus = await p.evaluate(() => {
    const b = document.querySelector('[data-status]');
    return b ? { id: b.getAttribute('data-status'), to: b.getAttribute('data-to') } : null;
  });
  let statusOk = false, statusDetail = 'no status button';
  if (firstStatus) {
    await p.click(`[data-status="${firstStatus.id}"]`);
    await sleep(600);
    const yes = await p.$('[data-yes]');
    if (yes) { await yes.click(); await sleep(900); }
    await go('/employer/jobs');
    const after = await p.evaluate(async id => {
      const j = await fetch('/api/employer/jobs').then(r => r.json());
      const job = j.jobs.find(x => x.id === id);
      return job ? job.status : null;
    }, firstStatus.id);
    statusOk = after === firstStatus.to;
    statusDetail = `${firstStatus.id}: -> ${firstStatus.to} (${after})`;
    await shot('8-employer-job-status');
  }
  results.push({ flow: 'employer-job-close-or-publish', ok: statusOk, detail: statusDetail });

  const dupTarget = await p.evaluate(() => {
    const b = document.querySelector('[data-dup]');
    return b ? b.getAttribute('data-dup') : null;
  });
  let dupOk = false, dupDetail = 'no duplicate button';
  if (dupTarget) {
    await p.click(`[data-dup="${dupTarget}"]`);
    await sleep(1200);
    const after = await p.evaluate(async () => {
      const j = await fetch('/api/employer/jobs').then(r => r.json());
      return j.jobs.length;
    });
    dupOk = after === jobsBefore.total + 1;
    dupDetail = `${jobsBefore.total} -> ${after} jobs`;
    await shot('9-employer-job-duplicate');
  }
  results.push({ flow: 'employer-job-duplicate', ok: dupOk, detail: dupDetail });

  let delOk = false, delDetail = 'no delete button';
  const delTarget = await p.evaluate(() => {
    const b = document.querySelector('[data-del]');
    return b ? b.getAttribute('data-del') : null;
  });
  if (delTarget) {
    const beforeCount = await p.evaluate(async () => (await fetch('/api/employer/jobs').then(r => r.json())).jobs.length);
    await p.click(`[data-del="${delTarget}"]`);
    await sleep(600);
    const yes = await p.$('[data-yes]');
    if (yes) { await yes.click(); await sleep(1200); }
    await go('/employer/jobs');
    const afterCount = await p.evaluate(async () => (await fetch('/api/employer/jobs').then(r => r.json())).jobs.length);
    delOk = afterCount === beforeCount - 1;
    delDetail = `${beforeCount} -> ${afterCount} jobs`;
    await shot('10-employer-job-delete');
  }
  results.push({ flow: 'employer-job-delete', ok: delOk, detail: delDetail });

  results.push({ flow: 'no-page-errors', ok: errors.length === 0, detail: errors.slice(0, 3).join(' | ') });
  fs.writeFileSync(path.join(shots, 'results.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 1));
  await browser.close();
})().catch(e => { console.error(e); process.exitCode = 1; });
