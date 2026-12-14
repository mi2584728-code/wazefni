const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3195';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'employer'}),credentials:'same-origin'});});
 await sleep(700);
 const ids=await p.evaluate(()=>fetch('/api/employer/applicants?sort=score',{credentials:'same-origin'}).then(r=>r.json()).then(d=>(d.applicants||[]).slice(0,2).map(a=>a.id)));
 const out={ids:ids};
 for(const path of ['/employer/report','/employer/compare?ids='+ids.join(','),'/employer']){
   await p.goto(BASE+path,{waitUntil:'networkidle2'}); await sleep(700);
   out[path]=await p.evaluate(()=>{const m=document.querySelector('#main');const t=m?m.innerText.replace(/\s+/g,' '):'';return {text:t.slice(0,300),missing:(t.match(/\b(emp|common)\.[A-Za-z.]+/g)||[]),undef:(t.match(/undefined|NaN/g)||[]).length}});
 }
 await p.goto(BASE+'/employer/compare?ids='+ids.join(','),{waitUntil:'networkidle2'}); await sleep(600);
 await p.screenshot({path:'/tmp/compare.png'});
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
