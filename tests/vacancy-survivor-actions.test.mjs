import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const {VacancyStaff:A, VacancyWorld:W, VacancyLoot:L, VacancyDesk:D}=globalThis;
const act=(s,type,opts={})=>E.apply(s,{type,playerId:'a',...opts},s.syncedAt);
const worker=(s,op,target)=>act(s,'staff',{op,target});
const join=(s,missionId)=>act(s,'join',{missionId});
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const camp=()=>act(E.create({now,seed:8}),'createSurvivor',{name:'Ada',background:'guide',strength:'Intelligence'});
const me=s=>s.survivors[0];
async function recommendations(t){
  const g=await launch(t,{save:JSON.stringify(camp())});
  return (s,id='a')=>{
    const p=s.survivors.find(w=>w.id===id);
    const before=structuredClone(s);
    const rows=g.window.VacancySurvivorActions.list(s,p);
    assert.deepEqual(s,before,'A preview must leave the entire save alone');
    const targets=new Set();
    for(const {next,group,why,title} of rows){
      assert.equal(group,'survivor');
      assert.ok(why&&title&&next.label);
      assert.ok(['my-character','clock','desk','mission','spare','hub-place','patch'].includes(next.action));
      targets.add(next.action+'/'+next.id);
      if(next.id.startsWith('pack:'))assert.equal(L.useReason(s,p,next.id.slice(5)),'');
      if(next.action==='mission')assert.equal(E.canJoin(s,id,next.id),'');
      if(next.action==='desk')assert.equal(D.open(s,p),true);
    }
    assert.equal(targets.size,rows.length);
    return rows;
  };
}
const find=(rows,route)=>rows.find(r=>r.next.action===route);
const has=(rows,id)=>rows.some(r=>r.next.id===id);

test('the survivor panel respects check-in, missing people, and a move',async t=>{
  const list=await recommendations(t),s=camp();
  assert.equal(list(s).length,0);
  assert.equal(list(s,'missing').length,0);
  Object.assign(me(s),{pack:{mint:1,map:1},energy:0,points:1});
  for(const condition of ['Stranded','Lost']){
    me(s).condition=condition;
    assert.equal(list(s).length,0);
  }
  me(s).condition='Ready';
  s.colony.displaced=true;
  assert.equal(list(s).length,0);
});

test('a wound and low energy open the right items and quote recovery against fractional capacity',async t=>{
  const list=await recommendations(t);
  let s=camp();
  Object.assign(me(s),{health:1,energy:.25,pack:{bandage:1,tonic:1,meal:1,coffee:1}});
  const rows=list(s);
  assert.equal(rows[0].next.id,'pack:bandage');
  assert.equal(rows[1].next.id,'pack:meal');
  assert.match(rows[1].why,/Recover 3 energy/);
  delete me(s).pack.meal;
  delete me(s).pack.coffee;
  assert.match(list(s)[1].why,/3¾ energy/);
  s=act(act(s,'item',{target:'bandage'}),'item',{target:'tonic'});
  assert.equal(find(list(s),'my-character'),undefined);
  assert.equal(me(s).health,3);
  assert.equal(me(s).energy,4);
});

test('cart recommendations require enough scrap, current stock, working storage and an open shop',async t=>{
  const list=await recommendations(t),s=camp(),twn=s.colony.town;
  Object.assign(me(s),{health:0,energy:0,salvage:2});
  twn.shop={rotation:Math.floor(s.minute/60),stock:['mint','bandage']};
  assert.equal(find(list(s),'hub-place'),undefined);
  twn.levels.trade=2;
  assert.match(find(list(s),'hub-place').why,/first aid roll for 2 scrap/);
  me(s).health=4;
  assert.match(find(list(s),'hub-place').why,/Peppermint tin costs 2 scrap/);
  twn.short=['materials'];
  assert.equal(find(list(s),'hub-place'),undefined);
  twn.short=[];
  twn.shop.rotation--;
  assert.equal(find(list(s),'hub-place'),undefined);
  twn.shop.rotation++;
  me(s).salvage=1;
  assert.equal(find(list(s),'hub-place'),undefined);
  assert.ok(find(list(s),'clock').why.includes(E.clock(E.nextRefill(s.minute,s),s)));
});

test('completing a shift leads to a training point and camp practice stays spent until a refill',async t=>{
  const list=await recommendations(t);
  let s=camp();
  Object.assign(me(s),{lastActive:1,xp:5,energy:1});
  const row=find(list(s),'mission');
  assert.match(row.title,/level 2/);
  s=join(s,row.next.id);
  s=until(s,s.runs[row.next.id].endsAt);
  assert.equal(me(s).points,1);
  assert.ok(has(list(s),'training'));
  s=act(s,'upgrade',{stat:'Energy'});
  assert.equal(has(list(s),'training'),false);
  assert.equal(find(list(s),'mission'),undefined);
  s=until(s,E.nextRefill(s.minute,s));
  assert.match(find(list(s),'mission').why,/1\/6 XP/);
});

