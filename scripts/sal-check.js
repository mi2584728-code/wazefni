const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3225';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1000});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
 await p.goto(BASE+'/salaries',{waitUntil:'networkidle2'}); await sleep(1200);
 const out={};
 const txt=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
 out.txt=txt.slice(0,900);
 out.missing=txt.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[];
 out.undef=txt.match(/undefined|NaN/g)||[];
 out.rows=await p.evaluate(()=>[...document.querySelectorAll('#cityList a')].slice(0,3).map(a=>a.innerText.replace(/\s+/g,' ').trim()));
 // estimate
 await p.evaluate(()=>document.getElementById('estBtn').click()); await sleep(1600);
 out.est=await p.evaluate(()=>document.getElementById('estResult').innerText.replace(/\s+/g,' ').trim());
 // estimate with skill
 await p.type('#estSkill','react'); await p.evaluate(()=>document.getElementById('estBtn').click()); await sleep(1600);
 out.estSkill=await p.evaluate(()=>document.getElementById('estResult').innerText.replace(/\s+/g,' ').trim());
 // sort
 await p.evaluate(()=>{const s=document.getElementById('citySort');s.value='low';s.dispatchEvent(new Event('change'))}); await sleep(800);
 out.sortToast=await p.evaluate(()=>(document.querySelector('.toast')||{}).innerText);
 out.order=await p.evaluate(()=>[...document.querySelectorAll('#cityList a')].slice(0,3).map(a=>a.getAttribute('data-jobs')+'|'+a.innerText.split('\n')[0]));
 out.errs=errs.slice(0,5);
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
