// Live audit. No unknown API reads, writes, external requests or destructive GETs.
// Scope is visible controls in the first rendering of each route and role.
const fs = require('node:fs');
const path = require('node:path');
const puppeteer = require('puppeteer');
const base = process.env.BASE || 'https://wazefni.onrender.com';
const out = process.env.SHOTS || '/downloads/wz-acceptance';
const limit = Math.max(0, Number(process.env.MAX_PER_PAGE || 45) || 0);
const startAt = Math.max(0, Number(process.env.START_AT || 0) || 0);
const plan = JSON.parse(fs.readFileSync(process.env.PLAN || path.join(__dirname,'live-acceptance-plan.json'), 'utf8'));
const accept = route => plan.targets.some(x => (new URL(x.route,base)).pathname === route) || (plan.destinations||[]).includes(route) || (plan.destinationPrefixes||[]).some(x=>route.startsWith(x));
const selector = '#main button, #main a[href], #main [role=button], #main summary, #main input[type=checkbox], #main input[type=radio], #main select';
const sleep = ms => new Promise(r => setTimeout(r,ms));
fs.mkdirSync(out,{recursive:true});
const observe = (p,sel) => p.evaluate(sel=>{
  const nodes = [...document.querySelectorAll(sel)].filter(el=>el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
  const occ = new Map();
  return nodes.map(el=>{
    const label = (el.innerText || el.getAttribute('aria-label') || el.title || el.labels?.[0]?.textContent || el.id || '').trim().replace(/\s+/g,' ').slice(0,100);
    const href = el.getAttribute('href');
    const sig = [el.localName,el.id,label,href,el.getAttribute('type')].join('|');
    const n = occ.get(sig)||0; occ.set(sig,n+1);
    return {key:sig+'|'+n,label,href,tag:el.localName,id:el.id,disabled:el.matches(':disabled,[aria-disabled=true]'),type:el.type||''};
  });
},sel);
async function stamp(p, item) {
  return p.evaluate(({sel,item})=>{
    const nodes = [...document.querySelectorAll(sel)].filter(el=>el.getClientRects().length && getComputedStyle(el).visibility !== 'hidden');
    const seen = new Map();
    for (const el of nodes) {
      const label = (el.innerText || el.getAttribute('aria-label') || el.title || el.labels?.[0]?.textContent || el.id || '').trim().replace(/\s+/g,' ').slice(0,100);
      const sig = [el.localName,el.id,label,el.getAttribute('href'),el.getAttribute('type')].join('|');
      const n = seen.get(sig)||0; seen.set(sig,n+1);
      if (sig+'|'+n === item.key) {
        el.setAttribute('data-acceptance-target','1');
        return {checked:!!el.checked,opened:!!el.closest('details')?.open,value:el.value,
          cls:String(el.className||''),pressed:String(el.getAttribute('aria-pressed')||''),
          path:location.pathname+location.search,
          ui:Array.from(document.querySelectorAll('#main [aria-expanded], #main details, #main [class*="open"], #main [class*="active"], #main [hidden]'))
              .map(el=>el.localName+':'+(el.getAttribute('aria-expanded')||'')+':'+(el.className||'')+':'+(el.hidden?'h':'')).join('|'),
          htmlLen:(document.getElementById('main')||{innerHTML:''}).innerHTML.length};
      }
    }
    return null;
  },{sel:selector,item});
}
function keyOf(spec) { return `${spec.role}-${spec.route.replace(/[^a-zA-Z0-9]+/g,'-')}`; }
(async()=>{
  const browser = await puppeteer.launch({args:['--no-sandbox','--lang=ar-EG']});
  try {
    for (const spec of plan.targets) {
      const dir = path.join(out,keyOf(spec)); fs.mkdirSync(dir,{recursive:true});
      const context = await browser.createBrowserContext();
      const blocked = [];
      const isolated = [];
      const errors = [];
      let authAllowed = false;
      let p;
      const openPage = async () => {
        p = await context.newPage();
        p.on('pageerror', e=>errors.push(e.message));
        await p.evaluateOnNewDocument(()=>{window.__WZ_NO_SW=true;window.__WZ_NO_SSE=true;});
        await p.setViewport({width:1280,height:900});
        await p.setRequestInterception(true);
        p.on('request',r=>{
        const u=new URL(r.url());
        if (['data:','blob:'].includes(u.protocol)) return r.continue();
        if (u.origin !== base) { blocked.push(['external',u.origin]); return r.abort(); }
        const method=r.method();
        if (authAllowed && method==='POST' && u.pathname==='/api/auth/demo') return r.continue();
        const fixture=spec.fixtures?.find(f=>f.method===method&&f.path===u.pathname);
        if (fixture) { isolated.push([method,u.pathname]); return r.respond({status:fixture.status,contentType:'application/json',body:JSON.stringify(fixture.body)}); }
        if (method==='GET' && !u.pathname.startsWith('/api/')) return r.continue();
        if (method!=='GET' && plan.allowWrites) return r.continue();
        const safePrefix=(plan.safeReadPrefixes||[]).some(x=>u.pathname.startsWith(x));
        if (method==='GET' && ((plan.safeReads||[]).includes(u.pathname) || safePrefix)) return r.continue();
        blocked.push([method,u.pathname]);
        return r.respond({status:503,contentType:'application/json',body:JSON.stringify({error:'Unavailable during read-only audit'})});
        });
        p.on('dialog',d=>{blocked.push(['dialog',d.type()]); d.dismiss();});
        return p;
      };
      await openPage();
      const go = async route => {
        await p.goto(base+route,{waitUntil:'domcontentloaded',timeout:12000});
        const target = plan.targets.find(t=>t.route===route);
        await p.waitForSelector(target?.ready || '#main h1',{visible:true,timeout:5000});
        if (target?.title) await p.waitForFunction(title => document.querySelector('#main h1')?.textContent.trim() === title,{timeout:3000},target.title);
      };
      if(spec.role!=='visitor') {
        await go('/login');
        authAllowed=true;
        try {
          await p.evaluate(async role=>{
            const xsrf=(document.cookie.match(/wz_csrf=([a-f0-9]{32})/)||[])[1];
            const result=await fetch('/api/auth/demo',{method:'POST',headers:{'Content-Type':'application/json','X-CSRF-Token':xsrf},body:JSON.stringify({role})});
            const data=await result.json();
            if(!result.ok||data.user?.role!==role) throw Error('Could not verify requested demo role');
          },spec.role);
        } finally { authAllowed=false; }
      }
      try {
        await go(spec.route);
      } catch (e) {
        fs.writeFileSync(path.join(dir,'coverage.json'),JSON.stringify({route:spec.route,role:spec.role,scope:'Visible main content, initial state only',discovered:0,live:0,isolated:0,testCopy:0,unverified:0,routeError:e.message.split('\n')[0].slice(0,160),rows:[]},null,2));
        console.log(JSON.stringify({route:spec.route,role:spec.role,live:0,isolated:0,testCopy:0,unverified:0,routeError:true}));
        await context.close();
        continue;
      }
      const items=await observe(p,selector);
      await p.screenshot({path:path.join(dir,'baseline.png')});
      const rows=[];
      const save = () => {
        const amounts={live:rows.filter(x=>x.status==='live').length,isolated:rows.filter(x=>x.status==='isolated').length,testCopy:rows.filter(x=>x.status==='testcopy').length,fields:rows.filter(x=>x.status==='field').length};
        const used=amounts.live+amounts.isolated+amounts.testCopy+amounts.fields;
        fs.writeFileSync(path.join(dir,'coverage.json'),JSON.stringify({route:spec.route,role:spec.role,scope:'Visible main content, initial state only',discovered:items.length,...amounts,unverified:items.length-used,rows},null,2));
      };
      save();
      for (let i=0;i<items.length;i++) {
        const item=items[i];
        const row={i,...item,status:'unverified',reason:'Not covered'}; rows.push(row);
        if(i<startAt) {row.reason='Outside this slice';continue;}
        if(i>=startAt+limit || item.disabled) {row.reason=i>=startAt+limit?'Outside this slice':'Disabled at baseline';continue;}
        const target=new URL(item.href || spec.route,base);
        if(item.href && (target.origin!==base || target.protocol!=='https:' && target.protocol!=='http:')) {row.reason='External destination not opened';continue;}
        try {
          // تاب جديد لكل كنترول: الكليك اللي قبله ممكن يكون ساب الصفحة على حال غريب
          try { await p.close(); } catch (e) {}
          await openPage();
          await go(spec.route);
          const pre=await stamp(p,item);
          if(!pre) {row.reason='Control changed since baseline';continue;}
          blocked.length=0; isolated.length=0; errors.length=0;
          const expect=spec.expect?.[item.id];
          const beforeH1=await p.$eval('#main h1',e=>e.textContent.trim()).catch(()=> '');
          const mark='[data-acceptance-target="1"]';
          if(item.tag==='select'&&!expect?.value) {row.reason='No verified option to select';continue;}
          if(item.tag==='select') await p.select(mark,expect.value);
          else await p.click(mark);
          row.action=item.tag==='select'?'select':'click';
          let proof='';
          if(expect?.js) {
            let ok=false;
            for (let n=0; n<30 && !ok; n++) {
              ok=await p.evaluate(expect.js);
              if(!ok) await sleep(100);
            }
            if(!ok) throw new Error('Expected page state not observed');
            proof='Expected page state observed';
          } else if(expect?.selector) {
            await p.waitForSelector(expect.selector,{visible:true,timeout:2500});
            await p.$eval(expect.selector,el=>el.scrollIntoView({block:'center'}));
            proof='Expected UI result visible';
          } else if (item.href && accept(target.pathname) && target.href!==base+spec.route) {
            await p.waitForFunction(({pathname,search})=>location.pathname===pathname&&new URLSearchParams(location.search).toString()===new URLSearchParams(search).toString(),{timeout:2500},{pathname:target.pathname,search:target.search});
            const destination=plan.targets.find(t=>new URL(t.route,base).pathname===target.pathname);
            if (destination) {
              await p.waitForSelector(destination.ready,{visible:true,timeout:2500});
              if(destination.title) await p.waitForFunction(title=>document.querySelector('#main h1')?.textContent.trim()===title,{timeout:2500},destination.title);
            } else {
              await p.waitForFunction(prev => {
                const h=document.querySelector('#main h1');
                return !!(h && h.getClientRects().length && h.textContent.trim() && h.textContent.trim() !== prev);
              },{timeout:3000},beforeH1);
            }
            if (target.pathname==='/me/notifications') {
              await p.waitForFunction(query=>{
                const p=new URLSearchParams(query);
                const active=[...document.querySelectorAll('#notifFilters a.chip-brand')].map(x=>new URL(x.href).searchParams);
                if(p.has('type')&&!active.some(x=>x.get('type')===p.get('type'))) return false;
                for(const k of ['unread','days']) if(p.has(k)&&!active.some(x=>!x.has(k))) return false;
                return true;
              },{timeout:2500},target.search);
            }
            proof='Expected route and its page marker visible';
          } else if (item.tag==='summary' || ['checkbox','radio'].includes(item.type)) {
            const result=await p.$eval(mark,el=>[!!el.checked,!!el.closest('details')?.open]);
            if(result[0]!==pre.checked||result[1]!==pre.opened) proof='Expected native toggle changed';
          }
          if (!proof) {
            // الكنترول نفسه اتغيّرت حالته (تاب/فلتر اتفعّل) أو محتوى الصفحة اتغيّر بعده
            const after=await p.evaluate(()=>{
              const el=document.querySelector('[data-acceptance-target="1"]');
              return {cls:String(el&&el.className||''),pressed:String(el&&el.getAttribute('aria-pressed')||''),
                path:location.pathname+location.search,
                ui:Array.from(document.querySelectorAll('#main [aria-expanded], #main details, #main [class*="open"], #main [class*="active"], #main [hidden]'))
                    .map(el=>el.localName+':'+(el.getAttribute('aria-expanded')||'')+':'+(el.className||'')+':'+(el.hidden?'h':'')).join('|'),
                htmlLen:(document.getElementById('main')||{innerHTML:''}).innerHTML.length};
            });
            if (after.path!==pre.path) { row.reason='Navigated to a route outside the plan'; }
            else if (after.cls!==pre.cls || after.pressed!==pre.pressed) proof='Control state changed after click';
            else if (pre.ui!==undefined && after.ui!==pre.ui) proof='Menu or panel state changed after click';
            else if (Math.abs(after.htmlLen-pre.htmlLen) > 40 && !row.reason) { row.reason='Page content changed only, not attributed'; row.contentChanged=true; }
          }
          if (!proof) {
            // نتيجة واضحة من غير تنقّل: نافذة أو تنبيه ظهر بعد الكليك
            const appeared=await p.evaluate(()=>{
              const vis=el=>!!(el&&el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden');
              const dialog=[...document.querySelectorAll('[role=dialog],.modal,.modal-backdrop,dialog[open]')].some(vis);
              const toast=[...document.querySelectorAll('.toast,.toast-wrap,.snackbar')].some(vis);
              return dialog?'dialog':(toast?'toast':'');
            });
            if(appeared) proof=appeared==='dialog'?'Dialog appeared after click':'Toast appeared after click';
          }
          if (plan.testCopy && row.action) {
            const stateOf = async () => p.evaluate(({sel,item})=>{
              const nodes=[...document.querySelectorAll(sel)].filter(el=>el.getClientRects().length);
              const seen=new Map();
              for (const el of nodes) {
                const label=(el.innerText||el.getAttribute('aria-label')||el.title||el.labels?.[0]?.textContent||el.id||'').trim().replace(/\s+/g,' ').slice(0,100);
                const sig=[el.localName,el.id,label,el.getAttribute('href'),el.getAttribute('type')].join('|');
                const n=seen.get(sig)||0; seen.set(sig,n+1);
                if (sig+'|'+n===item.key) return [String(!!el.checked),String(el.value),String(el.className||''),String(el.getAttribute('aria-pressed')||'')].join('|');
              }
              return null;
            },{sel:selector,item});
            const afterClick = await stateOf();
            const preState=[String(pre.checked),String(pre.value),pre.cls,pre.pressed].join('|');
            if (proof && afterClick && afterClick !== preState) {
              try { await p.close(); } catch (e) {}
              await openPage();
              await go(spec.route);
              const afterReload = await stateOf();
              if (afterReload && afterReload === afterClick) proof = 'Change persisted after reload';
              else { proof=''; row.reason='Change did not persist after reload'; }
            }
          }
          await sleep(260);
          row.blocked=[...blocked]; row.errors=[...errors];
          row.screenshot=`${String(i).padStart(2,'0')}.png`;
          await p.screenshot({path:path.join(dir,row.screenshot)});
          if(proof && !blocked.length && !errors.length) {row.reason=proof;row.status=plan.testCopy?'testcopy':(isolated.length||spec.fixtures?.length?'isolated':'live');}
          else if(blocked.length) row.reason='Audit guard blocked a request';
          else { row.reason='No expected result established from click';
            if(process.env.DEBUG_ROW) console.error('DBG', JSON.stringify({i,label:item.label.slice(0,20),href:item.href,tag:item.tag,acc:item.href?accept(target.pathname):null,proof})); }
        } catch(e) {
          row.reason=e.message.split('\n')[0].slice(0,170);
          row.blocked=[...blocked];
          if(row.action) {
            const name=`${String(i).padStart(2,'0')}.png`;
            try {await p.screenshot({path:path.join(dir,name)}); row.screenshot=name;} catch {}
          }
        } finally {save();}
      }
      save();
      const stats=JSON.parse(fs.readFileSync(path.join(dir,'coverage.json')));
      console.log(JSON.stringify({route:stats.route,role:stats.role,live:stats.live,isolated:stats.isolated,testCopy:stats.testCopy,fields:stats.fields,unverified:stats.unverified}));
      await context.close();
    }
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
