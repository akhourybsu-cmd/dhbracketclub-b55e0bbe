import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const { ColonyEngine:E, VacancyShop:Shop, VacancyLoot:Loot, VacancyWorld:W }=globalThis;
const now=Date.UTC(2026,11,12,14);
const town=s=>s.colony.town;
const hub=(s,verb,target,playerId='jo')=>E.apply(s,{type:'hub',verb,target,playerId},now);
const wait=(s,minutes)=>E.apply(s,{type:'advance',minutes},now);
function colony(built=true){
  let s=E.create({now,seed:937});
  for(const id of ['jo','ada']){
    s=E.apply(s,{type:'createSurvivor',playerId:id,name:id,background:'cook',strength:'Dexterity'},now);
  }
  for(const p of s.survivors)p.salvage=40;
  if(built)town(s).levels.trade=2;
  return s;
}

test('the cart opens only when the trading post project finishes, alongside the supply exchange',()=>{
  let s=colony(false);
  assert.equal(town(s).shop,undefined);
  assert.throws(()=>hub(s,'buy','mint/9'),/cart yard/);
  const cost=W.projectCost(s,'trade');
  for(let i=0;i<cost;i++)s=hub(s,'pledge','trade/personal');
  assert.equal(town(s).shop,undefined);
  s=wait(s,town(s).pending.trade-s.minute);
  assert.equal(town(s).levels.trade,2);
  assert.equal(town(s).shop.rotation,Math.floor(s.minute/60));
  assert.equal(s.survivors[0].salvage,40-cost);
  const stock=town(s).shop.stock;
  const next=hub(s,'trade','');
  assert.equal(next.colony.supplies,s.colony.supplies+1);
  assert.equal(next.survivors[0].salvage,40-cost-W.rate(s));
  assert.deepEqual(town(next).shop.stock,stock);
});

test('hourly offers survive refresh and missed hours without advancing expedition or loot rolls',()=>{
  const colonyState=colony();
  const s=E.sync(colonyState,now);
  const {shop}=town(s);
  assert.equal(s.rng,colonyState.rng);
  assert.equal(s.lootSeed,colonyState.lootSeed);
  assert.deepEqual(town(wait(s,59)).shop,shop);
  const next=wait(s,60);
  assert.equal(town(next).shop.rotation,shop.rotation+1);
  assert.throws(()=>hub(next,'buy',shop.stock[0]+'/'+shop.rotation),/offer/);
  assert.deepEqual(town(wait(wait(s,60),60)).shop,town(wait(s,120)).shop);
  assert.deepEqual(town(E.sync(JSON.parse(JSON.stringify(s)),now+120*60000)).shop,town(wait(s,120)).shop);
  // A club that was first loaded 7 months later generates only the current cart.
  const late=structuredClone(s);
  late.minute+=300000;
  Shop.refresh(late);
  assert.equal(town(late).shop.rotation,shop.rotation+5000);
  assert.equal(late.rng,s.rng);
  assert.equal(late.lootSeed,s.lootSeed);
});

test('shop honors exact listings, prices, assignment locks, pack limits and material shortages',()=>{
  const s=E.sync(colony(),now);
  const {stock,rotation}=town(s).shop,id=stock.find(k=>Loot.items[k].kind==='energy');
  const target=id+'/'+rotation;
  const p=s.survivors[0];
  for(const invalid of [id,id+'/0'+rotation,'__proto__/'+rotation,'winch/'+rotation,target+'/extra']){
    assert.throws(()=>hub(s,'buy',invalid),/offer/);
  }
  const busy=E.apply(s,{type:'join',playerId:'jo',missionId:'pantry'},now);
  assert.throws(()=>hub(busy,'buy',target),/assignment/);
  town(s).short.push('materials');
  assert.throws(()=>hub(s,'buy',target),/materials|closed/);
  town(s).short=[];
  p.salvage=Loot.items[id].price-1;
  assert.throws(()=>hub(s,'buy',target),/scrap/);
  assert.equal(p.pack[id],undefined);
  p.salvage++;
  const next=hub(s,'buy',target);
  assert.equal(next.survivors[0].salvage,0);
  assert.equal(next.survivors[0].pack[id],1);
  assert.equal(next.survivors[1].salvage,40);
  assert.deepEqual(town(next).shop,town(s).shop);
  assert.equal(next.lootSeed,s.lootSeed);
  assert.equal(next.rng,s.rng);
  assert.match(town(next).ledger[0].text,/packed/);
  p.pack[id]=9;
  const before=structuredClone(s);
  assert.throws(()=>Shop.buy(s,p,target),/room/);
  assert.deepEqual(s,before);
});

