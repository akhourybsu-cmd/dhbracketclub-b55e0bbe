// node --import tsx scripts/check-vacancy-fronts.mjs [webkit]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { vacancyBrowser } from './vacancy-club-browser.mjs';

const {frame,a,b,member,browser,dir,errors,state}=await vacancyBrowser('six-fronts-');
const yard='.operations .front-link';
const action=key=>(['see/atlas','see/build'].includes(key)?'.sf-world nav ':'.sf-world ')+'[data-do="'+key+'"]';
const sheet=key=>'.fx-body [data-do="'+key+'"]';
async function shot(client,name){
  const {page,query}=client;
  await page.waitForTimeout(250);
  await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  const overflow=await query('html,.sf-world,.fx-body,.fx-shell,.fx-stage,.sf-world button').evaluateAll(els=>
    els.filter(el=>el.clientWidth&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.clientWidth,el.scrollWidth]));
  assert.deepEqual(overflow,[],name+' horizontal overflow');
}
try{
  const phone=await frame(a,375,740,true);
  const {page,query,press}=phone;
  const tap=k=>press(action(k));
  const choose=k=>press(sheet(k));
  await press(yard);
  await shot(phone,'intro');
  await choose('do/start/');
  await expect(query('.fx-scrim')).toBeHidden();
  await shot(phone,'yard');
  const scene=query('.sf-world canvas');
  const box=await scene.boundingBox();
  // Tap the stockpile on the real painted map, then walk away with the keyboard.
  const scale=Math.min(box.width/960,box.height/640);
  await scene.tap({position:{x:box.width/2+(202-480)*scale,y:box.height/2+(170-320)*scale}});
  await expect(query('.fx-head')).toContainText(/stockpile/i);
  await tap('close');
  await page.setViewportSize({width:320,height:568});
  await shot(phone,'small');
  await tap('see/build');
  await choose('see/plot1');
  await choose('do/lot/1-bastion');
  assert.equal(state().fronts.plots[1],'bastion');
  assert.equal(member(a).energy,0);
  await page.setViewportSize({width:740,height:375});
  await shot(phone,'landscape');
  await page.setViewportSize({width:375,height:740});
  await press('.sf-world nav [data-do="go/roads"]');
  await shot(phone,'county');
  await tap('see/atlas');
  await choose('see/threat0');
  await choose('go/site0');
  await shot(phone,'carbon-copy');
  await tap('see/mission0');
  await expect(query(sheet('do/scout/0'))).toBeDisabled();
  await tap('close');
  await tap('exit/');
  await expect(query('.sf-world')).toHaveCount(0);
  const friend=await frame(b,1280,800,false);
  const key=k=>friend.press(action(k));
  const select=k=>friend.press(sheet(k));
  await friend.press(yard);
  await shot(friend,'desktop');
  await friend.page.keyboard.press('ArrowRight');
  await friend.press('.sf-world nav [data-do="go/roads"]');
  await key('see/atlas');
  await select('see/threat0');
  await select('go/site0');
  await key('see/mission0');
  await select('do/scout/0');
  await expect(friend.query('.fx-body')).toContainText('Toll book');
  await shot(friend,'first-clue');
  await key('close');
  await key('see/mission0');
  await select('do/take/0');
  assert.equal(state().fronts.scores[0],-1);
  await key('close');
  await key('exit/');
  // Leave the club closed across a real refill. The next authenticated
  // load reconciles time, not a clock or balance supplied by the frame.
  state().syncedAt-=720*60_000;
  await friend.page.reload();
  await friend.press('[data-arrival=fronts]');
  await friend.press('.sf-world nav [data-do="go/base"]');
  await friend.press('.sf-world nav [data-do="go/roads"]');
  await key('see/atlas');
  await select('see/threat0');
  await select('go/site0');
  await key('see/mission0');
  await select('do/take/0');
  assert.equal(state().fronts.scores[0],-2);
  await select('see/risk0');
  assert.equal(state().fronts.attack,null);
  await select('do/force/0');
  await friend.press('nav [data-do="see/watch"]');
  await select('see/post0');
  await select('do/station/0');
  await friend.page.close();
  await page.reload();
  await press('[data-arrival=enter]');
  await press(yard);
  await expect(query('.fx-body')).toContainText('Robin');
  await shot(phone,'invasion');
  await choose('see/post1');
  await choose('do/station/1');
  assert.equal(state().fronts.attack.crew.length,2);
  await shot(phone,'defenders');
  await tap('exit/');
  await press('.nav-item[data-id=journal]');
  await press('.journal-desk .front-link');
  await expect(query('.fx-body')).toContainText('Toll book');
  await tap('close');
  await tap('see/build');
  await choose('exit/perimeter');
  await expect(query('[data-project=perimeter]')).toBeVisible();
  await shot(phone,'perimeter');
  await press('[data-project=perimeter] [data-target="perimeter/shared"]');
  assert.equal(state().colony.town.work.perimeter,1);
  // Advance across all three waves between requests and reload.
  // Verify the victory on arrival, including the crew's saved posts.
  state().syncedAt-=381*60_000;
  await page.reload();
  await press('[data-arrival=fronts]');
  assert.equal(state().fronts.attack,null);
  assert.equal(state().fronts.last.won,true);
  assert.equal(state().fronts.wins,1);
  assert.equal(member(a).frontWork.waves,3);
  assert.equal(member(b).frontWork.waves,3);
  await press('.sf-world nav [data-do="see/log"]');
  await expect(query('.fx-body')).toContainText('Motel held');
  await expect(query('.fx-body')).toContainText('We hung the axle chain over the gate');
  await shot(phone,'homecoming');
  assert.deepEqual(errors,[]);
  console.log('Six Fronts · two club members, crew, construction, defense, journal and perimeter passed.');
}finally{
  if(errors.length)console.error(errors);
  await browser.close();
}
