// node --import tsx scripts/check-vacancy-wayfinding.mjs [webkit]
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { expect as pwExpect } from '@playwright/test';
import { vacancyBrowser } from './vacancy-club-browser.mjs';

const expect=pwExpect.configure({timeout:25000});
const {frame,a,b,member,browser,dir,errors,state,receipts}=await vacancyBrowser('vacancy-wayfinding-');
async function shot({page,query},name){
  await page.waitForTimeout(280);
  await page.screenshot({path:join(dir,name+'.png'),animations:'disabled'});
  const issues=await query('html,.vac-fold,.shift-fold,.fx-fold,.fx-body,.drawer,.sf-world').evaluateAll(elements=>elements.flatMap(el=>{
    if(el.clientWidth&&el.scrollWidth>el.clientWidth+1)return [[el.className,el.scrollWidth,el.clientWidth]];
    return [];
  }));
  assert.deepEqual(issues,[],name+' overflow');
}
async function checkMap(client,name){
  const {query}=client;
  const failures=await query('.map-stage').evaluate(stage=>{
    const doc=stage.ownerDocument,win=doc.defaultView;
    const issues=[];
    const viewport=stage.getBoundingClientRect();
    if(Math.abs(viewport.width-win.innerWidth)>1||Math.abs(viewport.height-win.innerHeight)>1)issues.push('World does not fill viewport');
    const active=doc.querySelector('.game-shell[inert]');
    if(active)issues.push('The map is still covered by a dialog');
    for(const button of doc.querySelectorAll('.map-pin,.map-switch button,.shift-cue,.map-tools>button,.fold-places>summary,.motel-sign,.nav-item,.map-signals button')){
      const r=button.getBoundingClientRect();
      if(!r.width){
        if(button.matches('.nav-item'))issues.push('Hidden '+button.dataset.id);
        continue;
      }
      const label=button.querySelector('.pin-label')?.getBoundingClientRect();
      if(label&&label.width){
        const over=doc.elementFromPoint(label.left+label.width/2,label.top+label.height/2);
        if(!button.contains(over))issues.push('Hidden sign '+button.dataset.id);
      }
      const hit=doc.elementFromPoint(r.left+r.width/2,r.top+r.height/2);
      if(!button.contains(hit))issues.push((button.dataset.id||button.className)+' covered by '+hit?.className);
    }
    return issues;
  });
  assert.deepEqual(failures,[],name+' blocked controls');
}
const rail=id=>'.nav-item[data-id='+id+']';
const open=id=>'.fold-'+id+'>summary';
const fx=id=>'.fx-body [data-do="'+id+'"]';
try {
  const mobile=await frame(a,375,740,true,{atTitle:true});
  const {page,query,press}=mobile;
  // Software WebKit can take several seconds per animated frame at startup.
  page.setDefaultTimeout(60000);
  if(process.argv[2]==='webkit')await page.emulateMedia({reducedMotion:'reduce'});
  await press('[data-arrival=enter]');
  await expect(query('.shift-cue')).toBeVisible();
  await expect(query('.operations .front-link')).toBeHidden();
  await shot(mobile,'colony');
  await checkMap(mobile,'motel');
  await expect(query('.map-pin.objective')).toHaveAttribute('data-id','Courtyard');
  await press('.map-pin.objective');
  await expect(query('.drawer-foot [data-id=cistern]')).toBeVisible();
  await press('.drawer-foot [data-id=cistern]');
  await expect(query('.drawer [data-action=join]')).toBeInViewport();
  await shot(mobile,'preview');
  await press('.drawer-close');
  await press('.map-tools .recommendations-link');
  await expect(query('.drawer[data-panel=recommendations]')).toBeVisible();
  await press('.drawer-close');
  await page.setViewportSize({width:667,height:375});
  await shot(mobile,'motel-wide');
  await checkMap(mobile,'wide');
  await page.setViewportSize({width:375,height:740});
  await press(open('places'));
  await expect(query('.lr-colony')).toBeInViewport({ratio:0.92});
  await shot(mobile,'explore');
  await press(open('places'));
  await press(rail('town'));
  await shot(mobile,'town');
  await press(open('town'));
  await shot(mobile,'directory');
  await press('.town-places [data-id=water]');
  await expect(query('.town-places')).toBeHidden();
  await expect(query('.town-sign[data-service=water]')).toBeInViewport();
  await press(rail('survivors'));
  await press(open('staff'));
  await expect(query('.fold-staff [data-id=staff]')).toBeVisible();
  await press(rail('journal'));
  await expect(query('.ticket-journal')).toBeVisible();
  await shot(mobile,'journal');
  await press(rail('board'));
  await shot(mobile,'board');
  await press(open('desk'));
  await expect(query('.board-tools [data-action=line]')).toBeVisible();
  await shot(mobile,'desk');
  await press(open('desk'));
  await press('.board-grid [data-id=cistern]');
  await shot(mobile,'shift');
  await press(open('role'));
  await press('[data-action=role][data-id=water2]');
  await expect(query(open('role'))).toContainText('Check the line');
  assert.equal(receipts.size,0);
  await press('[data-action=join][data-id=cistern]');
  assert.equal(state().runs.cistern.crew[0].role,'water2');
  await press('.drawer-close');
  await press(rail('map'));
  await expect(query('.shift-cue .shift-meter')).toBeVisible();
  await shot(mobile,'working');
  await checkMap(mobile,'working');
  await page.setViewportSize({width:667,height:375});
  await shot(mobile,'working-wide');
  await checkMap(mobile,'working-wide');
  await page.setViewportSize({width:320,height:568});
  await shot(mobile,'working-small');
  await checkMap(mobile,'working-small');
  // The fixture starts at 09:00 on a legacy clock. Advance relative to the
  // handler's wall clock after its one-time change to club time.
  state().syncedAt=Date.now()-(state().runs.cistern.endsAt-state().minute+1)*60_000;
  await page.reload();
  await press('[data-arrival=enter]');
  await expect(query('.shift-cue')).toHaveAttribute('data-id','water');
  await expect(query('.pack-arrived')).toContainText('+1 water crate');
  await page.setViewportSize({width:320,height:568});
  await shot(mobile,'paid');
  await checkMap(mobile,'paid');
  await page.setViewportSize({width:667,height:375});
  await shot(mobile,'paid-wide');
  await checkMap(mobile,'paid-wide');
  await page.setViewportSize({width:375,height:740});
  await press(rail('journal'));
  await shot(mobile,'returned');
  assert.equal(state().reports[0]?.missionId,'cistern');
  await expect(query('.journal-row[data-action=report]')).toBeVisible();
  await press('.journal-row[data-action=report]');
  await expect(query('.report-receipt')).toContainText('Your pack');
  await expect(query('.report-receipt .token').filter({hasText:'water crate'})).toBeInViewport({ratio:0.8});
  await shot(mobile,'report');
  await press('.drawer-foot [data-id=water]');
  assert.equal(member(a).goods.water,1);
  await page.setViewportSize({width:320,height:568});
  await shot(mobile,'water');
  await press(rail('map'));
  await press(open('places'));
  await press('.operations .front-link');
  await press(fx('do/start/'));
  await press('.sf-world .fx-top [data-do="see/depot"]');
  await shot(mobile,'stores');
  await press('.fx-fold[data-section=runs]>summary');
  await press(fx('do/work/chop'));
  await expect(query('.fx-toast')).toContainText('3 timber');
  await expect(query(fx('do/work/chop'))).toBeVisible();
  assert.equal(state().fronts.stock.wood,12);
  await press('.fx-head [data-do=close]');
  await press('.sf-world nav [data-do="see/build"]');
  await shot(mobile,'build');
  await press('.fx-fold[data-section=buildings]>summary');
  await press(fx('see/garage'));
  await press('.fx-head [data-do=back]');
  await expect(query(fx('see/garage'))).toBeFocused();
  await page.setViewportSize({width:740,height:375});
  await shot(mobile,'landscape');
  await press('.fx-head [data-do=close]');
  await press('.fx-top [data-do="exit/"]');
  await page.close();

  const keys=await frame(b,1280,800,false,{atTitle:true});
  keys.page.setDefaultTimeout(60000);
  await keys.press('[data-arrival=enter]');
  const count=receipts.size;
  await shot(keys,'desktop');
  await checkMap(keys,'desktop');
  await keys.press(rail('town'));
  await keys.press(open('town'));
  await keys.query(open('town')).focus();
  await keys.query('body').evaluate(()=>window.dispatchEvent(new Event('online')));
  await expect(keys.query(open('town'))).toBeFocused();
  await shot(keys,'desktop-directory');
  await keys.press('.town-places [data-id=trade]');
  await expect(keys.query(open('town'))).toBeFocused();
  await keys.press(rail('board'));
  await keys.press('.shift-fold[data-project=tier-2]>summary');
  await keys.press('.board-grid [data-id=depot]');
  await expect(keys.query('.shift-roles')).toBeVisible();
  await shot(keys,'desktop-risk');
  await keys.page.keyboard.press('Escape');
  await expect(keys.query('.board-grid [data-id=depot]')).toBeFocused();
  assert.equal(receipts.size,count);
  assert.deepEqual(errors,[]);
  console.log('Touch, refresh, saved rewards, work at the yard, landscape, keyboard and navigation passed');
}finally{
  await browser.close();
}
