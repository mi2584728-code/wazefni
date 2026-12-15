const assert = require('node:assert/strict');
const fs = require('node:fs');
const puppeteer = require('puppeteer');
const base=process.env.BASE || 'http://127.0.0.1:3680';
const shots=process.env.SHOTS || '/downloads/wz-salary-regression';
fs.mkdirSync(shots,{recursive:true});
(async()=>{
  const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
  try {
    const p=await b.newPage();
    const errors=[]; const queries=[];
    let mode='slow-first';
    p.on('pageerror',e=>errors.push(e.message));
    await p.evaluateOnNewDocument(()=>{window.__WZ_NO_SW=true; window.__WZ_NO_SSE=true;});
    await p.setViewport({width:390,height:844});
    await p.setRequestInterception(true);
    p.on('request',r=>{
      const u=new URL(r.url());
      if(u.origin!==base) return r.abort();
      if(r.method()!=='GET') return r.abort();
      if(u.pathname==='/api/insights/salary-estimate'&&mode!=='real') {
        queries.push(Object.fromEntries(u.searchParams));
        if(mode==='failure') return r.respond({status:503,contentType:'application/json',body:'{}'});
        const city=u.searchParams.get('city')||'';
        const amount=city?15000:8000;
        return setTimeout(()=>r.respond({status:200,contentType:'application/json',body:JSON.stringify({sample:7,low:amount-500,mid:amount,high:amount+500,median:amount,factor:1})}),city?75:850);
      }
      if(u.pathname.startsWith('/api/')&&!['/api/auth/me','/api/health','/api/insights/salaries-by-city','/api/insights/salary-estimate'].includes(u.pathname)) return r.abort();
      return r.continue();
    });
    await p.goto(base+'/salaries?sort=garbage',{waitUntil:'domcontentloaded'});
    await p.waitForSelector('#estBtn',{visible:true});
    assert.equal(await p.$eval('#citySort',e=>e.value),'high');
    const skill='نمذجة';
    await p.locator('#estSkill').fill(skill);
    await p.click('#estBtn',{clickCount:2});
    await p.waitForFunction(()=>document.querySelector('#estBtn').disabled);
    assert.equal(queries.length,1);
    const city=await p.$eval('#estCity',e=>e.options[1].value);
    await p.select('#estCity', city);
    await p.waitForSelector('#estResult .stat');
    await p.waitForNetworkIdle({idleTime:200});
    const similar=await p.$eval('#estResult a',e=>e.href);
    assert.deepEqual(Object.fromEntries(new URL(similar).searchParams),{city,q:skill});
    assert.match(await p.$eval('#estResult',e=>e.textContent),/15,000/);
    assert.doesNotMatch(await p.$eval('#estResult',e=>e.textContent),/8,000/);
    await p.$eval('#estResult',e=>e.scrollIntoView({block:'center'}));
    await p.screenshot({path:shots+'/1-current-city.png'});
    await p.focus('#estSkill');
    await p.keyboard.down('Control');
    await p.keyboard.press('a');
    await p.keyboard.up('Control');
    await p.keyboard.press('Backspace');
    assert.equal(await p.$eval('#estResult',e=>e.textContent),'');
    mode='failure';
    await p.click('#estBtn');
    await p.waitForFunction(()=>document.querySelector('#estResult [style*="danger"]')&&!document.querySelector('#estBtn').disabled);
    await p.screenshot({path:shots+'/2-failure.png'});
    mode='real';
    await p.focus('#estYears');
    await p.keyboard.press('Enter');
    await p.waitForSelector('#estResult .stat');
    assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth),390);
    await p.$eval('#estResult',e=>e.scrollIntoView({block:'center'}));
    await p.screenshot({path:shots+'/3-real-estimate.png'});
    if (base.startsWith('http://127.0.0.1:')) {
      const listing=await (await fetch(base+'/api/jobs?limit=50')).json();
      const vals=listing.jobs.filter(j=>j.salaryMax).map(j=>(Number(j.salaryMin||0)+Number(j.salaryMax))/2).sort((a,b)=>a-b);
      const k=Math.floor(vals.length/2);
      const median=Math.round(vals.length%2?vals[k]:(vals[k-1]+vals[k])/2);
      const est=await (await fetch(base+'/api/insights/salary-estimate')).json();
      assert.equal(est.sample,vals.length);
      assert.equal(est.median,median);
      console.log(JSON.stringify({localMedian:median,sample:vals.length}));
    }
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({city,queries,similar,errors}));
  } finally {await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
