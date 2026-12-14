const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3221';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1000});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message)); p.on('console',m=>{if(m.type()==='error')errs.push('CONSOLE '+m.text().slice(0,120))});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.status)});
 await sleep(600);
 const cid=await p.evaluate(()=>fetch('/api/companies?limit=5',{credentials:'same-origin'}).then(r=>r.json()).then(a=>{const l=a.companies||a;return l[0].id}));
 await p.goto(BASE+'/companies/'+cid,{waitUntil:'networkidle2'}); await sleep(1200);
 const out={cid};
 out.txt=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
 out.missing=(out.txt.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[]);
 out.undef=(out.txt.match(/undefined|NaN|null/g)||[]);
 out.stats=await p.evaluate(()=>[...document.querySelectorAll('.stat')].map(s=>s.innerText.replace(/\s+/g,' ').trim()));
 out.chips=await p.evaluate(()=>[...document.querySelectorAll('#main .chip')].map(s=>s.innerText.replace(/\s+/g,' ').trim()).slice(0,8));
 // follow toggle
 out.follow0=await p.evaluate(()=>document.getElementById('followBtn').innerText.trim());
 await p.evaluate(()=>document.getElementById('followBtn').click()); await sleep(1400);
 out.follow1=await p.evaluate(()=>{const b=document.getElementById('followBtn');const t=document.querySelector('.toast');return {btn:b?b.innerText.trim():null,toast:t?t.innerText.replace(/\s+/g,' ').trim():null,hasClose:!!(t&&t.querySelector('button'))}});
 // undo from the sticky toast
 out.undo=await p.evaluate(()=>{const t=document.querySelector('.toast');const btn=t?[...t.querySelectorAll('button')].find(x=>x.innerText.indexOf('تراجع')!==-1):null;if(btn){btn.click();return 'clicked'}return 'no-undo-btn'});
 await sleep(1500);
 out.follow2=await p.evaluate(()=>{const b=document.getElementById('followBtn');return b?b.innerText.trim():null});
 // sort chips
 out.sortBefore=await p.evaluate(()=>location.search);
 out.sortClick=await p.evaluate(()=>{const a=[...document.querySelectorAll('#main a.chip')].find(x=>x.getAttribute('href')&&x.getAttribute('href').indexOf('rev=highest')!==-1);if(!a)return 'no-chip';a.click();return 'clicked'});
 await sleep(1500);
 out.sortAfter=await p.evaluate(()=>location.search);
 // review modal
 out.rev=await p.evaluate(()=>{const b=document.getElementById('addReview')||document.getElementById('firstReview');if(!b)return 'no-btn';b.click();return 'clicked'});
 await sleep(800);
 out.revModal=await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];if(!d)return null;const t=d.innerText.replace(/\s+/g,' ');return {text:t.slice(0,200),opts:[...d.querySelectorAll('option')].map(o=>o.textContent.trim()),missing:(t.match(/\b(pub|me|common)\.[A-Za-z.0-9]+/g)||[])}});
 // close modal
 await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];if(!d)return;const x=[...d.querySelectorAll('button')].find(b=>b.hasAttribute('data-close'));if(x)x.click()});
 await sleep(400);
 // csv
 out.csv=await p.evaluate(()=>{const b=document.getElementById('companyCsv');if(!b)return 'no-btn';b.click();const t=document.querySelector('.toast');return t?t.innerText.replace(/\s+/g,' ').trim():'no-toast'});
 out.errs=errs.slice(0,6);
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
