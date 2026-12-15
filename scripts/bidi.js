// bidi.js — فحص اتجاه الأرقام: كل «كتلة أرقام» جوه نص عربي لازم تترسم بنفس ترتيبها المنطقي.
// الفكرة: بناخد مكان كل حرف رقم/% على الشاشة (Range.getClientRects)، وبنرتّبهم بالـx،
// وبنقارن الترتيب البصري بالترتيب المنطقي. لو اختلفوا، الرقم اتقلب (زي «80%» بتظهر «%80»).
// المقارنة بتحصل لكل كتلة أرقام لوحدها — مش للسطر كله — عشان سطر فيه «من 5 لـ 10» ما يبقاش إنذار كاذب.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3123';
const LOGIN = process.env.LOGIN || 'noura@madatech.example:demo1234';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/,/jobs,/companies,/salaries,/me/applications,/employer,/employer/applicants,/employer/offers,/employer/analytics,/me/profile').split(',');
// مسار الفشل: بنحقن عنصر مقلوب في الصفحة ونتأكد إن الفحص بيمسكه ويسمّيه
const INJECT = process.env.INJECT === '1';

function verdict(line) {
  const run = process.env.RUN_ID ? process.env.RUN_ID + '|' : '';
  const out = run + (process.env.PHASE_LABEL ? process.env.PHASE_LABEL + ': ' : '') + line;
  console.log(out);
  const f = process.env.VERDICT_FILE;
  if (f) { try { fs.appendFileSync(f, out + '\n'); } catch (_) {} }
}

