const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3215';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 const ok=await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.status)});
 if(ok!==200){ await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.indexOf('باحث عن عمل')!==-1);if(b)b.click()}); await sleep(1500); }
 await sleep(700);
 const jid=await p.evaluate(()=>Promise.all([fetch('/api/jobs?limit=50',{credentials:'same-origin'}).then(r=>r.json()),fetch('/api/me/applications',{credentials:'same-origin'}).then(r=>r.json())]).then(([a,b])=>{const ap=(b.applications||[]).map(x=>x.jobId);const j=(a.jobs||[]).find(x=>ap.indexOf(x.id)===-1);return j?j.id:null}));
 await p.goto(BASE+'/jobs/'+jid,{waitUntil:'networkidle2'}); await sleep(800);
 await p.evaluate(()=>document.getElementById('applyBtn').click()); await sleep(700);
 const out={};
 out.modal=await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];const t=d.innerText.replace(/\s+/g,' ');return {title:(d.querySelector('h3')||{}).innerText||null,text:t.slice(0,240),missing:(t.match(/\b(pub|me|common)\.[A-Za-z.0-9]+/g)||[]),undef:(t.match(/undefined|NaN/g)||[]).length,preview:document.getElementById('previewText').innerText.replace(/\s+/g,' ').trim()}});
 await p.evaluate(()=>{const c=document.getElementById('coverLetter');c.value='عندي خبرة سنتين في React Native وبنيت تطبيق توصيل.';c.dispatchEvent(new Event('input',{bubbles:true}))}); await sleep(400);
 out.preview2=await p.evaluate(()=>document.getElementById('previewText').innerText.replace(/\s+/g,' ').trim());
 // empty required submit
 await p.evaluate(()=>document.getElementById('submitApply').click()); await sleep(700);
 out.err=await p.evaluate(()=>{const e=document.getElementById('applyError');return e?e.innerText.replace(/\s+/g,' ').trim().slice(0,120):null});
 // fill + submit
 await p.evaluate(()=>{const ta=[...document.querySelectorAll('.modal textarea,[role=dialog] textarea')].find(x=>x.getAttribute('data-required')==='1');if(ta){ta.value='بنيت تطبيق توصيل طلبات بـReact Native';ta.dispatchEvent(new Event('input',{bubbles:true}))}});
 await sleep(300);
 await p.evaluate(()=>document.getElementById('submitApply').click()); await sleep(2500);
 out.after=await p.evaluate(()=>{const t=document.querySelector('.toast');return {toast:t?t.innerText.replace(/\s+/g,' ').trim():null,url:location.pathname}});
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