test('one golden ticket among 2,000 per rotation, with three distinct ordinary listings',()=>{
  const s=colony();
  let rare=0;
  assert.equal(Shop.oneIn,2000);
  // Deterministic distribution regression over 100,000 independent colony seeds.
  for(let seed=0;seed<100000;seed++){
    s.shopSeed=seed;delete town(s).shop;
    Shop.refresh(s);
    const {stock}=town(s).shop;
    if(stock.includes(Shop.legendary))rare++;
    if(seed<100||stock.includes(Shop.legendary)){
      const ordinary=stock.filter(id=>id!==Shop.legendary);
      assert.equal(ordinary.length,3);
      assert.equal(new Set(ordinary).size,3);
      assert.ok(ordinary.some(id=>Loot.items[id].kind==='energy'));
      assert.ok(ordinary.some(id=>Loot.items[id].kind!=='energy'));
    }
  }
  assert.equal(rare,50);
});

test('a legendary stays on sale after an unsuccessful purchase, then sells only once per club',()=>{
  let s=colony();
  s.shopSeed=3045;
  s=E.sync(s,now);
  const target='lantern/'+town(s).shop.rotation;
  assert.ok(town(s).shop.stock.includes('lantern'));
  s.survivors[0].salvage=1;
  assert.throws(()=>hub(s,'buy',target),/scrap/);
  assert.equal(town(s).shop.buyer,undefined);
  s=hub(s,'buy',target,'ada');
  assert.equal(town(s).shop.buyer,'ada');
  assert.equal(s.survivors[1].pack.lantern,1);
  assert.equal(s.survivors[1].salvage,40-Loot.items.lantern.price);
  const reloaded=E.sync(JSON.parse(JSON.stringify(s)),now);
  for(const id of ['jo','ada'])assert.throws(()=>hub(reloaded,'buy',target,id),/already bought/);
  assert.equal(town(wait(s,60)).shop.buyer,undefined);
});

test('Town exposes the cart project, the shared legendary and a purchase receipt through real controls',async t=>{
  const read=file=>readFileSync(new URL('../public/vacancy/'+file,import.meta.url),'utf8');
  const {window}=new JSDOM(read('index.html'),{
    url:'https://club.example/vacancy/index.html?mode=local#room=cart',
    runScripts:'outside-only',pretendToBeVisual:true,
  });
  t.after(()=>window.close());
  const {document}=window;
  window.Date.now=()=>now;
  window.matchMedia=()=>({matches:true});
  window.scrollTo=()=>{};
  const key='dh.vacancy.playtest.v1:cart';
  const s=colony();
  s.shopSeed=3045;
  window.localStorage.setItem(key,JSON.stringify(s));
  for(const script of document.scripts)window.eval(read(script.getAttribute('src')));
  await setImmediate();
  async function click(selector){
    const el=document.querySelector(selector);
    assert.ok(el,selector);
    assert.equal(el.disabled,false,selector);
    el.click();
    await setImmediate();
  }
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=town]');
  await click('.rare-cart');
  assert.match(document.querySelector('.town-purse').textContent,/40 scrap/);
  assert.match(document.querySelector('.cart-stock').textContent,/0\.05%/);
  assert.equal(document.querySelectorAll('.cart-good').length,4);
  await click('.legend [data-id=buy]');
  assert.equal(document.querySelector('.legend [data-id=buy]').disabled,true);
  assert.equal(document.querySelector('.rare-cart'),null);
  assert.match(document.querySelector('.legend').textContent,/Sold/);
  assert.equal(JSON.parse(window.localStorage.getItem(key)).survivors[0].pack.lantern,1);
  const initial=colony(false);
  window.localStorage.setItem(key,JSON.stringify(initial));
  window.dispatchEvent(new window.StorageEvent('storage',{key,newValue:JSON.stringify(initial)}));
  await setImmediate();
  assert.equal(document.querySelector('.cart-stock'),null);
  await click('.cart-project [data-target="trade/personal"]');
  assert.equal(document.querySelector('.cart-project progress').value,1);
});
