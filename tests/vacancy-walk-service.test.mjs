import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

async function visit(t,room,id,setup=()=>{}){
  const s=E.apply(E.create({now,seed:937}),{
    type:'createSurvivor',playerId:'jo',name:'Jo',background:'cook',strength:'Dexterity'
  },now);
  setup(s,s.colony.town,s.survivors[0]);
  const g=await launch(t,{save:JSON.stringify(s)});
  g.window.WebGLRenderingContext=class {};
  g.window.VacancyStreetRenderer.create=()=>({load(){},draw(){}});
  await g.click('[data-arrival=enter]');
  await g.click('.walk-open');
  await g.click('.walk-routes');
  await g.click('.walk-direct[data-id="'+room+'"]');
  const before=g.saved();
  await g.click('.walk-spot[data-id="'+id+'"]');
  assert.equal(g.find('.walk-sheet .walk-service').dataset.service,id);
  assert.equal(g.saved(),before);
  const note=()=>g.find('.walk-service input:checked + label + .walk-slip').textContent;
  return {...g,note};
}

test('the walk-up cart has the real prices and stock, switches to the bench, and cannot spend scrap',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{
    town.levels.trade=2;
    p.salvage=41;
  });
  const before=g.saved();
  const stock=g.state().colony.town.shop.stock;
  for(const id of stock){
    const item=g.window.VacancyLoot.items[id];
    await g.click('#prop-trade-'+id);
    assert.ok(g.note().includes(item.name));
    assert.equal(g.find('label[for="prop-trade-'+id+'"] span').textContent,item.price+' scrap');
  }
  await g.click('#prop-trade-exchange');
  assert.match(g.note(),/3 scrap for 1 shared supply/);
  await g.click('[data-action=walk-switch][data-id="1"]');
  assert.match(g.note(),/3 uses · 5 scrap/);
  await g.click('#prop-armory-rack');
  assert.match(g.note(),/0\/2 on the rack/);
  assert.equal(g.window.document.querySelector('.walk-sheet [data-action=hub-command]'),null);
  await g.click('.walk-sheet [data-action=hub-place]');
  assert.equal(g.find('.town-sign').dataset.service,'armory');
  await g.click('.walk-return');
  assert.equal(g.find('.walk-jobs').dataset.id,'Garage');
  assert.equal(g.saved(),before);
});

test('Bob quotes real storage and donation effects, retains focus on refresh and replaces the tray after a raid',async t=>{
  const g=await visit(t,'Courtyard','depot',(s,town,p)=>{p.goods.water=1;});
  assert.match(g.note(),/Water · 0\/6 stored.*1 in your pack. One crate saves 1 supply tonight/);
  await g.click('#prop-depot-parts');
  const s=g.state();
  s.colony.town.stock.parts=1;
  await g.refresh(JSON.stringify(s));
  assert.match(g.note(),/Parts · 1\/9 stored/);
  assert.equal(g.window.document.activeElement.id,'prop-depot-parts');
  g.window.VacancyWorld.damage(s,'depot');
  await g.refresh(JSON.stringify(s));
  assert.match(g.note(),/0 \/ 8 paid/);
  assert.equal(g.window.document.querySelector('#prop-depot-parts'),null);
  await g.click('#prop-depot-stock');
  assert.match(g.note(),/Parts and materials locked/);
  assert.equal(g.state().colony.town.damage.depot.paid,0);
});

test('the bar previews outstanding decisions without answering and identifies a closed kitchen',async t=>{
  const g=await visit(t,'Diner','bar',(s,town)=>{town.passbook='held';});
  assert.match(g.note(),/passenger list.*final for the whole motel/);
  await g.click('#prop-bar-visitors');
  assert.match(g.note(),/1 conversation left/);
  const s=g.state();
  s.colony.town.short=['food'];
  await g.refresh(JSON.stringify(s));
  assert.match(g.note(),/Missing food/);
  assert.equal(g.state().colony.town.passbook,'held');
});

test('a resident’s key reflects their actual availability, without assigning anyone',async t=>{
  const g=await visit(t,'Clinic','housing',(s,town)=>{
    town.guests.push({id:'guest-0',name:'June Mercer',background:'cook',strength:'Composure'});
  });
  assert.match(g.note(),/June Mercer · Available.*Composure/);
  const s=g.state();
  s.survivors[0].support={...s.colony.town.guests[0],stat:'Composure',until:g.window.VacancyWorld.period(s)+2};
  await g.refresh(JSON.stringify(s));
  assert.match(g.note(),/June Mercer · With you/);
});

