// Two isolated club frames. Use the shipped handler, rules and transport with
// a disposable in-memory club, no sessions, network or production writes.
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';
import { handleVacancy } from '../supabase/functions/vacancy-state/handler.ts';
import { E } from '../tests/vacancy-spare.mjs';

export async function vacancyBrowser(prefix){
  const clubId=crypto.randomUUID(), a=crypto.randomUUID(), b=crypto.randomUUID();
  const assets=new URL('../public/vacancy/',import.meta.url);
  const dir=await mkdtemp(join(tmpdir(),prefix));
  const useWebkit=process.argv[2]==='webkit';
  const browser=await (useWebkit?webkit:chromium).launch({
    executablePath:useWebkit?webkit.executablePath():existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined
  });
  console.log('Screens:',dir);
  const errors=[];
  const now=Date.now();
  let state=E.create({now,seed:2445}), rev=0;
  const receipts=new Map();
  for(const [playerId,name] of [[a,'Mina'],[b,'Robin']]){
    state=E.apply(state,{type:'createSurvivor',playerId,name,background:'guide',strength:'Intelligence'},now);
  }
  const member=id=>state.survivors.find(p=>p.id===id);

  async function frame(memberId,width,height,touch,{atTitle=false}={}){
    const page=await browser.newPage({hasTouch:touch,isMobile:touch,viewport:{width,height},reducedMotion:touch?'no-preference':'reduce'});
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message);});
    page.setDefaultTimeout(20000);
    if(useWebkit)await page.addInitScript(()=>localStorage.setItem('vacancy.painted','1'));
    await page.exposeFunction('vacancyClub',async packet=>{
      const request=new Request('https://vacancy.test/vacancy-state',{
        method:'POST',headers:{Authorization:'Bearer test'},
        body:JSON.stringify({...packet,clubId,memberId}),
      });
      const response=await handleVacancy(request,{
        rules:E, authenticate:async()=>({playerId:memberId,timezone:'America/New_York'}),
        snapshot:async (_,who,id)=>structuredClone({revision:rev,state,priorAction:receipts.get(who+id)||null}),
        commit:async (_,who,version,next,id,action)=>{
          if(version!==rev)return 'conflict';
          rev++;
          state=structuredClone(next);
          if(action)receipts.set(who+id,action);
          return 'saved';
        }
      });
      const res=await response.json();
      if(!response.ok)errors.push(res.error);
      return {...res,source:'vacancy-host',id:packet.id};
    });
    await page.route('**/*',route=>{
      const url=new URL(route.request().url());
      if(url.origin!=='https://vacancy.test')return route.abort();
      if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:
        '<meta name="viewport" content="width=device-width, initial-scale=1"><script>'+
        'addEventListener("message",async e=>{if(e.data.source==="vacancy-client")e.source.postMessage(await vacancyClub(e.data),e.origin)});</script>'+
        '<iframe style="position:fixed;inset:0;width:100%;height:100%;border:none" src="/vacancy/index.html?mode=club#room='+clubId+'.'+memberId+'"></iframe>'});
      if(!url.pathname.startsWith('/vacancy/'))return route.abort();
      const file=new URL(url.pathname.slice('/vacancy/'.length),assets);
      return file.href.startsWith(assets.href)?route.fulfill({path:fileURLToPath(file)}):route.abort();
    });
    const game=page.frameLocator('iframe');
    const query=s=>game.locator(s);
    const press=async selector=>{
      const button=query(selector);
      if(touch)await button.tap();
      else {await button.focus();await button.press('Enter');}
      await expect(query('#app')).not.toHaveAttribute('aria-busy','true');
      await expect(query('.sf-world[aria-busy=true]')).toHaveCount(0);
    };
    await page.goto('https://vacancy.test/');
    if(!atTitle)await press('[data-arrival=enter]');
    return {page,query,press};
  }
  return {frame,a,b,member,browser,dir,receipts,errors,state:()=>state};
}
