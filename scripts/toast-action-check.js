const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3223';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.status)});
 await sleep(500);
 await p.goto(BASE+'/companies/com-1',{waitUntil:'networkidle2'}); await sleep(1000);
 const out={};
 const read=()=>p.evaluate(()=>{const t=document.querySelector('.toast');if(!t)return null;const a=t.querySelector('.toast-action'),x=t.querySelector('.toast-x');
   const g=e=>e?{text:e.innerText.trim(),color:getComputedStyle(e).color,rect:e.getBoundingClientRect().toJSON()}:null;
   return {bg:getComputedStyle(t).backgroundColor,fg:getComputedStyle(t).color,action:g(a),close:g(x)}});
 await p.evaluate(()=>document.getElementById('followBtn').click()); await sleep(1200);
 await p.evaluate(()=>document.getElementById('followBtn').click()); await sleep(1500);
 out.successToast=await read();
 await p.evaluate(()=>{const a=document.querySelector('.toast-action');if(a)a.click()}); await sleep(1600);
 out.afterUndo=await read();
 // error toast (same page: unfollow twice -> error path not available; use company page review save with empty -> error toast)
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
