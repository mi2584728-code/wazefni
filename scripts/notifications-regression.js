const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'http://127.0.0.1:3679';
const shots = process.env.SHOTS || '/downloads/wz-nt-regression';
fs.mkdirSync(shots, {recursive:true});
const downloads = fs.mkdtempSync(path.join(os.tmpdir(), 'wz-nt-csv-'));
const stamp = new Date().toISOString();
const sample = {id:'nt-fixture-1', type:'system', text:'تجربة "الإشعار" الأول', read:false, createdAt:stamp};
const other = {id:'nt-fixture-2', type:'message', text:'تجربة تانية', read:true, createdAt:stamp};
(async () => {
  const browser = await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
  try {
    const p = await browser.newPage();
    const errors = [];
    const requests = [];
    let all = [sample, other];
    let failLoad = true;
    let failMark = true;
    const u = '/me/notifications';
    await p.setViewport({width:390,height:844});
    await (await p.createCDPSession()).send('Browser.setDownloadBehavior', {behavior:'allow', downloadPath:downloads});
    p.on('pageerror', e => errors.push(e.message));
    await p.setRequestInterception(true);
    const response = (r,status,body) => r.respond({status,contentType:'application/json',body:JSON.stringify(body)});
    p.on('request', r => {
      const url = new URL(r.url());
      if (url.origin !== base || !url.pathname.startsWith('/api/')) return r.continue();
      const t = url.pathname;
      const method = r.method();
      if (t === '/api/auth/login') return r.continue();
      if (t === '/api/me/run-alerts') return response(r,200,{created:0, skipped:true});
      if (t === '/api/notifications' && method === 'GET') {
        if (failLoad) return response(r,503,{});
        const filters = url.searchParams;
        const notifications = all.filter(n => (!filters.has('type') || n.type === filters.get('type')) && (!filters.has('unread') || !n.read) && (!filters.has('q') || n.text.includes(filters.get('q'))));
        const unread = all.filter(n=>!n.read).length;
        const counts = all.reduce((acc,n)=>({...acc,[n.type]:(acc[n.type]||0)+1}), {all:all.length,unread});
        return response(r,200,{notifications,total:filters.get('q') === 'تجربة' ? 101 : notifications.length, unread, counts});
      }
      if (t === '/api/notifications/read-all' && method === 'POST') {
        requests.push(t);
        if (failMark) return setTimeout(()=>response(r,503,{}),500);
        all = all.map(n=>({...n,read:true}));
        return setTimeout(()=>response(r,200,{ok:true}),500);
      }
      if (t === '/api/notifications/nt-fixture-1' && method === 'DELETE') {
        requests.push(t);
        all = all.filter(n=>n.id!=='nt-fixture-1');
        return response(r,200,{ok:true});
      }
      if (t === '/api/notifications/clear-read' && method === 'POST') {
        requests.push(t);
        const before = all.length;
        all = all.filter(n=>!n.read);
        return response(r,200,{ok:true,deleted:before-all.length});
      }
      if (method !== 'GET') return response(r,403,{});
      return r.continue();
    });
    await p.goto(base + '/login', {waitUntil:'networkidle2'});
    await p.evaluate(async () => {
      const csrf = (document.cookie.match(/wz_csrf=([a-f0-9]{32})/) || [])[1];
      const r = await fetch('/api/auth/login', {method:'POST', credentials:'same-origin', headers:{'Content-Type':'application/json','X-CSRF-Token':csrf}, body:JSON.stringify({email:'ahmed@example.com',password:'demo1234'})});
      if (!r.ok) throw new Error('Demo login failed');
    });
    const shot = n => p.screenshot({path:`${shots}/${n}.png`});
    const visible = q => p.waitForSelector(q,{visible:true,timeout:5000});
    await p.goto(base + u, {waitUntil:'domcontentloaded'});
    await visible('#ntRetry');
    await shot('1-retry');
    failLoad = false;
    await p.click('#ntRetry');
    await visible('#markAll');
    await p.click('#notifFilters a[href="/me/notifications?type=system"]');
    await p.waitForFunction(() => location.search === '?type=system' && document.querySelector('#notifFilters a[href="/me/notifications?type=system&unread=1"]'));
    await p.click('#notifFilters a[href="/me/notifications?type=system&unread=1"]');
    await p.waitForFunction(() => location.search === '?type=system&unread=1' && document.querySelector('#notifFilters a[href="/me/notifications?type=system&unread=1&days=7"]'));
    await p.click('#notifFilters a[href="/me/notifications?type=system&unread=1&days=7"]');
    await p.waitForFunction(() => location.search.includes('days=7') && document.querySelector('#notifFilters a[href="/me/notifications?type=system&days=7"]'));
    await p.locator('#notifSearch').fill('تجربة');
    await p.click('#notifSearchBtn');
    await visible('#ntExportScope');
    const url = new URL(p.url());
    assert.deepEqual(Object.fromEntries(url.searchParams),{type:'system',unread:'1',q:'تجربة',days:'7'});
    assert.match(await p.$eval('#ntExportScope',e=>e.textContent),/1 من 101/);
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
    await shot('2-filter-stack');
    await p.click('#notifCsv');
    const csvFile = path.join(downloads,'wazefni-notifications.csv');
    for(let i=0;i<40 && !fs.existsSync(csvFile);i++) await new Promise(r=>setTimeout(r,100));
    assert.match(fs.readFileSync(csvFile,'utf8'), /تجربة ""الإشعار"" الأول/);
    await p.click('#markAll',{clickCount:2});
    await p.waitForFunction(() => document.querySelector('#toasts').textContent.includes('مقدرناش نكمّل العملية'));
    assert.equal(requests.length,1);
    assert.equal(await p.$eval('#markAll',e=>e.disabled),false);
    await shot('3-mark-error');
    failMark = false;
    await p.click('#markAll',{clickCount:2});
    await p.waitForSelector('#markAll',{hidden:true});
    await p.waitForFunction(() => document.querySelector('#notifDot').hidden);
    assert.equal(requests.length,2);
    assert.equal(await p.$eval('#notifCsv',e=>e.disabled),true);
    await shot('4-mark-done');
    const noUnread = new URLSearchParams(url.searchParams);
    noUnread.delete('unread');
    await p.click('#notifFilters a[href="' + u + '?' + noUnread.toString() + '"]');
    const del='[data-delnotif="nt-fixture-1"]';
    await visible(del);
    await p.click(del);
    await visible('[data-yes]');
    await new Promise(r => setTimeout(r, 380));
    await shot('5-confirm-delete');
    await p.keyboard.press('Escape');
    await p.waitForFunction(sel=>!document.querySelector(sel).disabled,{},del);
    assert.equal(requests.length,2);
    await p.click(del);
    await visible('[data-yes]');
    await p.click('[data-yes]');
    await p.waitForSelector(del,{hidden:true});
    assert.equal(requests.length,3);
    await p.click('#clearRead');
    await visible('[data-yes]');
    await p.click('.modal-foot [data-close]');
    await p.waitForFunction(()=>!document.querySelector('#clearRead').disabled);
    assert.equal(requests.length,3);
    await p.click('#clearRead');
    await visible('[data-yes]');
    await p.click('[data-yes]');
    await p.waitForFunction(() => document.querySelector('#notifFilters a').textContent.includes('(0)'));
    assert.equal(requests.length,4);
    assert.equal(await p.$eval('#notifCsv',e=>e.disabled),true);
    await shot('6-cleared');
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({requests, errors, width:390, csv:true, filters:Object.fromEntries(url.searchParams)}));
  } finally { await browser.close(); fs.rmSync(downloads,{recursive:true,force:true}); }
})().catch(e=>{console.error(e);process.exitCode=1;});