const review='.walk-sheet [data-action=walk-review]';
const confirm='.walk-sheet [data-action=walk-confirm]';
const cancel='.walk-sheet [data-action=walk-shelf]';

test('a counter donation stays in the courtyard, only transfers once and keeps the selected crate',async t=>{
  const g=await visit(t,'Courtyard','depot',(s,town,p)=>{p.goods.water=2;});
  const saved=g.saved();
  await g.click('#prop-depot-water');
  await g.click(review);
  assert.match(g.find('.walk-voucher').textContent,/Saves 1 supply/);
  const preview=g.window.VacancyMotel.previewDelivery(g.state(),'water');
  assert.ok(g.find('.walk-voucher').textContent.includes(g.window.VacancyMotel.deliveryNote(preview)));
  await g.click(cancel);
  assert.equal(g.saved(),saved);
  await g.click(review);
  const submit=g.find(confirm);
  submit.click();
  submit.click();
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(g.state().survivors[0].goods.water,1);
  assert.equal(g.state().colony.town.stock.water,1);
  assert.match(g.find('.walk-voucher.filed').textContent,/1 left/);
  assert.equal(E.night(g.state()).due,preview.due);
  assert.ok(g.find('.walk-voucher.filed').textContent.includes(preview.due+' due tonight'));
  await g.refresh();
  assert.equal(g.window.document.querySelector(confirm),null);
  await g.click(cancel);
  assert.ok(g.find('#prop-depot-water').checked);
  await g.click('.drawer-close');
  assert.equal(g.find('.walk-jobs').dataset.id,'Courtyard');
});

test('a cart refresh invalidates the old order even if the new cart carries the same item',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{town.levels.trade=2;p.salvage=50;});
  const key=g.state().colony.town.shop.stock[0];
  await g.click('#prop-trade-'+key);
  await g.click(review);
  await g.advance(g.state().minute+60);
  const fresh=g.state(),cart=fresh.colony.town.shop;
  if(!cart.stock.includes(key))cart.stock[0]=key;
  await g.refresh(JSON.stringify(fresh));
  assert.equal(g.window.document.querySelector(confirm),null);
  assert.match(g.find('#drawer-title').textContent,/Offer changed/);
  assert.equal(g.state().survivors[0].salvage,50);
  await g.click(cancel);
  const current=g.state().colony.town.shop.stock[0];
  await g.click('#prop-trade-'+current);
  await g.click(review);
  await g.click(confirm);
  assert.equal(g.state().survivors[0].pack[current],1);
  assert.equal(g.state().survivors[0].salvage,50-g.window.VacancyLoot.items[current].price);
});

test('the last lantern cannot be bought at the counter after somebody else buys it',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{town.levels.trade=2;p.salvage=99;});
  const s=g.state(),cart=s.colony.town.shop;
  cart.stock=['lantern',...cart.stock.slice(-3)];
  await g.refresh(JSON.stringify(s));
  await g.click('#prop-trade-lantern');
  await g.click(review);
  assert.ok(g.find(confirm));
  cart.buyer='friend';
  await g.refresh(JSON.stringify(s));
  assert.equal(g.window.document.querySelector(confirm),null);
  assert.match(g.find('.walk-voucher').textContent,/changed/);
  assert.equal(g.state().survivors[0].salvage,99);
});

test('the bench issues and refills a kit at the standard price and does not charge when full',async t=>{
  const g=await visit(t,'Garage','armory',(s,town,p)=>{town.levels.armory=2;p.salvage=7;});
  await g.click(review);
  await g.click(confirm);
  const s=g.state(),p=s.survivors[0],max=p.kitUses;
  assert.equal(p.salvage,2);
  assert.ok(p.items.includes(g.window.VacancyWorld.kit));
  await g.click(cancel);
  assert.ok(!g.find('#prop-armory-kit').hasAttribute('data-slip'));
  p.kitUses=1;
  await g.refresh(JSON.stringify(s));
  await g.click(review);
  await g.click(confirm);
  assert.equal(g.state().survivors[0].salvage,1);
  assert.equal(g.state().survivors[0].kitUses,max);
});

