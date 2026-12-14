// bidi.js — فحص اتجاه الأرقام: كل «كتلة أرقام» جوه نص عربي لازم تترسم بنفس ترتيبها المنطقي.
// الفكرة: بناخد مكان كل حرف رقم/% على الشاشة (Range.getClientRects)، وبنرتّبهم بالـx،
// وبنقارن الترتيب البصري بالترتيب المنطقي. لو اختلفوا، الرقم اتقلب (زي «80%» بتظهر «%80»).
// المقارنة بتحصل لكل كتلة أرقام لوحدها — مش للسطر كله — عشان سطر فيه «من 5 لـ 10» ما يبقاش إنذار كاذب.
const puppeteer = require('puppeteer');
const fs = require('fs');
const BASE = process.env.BASE || 'http://localhost:3123';
const LOGIN = process.env.LOGIN || 'noura@madatech.example:demo1234';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ROUTES = (process.env.ROUTES || '/,/jobs,/companies,/salaries,/me/applications,/employer,/employer/applicants,/employer/offers,/employer/analytics').split(',');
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
  await p.goto(BASE + '/login', { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('#email', { timeout: 15000 });
  await p.type('#email', em); await p.type('#password', pw);
  await p.click('button[type=submit]'); await sleep(3000);

  const problems = [];
  let runs = 0;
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
            out.push({ ch: ch, x: rect.x, y: Math.round(rect.y), digit: /[0-9%]/.test(ch) });
          }
        }
        return out;
      }
      const res = { total: 0, bad: [] };
      const els = Array.from(scope.querySelectorAll('*')).filter(function (el) {
        const t = (el.textContent || '').trim();
        if (!/[0-9%]/.test(t) || t.length > 120) return false;
        return !Array.from(el.children).some(function (c) { return /[0-9%]/.test(c.textContent); });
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
          const logical = blk.map(function (c) { return c.ch; }).join('');
          const visual = blk.slice().sort(function (a, b2) { return a.x - b2.x; })
            .map(function (c) { return c.ch; }).join('');
          if (logical !== visual) {
            res.bad.push({
              tag: el.tagName.toLowerCase(),
              cls: (el.className || '').toString().slice(0, 30),
              text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
              logical: logical, visual: visual
            });
          }
        });
      });
      return res;
    }, INJECT);
    runs += found.total;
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
    verdict('اتجاه الأرقام: ' + problems.length + ' كتلة مقلوبة من ' + runs + ' كتلة على ' + ROUTES.length + ' صفحة — ' + first + ' FAIL');
    process.exitCode = 1;
  } else {
    verdict('اتجاه الأرقام: صفر كتلة مقلوبة من ' + runs + ' كتلة أرقام على ' + ROUTES.length + ' صفحة PASS');
  }
  const bp = b.process();
  try { await Promise.race([b.close(), new Promise(r => setTimeout(r, 1200))]); } catch (_) {}
  try { if (bp && !bp.killed) bp.kill('SIGKILL'); } catch (_) {}
})();
