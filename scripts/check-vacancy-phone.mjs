// node --import tsx scripts/check-vacancy-phone.mjs [webkit]
// Two club members in the real game, with a disposable save and no network writes.
import assert from 'node:assert/strict';
import {join} from 'node:path';
import {expect as pwExpect} from '@playwright/test';
import {vacancyBrowser} from './vacancy-club-browser.mjs';

const expect=pwExpect.configure({timeout:30000});
const {frame,a,b,browser,dir,errors,receipts,member,state}=await vacancyBrowser('vacancy-phone-');
const id='line-wakecall-1';
const offer='.line-job[data-id='+id+']';
const joinButton='.drawer-foot [data-action=join]';
const radio='.drawer-foot [data-action=line]';
const back='.drawer-head .trail-back';
async function setTextSize(query,size){
  await query('html').evaluate((el,value)=>{
    el.style.fontSize=value;
    window.dispatchEvent(new Event('resize'));
  },size);
}

// A button can have no horizontal overflow while still spelling out each
// word vertically. Check the line boxes of individual words as well.
async function check({page,query},name,compact=true){
  await page.waitForTimeout(180);
  const issues=await query('.drawer').evaluate((panel,compact)=>{
    const failed=[];
    const foot=panel.querySelector('.drawer-foot').getBoundingClientRect();
    const bounds=panel.getBoundingClientRect();
    if(bounds.left < -1 || bounds.right>innerWidth+1)failed.push('drawer outside viewport');
    if(compact && (foot.bottom>innerHeight+1 || foot.height>innerHeight*.4))failed.push('oversized or unreachable footer');
    if(getComputedStyle(panel.querySelector('.drawer-head')).display==='none')failed.push('missing header');
    for(const el of [panel,...panel.querySelectorAll('.drawer-head,.drawer-body,.drawer-foot,.drawer-foot button,.shift-roles button')]){
      if(el.scrollWidth>el.clientWidth+1)failed.push('overflow '+el.className);
      if(!el.matches('button')||!el.clientWidth)continue;
      const box=el.getBoundingClientRect();
      if(box.height<44 || box.width<44)failed.push('small target '+el.textContent);
      if(compact && el.closest('.drawer-foot') && box.height>80)failed.push('tall action '+el.textContent);
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
      for(let node=walker.nextNode();node;node=walker.nextNode()){
        for(const match of node.data.matchAll(/[A-Za-z0-9]+/g)){
          const range=document.createRange();
          range.setStart(node,match.index);
          range.setEnd(node,match.index+match[0].length);
          const rects=[...range.getClientRects()].filter(r=>r.width);
          if(rects.some(r=>Math.abs(r.y-rects[0].y)>1))failed.push('split word '+match[0]);
        }
      }
    }
    return failed;
  },compact);
  await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  assert.deepEqual(issues,[],name);
}
try {
  Object.assign(state().colony.line.channels[1],{call:'wakecall',branch:true});
  Object.assign(member(a).stats,{Composure:2,Charisma:2.5});
  member(a).level=20;
  const first=await frame(a,393,741,true,{atTitle:true});
  const {page,query,press}=first;
  page.setDefaultTimeout(60000);
  await page.emulateMedia({reducedMotion:'reduce'});
  await press('[data-arrival=enter]');
  for(const edge of ['top','right','bottom','left']){
    await expect(query('html')).toHaveCSS('--vac-safe-'+edge,'0px');
  }
  await press('.lodge-menu');
  await press('.menu-keys [data-action=guide]');
  await press('.guide-tabs [data-id=road]');
  await press('.guide-chapter[open] [data-action=line]');
  await press('.line-dial [data-id="1"]');
  await press(offer);
  await expect(query(back)).toHaveAccessibleName('Back to Night Line');
  await expect(query(radio)).toHaveCount(0);
  for(const role of ['lead','help']){
    await press('.shift-roles [data-id='+role+']');
    const odds=await query('.shift-roles .selected .role-odds').innerText();
    await expect(query(joinButton)).toHaveAccessibleName('Start a crew 1 energy · Success '+odds);
  }
  for(const [width,height] of [[393,741],[320,497],[360,640],[375,667],[430,822],[667,329],[844,369]]){
    await page.setViewportSize({width,height});
    await query('.shift-roles').evaluate(el=>el.scrollIntoView({block:'center'}));
    await check(first,'dial-'+width);
    await expect(query('.shift-roles .selected')).toBeInViewport({ratio:0.99});
    await expect(query(joinButton)).toBeInViewport({ratio:0.99});
  }
  await page.setViewportSize({width:375,height:667});
  await setTextSize(query,'22px');
  await query('.shift-roles').evaluate(el=>el.scrollIntoView({block:'center'}));
  await check(first,'dial-large-text',false);
  await setTextSize(query,'');
  await press(back);
  await expect(query('.line-dial [data-id="1"]')).toHaveAttribute('aria-pressed','true');
  await press(offer);
  assert.equal(receipts.size,0,'preview and role changes are free');
  await press(joinButton);
  await expect.poll(()=>receipts.size).toBe(1);
  assert.ok(state().runs[id]);
  await page.close();

  const recruit=await frame(b,393,741,true,{atTitle:true});
  recruit.page.setDefaultTimeout(60000);
  await recruit.page.emulateMedia({reducedMotion:'reduce'});
  await recruit.press('[data-arrival=enter]');
  await recruit.press('.lodge-clock');
  await recruit.press('.clock-shift [data-id='+id+']');
  await expect(recruit.query(joinButton)).toContainText('Join crew');
  await expect(recruit.query(radio)).toBeVisible();
  for(const [width,height] of [[393,741],[320,497],[375,667],[667,329],[1280,800]]){
    await recruit.page.setViewportSize({width,height});
    await recruit.query(joinButton).evaluate(el=>el.scrollIntoView({block:'end'}));
    await check(recruit,'schedule-'+width);
  }
  await recruit.page.setViewportSize({width:360,height:640});
  await setTextSize(recruit.query,'22px');
  await recruit.query(radio).scrollIntoViewIfNeeded();
  await check(recruit,'large-text',false);
  await recruit.press(radio);
  await expect(recruit.query('.line-dial [data-id="1"]')).toHaveAttribute('aria-pressed','true');
  assert.equal(receipts.size,1);
  assert.deepEqual(errors,[]);
  console.log('Night Line phone controls passed on both routes.');
} finally {
  await browser.close();
}
