const puppeteer=require('puppeteer');
const BASE=process.env.BASE||'http://127.0.0.1:3222';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:1000});
 const errs=[]; p.on('pageerror',e=>errs.push('PAGEERROR '+e.message));
 await p.goto(BASE+'/login',{waitUntil:'domcontentloaded'});
 await p.evaluate(()=>{const c=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1]||'';return fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':c},body:JSON.stringify({role:'seeker'}),credentials:'same-origin'}).then(r=>r.status)});
 await sleep(500);
 await p.goto(BASE+'/companies/com-1',{waitUntil:'networkidle2'}); await sleep(1200);
 const out={};
 // follow then unfollow
 await p.evaluate(()=>document.getElementById('followBtn').click()); await sleep(1200);
 out.afterFollow=await p.evaluate(()=>document.getElementById('followBtn').innerText.trim());
 await p.evaluate(()=>document.getElementById('followBtn').click()); await sleep(1400);
 out.unfollow=await p.evaluate(()=>{const t=document.querySelector('.toast');if(!t)return 'no-toast';return {text:t.innerText.replace(/\s+/g,' ').trim(),buttons:[...t.querySelectorAll('button')].map(x=>x.innerText.trim())}});
 out.btnAfterUnfollow=await p.evaluate(()=>document.getElementById('followBtn').innerText.trim());
 // undo
 out.undoClick=await p.evaluate(()=>{const t=document.querySelector('.toast');const btn=t?[...t.querySelectorAll('button')].find(x=>x.innerText.indexOf('تراجع')!==-1):null;if(!btn)return 'no-btn';btn.click();return 'clicked'});
 await sleep(1600);
 out.afterUndo=await p.evaluate(()=>({btn:document.getElementById('followBtn').innerText.trim(),toast:(document.querySelector('.toast')||{}).innerText}));
 // review: open modal, save
 await p.evaluate(()=>{const b=document.getElementById('addReview')||document.getElementById('firstReview');b.click()}); await sleep(700);
 await p.evaluate(()=>{document.getElementById('revRating').value='4';document.getElementById('revRole').value='مطور واجهات';document.getElementById('revText').value='بيئة كويسة والتعلم مستمر';document.getElementById('saveReview').click()});
 await sleep(1800);
 out.reviewSaved=await p.evaluate(()=>({toast:(document.querySelector('.toast')||{}).innerText,body:document.getElementById('main').innerText.replace(/\s+/g,' ').match(/.{0,40}تقييمات الموظفين السابقين.{0,160}/)}));
 out.rating=await p.evaluate(()=>[...document.querySelectorAll('.stat')].map(s=>s.innerText.replace(/\s+/g,' ').trim()));
 out.errs=errs;
 await b.close(); console.log(JSON.stringify(out,null,1));
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
