const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3226';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1100});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
 const out={};
 await p.goto(BASE+'/login',{waitUntil:'networkidle2'}); await sleep(900);
 const lt=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
 out.login=lt.slice(0,600);
 out.loginMissing=lt.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[];
 // wrong password path
 await p.type('#email','ahmed@example.com'); await p.type('#password','wrongpass');
 await p.evaluate(()=>document.getElementById('loginForm').requestSubmit()); await sleep(1500);
 out.badLogin=await p.evaluate(()=>{const e=document.getElementById('loginError');return e?e.innerText.replace(/\s+/g,' ').trim():null});
 // demo login as employer
 await p.evaluate(()=>{const b=document.querySelector('[data-demo=employer]');b.click()}); await sleep(2500);
 out.demoToast=await p.evaluate(()=>(document.querySelector('.toast')||{}).innerText);
 out.demoUrl=await p.evaluate(()=>location.pathname);
 // register page
 await p.goto(BASE+'/register',{waitUntil:'networkidle2'}); await sleep(900);
 const rt=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
 out.register=rt.slice(0,700);
 out.regMissing=rt.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[];
 // role toggle shows employer fields
 await p.evaluate(()=>document.querySelector('[data-role=employer]').click()); await sleep(400);
 out.employerFields=await p.evaluate(()=>{const f=document.getElementById('employerFields');return {hidden:f.classList.contains('hidden'),text:f.innerText.replace(/\s+/g,' ').trim()}});
 // submit -> closed message from server
 await p.evaluate(()=>{document.querySelector('[name=name]').value='تجربة';document.querySelector('[name=email]').value='t'+Date.now()+'@e.com';document.querySelector('[name=password]').value='123456';document.getElementById('acceptTerms').click();document.getElementById('regForm').requestSubmit()}); await sleep(1800);
 out.regSubmit=await p.evaluate(()=>{const e=document.getElementById('regError');return e?e.innerText.replace(/\s+/g,' ').trim():null});
 out.errs=errs.slice(0,5);
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
