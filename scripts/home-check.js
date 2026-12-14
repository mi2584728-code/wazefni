const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3224';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1000});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
 await p.goto(BASE+'/',{waitUntil:'networkidle2'}); await sleep(1200);
 const out={};
 out.txt=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim().slice(0,1200));
 out.missing=(await p.evaluate(()=>document.getElementById('main').innerText)).match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[];
 out.undef=(await p.evaluate(()=>document.getElementById('main').innerText)).match(/undefined|NaN/g)||[];
 out.hero=await p.evaluate(()=>[...document.querySelectorAll('.hero-stats div')].map(d=>d.innerText.replace(/\s+/g,' ').trim()));
 out.steps=await p.evaluate(()=>[...document.querySelectorAll('.step')].map(d=>d.innerText.replace(/\s+/g,' ').trim().slice(0,60)));
 out.cats=await p.evaluate(()=>[...document.querySelectorAll('.cat')].slice(0,4).map(d=>d.innerText.replace(/\s+/g,' ').trim()));
 // search form
 await p.type('input[name=q]','مطور');
 await p.evaluate(()=>{const s=document.querySelector('select[name=city]');if(s&&s.options.length>1)s.selectedIndex=1});
 await p.evaluate(()=>document.getElementById('heroSearch').requestSubmit()); await sleep(1500);
 out.afterSearch=await p.evaluate(()=>location.pathname+location.search);
 out.jobsCount=await p.evaluate(()=>document.querySelectorAll('#jobList .job, #jobList > *').length);
 // cta link
 out.ctaLinks=await p.evaluate(()=>[...document.querySelectorAll('.cta-band a')].map(a=>a.getAttribute('href')+' | '+a.innerText.trim()));
 out.errs=errs.slice(0,5);
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
