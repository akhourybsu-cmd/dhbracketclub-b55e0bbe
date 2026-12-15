import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const M=globalThis.VacancyMarket;
const act=(s,op,target,id='a')=>E.apply(s,{type:'market',op,target,playerId:id},s.syncedAt);
const buy=(s,id,person='a')=>act(s,'buy',id+'/'+M.day(s),person);
const skip=(s,minutes)=>E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+minutes*60000);
const tag=(s,id)=>M.stamp(s.survivors[0].market.locker.find(i=>i.id===id));
const offer=(s,id='cart',ask='2')=>act(s,'offer',tag(s,id)+'/'+ask+'/b');
function motel(){
  let s=E.create({now,seed:813});
  for (const [playerId,name] of [['a','Ana'],['b','Beatrice'],['c','Casey']]) {
    s=E.apply(s,{type:'createSurvivor',name,playerId,background:'cook',strength:'Dexterity'},now);
  }
  s.colony.town.levels.trade=2;
  for (const p of s.survivors) {
    p.salvage=50;
    p.goods.food=2;
  }
  return s;
}

test('cart yard, assignment and funds gate the shelf, and the daily price is set on the host',()=>{
  let s=motel();
  s.colony.town.levels.trade=1;
  assert.throws(()=>buy(s,'carrier'),/cart yard/);
  s.colony.town.levels.trade=2;
  s.colony.town.short=['materials'];
  assert.throws(()=>buy(s,'carrier'),/materials/);
  s.colony.town.short=[];
  s.survivors[0].salvage=3;
  assert.throws(()=>buy(s,'carrier'),/scrap/);
  s.survivors[0].salvage=4;
  for(const bad of ['__proto__/0','carrier/00','carrier/0/1','lantern/0','carrier/1'])
    assert.throws(()=>act(s,'buy',bad),/stock/);
  const busy=E.apply(s,{type:'join',playerId:'a',missionId:'pantry'},now);
  assert.throws(()=>buy(busy,'carrier'),/assignment/);
  s=buy(s,'carrier');
  const rng=s.rng;
  assert.equal(s.survivors[0].salvage,0);
  assert.throws(()=>buy(s,'carrier'),/already/);
  s=act(s,'sell',tag(s,'carrier'));
  assert.equal(s.survivors[0].salvage,1);
  s.survivors[0].salvage=5;
  assert.throws(()=>buy(s,'carrier'),/midnight/);
  s=skip(s,1440-s.minute);
  assert.throws(()=>act(s,'buy','carrier/0'),/stock/);
  s=buy(s,'carrier');
  assert.equal(s.rng,rng);
});

test('all six items fit, spent charges persist, and a repair cannot create an extra tool',()=>{
  let s=motel();
  for (const x of M.stock) s=buy(s,x.id);
  const [p]=s.survivors;
  assert.equal(p.market.locker.length,6);
  assert.deepEqual(M.yardGear(p),['nightwatch','signalstaff']);
  assert.throws(()=>M.use(p,'signalstaff'),/unavailable/);
  const old=tag(s,'punch');
  for(let i=0;i<3;i++) M.use(p,'punch');
  assert.throws(()=>act(s,'sell',old),/reserved|changed/);
  assert.equal(M.has(p,'punch'),false);
  assert.throws(()=>M.use(p,'punch'),/unavailable/);
  assert.equal(M.repair(p),'punch');
  assert.equal(M.has(p,'punch'),true);
  assert.equal(M.repair(p,'cart'),false);
  assert.equal(M.repair(p,'punch'),'punch');
  assert.equal(M.repair(p,'punch'),'punch');
  assert.equal(M.canRepair(p),false);
  (p.staff ??= globalThis.VacancyStaff.state(p)).repair=true;
  assert.equal(M.use(p,'carrier'),'voucher');
  assert.equal(p.staff.repair,false);
  assert.equal(M.canRepair(p),false);
});