test('a guest can agree to travel and a visitor can share a real lead without leaving Walk',async t=>{
  const g=await visit(t,'Clinic','housing',(s,town)=>{
    town.guests.push({id:'guest-0',name:'June Mercer',background:'cook',strength:'Composure'});
  });
  await g.click(review);
  await g.click(confirm);
  assert.equal(g.state().survivors[0].support.name,'June Mercer');
  const bar=await visit(t,'Diner','bar');
  await bar.click('#prop-bar-visitors');
  await bar.click(review);
  await bar.click(confirm);
  assert.equal(bar.state().colony.town.rumors,1);
  assert.equal(bar.find('.walk-sheet [data-action=report]').dataset.id,bar.state().reports[0].id);
});

test('visiting a second town service preserves the walk back to the garage',async t=>{
  const g=await visit(t,'Garage','trade');
  await g.click('.walk-sheet [data-action=hub-place]');
  await g.click('.town-places [data-action=hub-place][data-id=armory]');
  await g.click('.walk-return');
  assert.equal(g.find('.walk-jobs').dataset.id,'Garage');
});

test('an assignment booked on another device cancels the open kit quote, and Escape restores inspection',async t=>{
  const g=await visit(t,'Garage','armory',(s,town,p)=>{p.salvage=8;});
  await g.click(review);
  assert.ok(g.find(confirm));
  const signed=E.apply(g.state(),{type:'join',playerId:'jo',missionId:'cistern'},now);
  await g.refresh(JSON.stringify(signed));
  assert.equal(g.window.document.querySelector(confirm),null);
  g.window.document.dispatchEvent(new g.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.ok(g.find('#prop-armory-kit').checked);
  assert.ok(!g.find('#prop-armory-kit').hasAttribute('data-slip'));
  assert.match(g.note(),/off duty/);
  assert.equal(g.state().survivors[0].salvage,8);
});

test('a walk-up purchase reviews the personal cost and leads straight to the purchased item',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{town.levels.trade=2;p.salvage=40;});
  const id=g.state().colony.town.shop.stock.at(-1);
  const item=g.window.VacancyLoot.items[id];
  const before=g.saved();
  await g.click('#prop-trade-'+id);
  await g.click(review);
  const quote=g.find('.walk-voucher').textContent;
  assert.ok(quote.includes(g.window.VacancyPack.description(id)));
  assert.ok(quote.includes('40 → '+(40-item.price)+' scrap'));
  assert.ok(quote.includes('In pack · 0 → 1'));
  assert.equal(g.saved(),before);
  await g.click(confirm);
  assert.ok(g.find('.walk-voucher.filed').textContent.includes('1 in pack · '+(40-item.price)+' scrap left'));
  const after=g.saved();
  await g.click('.walk-sheet [data-id="pack:'+id+'"]');
  assert.equal(g.find('[data-action=inspect-find][aria-pressed=true]').dataset.id,id);
  assert.equal(g.saved(),after);
});

test('a quantity change on another device invalidates the walk-up purchase preview',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{town.levels.trade=2;p.salvage=40;});
  const s=g.state(),id=s.colony.town.shop.stock.at(-1);
  await g.click('#prop-trade-'+id);
  await g.click(review);
  assert.ok(g.find(confirm));
  s.survivors[0].pack[id]=1;
  await g.refresh(JSON.stringify(s));
  assert.equal(g.window.document.querySelector(confirm),null);
  assert.match(g.find('.walk-voucher').textContent,/changed/);
  assert.equal(g.state().survivors[0].salvage,40);
});

test('Full shop takes the trade token to the shared exchange without spending scrap',async t=>{
  const g=await visit(t,'Garage','trade',(s,town,p)=>{town.levels.trade=2;p.salvage=10;});
  const before=g.saved();
  await g.click('#prop-trade-exchange');
  await g.click('.walk-sheet [data-action=hub-place]');
  assert.equal(g.window.document.activeElement,g.find('.cart-exchange'));
  assert.match(g.find('.cart-exchange [data-action=hub-command]').textContent,/3 scrap for 1 shared supply/);
  assert.equal(g.saved(),before);
});
