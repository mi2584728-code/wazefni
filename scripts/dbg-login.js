const puppeteer=require('puppeteer');
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox']});
 const p=await b.newPage();
 p.on('console',m=>{ if(m.type()==='error') console.log('CONSOLE',m.text().slice(0,120)); });
 await p.goto('http://127.0.0.1:3181/login',{waitUntil:'domcontentloaded'});
 const r=await p.evaluate(async()=>{
  const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';
  const res=await fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'});
  const body=await res.text();
  return {status:res.status,csrf:!!c,body:body.slice(0,160)};
 });
 console.log(JSON.stringify(r));
 await p.goto('http://127.0.0.1:3181/me/interviews',{waitUntil:'networkidle2'});
 await new Promise(x=>setTimeout(x,700));
 console.log(await p.evaluate(()=>document.querySelector('#main').innerText.replace(/\s+/g,' ').slice(0,180)));
 await b.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
