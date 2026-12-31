// node --import tsx scripts/check-vacancy-menus.mjs [webkit]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect as pwExpect } from '@playwright/test';
import { vacancyBrowser } from './vacancy-club-browser.mjs';
import { labelIssues } from './vacancy-labels.mjs';

const expect=pwExpect.configure({timeout:20000});
const {frame,a,b,browser,dir,errors,receipts}=await vacancyBrowser('vacancy-menus-');
const menu='.drawer[data-panel=game-menu]';
const back='.drawer-head .trail-back';
const on=id=>'.nav-item[data-id='+id+']';
const switchTo=id=>'.sk-bindings [data-id='+id+']';
const fold=id=>'.fold-'+id+'>summary';
const close='.drawer-close';

try {
  for(const touch of [true,false]){
    const {page,query,press}=await frame(touch?a:b,touch?375:1280,touch?740:850,touch,{atTitle:true});
    page.setDefaultTimeout(60000);
    await page.emulateMedia({reducedMotion:'reduce'});
    await press('[data-arrival=enter]');
    const shot=async name=>{
      await page.waitForTimeout(230);
      const file=page.viewportSize().width+'-'+name;
      await page.screenshot({path:join(dir,file+'.png'),animations:'disabled'});
      const overflow=await query('html,.drawer,.drawer-body,.drawer-head,.drawer-foot,.menu-keys,.vac-fold,.sk-bindings,.board-tools,.line-dial')
        .evaluateAll(els=>els.filter(el=>el.clientWidth>0&&el.scrollWidth>el.clientWidth+1).map(el=>[el.className,el.scrollWidth,el.clientWidth]));
      assert.deepEqual(overflow,[],file);
      assert.deepEqual(await query('#app').evaluate(labelIssues),[],file);
    };
    await press('.lodge-menu');
    await expect(query('.menu-goal')).toContainText('Work the cistern');
    await expect(query(menu+' [data-vacancy-exit]')).toBeInViewport();
    await shot('menu');
    await press(fold('settings'));
    await expect(query('.fold-settings[open]')).toBeVisible();
    if(await query('[data-action=world-mode]').filter({hasText:'Use painted'}).count())await press('[data-action=world-mode]');
    await press(fold('settings'));
    await press('.menu-goal');
    await expect(query(back)).toHaveAccessibleName('Back to Game menu');
    await press(back);
    await expect(query('.menu-goal')).toBeFocused();
    await press('.menu-keys [data-action=my-character]');
    await expect(query('.pack-tabs [data-id=pack]')).toHaveAttribute('aria-pressed','true');
    await shot('pack');
    await press(back);
    await press('.menu-keys [data-action=ledger]');
    await press('.motel-tabs [data-id=stores]');
    await shot('stores');
    await press(back);
    await press('.menu-keys [data-action=clock]');
    await press(fold('break'));
    await shot('schedule');
    await press('.drawer [data-action=desk]');
    await shot('desk');
    await expect(query(back)).toHaveAccessibleName('Back to Schedule');
    await page.keyboard.press('Escape');
    await expect(query('.fold-break[open] [data-action=desk]')).toBeFocused();
    await press(back);
    await press('.menu-keys [data-action=guide]');
    await press('.guide-tabs [data-id=work]');
    await shot('guide');
    await press('.guide-chapter[open] [data-action=clock]');
    await expect(query(back)).toHaveAccessibleName('Back to Field guide');
    await press(back);
    await expect(query('.guide-tabs [data-id=work]')).toHaveAttribute('aria-pressed','true');
    await press(close);
    await press(on('survivors'));
    await press(fold('staff'));
    await press('.fold-staff [data-id=staff]');
    await shot('staff');
    await press('.sk-reg-empty');
    await expect(query(back)).toHaveAccessibleName('Back to My staff');
    await press(back);
    for(const name of ['market','stays','north']){
      await press(switchTo(name));
      await shot(name);
    }
    await press(close);
    await press(on('board'));
    await press(fold('desk'));
    await shot('board');
    await press('.board-tools [data-action=raids]');
    await press('.raid-site:first-child');
    await shot('raid');
    await page.keyboard.press('Escape');
    await expect(query('.raid-site:first-child')).toBeVisible();
    await press(close);
    await press('.board-tools [data-action=line]');
    await shot('line');
    await query('.line-dial [aria-pressed=true]').press('ArrowRight');
    await expect(query('.line-dial [data-id="1"]')).toHaveAttribute('aria-pressed','true');
    await press(close);
    await press(on('journal'));
    await press(fold('archive'));
    await shot('journal');
    await press('.lodge-menu');
    if(touch)for(const [width,height] of [[320,568],[667,375]]){
      await page.setViewportSize({width,height});
      await shot('menu');
      await expect(query(menu+' [data-vacancy-exit]')).toBeInViewport();
      await expect(query(menu+' .drawer-foot [data-action=close]')).toBeInViewport();
    }
    await press(menu+' .drawer-foot [data-action=close]');
    await expect(query('.fold-archive[open]')).toBeVisible();
    await page.close();
  }
  assert.equal(receipts.size,0,'Opening menus should never send a game command');
  assert.deepEqual(errors,[]);
  console.log('Motel menus, display settings, guided returns, touch and keyboard passed');
} finally {
  await browser.close();
}
