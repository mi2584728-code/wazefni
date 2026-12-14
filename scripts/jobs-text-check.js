const puppeteer=require('puppeteer');
const fs=require('fs');
const BASE=process.env.BASE||'http://127.0.0.1:3210';
const OUT=process.env.OUT||'/tmp/jobs-after.json';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 await p.goto(BASE+'/jobs',{waitUntil:'networkidle2'}); await sleep(900);
 const out=await p.evaluate(()=>{const m=document.querySelector('#main');const t=m.innerText.replace(/\s+/g,' ').trim();return {text:t.slice(0,1200),missing:(t.match(/\b(pub|me|common)\.[A-Za-z.0-9]+/g)||[]),undef:(t.match(/undefined|NaN|حصل خطأ/g)||[]).length,cards:document.querySelectorAll('#jobList a.job-card').length,bar:document.getElementById('compareBar').innerText.trim()}});
 // click filters toggle + a city radio + sort + pagination
 const clicks={};
 await p.evaluate(()=>document.getElementById('filtersToggle').click()); await sleep(400);
 clicks.toggle=await p.evaluate(()=>document.getElementById('filtersToggle').innerText.trim());
 await p.evaluate(()=>{const r=[...document.querySelectorAll('.filter-list input[type=radio]')][1];r.click()}); await sleep(1200);
 clicks.afterCity=await p.evaluate(()=>({count:document.getElementById('resultCount').innerText.trim(),chips:document.getElementById('activeChips').innerText.replace(/\s+/g,' ').trim()}));
 await p.evaluate(()=>{const s=document.getElementById('sortSelect');s.value='salary';s.dispatchEvent(new Event('change',{bubbles:true}))}); await sleep(1200);
 clicks.afterSort=await p.evaluate(()=>document.getElementById('resultCount').innerText.trim());
 await p.evaluate(()=>document.getElementById('clearFilters').click()); await sleep(1200);
 clicks.afterClear=await p.evaluate(()=>({count:document.getElementById('resultCount').innerText.trim(),bar:document.getElementById('compareBar').innerText.trim()}));
 await p.evaluate(()=>{const c=[...document.querySelectorAll('[data-compare]')].slice(0,2);c.forEach(x=>x.click())}); await sleep(400);
 clicks.afterCompare=await p.evaluate(()=>document.getElementById('compareBar').innerText.trim());
 fs.writeFileSync(OUT,JSON.stringify({out,clicks},null,1));
 console.log(JSON.stringify({missing:out.missing,undef:out.undef,cards:out.cards,bar:out.bar,clicks},null,1));
 await b.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
