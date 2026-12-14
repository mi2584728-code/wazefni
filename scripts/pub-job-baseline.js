const puppeteer=require('puppeteer');
const fs=require('fs');
const BASE=process.env.BASE||'http://127.0.0.1:3200';
const OUT=process.env.OUT||'/tmp/job-before.json';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const b=await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
 const p=await b.newPage(); await p.setViewport({width:1280,height:900});
 const out={};
 for(const path of ['/jobs/job-100','/jobs/job-101']){
   await p.goto(BASE+path,{waitUntil:'networkidle2'}); await sleep(800);
   out[path]=await p.evaluate(()=>{const m=document.querySelector('#main');const t=m.innerText.replace(/\s+/g,' ').trim();return {len:t.length,text:t,missing:(t.match(/\b(pub|me|common)\.[A-Za-z.0-9]+/g)||[]),undef:(t.match(/undefined|NaN/g)||[]).length}});
 }
 fs.writeFileSync(OUT,JSON.stringify(out,null,1));
 console.log('saved',OUT,Object.keys(out).map(k=>k+':'+out[k].len).join(' '));
 await b.close();
})().catch(e=>{console.error('ERR',e.message);process.exit(1)});
