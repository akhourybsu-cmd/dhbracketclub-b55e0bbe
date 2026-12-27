// node --import tsx scripts/check-vacancy-homes.mjs [webkit]
// Two isolated club frames. Use the shipped handler, rules and transport with
// a disposable in-memory club, no sessions, network or production writes.
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';
import { handleVacancy } from '../supabase/functions/vacancy-state/handler.ts';
import { E } from '../tests/vacancy-spare.mjs';

const clubId=crypto.randomUUID(), a=crypto.randomUUID(), b=crypto.randomUUID();
const assets=new URL('../public/vacancy/',import.meta.url);
const dir=await mkdtemp(join(tmpdir(),'lamp-row-'));
const useWebkit=process.argv[2]==='webkit';
const browser=await (useWebkit?webkit:chromium).launch({
  executablePath:!useWebkit&&existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined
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
Object.assign(member(a),{salvage:10,energy:2});
async function frame(memberId,width,height,touch){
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
  };
  const pick=(act,id)=>press('[data-action="lamp-'+act+'"]'+(id?'[data-id="'+id+'"]':'')+(act==='slot'?'.lr-tab':''));
  const shot=async name=>{
    await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
    const overflow=await query('html,.lr-panel,.lr-body,.lr-layout,.lr-foot,.lr-info,.lr-link').evaluateAll(els=>
      els.filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
    assert.deepEqual(overflow,[],name+' overflow '+JSON.stringify(overflow));
    await expect(query('.lr-foot .lr-primary')).toBeInViewport();
  };
  await page.goto('https://vacancy.test/');
  await press('[data-arrival=enter]');
  return {page,query,press,pick,shot};
}
try{
  const {page,query,press,pick,shot}=await frame(a,375,740,true);
  await press('.nav-item[data-id=town]');
  await press('.lr-town');
  await expect(query('.lr-panel')).toHaveAttribute('data-page','intro');
  await shot('welcome');
  await pick('mine');
  await pick('pick','harbor');
  await shot('paint');
  await pick('slot','yard');
  await expect(query('.lr-tile')).toHaveCount(2);
  await pick('pick','planters');
  await pick('face','inside');
  await pick('slot','bed');
  await pick('pick','patchwork');
  await pick('build');
  await shot('moved-in');
  assert.equal(member(a).home.design.bed,'patchwork');
  assert.equal(member(a).salvage,10);
  await pick('edit');
  await pick('slot','shelf');
  await pick('pick','telescope');
  await shot('furnish');
  await pick('review');
  await shot('review');
  assert.equal(member(a).salvage,10);
  await pick('save');
  assert.equal(member(a).salvage,7);
  await pick('fire');
  await shot('fireplace');
  await pick('hearth');
  await pick('rest');
  assert.equal(member(a).energy,3);
  assert.equal(member(a).salvage,1);
  await expect(query('[data-action=lamp-rest]')).toBeDisabled();
  await shot('warm');
  await pick('back');
  await shot('road');
  await pick('close');
  await page.reload();
  await press('[data-arrival=enter]');
  await press('.lodge-menu');
  await press('.lr-menu');
  await expect(query('.lr-panel')).toHaveAttribute('data-page','row');
  await pick('visit',1);
  await expect(query('.lr-scene [role=img]')).toHaveAttribute('aria-label',/Telescope/);
  await expect(query('[data-action=lamp-rest]')).toBeDisabled();
  await page.setViewportSize({width:667,height:375});
  await pick('edit');
  await pick('slot','shelf');
  await pick('pick','jars');
  await shot('landscape');
  await pick('close');
  await expect(query('[data-action=lamp-discard]')).toBeVisible();
  await pick('discard');
  assert.equal(member(a).home.design.shelf,'telescope');
  const visitor=await frame(b,1360,840,false);
  await visitor.press('.lr-colony');
  await visitor.pick('row');
  await visitor.shot('desktop-row');
  await visitor.pick('visit',1);
  await visitor.shot('visitor');
  await expect(visitor.query('[data-action=lamp-edit]')).toHaveCount(0);
  await expect(visitor.query('.lr-finds')).toContainText('Telescope');
  await visitor.pick('star');
  await expect(visitor.query('[data-action=lamp-star]')).toBeDisabled();
  assert.equal(member(a).home.starCount,1);
  await visitor.page.keyboard.press('Escape');
  await visitor.pick('mine');
  await visitor.pick('pick','plum');
  await visitor.shot('desktop-build');
  await visitor.pick('build');
  assert.equal(member(b).home.design.paint,'plum');
  await page.setViewportSize({width:320,height:568});
  await query('body').evaluate(()=>window.dispatchEvent(new Event('online')));
  await press('.nav-item[data-id=town]');
  await press('.lr-town');
  await expect(query('button.vhr-porch')).toHaveCount(2);
  await shot('small-row');
  await pick('pan',1);
  await pick('visit',2);
  await shot('small-visit');
  await pick('back');
  await pick('mine');
  await expect(query('.lr-stars')).toContainText('1 star');
  await pick('edit');
  await pick('face','outside');
  await shot('small-editor');
  assert.equal(receipts.size,6);
  assert.deepEqual(errors,[]);
  console.log('Passed. Two members, six confirmed actions, reload, visits, keyboard, touch, portrait and landscape.');
}catch(e){
  for(const [i,context] of browser.contexts().entries())await context.pages()[0]?.screenshot({path:join(dir,'failure'+i+'.png')});
  if(errors.length)console.error(errors);
  throw e;
}finally{await browser.close();}
