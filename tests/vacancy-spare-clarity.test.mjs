import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyMarket: market, VacancyStaff: staff, VacancySpareData: data } = globalThis;
const order = (s,type,op,target) => E.apply(s,{type,op,target,playerId:'a'},s.syncedAt);
function motel() {
  let s = E.create({now,seed:13});
  for (const [playerId,name] of [['a','Kit'],['b','Ada']]) {
    s = E.apply(s,{type:'createSurvivor',playerId,name,background:'guide',strength:'Charisma'},now);
    Object.assign(s.survivors.at(-1),{level:2,salvage:10});
    s.survivors.at(-1).goods.food = 2;
  }
  s.colony.town.levels.trade = 2;
  return s;
}
async function open(t,s,section,member='a') {
  const g = await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  const page = {market:'town',staff:'survivors',stays:'journal'}[section];
  await g.click('[data-action=nav][data-id='+page+']');
  if (section === 'market') await g.click('[data-action=hub-place][data-id=trade]');
  await g.click('[data-action=spare][data-id='+section+']');
  return g;
}

test('a spare charge covers an empty pencil and the duty receipt explains the risk and recall cost',async t => {
  let s = order(motel(),'staff','key','1');
  s = order(s,'staff','hire',staff.applicants(s,s.survivors[0])[0].id);
  s = order(s,'market','buy','pencil/'+market.day(s));
  s.survivors[0].staff.repair = true;
  s.survivors[0].market.locker[0].charges = 0;
  const {click,find,state} = await open(t,s,'staff');
  const text = () => find('.sk-reg').textContent;
  await click('.sk-reg [data-id^="posts~"]');
  await click('.sk-reg-tab[data-id^="field~"]');
  await click(`.sk-reg-duty[data-id*='"post":"parcel"']`);
  assert.match(text(),/empty from 2 in 12 to 1 in 12/);
  assert.match(text(),/Route pencil · Uses spare charge/);
  await click('.sk-reg [data-id^="review~"]');
  assert.match(text(),/Uses spare charge/);
  assert.equal(state().survivors[0].staff.repair,true);
  await click('.sk-reg [data-op=dispatch]');
  assert.equal(state().survivors[0].staff.repair,false);
  await click('.sk-reg-active [data-id^="record~"]');
  assert.match(text(),/Paid1 food crate/);
  await click('.sk-reg [data-id^="recall~"]');
  assert.match(text(),/food crate plus the spare charge/);
});

test('a tool hold shows the exact condition and crate price to both people before payment',async t => {
  const start = motel();
  const s = order(start,'market','buy','cart/'+market.day(start));
  const item = s.survivors[0].market.locker[0];
  item.charges = 1;
  const pending = order(s,'market','offer',market.stamp(item)+'/food/b');
  const seller = await open(t,pending,'market');
  const offer = '.sk-shop [data-id^="offer/"]';
  assert.match(seller.find(offer).textContent,/1 food crate · 1 charge/);
  await seller.click(offer);
  assert.match(seller.find('.sk-shop').textContent,/receive 1 food crate if accepted/);
  const buyer = await open(t,pending,'market','b');
  await buyer.click(offer);
  assert.match(buyer.find('.sk-shop').textContent,/You pay 1 food crateIn your pack · 2 food/);
  await buyer.click('.sk-shop [data-op=accept]');
  const [kit,ada] = buyer.state().survivors;
  assert.equal(kit.goods.food,3);
  assert.equal(ada.goods.food,1);
  assert.equal(ada.market.locker[0].charges,1);
});

test('the closed shelf links directly to the cart yard project',async t => {
  const s = motel();
  s.colony.town.levels.trade = 1;
  const {find,click} = await open(t,s,'market');
  assert.match(find('.sk-shop').textContent,/Trading post to level 2/);
  await click('.sk-shop [data-action=hub-place]');
  assert.match(find('.cart-project').textContent,/Build the cart yard/);
});

test('the guestbook names the actual blocked job, lists both staff trades and explains both Night Line trips',async t => {
  const s = motel();
  s.colony.shelter = 5;
  const g = await open(t,s,'stays');
  const text = () => g.find('.sk-stay').textContent;
  assert.match(text(),/Patch the clinic roof · The clinic roof is sound/);
  assert.match(text(),/Nurse 60 min/);
  assert.match(text(),/Porter 60 min/);
  assert.match(text(),/other worker takes 90 minutes/);
  s.stays.signed = data.inn.stays.slice(0,2).map(({id}) => ({id,by:'Ada',choice:1,date:1}));
  await g.refresh(JSON.stringify(s));
  assert.match(text(),/Finish the first trip/);
  s.colony.line.channels[1].branch = true;
  await g.refresh(JSON.stringify(s));
  assert.match(text(),/first trip is done/);
  assert.ok(g.find('.sk-stay [data-action=line][data-id="1"]'));
});

test('the four register tabs share one drawer and respect the trading post lock',async t=>{
  const s=motel();
  s.colony.town.levels.trade=1;
  const g=await open(t,s,'staff');
  const before=g.saved();
  for(const id of ['stays','north','market','staff']){
    await g.click('.sk-bindings [data-id='+id+']');
    assert.equal(g.find('.drawer').dataset.item,id);
    assert.equal(g.window.document.querySelectorAll('.sk-bindings [aria-current=page]').length,1);
    assert.equal(g.window.document.querySelector('.trail-back'),null);
    if(id==='market')assert.match(g.find('.sk-view-market').textContent,/Trading post to level 2/);
  }
  await g.click('.drawer-close');
  assert.equal(g.find('.game-shell').dataset.view,'survivors');
  assert.equal(g.saved(),before);
});