test('a busy crew can save real desk minutes but cannot open the pack for a new item',async t=>{
  const list=await recommendations(t);
  let s=camp();
  Object.assign(me(s),{health:1,pack:{bandage:1,mint:1}});
  s=join(s,'ferry');
  for(const phase of ['recruiting','active']){
    assert.equal(s.runs.ferry.phase,phase);
    const rows=list(s);
    assert.equal(find(rows,'my-character'),undefined);
    assert.equal(find(rows,'mission'),undefined);
    assert.ok(find(rows,'desk').why.includes(D.quote(s,me(s)).minutes+' minutes'));
    assert.match(find(rows,'patch').why,/1 scrap/);
    if(phase==='recruiting')s=until(s,s.runs.ferry.departsAt);
  }
  s.runs.ferry.deskMinutes=50;
  me(s).patch={solved:1,paid:W.period(s)};
  assert.doesNotMatch(find(list(s),'desk').why,/cut up to/);
  assert.doesNotMatch(find(list(s),'patch').why,/1 scrap/);
});

test('gate watches allow desk stamps without promising a shorter watch or a second payout',async t=>{
  const list=await recommendations(t);
  let s=camp();
  s.colony.awareness=4;
  s=E.sync(s,now);
  s=act(s,'raid',{verb:'pledge',stat:'Charisma',target:s.colony.town.defense.id});
  me(s).desk={stamps:['water','keys'],cards:1,paid:W.period(s)};
  s.colony.frontDesk.supplied=D.rewards(s,me(s)).day;
  const card=find(list(s),'desk');
  assert.match(card.title,/One stamp/);
  assert.doesNotMatch(card.why,/scrap|1 supply|minutes/);
});

test('installations and field gear leave the list when used or locked',async t=>{
  const list=await recommendations(t);
  let s=camp();
  me(s).pack={winch:1,bell:1,map:2,padding:2};
  W.damage(s,'depot');
  assert.ok(has(list(s),'pack:bell'));
  delete s.colony.town.damage.depot;
  for(const target of ['winch','bell','map','padding']){
    assert.ok(has(list(s),'pack:'+target),target);
    s=act(s,'item',{target});
    assert.ok(!has(list(s),'pack:'+target));
  }
  assert.equal(find(list(s),'my-character'),undefined);
});

test('staff advice follows actual key, interview, ration and duty availability',async t=>{
  const list=await recommendations(t);
  let s=camp();
  me(s).level=2;
  assert.match(find(list(s),'spare').why,/first key is free/);
  s=worker(s,'key','1');
  assert.match(find(list(s),'spare').title,/spare key/);
  s=worker(s,'hire',A.applicants(s,me(s))[0].id);
  Object.assign(me(s).goods,{food:0,water:0});
  assert.equal(find(list(s),'spare'),undefined);
  me(s).goods.food=1;
  s.colony.supplies=0;
  const covered=join(s,'cistern');
  assert.equal(E.night(covered).short,0,'first haul covers both supplies');
  assert.doesNotMatch(find(list(covered),'spare').why,/supper/);
  s.colony.lastHaul=E.day(s.minute,s);
  s=join(s,'cistern');
  assert.equal(E.night(s).short,1);
  assert.match(find(list(s),'spare').why,/supper.*1 food/);
  const id=me(s).staff.people[0].id;
  s=worker(s,'dispatch',JSON.stringify([{id,post:'supper',pay:'food'}]));
  assert.equal(find(list(s),'spare'),undefined);
});

test('a shift crossing noon can earn the next camp XP even when the morning credit is spent',async t=>{
  const list=await recommendations(t);
  let s=camp();
  s=join(s,'cistern');
  s=until(s,s.runs.cistern.endsAt);
  assert.equal(find(list(s),'mission'),undefined);
  s=until(s,E.nextRefill(s.minute,s)-1);
  const job=find(list(s),'mission').next.id;
  const earned=me(s).xp;
  s=join(s,job);
  s=until(s,s.runs[job].endsAt);
  assert.equal(me(s).xp,earned+1);
});

test('a recovery recommendation opens the suggested pack slot without spending or switching it',async t=>{
  const s=camp();
  Object.assign(me(s),{health:1,energy:0,pack:{mint:1,bandage:1}});
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  const before=g.saved();
  await g.click('[data-action=recommendations]');
  await g.click('.recommendation-item[data-id="pack:bandage"]');
  assert.equal(g.find('.find-grid [aria-pressed=true]').dataset.id,'bandage');
  assert.equal(g.find('[data-action=item]').dataset.id,'bandage');
  assert.equal(g.saved(),before);
  const next=g.state();
  delete me(next).pack.bandage;
  await g.refresh(JSON.stringify(next));
  assert.equal(g.window.document.querySelector('[data-action=item]'),null);
  assert.equal(me(g.state()).pack.mint,1);
});
