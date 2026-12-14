const puppeteer=require('puppeteer');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto('http://127.0.0.1:3196/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'employer'}),credentials:'same-origin'});});
 await sleep(700);
 const ids=await p.evaluate(()=>fetch('/api/employer/applicants?sort=score',{credentials:'same-origin'}).then(r=>r.json()).then(d=>(d.applicants||[]).slice(0,2).map(a=>a.id).join(',')));
 await p.goto('http://127.0.0.1:3196/employer/compare?ids='+ids,{waitUntil:'networkidle2'}); await sleep(700);
 const out=await p.evaluate(()=>[...document.querySelectorAll('#main thead .avatar')].map(e=>e.innerText.trim()));
 console.log('avatars:',JSON.stringify(out));
 await b.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
