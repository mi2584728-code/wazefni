const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3204';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 const ok=await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.status)});
 if(ok!==200){ const btn=await p.evaluate(()=>{const b=[...document.querySelectorAll('button')].find(x=>x.innerText.indexOf('باحث عن عمل')!==-1);if(b){b.click();return true}return false}); await sleep(1500); }
 await sleep(900);
 await p.goto(BASE+'/jobs/job-101',{waitUntil:'networkidle2'}); await sleep(800);
 const out={};
 const toast=()=>p.evaluate(()=>{const t=document.querySelector('.toast');return t?t.innerText.replace(/\s+/g,' ').trim().slice(0,70):null});
 out.save0=await p.evaluate(()=>document.getElementById('saveBtn').innerText.trim());
 await p.evaluate(()=>document.getElementById('saveBtn').click()); await sleep(1200);
 out.saveToast=await toast(); out.save1=await p.evaluate(()=>document.getElementById('saveBtn').innerText.trim());
 await p.evaluate(()=>document.getElementById('alertBtn').click()); await sleep(1400);
 out.alertToast=await toast(); out.alertBtn=await p.evaluate(()=>document.getElementById('alertBtn').innerText.trim());
 await p.evaluate(()=>document.getElementById('reportBtn').click()); await sleep(700);
 out.reportModal=await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];return d?{title:(d.querySelector('h3')||{}).innerText||null,reasons:[...d.querySelectorAll('#repReason option')].map(o=>o.innerText)}:null});
 await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];const b=[...d.querySelectorAll('button')].find(x=>x.innerText.trim()==='إلغاء');if(b)b.click()}); await sleep(400);
 // Q&A
 const hasForm=await p.evaluate(()=>!!document.getElementById('qaForm'));
 out.hasQaForm=hasForm;
 if(hasForm){
   await p.evaluate(()=>{const f=document.getElementById('qaForm');f.querySelector('textarea').value='الشغل عن بعد ولا من المكتب؟';f.dispatchEvent(new Event('submit',{bubbles:true,cancelable:true}));});
   await sleep(1400); out.qaToast=await toast();
   out.qaList=await p.evaluate(()=>document.getElementById('qaList').innerText.replace(/\s+/g,' ').slice(0,100));
 }
 await p.evaluate(()=>document.getElementById('shareBtn').click()); await sleep(900);
 out.shareToast=await toast();
 out.page=await p.evaluate(()=>document.querySelector('#main').innerText.replace(/\s+/g,' ').slice(0,120));
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
