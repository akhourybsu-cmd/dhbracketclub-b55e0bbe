import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch } from './vacancy-host.mjs';

const day=1440, minute=60_000;
const act=(s,action)=>E.apply(s,{playerId:'a',...action},s.syncedAt);
// Resume a saved game through the server clock. No direct edits to balances,
// time on the colony, survival conditions, roster, or mission outcomes.
const at=(s,target,events)=>E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt+(target-s.minute)*minute,events);
const book=(s,missionId)=>act(s,{type:'join',missionId});
const donate=(s,target)=>act(s,{type:'hub',verb:'give',target});
function finish(s,id){
  const signed=book(s,id);
  const working=at(signed,signed.runs[id].departsAt);
  assert.equal(working.runs[id].phase,'active');
  return at(working,working.runs[id].endsAt);
}
function start(size,now=Date.UTC(2026,2,4,14)){
  let s=E.create({now,seed:700});
  globalThis.ColonyCalendar.attach(s,'America/New_York',now);
  for(const playerId of 'abcd'.slice(0,size))
    s=act(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Intelligence'});
  return s;
}

for(const [size,firstShort,flooded] of [[1,4,8],[4,2,6]]){
  const roster=size===1?'Solo':'Four residents';
  test(roster+' — one 30-day absence and daily loads settle the same nights through both clock changes',()=>{
    for(const now of [Date.UTC(2026,2,4,14),Date.UTC(2026,9,28,13)]){
      const s=start(size,now),events=[];
      const back=at(s,s.minute+30*day,events);
      let daily=s;
      for(let i=0;i<30;i++)daily=at(daily,daily.minute+day);
      assert.deepEqual(back,daily);
      const paidOrMissed=back.reports.filter(r=>r.missionId==='upkeep').reverse();
      assert.equal(paidOrMissed.length,flooded);
      for(const [index,r] of paidOrMissed.entries()){
        assert.equal(E.day(r.minute,back),index+2);
        assert.equal(r.outcome,index+1<firstShort?'Paid':'Shortfall');
      }
      assert.equal(back.reports.filter(r=>r.outcome==='Displaced').length,1);
      assert.equal(back.colony.displaced,true);
      assert.equal(back.colony.shelter,0);
      assert.equal(back.colony.supplies,0);
      const bills=events.filter(e=>e.kind==='night');
      assert.equal(bills.filter(e=>e.base_cost>0).length,flooded);
      assert.ok(bills.slice(flooded).every(e=>!e.paid&&!e.shortage));
      assert.deepEqual(at(back,back.minute,events),back);
      assert.equal(events.length,bills.length);
    }
  });

  test(roster+' — one returning player can reopen and sustain the motel without any field rolls',()=>{
    const initial=start(size);
    const away=at(initial,initial.minute+30*day);
    assert.throws(()=>book(away,'cistern'),/foothold/);
    let s=finish(away,'resettle');
    assert.equal(s.minute-away.minute,12);
    assert.equal(s.colony.displaced,false);
    assert.deepEqual([s.colony.settlement,s.colony.shelter,s.colony.supplies],[2,3,3]);
    assert.equal(s.survivors[0].energy,3);
    assert.throws(()=>book(s,'resettle'),/available/);
    for(let i=0;i<7;i++){
      s=finish(s,'cistern');
      s=finish(s,'pantry');
      if(i<2)s=finish(s,'garden');
      const bill=E.night(s);
      assert.equal(bill.short,0);
      s=at(s,bill.midnight);
      assert.equal(s.colony.supplies,bill.left);
      assert.equal(s.colony.shortageStreak,0);
      assert.equal(s.colony.shelter,3);
      assert.equal(s.colony.lastUpkeep.produced,Number(i>=1));
      assert.ok(s.survivors.slice(1).every(p=>!p.lastJob));
    }
    assert.equal(s.colony.supplies,size===1?16:2);
  });
}

test('one volunteer can protect four residents after two missed nights by restoring service before donating',()=>{
  const s=start(4);
  const short=at(s,s.minute+3*day);
  assert.equal(short.colony.shortageStreak,2);
  assert.equal(short.colony.shelter,3);
  assert.equal(short.colony.town.short.length,4);
  const stock=finish(finish(short,'cistern'),'pantry');
  assert.equal(E.night(stock).short,1);
  assert.equal(stock.survivors[0].goods.water,1);
  // Giving the only crate immediately restores the counter, but leaves the bill short.
  const direct=donate(stock,'water');
  assert.equal(E.night(direct).short,1);
  assert.equal(at(direct,E.night(direct).midnight).colony.shelter,2);
  const restored=finish(stock,'service-water');
  assert.equal(restored.colony.town.short.includes('water'),false);
  const covered=donate(restored,'water');
  assert.equal(covered.survivors[0].goods.water,0);
  assert.equal(covered.colony.town.stock.water,1);
  assert.equal(E.night(covered).short,0);
  const morning=at(covered,E.night(covered).midnight);
  assert.equal(morning.colony.shelter,3);
  assert.equal(morning.colony.shortageStreak,0);
  assert.deepEqual(morning.colony.lastUpkeep.crates,['water']);
  assert.equal(morning.colony.town.stock.water,0);
  assert.deepEqual(morning.colony.town.short,[]);
});

test('the office suggests restoring service first only when a donation can follow before midnight',async t=>{
  const initial=start(4);
  const stock=finish(finish(at(initial,initial.minute+3*day),'cistern'),'pantry');
  const g=await launch(t,{save:JSON.stringify(stock),member:'a'});
  const list=s=>g.window.VacancyRecommendations.list(s,s.survivors[0]);
  const routes=s=>list(s).filter(row=>row.why.includes('Finish this shift first'));
  const before=g.saved();
  const picks=routes(stock);
  assert.equal(picks.length,1);
  assert.equal(picks[0].next.id,'service-food');
  assert.match(picks[0].why,/Keep your food crate.*donate it at Food stores.*last supply/);
  assert.equal(list(stock).some(r=>r.next.id==='food'),false);
  const duration=book(stock,'service-food').runs['service-food'].endsAt-stock.minute;
  const midnight=E.night(stock).midnight;
  assert.equal(routes(at(stock,midnight-duration-1)).length,1);
  assert.equal(routes(at(stock,midnight-duration)).length,0);
  assert.equal(routes(book(stock,'service-food')).length,0);
  const tired=finish(finish(stock,'clinic'),'clinic');
  assert.equal(tired.survivors[0].energy,0);
  assert.equal(routes(tired).length,0);
  await g.click('[data-arrival=enter]');
  await g.click('.recommendations-link');
  await g.click('.recommendation-item[data-id=service-food]');
  assert.equal(g.saved(),before);
  await g.click('.drawer [data-action=join]');
  await g.advance(g.state().runs['service-food'].endsAt);
  assert.equal(list(g.state())[0].next.id,'food');
  await g.click('.drawer-close');
  await g.click('.recommendations-link');
  await g.click('.recommendation-item[data-id=food]');
  await g.click('[data-action=hub-command][data-id=give][data-target=food]');
  assert.equal(E.night(g.state()).short,0);
  await g.advance(midnight);
  assert.deepEqual(g.state().colony.lastUpkeep.crates,['food']);
  assert.equal(g.state().colony.shelter,3);
});
