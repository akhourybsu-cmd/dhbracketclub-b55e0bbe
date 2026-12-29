// node --import tsx scripts/check-vacancy-reel.mjs [webkit]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { vacancyBrowser } from './vacancy-club-browser.mjs';

const {frame,a,b,browser,dir,errors,receipts}=await vacancyBrowser('vacancy-reel-');
const film=key=>'[data-film="'+key+'"]';
async function shot({page,query},name){
  await page.waitForTimeout(850);
  if(await query('.vf-index,.vf-end').evaluateAll(els=>els.some(el=>!el.hidden))){
    await expect(query('.vf-stage')).toBeHidden();
    await expect(query('.vac-film footer')).toBeHidden();
    await expect(query('.vf-haze')).toHaveCSS('background-color',/rgba?\(6, 19, 21/);
  }
  await page.screenshot({path:join(dir,name+'.png')});
  const overflow=await query('html,.vac-film,.vf-stage,.vf-controls,.vac-film button,button.film-ticket').evaluateAll(els=>
    els.filter(el=>el.clientWidth&&(el.scrollWidth>el.clientWidth+1||el.matches('.vf-stage')&&el.scrollHeight>el.clientHeight+2))
      .map(el=>[el.className,el.clientWidth,el.scrollWidth,el.clientHeight,el.scrollHeight]));
  assert.deepEqual(overflow,[],name+' overflow');
}
try{
  const phone=await frame(a,375,740,true,{atTitle:true});
  const {page,query,press}=phone;
  await expect(query('.ticket-title')).toBeVisible();
  await shot(phone,'title');
  const initial=receipts.size;
  await press('.ticket-title');
  await expect(query('.vf-copy p')).toContainText('little boy');
  await expect(query('.vf-screen img').first()).toBeVisible();
  await shot(phone,'opening');
  const visible=await query('.vf-screen img').evaluateAll(images=>images.some(img=>
    img.complete&&img.naturalWidth>0&&Number(getComputedStyle(img).opacity)>0.25));
  assert.ok(visible,'the title painting must stay visible throughout the opening');
  await expect(query('.vf-copy p')).toContainText('bridge',{timeout:16000});
  await press(film('toggle'));
  await expect(query(film('toggle'))).toHaveAttribute('aria-label','Play');
  await press(film('prev'));
  await page.setViewportSize({width:320,height:568});
  await shot(phone,'small');
  await press(film('list'));
  await shot(phone,'chapters');
  await press('[data-chapter="1"]');
  await expect(query('.vf-copy h2')).toHaveText('The returns counter');
  await page.setViewportSize({width:740,height:375});
  await shot(phone,'landscape');
  await press(film('close'));
  await expect(query('.ticket-title')).toBeVisible();
  await page.setViewportSize({width:375,height:740});
  await press('[data-arrival=enter]');
  await press('.nav-item[data-id=journal]');
  await shot(phone,'journal');
  await press('.ticket-journal');
  await press(film('next'));
  await expect(query('.vf-copy p')).toContainText('bridge');
  await press(film('close'));
  await expect(query('.ticket-journal')).toBeVisible();
  assert.equal(receipts.size,initial);
  await press('.nav-item[data-id=map]');
  await press('.fold-places > summary');
  await press('.operations .front-link');
  await press('.fx-body [data-do="do/start/"]');
  await press('.sf-world nav [data-do="see/log"]');
  await shot(phone,'fronts');
  const beforeFilm=receipts.size;
  await press('.ticket-yard');
  await expect(query('.vf-copy h2')).toHaveText('The last key');
  await press(film('list'));
  await expect(query('.vf-index nav')).toContainText('Six Fronts');
  await press(film('back'));
  await press(film('close'));
  await expect(query('.ticket-yard')).toBeVisible();
  await page.close();
  const desktop=await frame(b,1280,800,false);
  await desktop.press('.nav-item[data-id=journal]');
  await desktop.press('.ticket-journal');
  await desktop.page.keyboard.press('Space');
  await desktop.page.keyboard.press('ArrowRight');
  await expect(desktop.query('.vf-copy p')).toContainText('bridge');
  await desktop.page.keyboard.press('ArrowLeft');
  await shot(desktop,'desktop');
  await desktop.press(film('list'));
  await shot(desktop,'desktop-chapters');
  await desktop.page.keyboard.press('Escape');
  await desktop.page.keyboard.press('End');
  await desktop.page.keyboard.press('ArrowRight');
  await expect(desktop.query('.vf-end')).toBeVisible();
  await shot(desktop,'final');
  await desktop.press(film('again'));
  await expect(desktop.query('.vf-copy h2')).toHaveText('The last key');
  await desktop.page.keyboard.press('Escape');
  await expect(desktop.query('.vac-film')).toHaveCount(0);
  await expect(desktop.query('.ticket-journal')).toBeFocused();
  assert.equal(receipts.size,beforeFilm);
  assert.deepEqual(errors,[]);
  console.log('PASS Day 1 autoplay, phone, landscape, Journal, Six Fronts, keyboard, reduced motion and two members without replay writes');
}finally{await browser.close();}
