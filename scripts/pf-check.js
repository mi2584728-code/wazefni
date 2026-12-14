const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3228';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1100});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
 const out={};
 // about
 await p.goto(BASE+'/about',{waitUntil:'networkidle2'}); await sleep(900);
 let t=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
 out.about=t.slice(0,900); out.aboutMissing=t.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[]; out.aboutUndef=t.match(/undefined|NaN/g)||[];
 // public profile
 const pid=await p.evaluate(()=>fetch('/api/jobs?limit=1').then(r=>r.json()).then(a=>a.jobs[0].companyId||null));
 const prof=await p.evaluate(()=>fetch('/api/companies?limit=1').then(r=>r.json()).then(a=>{const c=(a.companies||a)[0];return c?c.id:null}));
 out.profId=prof;
 await p.goto(BASE+'/about',{waitUntil:'networkidle2'});
 // find a public profile id via API used by /p/:id  -> use seeded seeker id
 const sid=await p.evaluate(()=>fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.json()).then(x=>x.user.id)).catch(()=>null);
 out.sid=sid;
 if(sid){ await p.goto(BASE+'/p/'+sid,{waitUntil:'networkidle2'}); await sleep(1000);
  t=await p.evaluate(()=>document.getElementById('main').innerText.replace(/\s+/g,' ').trim());
  out.profile=t.slice(0,700); out.profileMissing=t.match(/\b(pub|me|common|emp|adm)\.[A-Za-z.0-9]+/g)||[]; out.profileUndef=t.match(/undefined|NaN/g)||[];
  out.copyBtn=await p.evaluate(()=>{const b=document.getElementById('copyProfile');if(!b)return 'no-btn';b.click();return 'clicked'});
  await sleep(800);
  out.copyToast=await p.evaluate(()=>(document.querySelector('.toast')||{}).innerText);
 }
 out.errs=errs.slice(0,5);
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