(async () => {
  const b = await puppeteer.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  const p = await b.newPage();
  await p.setViewport({ width: 1280, height: 1000 });
  const [em, pw] = LOGIN.split(':');
  // الدخول نفسه ممكن يفشل من زحمة الجهاز (الصفحة ما بتوصلش في الوقت) — محاولتين قبل ما نعلن فشل
  let loggedIn = false;
  for (let attempt = 1; attempt <= 2 && !loggedIn; attempt++) {
    try {
      await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded', timeout: 30000 });
      await p.waitForSelector('#email', { timeout: 25000 });
      await p.type('#email', em); await p.type('#password', pw);
      await p.click('button[type=submit]');
      await sleep(3000);
      loggedIn = await p.evaluate(function () { return !/\/login/.test(location.pathname); });
      if (!loggedIn) console.log('   محاولة دخول ' + attempt + ': لسه على صفحة الدخول');
    } catch (e) {
      console.log('   محاولة دخول ' + attempt + ' فشلت: ' + (e && e.message ? e.message.split('\n')[0] : e));
      await sleep(2000);
    }
  }
  if (!loggedIn) {
    verdict('الدخول بحساب ' + em + ' ما نجحش في محاولتين — الفحص ما اشتغلش FAIL');
    await b.close().catch(function () {});
    process.exitCode = 1;
    return;
  }

  const problems = [];
  let runs = 0;
  let fileRuns = 0;
  await p.close();
  for (const r of ROUTES) {
    // صفحة جديدة لكل مسار — كوكيز المتصفح بتفضل، والذاكرة بتفضل ثابتة
    const p = await b.newPage();
    await p.setViewport({ width: 1280, height: 1000 });
    // محاولتين: البوابة بتشغّل ٧ فحوص بالتوازي على نفس الجهاز، فممكن صفحة تتأخر من الزحمة مش من عيب.
    // لو المحاولتين فشلوا، يبقى الصفحة واقفة فعلًا والفحص بيفشل.
    let opened = false;
    for (let attempt = 1; attempt <= 2 && !opened; attempt++) {
      try {
        await p.goto(BASE + r, { waitUntil: 'domcontentloaded', timeout: 25000 });
        opened = true;
      } catch (e) {
        console.log('   [' + r + '] محاولة ' + attempt + ': الصفحة ما فتحتش في 25 ثانية');
        await sleep(1500);
      }
    }
    if (!opened) {
      problems.push({ route: r, tag: 'page', cls: '', text: 'الصفحة ما فتحتش في محاولتين', logical: '', visual: '' });
      await p.close().catch(function () {});
      continue;
    }
    // نستنى المحتوى نفسه يرسم، مش وقت ثابت — صفحة فاضية معناها «صفر كتل» وكانت هتعدّي كأنها سليمة
    await p.waitForFunction(function () {
      const m = document.getElementById('main');
      return m && (m.innerText || '').trim().length > 40;
    }, { timeout: 15000 }).catch(function () { return null; });
    await sleep(600);
    const found = await p.evaluate((inject) => {
      const scope = document.getElementById('main') || document.body;
      if (inject) {
        const probe = document.createElement('span');
        probe.className = 'probe-bidi';
        probe.textContent = 'عدد 80% عناصر';
        (document.querySelector('#main .card') || scope).appendChild(probe);
        // مسار فشل تاني: اسم ملف مختلط من غير عزل — لازم الفحص يمسكه
        const probe2 = document.createElement('span');
        probe2.className = 'probe-bidi-file';
        probe2.textContent = 'cv-أحمد.txt';
        (document.querySelector('#main .card') || scope).appendChild(probe2);
      }
      // مكان كل حرف على الشاشة (وعلم على اللي رقم/%)
      // لازم كل الحروف مش الأرقام بس — عشان نعرف فين الكتلة بتقطع
      function chars(el) {
        const rg = document.createRange();
        const out = [];
        const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        let n;
        while ((n = tw.nextNode())) {
          for (let i = 0; i < n.data.length; i++) {
            const ch = n.data[i];
            rg.setStart(n, i); rg.setEnd(n, i + 1);
            const rect = rg.getBoundingClientRect();
            if (!rect.width && !rect.height) continue;
            out.push({ ch: ch, x: rect.x, y: Math.round(rect.y), digit: /[0-9%\u0660-\u0669\u066a]/.test(ch) });
          }
        }
        return out;
      }
      const res = { total: 0, bad: [] };
      const els = Array.from(scope.querySelectorAll('*')).filter(function (el) {
        const t = (el.textContent || '').trim();
        if (!/[0-9%\u0660-\u0669\u066a]/.test(t) || t.length > 120) return false;
        return !Array.from(el.children).some(function (c) { return /[0-9%\u0660-\u0669\u066a]/.test(c.textContent); });
      });
      els.forEach(function (el) {
        const all = chars(el);
        if (!all.some(function (c) { return c.digit; })) return;
        // كتل الأرقام: أقصى تسلسل متصل من الأرقام/% على نفس السطر، بيتقطع بأي حرف تاني
        const blocks = [];
        let cur = [];
        all.forEach(function (c, i) {
          const prev = all[i - 1];
          if (c.digit && (!prev || !prev.digit || prev.y !== c.y)) { if (cur.length) blocks.push(cur); cur = [c]; }
          else if (c.digit) cur.push(c);
          else { if (cur.length) blocks.push(cur); cur = []; }
        });
        if (cur.length) blocks.push(cur);
        blocks.forEach(function (blk) {
          res.total++;
          // المقارنة على ترتيب الأرقام بس: علامة النسبة مكانها الطبيعي في العربي شمال الرقم
          const isDig = function (c) { return /[0-9\u0660-\u0669]/.test(c.ch); };
          const logical = blk.map(function (c) { return c.ch; }).join('');
          const visualAll = blk.slice().sort(function (a, b2) { return a.x - b2.x; });
          const digitsOnly = blk.filter(isDig);
          if (digitsOnly.length < 2) return;
          const logicalD = digitsOnly.map(function (c) { return c.ch; }).join('');
          const visualD = visualAll.filter(isDig).map(function (c) { return c.ch; }).join('');
          const visual = visualAll.map(function (c) { return c.ch; }).join('');
          if (logicalD !== visualD) {
            res.bad.push({
              tag: el.tagName.toLowerCase(),
              cls: (el.className || '').toString().slice(0, 30),
              text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
              logical: logical, visual: visual
            });
          }
        });
      });
      // أسماء الملفات: كلمة واحدة فيها حروف عربي وامتداد لاتيني لازم آخر حرف فيها يترسم على أقصى اليمين.
      // بنقيس الكلمة نفسها (مش العنصر كله) عشان اسم فيه مسافة أو عنوان وظيفة زي «Node.js» ما يبقاش إنذار كاذب.
      // القياس على مكان الحروف، مش على خاصية CSS — أي حل (dir أو LRI/PDI) بيعدّي، والقلب بيتمسك.
      res.files = { total: 0, bad: [] };
      const ftw = document.createTreeWalker(scope, NodeFilter.SHOW_TEXT);
      let fnode;
      while ((fnode = ftw.nextNode())) {
        const data = fnode.data || '';
        if (!/[\u0600-\u06FF]/.test(data)) continue;
        const re = /\S+/g;
        let mt;
        while ((mt = re.exec(data))) {
          const tok = mt[0];
          if (!/\.[A-Za-z0-9]{2,5}$/.test(tok)) continue;
          if (!/[\u0600-\u06FF]/.test(tok)) continue;
          const rg = document.createRange();
          const pts = [];
          for (let i = 0; i < tok.length; i++) {
            rg.setStart(fnode, mt.index + i); rg.setEnd(fnode, mt.index + i + 1);
            const rr = rg.getBoundingClientRect();
            if (!rr.width && !rr.height) continue;
            pts.push({ ch: tok[i], x: rr.x, y: Math.round(rr.y) });
          }
          if (pts.length < 4) continue;
          const ys = {}; pts.forEach(function (p) { ys[p.y] = 1; });
          if (Object.keys(ys).length !== 1) continue; // الكلمة اتلفّت على سطرين — مش قياس صالح
          res.files.total++;
          const firstC = pts[0], lastC = pts[pts.length - 1];
          if (!(lastC.x > firstC.x)) {
            const el = fnode.parentElement || scope;
            res.files.bad.push({
              tag: el.tagName.toLowerCase(),
              cls: (el.className || '').toString().slice(0, 30),
              text: tok.slice(0, 50),
              logical: tok,
              visual: pts.slice().sort(function (a, b2) { return a.x - b2.x; }).map(function (p) { return p.ch; }).join('')
            });
          }
        }
      }
      return res;
    }, INJECT);
    runs += found.total;
    fileRuns += found.files.total;
    found.files.bad.forEach(function (x) {
      problems.push(Object.assign({ route: r, kind: 'file' }, x));
      console.log('   [' + r + '] اسم ملف <' + x.tag + (x.cls ? ' class="' + x.cls + '"' : '') + '> «' + x.text + '» — بيترسم «' + x.visual + '» (الامتداد طلع الأول)');
    });
    // صفحة من غير ولا كتلة أرقام = ما رسمتش (أو مافيهاش أرقام خالص) — الفحص ما يعدّهاش بصمت
    if (found.total < 2) {
      problems.push({ route: r, tag: 'page', cls: '', text: 'الصفحة مفيهاش ولا كتلة أرقام — غالبًا ما رسمتش', logical: '', visual: '' });
      console.log('   [' + r + '] مفيهاش ولا كتلة أرقام');
      await p.close().catch(function () {});
      continue;
    }
    console.log('== ' + r + ' → كتل أرقام=' + found.total + ' مقلوبة=' + found.bad.length);
    found.bad.forEach(function (x) {
      problems.push(Object.assign({ route: r }, x));
      console.log('   [' + r + '] <' + x.tag + (x.cls ? ' class="' + x.cls + '"' : '') + '> «' + x.text + '» — «' + x.logical + '» بيترسم «' + x.visual + '»');
    });
    await p.close().catch(function () {});
  }

  if (problems.length) {
    // رسالة الفشل بتقول: كام، وأنهي صفحة، وأنهي عنصر، وإيه اللي اتقلب — مش «فشل» وخلاص
    const first = problems.slice(0, 3).map(function (x) {
      return x.route + ' → <' + x.tag + (x.cls ? ' class="' + x.cls + '"' : '') + '> «' + x.text + '»: «' + x.logical + '» بيترسم «' + x.visual + '»';
    }).join(' | ');
    verdict('اتجاه الأرقام: ' + problems.length + ' مشكلة من ' + (runs + fileRuns) + ' كتلة على ' + ROUTES.length + ' صفحة — ' + first + ' FAIL');
    process.exitCode = 1;
  } else {
    verdict('اتجاه الأرقام: صفر مشكلة — ' + runs + ' كتلة أرقام + ' + fileRuns + ' اسم ملف على ' + ROUTES.length + ' صفحة PASS');
  }
  const bp = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (_) {}
})();
