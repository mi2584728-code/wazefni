const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3182';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'});});
 await sleep(600);
 await p.goto(BASE+'/me/interviews',{waitUntil:'networkidle2'}); await sleep(700);
 const out={};
 const toast=()=>p.evaluate(()=>{const t=document.querySelector('.toast');return t?t.innerText.replace(/\s+/g,' ').trim():null});
 const modal=()=>p.evaluate(()=>{const d=[...document.querySelectorAll('.modal,[role=dialog]')].filter(e=>e.offsetParent)[0];return d?{title:(d.querySelector('h3')||{}).innerText||null,text:d.innerText.replace(/\s+/g,' ').slice(0,140)}:null});
 // المزيد
 await p.evaluate(()=>document.querySelector('[data-moreiv]').click()); await sleep(300);
 out.more=await p.evaluate(()=>{const btn=document.querySelector('[data-moreiv]');const panel=document.querySelector('[data-moreiv-panel]');return {label:btn.innerText.trim(),panelOpen:!panel.classList.contains('hidden')}});
 // تفاصيل وتقييم
 await p.evaluate(()=>document.querySelector('[data-detail]').click()); await sleep(900);
 out.detail=await modal();
 await p.evaluate(()=>document.querySelectorAll('[data-star]')[3].click()); await sleep(200);
 await p.evaluate(()=>document.querySelector('#saveFb').click()); await sleep(1200);
 out.ratingToast=await toast();
 // طلب تغيير الميعاد
 await p.goto(BASE+'/me/interviews',{waitUntil:'networkidle2'}); await sleep(700);
 await p.evaluate(()=>document.querySelector('[data-moreiv]').click()); await sleep(300);
 await p.evaluate(()=>document.querySelector('[data-change]').click()); await sleep(500);
 out.change=await modal();
 await p.evaluate(()=>{const r=[...document.querySelectorAll('.modal textarea')][0];r.value='عندي ارتباط شغل';document.querySelector('#sendChange').click();}); await sleep(1200);
 out.changeToast=await toast();
 // فلاتر
 await p.goto(BASE+'/me/interviews',{waitUntil:'networkidle2'}); await sleep(700);
 await p.evaluate(()=>document.querySelector('[data-ivfilter="past"]').click()); await sleep(400);
 out.filter=await p.evaluate(()=>({upHidden:document.getElementById('ivUpcoming').classList.contains('hidden'),pastHidden:document.getElementById('ivPast').classList.contains('hidden')}));
 // تذكيرات
 await p.evaluate(()=>document.getElementById('remindBtn').click()); await sleep(1200);
 out.remindToast=await toast();
 // تأكيد الحضور
 await p.goto(BASE+'/me/interviews',{waitUntil:'networkidle2'}); await sleep(700);
 const hasConfirm=await p.evaluate(()=>!!document.querySelector('[data-confirm]'));
 out.hasConfirm=hasConfirm;
 if(hasConfirm){ await p.evaluate(()=>document.querySelector('[data-confirm]').click()); await sleep(1300); out.confirmToast=await toast(); }
 out.page=await p.evaluate(()=>document.querySelector('#main').innerText.replace(/\s+/g,' ').slice(0,200));
 await b.close();
 console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
