// me-ap-check.js — نص صفحة الطلب + كليك على أزرارها
const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3190';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'});});
 await sleep(600);
 const list=await p.evaluate(()=>fetch('/api/me/applications',{credentials:'same-origin'}).then(r=>r.json()).then(d=>{const a=(d.applications||[])[0];return a?{id:a.id,status:a.status}:null}));
 const out={list:list};
 if(!list){ console.log(JSON.stringify(out,null,1)); await b.close(); return; }
 await p.goto(BASE+'/me/applications/'+list.id,{waitUntil:'networkidle2'}); await sleep(700);
 out.render=await p.evaluate(()=>{const m=document.querySelector('#main');const t=m.innerText.replace(/\s+/g,' ');return {text:t.slice(0,420),missing:(t.match(/me\.ap\.[A-Za-z]+/g)||[]),undef:(t.match(/undefined|NaN/g)||[]).length,buttons:[...new Set([...m.querySelectorAll('button,a.btn')].map(x=>x.innerText.trim()).filter(Boolean))]}});
 const toast=()=>p.evaluate(()=>{const t=document.querySelector('.toast');return t?t.innerText.replace(/\s+/g,' ').trim():null});
 // نسخ لينك
 await p.evaluate(()=>document.getElementById('copyAppLink').click()); await sleep(900);
 out.copyToast=await toast();
 // سحب الطلب (بعد ما نأكد)
 const hasWd=await p.evaluate(()=>!!document.getElementById('withdrawApp'));
 out.hasWithdraw=hasWd;
 if(hasWd){
  await p.evaluate(()=>document.getElementById('withdrawApp').click()); await sleep(600);
  out.confirm=await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];return d?d.innerText.replace(/\s+/g,' ').slice(0,120):null});
  await p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];const bs=[...d.querySelectorAll('button')].filter(x=>x.offsetParent);const yes=bs.find(x=>x.innerText.trim()==='سحب الطلب');(yes||bs[0]).click();});
  await sleep(1500);
  out.withdrawToast=await toast();
  out.after=await p.evaluate(()=>document.querySelector('#main').innerText.replace(/\s+/g,' ').slice(0,160));
 }
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
