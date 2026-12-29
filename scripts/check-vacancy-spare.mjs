// Run with Node 22.18+ and Playwright. Uses the real authenticated action parser,
// server rules and game iframe, with disposable memory in place of club storage.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { mkdtemp } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { chromium, webkit, expect } from '@playwright/test';
import { handleVacancy } from '../supabase/functions/vacancy-state/handler.ts';

const root = new URL('../public/vacancy/',import.meta.url);
for(const [,part] of readFileSync(new URL('index.html',root),'utf8').matchAll(/<script defer src="([a-z-]+)\.js"><\/script>/g)){
  await import('../supabase/functions/_shared/vacancy-'+part+'.js');
  if(part==='engine')break;
}
const engine=globalThis.ColonyEngine;
const clubId='00000000-0000-4000-8000-000000000001';
const playerId='00000000-0000-4000-8000-000000000002';
const ios=process.argv.includes('webkit');
const dir=await mkdtemp(join(tmpdir(),'vacancy-spare-'));
console.log(dir);
const browser=await (ios?webkit:chromium).launch({
  executablePath: !ios && existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined,
});
async function verify(width,height,touch){
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,
    reducedMotion:width===320?'reduce':'no-preference'});
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(15000);
  let revision=0;
  const now=Date.now();
  const receipts=new Map();
  let state=engine.apply(engine.create({now,seed:295}),{
    type:'createSurvivor',playerId,name:'Jules',background:'dispatcher',strength:'Strength',
  },now);
  Object.assign(state.survivors[0],{level:2,salvage:12,lastActive:1});
  state.survivors[0].goods.food=3;
  state.colony.town.levels.trade=2;
  state.colony.supplies=50;
  const host={
    rules:engine,authenticate:async()=>({playerId,timezone:'UTC'}),
    snapshot:async(_,__,id)=>structuredClone({revision,state,priorAction:receipts.get(id)??null}),
    commit:async(_,__,expected,next,id,action)=>{
      if(id&&receipts.has(id))return 'replayed';
      if(expected!==revision)return 'conflict';
      revision++;
      state=structuredClone(next);
      if(id)receipts.set(id,action);
      return 'saved';
    },
  };
  await page.exposeFunction('vacancy',async({id,op,action})=>{
    const response=await handleVacancy(new Request('https://vacancy.test/state',{
      method:'POST',headers:{authorization:'Bearer fixture'},
      body:JSON.stringify({id,op,action,clubId,memberId:playerId}),
    }),host);
    const payload=await response.json();
    if(!response.ok)errors.push(payload.error);
    return {source:'vacancy-host',id,...payload};
  });
  await page.route('**/*',route=>{
    const url=new URL(route.request().url());
    if(url.origin!=='https://vacancy.test')return route.abort();
    if(url.pathname==='/')return route.fulfill({contentType:'text/html',body:
      '<meta name="viewport" content="width=device-width, initial-scale=1"><script>'+
      'addEventListener("message",async e=>{if(e.data.source==="vacancy-client")e.source.postMessage(await vacancy(e.data),e.origin)})</script>'+
      '<iframe style="position:fixed;inset:0;height:100%;width:100%;border:0" src="/vacancy/index.html?mode=club#room='+clubId+'.'+playerId+'"></iframe>'});
    const path=new URL(url.pathname.slice('/vacancy/'.length),root);
    if(!path.href.startsWith(root.href))return route.abort();
    return route.fulfill({path:fileURLToPath(path)});
  });
  const g=page.frameLocator('iframe');
  const press=async selector=>{
    const b=typeof selector==='string'?g.locator(selector):selector;
    if(touch)await b.tap();else await b.press('Enter');
  };
  const choose=text=>press(g.locator('.sk-view button').filter({hasText:text}));
  const go=id=>press('[data-action=skGo][data-id="'+id+'"]');
  const act=op=>press('[data-op="'+op+'"]');
  const snap=async name=>{
    const overflow=await g.locator('html,.drawer,.drawer-body,.sk-view,.main-view,.sk-link,.mail-link,.mail-note,.road-mail,.road-mail button,.story-tabs,.story-tabs button').evaluateAll(els=>
      els.filter(e=>e.scrollWidth>e.clientWidth+1).map(e=>e.className));
    assert.deepEqual(overflow,[],width+' '+name+' '+overflow.join(','));
    const scroll=await g.locator('[data-panel=spare], [data-panel=spare] .drawer-body').evaluateAll(els=>els.map(e=>e.scrollTop));
    assert.ok(scroll.every(n=>n<=1),name+' retained scroll '+scroll);
    await g.locator('.sk-view img, .sk-link img, [data-panel=story] img').evaluateAll(els=>Promise.all(els.map(e=>e.decode())));
    await page.screenshot({path:join(dir,width+'-'+name+'.png'),animations:'disabled'});
  };
  try {
    await page.goto('https://vacancy.test/');
    const arrival = async (screen,selector) => {
      await g.locator('[data-arrival='+selector+']').waitFor();
      const layout=await g.locator('#arrival').evaluate(async el=>{
        await el.ownerDocument.fonts.ready;
        await Promise.all(Array.from(el.querySelectorAll('img'),img=>img.decode()));
        const {clientWidth:w,clientHeight:h}=el.ownerDocument.documentElement;
        const boxes=[...el.querySelectorAll('button')].map(b=>b.getBoundingClientRect());
        return {w,h,overflow:boxes.some(r=>r.top<0||r.left<0||r.right>w+1||r.bottom>h+1),
          height:el.scrollHeight,width:el.scrollWidth};
      });
      await snap(screen);
      assert.ok(!layout.overflow&&layout.height<=layout.h+1&&layout.width<=layout.w+1,JSON.stringify(layout));
    };
    await arrival('welcome','north');
    await press('[data-arrival=north]');
    await expect(g.locator('.sk-view-north')).toBeVisible();
    await press('.drawer-close');
    await expect(g.locator('.sk-link-north')).toBeFocused();
    await page.reload();
    await arrival('returning','explore');
    await press('[data-arrival=intro]');
    await arrival('welcome-back','next');
    await press('[data-arrival=next]');
    await arrival('how-to-help','enter');
    await press('[data-arrival=back]');
    await press('[data-arrival=back]');
    await press('[data-arrival=explore]');
    await press('[data-arrival=staff]');
    await expect(g.locator('.sk-view-staff')).toBeVisible();
    await press('.drawer-close');
    await expect(g.locator('.sk-link-staff')).toBeFocused();
    await page.reload();
    await press('[data-arrival=enter]');
    await g.locator('.motel-sign').waitFor();
    await g.locator('.motel-sign').evaluate(el=>el.ownerDocument.fonts.ready);
    const overlaps=await g.locator('.motel-sign').evaluate(el=>{
      const rect=el.getBoundingClientRect();
      return [...el.ownerDocument.querySelectorAll('.map-pin,.map-switch')].filter(b=>{
        const r=b.getBoundingClientRect();
        return rect.left<r.right&&rect.right>r.left&&rect.top<r.bottom&&rect.bottom>r.top;
      }).map(b=>b.textContent);
    });
    await snap('motel-map');
    assert.deepEqual(overlaps,[]);
    await press('.motel-sign');
    await expect(g.locator('#drawer-title')).toHaveText('Motel status');
    await snap('motel-tonight');
    await press('.motel-tabs [data-id=stores]');
    await expect(g.locator('.motel-store')).toHaveCount(4);
    await snap('motel-stores');
    await press('.motel-tabs [data-id=town]');
    await expect(g.locator('.motel-places button')).toHaveCount(8);
    await snap('motel-town');
    await press('.drawer-close');
    if(!touch)await expect(g.locator('.motel-sign')).toBeFocused();
    await press('.nav-item[data-id=town]');
    await press('.fold-town>summary');
    await press('[data-action=hub-place][data-id=depot][aria-pressed]');
    await snap('depot');
    await press('.fold-town>summary');
    await press('[data-action=hub-place][data-id=trade][aria-pressed]');
    await snap('trading-post');
    await press('.nav-item[data-id=board]');
    await snap('board-guide');
    await press('.board-view .story-sign');
    await expect(g.locator('.story-lead')).toContainText('first key is free');
    await expect(g.locator('.story-other')).toContainText('garden');
    await snap('where-next');
    await press('.story-other [data-action=mission][data-id=garden]');
    await expect(g.locator('#drawer-title')).toContainText('garden');
    assert.deepEqual(state.runs,{});
    await press('.drawer-close');
    if(!touch)await expect(g.locator('.board-view .story-sign')).toBeFocused();
    await press('.nav-item[data-id=survivors]');
    await snap('crew');
    await press('.fold-staff>summary');
    await press('.sk-link-staff');
    await snap('register');
    await choose(/first staff key/i);
    await act('key');
    await choose(/Meet the applicants/);
    await snap('applicants');
    await choose(/Cora Venn/);
    await snap('cook');
    await act('hire');
    await choose(/Plan duties/);
    await snap('jobs');
    await choose(/Keep supper warm/);
    await choose(/^1 food/);
    await choose(/Review plan/);
    await snap('review');
    assert.equal(state.survivors[0].goods.food,3);
    await act('dispatch');
    // The unsigned review also shows a return time. Wait for the assigned worker.
    const shift=g.locator('.sk-reg-active').filter({hasText:'Cora Venn'});
    await expect(shift).toContainText('Keep supper warm');
    await expect(shift).toContainText('Back ');
    assert.equal(state.survivors[0].staff.jobs[0].post,'supper');
    assert.equal(state.survivors[0].goods.food,2);
    await press('.drawer-close');
    await press('.lodge-clock');
    await expect(g.locator('.clock-shift')).toContainText('Cora');
    await snap('clock');
    await press('.drawer-close');
    await press('.nav-item[data-id=journal]');
    await press('.story-book');
    await expect(g.locator('.story-tabs [aria-pressed=true]')).toHaveText('Catch up');
    await snap('catch-up');
    await press('.story-tabs [data-id=stories]');
    await snap('stories');
    await press('.story-folder[data-id=north]');
    await snap('road-story');
    await press('.drawer-close');
    await press('.nav-item[data-id=journal]');
    await press('.fold-archive>summary');
    await press('.sk-link-north');
    await act('route');
    await go('map');
    await snap('map');
    await press('.sk-road-pin[data-id=signal]');
    await act('inspect');
    await expect(g.locator('.sk-road')).toContainText('Eddie');
    await snap('meeting');
    await go('talk');
    await snap('dialogue');
    await go('answer:listen');
    await act('answer');
    await g.locator('[data-action=skGo][data-id=ballot]').waitFor();
    await press('.drawer-close');
    await press('.nav-item[data-id=journal]');
    await press('.story-book');
    await expect(g.locator('.story-lead')).toContainText(/vote/i);
    await snap('vote-slip');
    await press('.drawer-foot [data-action=road-page][data-id=ballot]');
    assert.equal(state.survivors[0].north.vote,undefined);
    await go('vote:shelter');
    await act('vote');
    await expect.poll(()=>state.survivors[0].north?.vote).toBe('shelter');
    state.syncedAt-=(state.north.mail.table-state.minute)*60000;
    await page.reload();
    await press('[data-arrival=enter]');
    await press('.nav-item[data-id=journal]');
    await expect(g.locator('.mail-link')).toContainText('1 awaiting reply');
    await press('.mail-link');
    await expect(g.locator('.road-mail button')).toHaveCount(1);
    await snap('waiting-letter');
    await press('.road-mail [data-id="mail:table"]');
    await press('[data-op=write][data-id="table:0"]');
    await expect.poll(()=>state.survivors[0].north?.letters.table).toBe(0);
    assert.equal(state.survivors[0].north.vote,'shelter');
    state.syncedAt-=(state.north.deadline-state.minute)*60000;
    await page.reload();
    await press('[data-arrival=enter]');
    await press('.nav-item[data-id=journal]');
    await press('.fold-archive>summary');
    await press('.sk-link-north');
    await go('bus');
    await expect(g.locator('.sk-caption')).toContainText('Two bells');
    await snap('return');
    await go('reveal');
    await go('end');
    await go('clue');
    await press('[data-op=match][data-id="1"]:not(.sk-road-back)');
    await go('yard');
    await snap('yard');
    assert.equal(state.north.yard,true);
    for(let i=0;i<6;i++){
      await go('last:'+i);
      await expect(g.locator('.sk-road header')).toContainText((i+1)+' of 6');
      if(i===0||i===3||i===5)await snap('roll-call-'+(i+1));
      if(i===3){
        await press('.sk-road-post summary');
        await expect(g.locator('.sk-road-post p').first()).toBeVisible();
      }
    }
    await expect(g.locator('.sk-last-end')).toContainText('End');
    await press('.sk-road [data-action=story][data-id=stories]');
    await press('.story-folder[data-id=north]');
    await press('.drawer-foot [data-action=road-page]');
    await go('home');
    await go('decision');
    await expect(g.locator('.sk-road')).toContainText('Your vote');
    await snap('filed-vote');
    await press('.drawer-close');
    await press('.nav-item[data-id=journal]');
    await press('.mail-link');
    await expect(g.locator('.story-tabs [aria-pressed=true]')).toHaveText('Letters');
    await expect(g.locator('.mail-note[open]')).toContainText('Della Shaw');
    await expect(g.locator('.road-mail [data-id="mail:table"]')).toContainText('Read your reply');
    await expect(g.locator('.road-mail [data-id="mail:carbon"]')).toContainText('Filed without a reply');
    await snap('letters');
    await press('[data-project=letter-clue] summary');
    await expect(g.locator('[data-project=letter-clue] .mail-signed')).toBeVisible();
    await press('.story-tabs [data-id=stories]');
    await press('.story-folder[data-id=north]');
    await press(g.locator('.story-page').filter({hasText:'A note from Della'}).locator('summary'));
    await press('[data-id="letters/della"]');
    await expect(g.locator('.mail-note[open]')).toContainText('Della Shaw');
    await press('.story-back');
    await expect(g.locator('[data-id="letters/della"]')).toBeFocused();
    await press('.story-tabs [data-id=timeline]');
    await snap('timeline');
    await press(g.locator('.story-event').first());
    await press('.story-back');
    await expect(g.locator('.story-tabs [aria-pressed=true]')).toHaveText('Timeline');
    await press('.story-tabs [data-id=stories]');
    await press('.story-folder[data-id=north]');
    await snap('road-ending');
    assert.equal(state.survivors[0].staff.duties,1);
    assert.deepEqual(errors,[]);
    console.log('PASS',width,height,touch?'touch':'keyboard');
  }catch(e){
    await page.screenshot({path:join(dir,width+'-error.png')});
    console.error(errors,await g.locator('body').innerText().then(t=>t.slice(-640)).catch(()=>''));
    throw e;
  }finally{await page.close();}
}
try{
  for(const size of [[320,568,true],[390,844,true],[844,390,true],[1280,820,false]])await verify(...size);
}finally{await browser.close();}