test('only one named buyer can accept, unused charges transfer once and a stranger cannot inspect the posting',()=>{
  let s=buy(buy(motel(),'cart'),'pencil');
  M.use(s.survivors[0],'cart');
  const stamp=tag(s,'cart');
  for (const target of ['2/a','2/missing','0/b','01/b','-1/b','6/b','lantern/b','__proto__/b','1/b/c'])
    assert.throws(()=>act(s,'offer',stamp+'/'+target),/price|survivor/);
  s=offer(s);
  const [o]=s.market.offers;
  const view=structuredClone(s);
  M.view(view,'c');
  assert.deepEqual(view.market.offers,[]);
  assert.equal(view.survivors[0].market,undefined);
  assert.equal(M.has(s.survivors[0],'cart'),false);
  assert.equal(M.canRepair(s.survivors[0]),false);
  assert.throws(()=>act(s,'sell',stamp),/reserved/);
  assert.throws(()=>offer(s,'pencil'),/one outgoing/i);
  assert.throws(()=>act(s,'accept',o.id,'c'),/changed/);
  assert.throws(()=>act(s,'cancel',o.id,'b'),/changed/);
  assert.throws(()=>act(s,'decline',o.id,'a'),/changed/);
  const paid=act(skip(s,1439),'accept',o.id,'b');
  assert.deepEqual(paid.survivors.map(p=>p.salvage),[44,48,50]);
  assert.equal(paid.survivors[1].market.locker[0].charges,1);
  assert.ok(M.has(paid.survivors[1],'cart'));
  assert.ok(!M.has(paid.survivors[0],'cart'));
  assert.equal(paid.market.offers.length,0);
  assert.throws(()=>act(paid,'accept',o.id,'b'),/changed/);
  assert.throws(()=>act(paid,'cancel',o.id),/changed/);
  assert.match(paid.survivors[0].market.slips[0].text,/2 scrap/);
});

test('changed packs and blocked future refund slots cannot consume a posting',()=>{
  let s=offer(buy(motel(),'cart'),'cart','food');
  const [o]=s.market.offers;
  const [a,b]=s.survivors;
  b.goods.food=0;
  assert.throws(()=>act(s,'accept',o.id,'b'),/need/);
  b.goods.food=1;
  a.goods.food=19;
  a.north={aid:{status:'held',crate:'food'}};
  assert.throws(()=>act(s,'accept',o.id,'b'),/full/);
  assert.equal(a.goods.food,19);
  assert.equal(b.goods.food,1);
  const view=structuredClone(s);
  M.view(view,'b');
  assert.equal(view.market.offers[0].full,true);
  a.goods.food=18;
  const paid=act(s,'accept',o.id,'b');
  assert.equal(paid.survivors[0].goods.food,19);
  assert.equal(paid.survivors[1].goods.food,0);
  assert.throws(()=>act(buy(s,'cart','b'),'accept',o.id,'b'),/already/);
  s=offer(buy(motel(),'cart'));
  s.survivors[0].salvage=98;
  assert.throws(()=>act(s,'accept',s.market.offers[0].id,'b'),/full/);
  assert.equal(s.survivors[1].salvage,50);
});

test('decline, withdrawal and elapsed expiry release the tag exactly once, including a closed trading post',()=>{
  const s=offer(buy(motel(),'nightwatch'),'nightwatch','3');
  const id=s.market.offers[0].id;
  assert.deepEqual(M.yardGear(s.survivors[0]),[]);
  assert.equal(M.next(s),s.minute+1440);
  s.colony.town.short.push('materials');
  assert.throws(()=>act(s,'accept',id,'b'),/materials/);
  for(const next of [act(s,'decline',id,'b'),act(s,'cancel',id),skip(s,1440)]) {
    assert.deepEqual(M.yardGear(next.survivors[0]),['nightwatch']);
    assert.equal(next.survivors[1].salvage,50);
    assert.equal(next.market.offers.length,0);
    assert.throws(()=>act(next,'accept',id,'b'),/changed/);
    assert.equal(skip(next,1).survivors[0].market.slips.length,3);
  }
});

