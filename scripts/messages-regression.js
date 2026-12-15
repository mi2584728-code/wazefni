const assert = require('node:assert/strict');
const fs = require('node:fs');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3678';
const shots = process.env.SHOTS || '/downloads/wz-msg-regression';
fs.mkdirSync(shots, {recursive: true});
const stamp = new Date().toISOString();
const thread = {id:'fixture', unread:2, starred:false, job:{title:'وظيفة للتجربة'}, employer:{id:'fixture-employer', name:'شركة للتجربة'}, seeker:{id:'fixture-seeker', name:'متقدم للتجربة'}};
const oldMessage = {id:'fixture-start', body:'رسالة قديمة للتجربة', attachments:[], mine:false, createdAt:stamp};
(async () => {
  const b = await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
  try {
    const p = await b.newPage();
    await p.setViewport({width:1280,height:900});
    const errors = [];
    const calls = {readAll:0, sends:0, unexpectedWrites:0};
    let unread = 2;
    let loadFails = true;
    let threadFails = false;
    let lastPayload;
    const searchResponses = [];
    p.on('pageerror', e => errors.push(e.message));
    await p.setRequestInterception(true);
    const res = (r, status, body) => r.respond({status, contentType:'application/json', body:JSON.stringify(body)});
    p.on('request', r => {
      const u = new URL(r.url());
      if (u.origin !== base || !u.pathname.startsWith('/api/')) return r.continue();
      const t = u.pathname;
      const method = r.method();
      if (t === '/api/auth/login') return r.continue();
      if (t === '/api/me/run-alerts') return res(r,200,{created:0, skipped:true});
      if (t === '/api/threads' && method === 'GET') return loadFails ? res(r,503,{}) : res(r,200,{threads:[{...thread, unread}], unreadAll:unread});
      if (t === '/api/threads/read-all' && method === 'POST') {
        calls.readAll++;
        const marked = unread; unread = 0;
        return setTimeout(() => res(r,200,{marked}), 550);
      }
      if (t === '/api/messages/search' && method === 'GET') {
        const q = u.searchParams.get('q');
        return setTimeout(() => { searchResponses.push(q); res(r,200,{results:[{threadId:'fixture', otherName:'شركة للتجربة', body:q}]}); }, q === 'بحث قديم' ? 900 : 40);
      }
      // The real thread GET changes read receipts. Keep it and all writes off production.
      if (t === '/api/threads/fixture' && method === 'GET') return threadFails ? res(r,404,{}) : res(r,200,{thread:{...thread, archived:true}, messages:[oldMessage]});
      if (t === '/api/threads/fixture/typing') return res(r,200,{typing:false});
      if (t === '/api/threads/fixture/messages' && method === 'POST') {
        calls.sends++;
        lastPayload = JSON.parse(r.postData());
        if (calls.sends === 1) return setTimeout(() => res(r,503,{}), 650);
        return setTimeout(() => res(r,201,{message:{id:'fixture-new', body:lastPayload.body, createdAt:stamp, attachments:[]}}), 650);
      }
      if (method !== 'GET') { calls.unexpectedWrites++; console.log('Intercepted unplanned endpoint', method, t); return res(r,403,{}); }
      return r.continue();
    });
    await p.goto(base + '/login', {waitUntil:'networkidle2'});
    await p.evaluate(async () => {
      const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
      const r = await fetch('/api/auth/login', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf}, body:JSON.stringify({email:'ahmed@example.com',password:'demo1234'})});
      if (!r.ok) throw new Error('Demo login failed');
    });
    const shot = n => p.screenshot({path:`${shots}/${n}.png`});
    await p.goto(base + '/messages', {waitUntil:'domcontentloaded'});
    await p.waitForSelector('#msgRetry');
    await shot('1-retry');
    loadFails = false;
    await p.click('#msgRetry');
    await p.waitForSelector('#msgUnreadTotal');
    await p.click('[data-mfilter="unread"]');
    await p.click('#readAllMessages', {clickCount:2});
    await p.waitForSelector('#filterEmpty', {visible:true});
    assert.equal(calls.readAll,1);
    assert.equal(await p.$('#msgUnreadTotal'),null);
    assert.equal(await p.$('[data-unread-chip]'),null);
    assert.match(await p.$eval('[data-mfilter="unread"]',e=>e.textContent), /\(0\)/);
    await shot('2-read-all');
    const search = '#msgSearch';
    const resultText = () => p.$eval('#searchResults',e=>e.textContent);
    const oldRequested = p.waitForRequest(r => new URL(r.url()).searchParams.get('q') === 'بحث قديم', {timeout:5000});
    await p.locator(search).fill('بحث قديم');
    await oldRequested;
    await p.locator(search).fill('بحث جديد');
    await p.waitForFunction(() => document.querySelector('#searchResults').textContent.includes('بحث جديد'));
    while (!searchResponses.includes('بحث قديم')) await new Promise(r=>setTimeout(r,50));
    await p.waitForNetworkIdle({idleTime:250});
    assert.doesNotMatch(await resultText(), /بحث قديم/);
    await shot('3-latest-search');
    await p.click('#clearSearch');
    assert.equal(await resultText(),'');
    await p.click('#archToggle');
    await p.waitForFunction(() => location.search === '?archived=1' && !!document.querySelector('#archToggle'));
    threadFails = true;
    await p.click('#threadList [data-thread] strong');
    await p.waitForSelector('#chatPanel a[href="/messages?archived=1"]');
    assert.equal(new URL(p.url()).search,'?archived=1');
    await shot('4-archived-back');
    await p.click('#chatPanel a');
    await p.waitForFunction(() => location.pathname === '/messages' && !document.querySelector('#chatPanel a') && !!document.querySelector('#threadList [data-thread]'));
    threadFails = false;
    await p.click('#threadList [data-thread] strong');
    const input = '#msgForm [name=body]';
    const send = '#msgForm button[type=submit]';
    await p.waitForSelector(input);
    await p.locator(input).fill('مسودة للتجربة');
    await p.click(send,{clickCount:2});
    await p.waitForFunction(() => document.querySelector('#msgForm button[aria-busy=true]'));
    await p.waitForFunction(() => !document.querySelector('#msgForm button[aria-busy=true]'));
    assert.equal(calls.sends,1);
    assert.equal(await p.$eval(input,e=>e.value),'مسودة للتجربة');
    await shot('5-send-failed-kept');
    await p.click(send,{clickCount:2});
    await p.waitForFunction(() => document.querySelector('#chatMessages').textContent.includes('مسودة للتجربة'));
    assert.equal(calls.sends,2);
    assert.equal(await p.$eval(input,e=>e.value),'');
    assert.deepEqual(lastPayload,{body:'مسودة للتجربة'});
    await shot('6-send-fixture');
    await p.evaluate(() => {
      const files = new DataTransfer();
      files.items.add(new File(['test'], 'test.txt', {type:'text/plain'}));
      const input = document.querySelector('#msgFiles');
      input.files = files.files;
      input.dispatchEvent(new Event('change', {bubbles:true}));
      FileReader.prototype.readAsDataURL = function () { queueMicrotask(() => this.dispatchEvent(new Event('error'))); };
    });
    await p.click(send);
    await p.waitForFunction(() => document.querySelector('#msgSendError').textContent.includes('مقدرناش نقرا الملف'));
    assert.equal(await p.$eval(send,e=>e.disabled),false);
    assert.equal(await p.$eval('#msgFiles',e=>e.files.length),1);
    assert.equal(calls.sends,2);
    await p.waitForSelector('#msgSendError', {visible:true});
    await shot('7-file-read-error');
    assert.equal(calls.unexpectedWrites,0);
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({checks:'passed',calls,searchResponses,errors}));
  } finally { await b.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
