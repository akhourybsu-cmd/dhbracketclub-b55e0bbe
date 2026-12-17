import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const crew=(ids='ab')=>[...ids].reduce((s,playerId)=>E.apply(s,{
  type:'createSurvivor',playerId,name:playerId==='a'?'Jules':'Lee',
  background:'dispatcher',strength:'Strength',
},now),E.create({now,seed:295}));
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const join=(s,playerId,missionId)=>E.apply(s,{type:'join',playerId,missionId},s.syncedAt);
async function open(t,s){
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  const choices=state=>g.window.VacancyRecommendations.list(state,state.survivors[0]);
  return {...g,choices};
}

test('the final rescue minute beats the bill everywhere, then the water crate takes priority without a reload',async t=>{
  const s=until(crew(),845),[p,missing]=s.survivors;
  Object.assign(missing,{condition:'Stranded',rescueBy:945});
  Object.assign(s.colony,{supplies:0,shelter:1,shortageStreak:1});
  p.goods.water=1;
  p.lastActive=1;
  const g=await open(t,s);
  assert.deepEqual(E.windowFor(s,'rescue'),{depart:855,back:945,last:845,due:945,open:true});
  assert.equal(E.canJoin(s,p.id,'rescue'),'');
  assert.equal(g.find('.shift-cue').dataset.id,'rescue');
  assert.match(g.find('.shift-cue').textContent,/Sign by .*2:05 PM.*Return by .*3:45 PM/);
  assert.equal(g.choices(s)[0].next.id,'rescue');
  await g.click('.nav-item[data-id=board]');
  assert.equal(g.find('.board-view .mission-row').dataset.id,'rescue');
  assert.match(g.find('.board-view .mission-row').textContent,/Sign by 2:05 PM.*Return by 3:45 PM/);
  await g.click('.story-sign');
  assert.equal(g.find('.drawer-foot [data-action=mission]').dataset.id,'rescue');
  await g.advance(846);
  const later=g.state();
  assert.equal(E.windowFor(later,'rescue').open,false);
  assert.match(E.canJoin(later,p.id,'rescue'),/deadline/);
  assert.equal(g.find('.drawer-foot [data-action=hub-place]').dataset.id,'water');
  assert.equal(g.choices(later).some(row=>row.next.id==='rescue'),false);
  const history=g.window.VacancyStory.book(later,'a').byId.motel;
  assert.equal(history.status,'Rescue status');
  assert.match(JSON.stringify(history),/can no longer make it back/);
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=map]');
  assert.equal(g.find('.shift-cue').dataset.id,'water');
  later.colony.van=true;
  assert.ok(E.windowFor(later,'rescue').last>846);
  assert.equal(g.choices(later)[0].next.id,'rescue','faster transport can still help');
  const signed=join(s,'a','rescue');
  const complete=until(signed,945);
  assert.equal(complete.survivors[1].condition,'Ready','rescue settles before loss at exactly the deadline');
});

test('a county crew keeps its booking when the lead closes first, and published deadlines never follow later upgrades',async t=>{
  const initial=crew(),id='lead-enclave-0';
  initial.colony.town.leads[id]=initial.minute+2880;
  const booked=join(initial,'b',id);
  const {departsAt,endsAt}=booked.runs[id];
  const g=await open(t,booked);
  const seat=E.windowFor(booked,id);
  assert.equal(seat.last,departsAt-1);
  assert.equal(seat.back,endsAt);
  const note=s=>JSON.stringify(g.window.VacancyStory.book(s,'a').byId.county.entries.find(entry=>entry.go?.id===id));
  assert.ok(note(booked).includes('Sign up by '+E.clock(seat.last,booked)));
  const lead=g.choices(booked).find(item=>item.next.id===id);
  assert.ok(lead.why.includes(E.clock(seat.last,booked)));
  booked.colony.van=true;
  assert.deepEqual(E.windowFor(booked,id),seat);
  const full=join(booked,'a',id);
  assert.equal(E.windowFor(full,id).open,false);
  assert.match(note(full),/Crew assigned/);
  booked.colony.town.leads[id]=booked.minute+2;
  assert.equal(E.windowFor(booked,id).last,booked.minute+1);
  const closed=until(booked,booked.minute+2);
  assert.equal(E.windowFor(closed,id).open,false);
  assert.match(E.canJoin(closed,'a',id),/expired/);
  assert.equal(g.choices(closed).some(item=>item.next.id===id),false);
  assert.match(note(closed),/Crew assigned/);
  assert.equal(until(closed,departsAt).runs[id].phase,'active');
});

test('the clipboard folds extra options and makes practice explicit after rewards run out',async t=>{
  const s=crew('a'),p=s.survivors[0], {VacancyWorld:W,VacancyDesk:D}=globalThis;
  Object.assign(p,{energy:0,lastActive:1,points:1,
    patch:{solved:1,paid:W.period(s)},desk:{stamps:[],cards:12,paid:W.period(s)}});
  s.colony.frontDesk.supplied=D.rewards(s,p).day;
  const g=await open(t,s);
  const list=g.choices(s);
  assert.equal(list[0].next.id,'training');
  for(const action of ['patch','desk']){
    const row=list.find(item=>item.next.action===action);
    assert.equal(row.kind,'Practice');
    assert.match(row.why,/practice/i);
    assert.doesNotMatch(row.why,/1 supply|1 scrap|cut up to/);
  }
  const before=g.saved();
  await g.click('[data-action=recommendations]');
  assert.equal(g.find('.other-actions').open,false);
  assert.equal(g.window.document.querySelectorAll('.drawer-body > .recommendation-item').length,2);
  await g.click('.other-actions summary');
  assert.equal(g.find('.other-actions').open,true);
  assert.equal(g.saved(),before);
  const ending=g.window.VacancyGuidance.finish(s,'The guestbook is full.');
  assert.match(ending,/The guestbook is full.*Next energy refill.*href="\/dh-games"/);
});

test('rescue windows cross both New York clock changes using elapsed minutes and the club clock',()=>{
  for(const [at,due] of [[Date.UTC(2026,2,8,6,30),'4:10 AM'],[Date.UTC(2026,10,1,5,30),'2:10 AM']]){
    const start=E.create({now:at,seed:12});
    globalThis.ColonyCalendar.attach(start,'America/New_York',at);
    const s=['a','b'].reduce((save,playerId)=>E.apply(save,{
      type:'createSurvivor',playerId,name:playerId==='a'?'Jules':'Lee',
      background:'dispatcher',strength:'Strength',
    },at),start);
    Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+100});
    const window=E.windowFor(s,'rescue');
    assert.equal(E.clock(window.last,s),'Day 1 · 1:30 AM');
    assert.equal(E.clock(window.back,s),'Day 1 · '+due);
    assert.equal(window.open,true);
    assert.equal(E.windowFor(until(s,s.minute+1),'rescue').open,false);
  }
});