test('lost survivors and successors cannot inherit or complete pending personal exchanges',()=>{
  for (const i of [0,1]) {
    let s=offer(buy(motel(),'cart'));
    const id=s.market.offers[0].id;
    const p=s.survivors[i];
    p.condition='Stranded';
    p.rescueBy=s.minute+1;
    s=skip(s,1);
    assert.equal(s.market.offers.length,0);
    assert.throws(()=>act(s,'accept',id,'b'),/changed/);
    s=skip(s,s.survivors[i].successorAt-s.minute);
    s=E.apply(s,{type:'createSurvivor',playerId:p.id,name:'Rose',background:'guide',strength:'Intelligence'},s.syncedAt);
    assert.equal(s.survivors.find(q=>q.id===p.id).market,undefined);
    if(i===1) assert.ok(M.has(s.survivors[0],'cart'));
  }
});

test('duty preview, withdrawal and signed gear assignments use the same exact charges',()=>{
  let s=buy(buy(motel(),'pencil'),'signalstaff');
  const [p]=s.survivors;
  s.colony.town.levels.housing=2;
  Object.assign(p.staff ??= globalThis.VacancyStaff.state(p),{rooms:2,safeWalks:3,people:[{id:'porter',name:'Jo',trade:'Porter',history:0}]});
  const target=JSON.stringify([{id:'porter',post:'solo',name:'Jo',note:true,pay:'food'}]);
  const plan=globalThis.VacancyStaff.plan(s,p,JSON.parse(target));
  assert.equal(plan.orders[0].tool,'pencil');
  assert.equal(p.market.locker[0].charges,2);
  s=E.apply(s,{type:'staff',playerId:'a',op:'dispatch',target},now);
  assert.equal(s.survivors[0].market.locker[0].charges,1);
  assert.throws(()=>offer(s,'pencil'),/reserved/);
  assert.throws(()=>offer(skip(s,6),'pencil'),/reserved/);
  s=E.apply(s,{type:'staff',playerId:'a',op:'withdraw',target:'porter:'+s.minute},now);
  assert.equal(s.survivors[0].market.locker[0].charges,2);
  s.colony.awareness=4;
  s=E.sync(s,now);
  const watch=s.colony.town.defense;
  s=E.apply(s,{type:'raid',verb:'pledge',playerId:'a',target:watch.id,stat:'Strength'},now);
  assert.throws(()=>offer(s,'signalstaff'),/assignment/);
  assert.throws(()=>act(s,'sell',tag(s,'signalstaff')),/assignment/);
});

test('Town drawer shows the whole tool shelf and a second member checks the price before accepting',async t=>{
  const open=async (s,member)=>{
    const host=await launch(t,{save:JSON.stringify(s),member});
    await host.click('[data-arrival=enter]');
    await host.click('[data-action=nav][data-id=town]');
    await host.click('[data-action=hub-place][data-id=trade]');
    await host.click('[data-action=spare][data-id=market]');
    return host;
  };
  const go=(host,page)=>host.click('.sk-shop [data-action=skGo][data-id="'+page+'"]');
  const sign=(host,op)=>host.click('.sk-shop [data-action=skAct][data-op='+op+']');
  const start=motel();
  start.survivors[1].name='B <img src=x onerror="fail()">';
  const a=await open(start,'a');
  await go(a,'shelf');
  assert.equal(a.window.document.querySelectorAll('.sk-shop-cards use').length,6);
  await go(a,'buy/cart');
  assert.match(a.find('.sk-shop').textContent,/Buy for 5 scrap/);
  assert.equal(a.state().survivors[0].salvage,50);
  await sign(a,'buy');
  const code=tag(a.state(),'cart');
  await go(a,'item/'+code);
  await go(a,'price/'+code);
  await go(a,'address/'+code+'/2');
  assert.equal(a.window.document.querySelectorAll('.sk-shop img').length,0);
  await go(a,'review/'+code+'/2/b');
  await sign(a,'offer');
  const [o]=a.state().market.offers;
  const b=await open(a.state(),'b');
  await go(b,'offer/'+o.id);
  assert.match(b.find('.sk-shop').textContent,/You pay 2 scrap/);
  assert.equal(b.state().survivors[1].salvage,50);
  await sign(b,'accept');
  assert.match(b.find('.sk-shop').textContent,/Traded for 2 scrap/);
  assert.equal(b.state().survivors[1].salvage,48);
  await a.refresh(b.saved());
  assert.match(a.find('.sk-shop').textContent,/47 scrap/);
  assert.equal(a.window.document.querySelectorAll('.sk-shop [data-id^="offer/"]').length,0);
});
