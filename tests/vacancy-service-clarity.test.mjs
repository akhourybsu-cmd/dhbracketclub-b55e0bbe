import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

function motel() {
  const state = E.apply(E.create({now, seed:1550}), {
    type:'createSurvivor', playerId:'a', name:'Aster', background:'guide', strength:'Intelligence',
  },now);
  const p = state.survivors[0];
  p.level = 2;
  p.goods.food = 2;
  p.salvage = 10;
  state.colony.town.levels.trade = 2;
  return state;
}

async function open(t,state,section) {
  const host = await launch(t,{save:JSON.stringify(state)});
  const {click} = host;
  await click('[data-arrival=enter]');
  if(section === 'market') {
    await click('[data-action=nav][data-id=town]');
    await click('[data-action=hub-place][data-id=trade]');
  } else await click('[data-action=nav][data-id=survivors]');
  await click('[data-action=spare][data-id='+section+']');
  return host;
}

test('preview explains unavailable duties and exact tool use before committing a shift',async t=>{
  let s = motel();
  const staff = (op,target) => E.apply(s,{type:'staff',op,target,playerId:'a'},now);
  s = staff('key','1');
  s = staff('hire',globalThis.VacancyStaff.applicants(s,s.survivors[0])[0].id);
  s = E.apply(s,{playerId:'a',type:'market',op:'buy',target:'cart/0'},now);
  const {click,find,state} = await open(t,s,'staff');
  await click('.sk-reg [data-id^="posts~"]');
  const button = key => `.sk-reg-duty[data-id*='"post":"${key}"']`;
  assert.match(find(button('recover')).textContent,/Nobody needs more nursing/);
  assert.match(find(button('stay0')).textContent,/two errands/);
  await click('.sk-reg-tab[data-id^="field~"]');
  assert.match(find(button('solo')).textContent,/two keys/i);
  await click(button('walk'));
  await click('.sk-reg [data-id^="review~"]');
  assert.match(find('.sk-reg').textContent,/Folding handcart −1 charge/);
  assert.equal(state().survivors[0].market.locker[0].charges,2);
  await click('.sk-reg [data-op=dispatch]');
  assert.equal(state().survivors[0].market.locker[0].charges,1);
  assert.equal(state().survivors[0].goods.food,1);
});

test('guestbook explains the daily crew limit and asks before the motel signs',async t=>{
  const s = motel();
  const {click,find,refresh,state} = await open(t,s,'stays');
  assert.match(find('.sk-stay').textContent,/One successful crew return per club day/);
  assert.match(find('.sk-stay').textContent,/dry or bring up clean water/);
  s.stays.credits = [{label:'Cistern',date:1},{label:'Clinic',date:2}];
  await refresh(JSON.stringify(s));
  await click('.sk-stay [data-id="sign.quiet-end.0"]');
  assert.match(find('.sk-stay').textContent,/ends this stay for everyone/);
  assert.equal(state().stays.signed.length,0);
});

test('the route pencil shelf names the benefit and remaining danger before payment',async t=>{
  const {click,find,state} = await open(t,motel(),'market');
  await click('.sk-shop [data-id=shelf]');
  await click('.sk-shop [data-id="buy/pencil"]');
  assert.match(find('.sk-shop').textContent,/Solo loss stays at 1 in 12/);
  assert.match(find('.sk-shop [data-op=buy]').textContent,/3 scrap/);
  assert.equal(state().survivors[0].salvage,10);
});
