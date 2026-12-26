import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch,now } from './vacancy-host.mjs';

const act=(s,type,opts={},playerId='a')=>E.apply(s,{type,playerId,...opts},s.syncedAt);
const add=(s,id,name)=>act(s,'createSurvivor',{name,background:'guide',strength:'Intelligence'},id);
const camp=()=>add(add(E.create({now,seed:1550}),'a','Kit'),'b','Lee');
const join=(s,missionId,id)=>act(s,'join',{missionId},id);
const runUntil=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const finish=(s,id)=>runUntil(s,s.runs[id].endsAt);
async function arrive(t,s,destination='enter',member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival='+destination+']');
  return g;
}
const panel='.drawer[data-panel=report]';
test('latest staff slip stays private and dated, separate from the shared receipt count', async t=>{
  let s=camp();
  Object.assign(s.survivors[0],{level:3,salvage:7});
  s.colony.town.levels.housing=2;
  s=act(s,'staff',{op:'key',target:'1'});
  s=act(s,'staff',{op:'hire',target:globalThis.VacancyStaff.applicants(s,s.survivors[0])[0].id});
  const before=await arrive(t,s);
  await before.click('.nav-item[data-id=journal]');
  await before.click('.return-staff');
  assert.match(before.find('.sk-reg-slip').textContent,/signed in/);
  const shifted=finish(join(s,'cistern'),'cistern');
  const g=await arrive(t,shifted,'dispatches');
  assert.match(g.find('.return-staff').textContent,/Latest staff slip/);
  assert.equal(g.find('[data-action=read-reports]').textContent,'Mark 1 report read');
  const peer=await arrive(t,shifted,'dispatches','b');
  assert.equal(peer.window.document.querySelector('.return-staff'),null);
});

test('an open shift follows the exact dispatch across a second crew, then stays filed for its owner alone',async t=>{
  const s=join(camp(),'garden');
  const g=await arrive(t,s);
  await g.click('.operations [data-action=mission][data-id=garden]');
  const first=finish(s,'garden');
  const second=join(first,'garden','b');
  await g.refresh(JSON.stringify(second));
  const id=first.reports[0].id;
  assert.equal(g.find(panel).dataset.item,id);
  assert.match(g.find('.report-receipt').textContent,/Garden 1\/2/);
  assert.equal(g.window.document.querySelector('[data-moment=practice]'),null);
  await g.refresh(JSON.stringify(finish(second,'garden')));
  assert.equal(g.find(panel).dataset.item,id);
  await g.click('.drawer-close');
  assert.deepEqual(g.state().survivors[0].reportRead.seen,[id]);
  const other=await arrive(t,g.state(),'dispatches','b');
  assert.equal(other.find('[data-action=read-reports]').textContent,'Mark 2 reports read');
  const reloaded=await arrive(t,g.state(),'dispatches');
  assert.equal(reloaded.find('[data-action=read-reports]').textContent,'Mark 1 report read');
  assert.equal(reloaded.window.document.querySelector('.return-entry[data-id='+id+']'),null);
});

test('a rescue lands before its promotion on a live shift or a cold return, with no repeat on close',async t=>{
  const s=camp();
  s.survivors[0].xp=4;
  Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+1440});
  const posted=join(s,'rescue');
  const finished=finish(posted,'rescue');
  const live=await arrive(t,posted);
  await live.click('.operations [data-action=mission][data-id=rescue]');
  await live.advance(posted.runs.rescue.endsAt);
  const cold=await arrive(t,finished);
  for(const g of [live,cold]){
    assert.match(g.find('.report-story').textContent,/Lee/);
    assert.match(g.find('.report-receipt').textContent,/Lee rescued/);
    assert.equal(g.window.document.querySelector('[data-moment=promotion]'),null);
    await g.click('.drawer-close');
    assert.match(g.find('[data-moment=promotion]').textContent,/Level 2/);
    await g.click('[data-reward=dismiss]');
    assert.equal(g.state().survivors[0].points,1);
    const again=await arrive(t,g.state());
    assert.equal(again.window.document.querySelector('.drawer,[data-moment]'),null);
  }
});

test('a new member gets the standing story and a late refresh cannot mark a newer report as read',async t=>{
  const s=finish(join(camp(),'cistern'),'cistern');
  const late=add(s,'c','Kit');
  const newMember=await arrive(t,late,'enter','c');
  assert.equal(newMember.window.document.querySelector('[data-arrival=dispatches]'),null);
  await newMember.click('.nav-item[data-id=journal]');
  newMember.find('.story-book');
  assert.equal(newMember.window.document.querySelector('.journal-row small b'),null);
  const g=await arrive(t,late,'dispatches');
  const update=finish(join(late,'pantry','b'),'pantry');
  await g.refresh(JSON.stringify(update));
  assert.match(g.find('.return-sheet [data-action=dispatches]').textContent,/1 new/);
  await g.click('[data-action=read-reports]');
  assert.equal(g.state().survivors[0].reportRead.through,Number(s.reports[0].id.slice(1)));
  assert.equal(g.find('.journal-row:has(small b)').dataset.id,update.reports[0].id);
  assert.throws(()=>act(update,'readReports',{reportId:'r99999'}),/register/);
});

test('a 1, 7 or 30 day handover favors a rescue over repeated upkeep, with a link back to the register',async t=>{
  for(const days of [1,7,30]){
    const s=camp();
    s.colony.supplies=300;
    Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+1440});
    const end=runUntil(join(s,'rescue'),s.minute+days*1440);
    const g=await arrive(t,end,'dispatches');
    assert.match(g.find('.return-lead').textContent,/Lee/);
    assert.match(g.find('.return-next').textContent,/Right now/);
    assert.ok(g.window.document.querySelectorAll('.return-day:not([open])').length>=days);
    await g.click('.return-lead');
    assert.equal(g.find(panel).dataset.item,end.reports.find(r=>r.outcome==='Rescued').id);
    await g.click('.drawer [data-action=dispatches]');
    g.find('.return-sheet');
    await g.click('[data-action=read-reports]');
    assert.equal(g.window.document.querySelector('.return-link,.journal-row small b'),null);
  }
});

test('a private saved receipt survives 120 newer records and clears without touching any rewards',async t=>{
  const s=finish(join(camp(),'cistern'),'cistern');
  s.colony.supplies=1000;
  const end=runUntil(s,s.minute+125*1440);
  assert.equal(end.reports.length,120);
  assert.equal(end.survivors[0].reportRead.saved.id,s.reports[0].id);
  assert.equal(end.survivors[1].reportRead.saved,undefined);
  const g=await arrive(t,end,'dispatches');
  await g.click('.return-lead');
  assert.match(g.find('.report-receipt').textContent,/shared supplies/);
  await g.click('.drawer-close');
  assert.equal(g.state().survivors[0].reportRead.saved,undefined);
  assert.equal(g.state().colony.supplies,end.colony.supplies);
});

test('catch-up leads with the settled gate result and keeps the original call in the dated log',async t=>{
  const initial=camp();
  initial.colony.awareness=4;
  const open=E.sync(initial,initial.syncedAt);
  const watch=open.colony.town.defense;
  const call=open.reports.find(r=>r.eventId===watch.id);
  const g=await arrive(t,open,'dispatches');
  assert.equal(g.find('.return-lead').dataset.id,call.id);
  const end=runUntil(open,watch.endsAt);
  const result=end.reports.find(r=>r.raidResult);
  await g.refresh(JSON.stringify(end));
  assert.equal(g.window.document.querySelector('.return-lead[data-id='+call.id+']'),null);
  assert.match(g.find('.return-entry[data-id='+call.id+']').textContent,/Closed/);
  await g.click('.return-sheet [data-action=dispatches]');
  assert.equal(g.find('.return-lead').dataset.id,result.id);
  assert.equal(g.window.document.querySelectorAll('.return-lead').length,1);
  assert.equal(g.find('[data-action=read-reports]').textContent,'Mark 2 reports read');
  const before=g.saved();
  await g.click('.return-day summary');
  await g.click('.return-day .return-entry[data-id='+call.id+']');
  assert.equal(g.find(panel).dataset.item,call.id);
  assert.equal(g.saved(),before);
});

test('a second tab clears the old batch but a newer shift still has a working catch-up link',async t=>{
  const first=finish(join(camp(),'cistern'),'cistern');
  const g=await arrive(t,first,'dispatches');
  const read=act(first,'readReports',{reportId:first.reports[0].id});
  const second=finish(join(read,'garden','b'),'garden');
  await g.refresh(JSON.stringify(second));
  assert.doesNotMatch(g.find('.return-sheet').textContent,/caught up/);
  assert.equal(g.window.document.querySelector('[data-action=read-reports]'),null);
  await g.click('.return-sheet [data-action=dispatches]');
  assert.equal(g.find('.return-lead').dataset.id,second.reports[0].id);
  await g.click('[data-action=read-reports]');
  assert.equal(g.state().survivors[0].reportRead.through,Number(second.reports[0].id.slice(1)));
});

test('story catch-up finds a private receipt after the shared log rolls over without marking it read',async t=>{
  const first=finish(join(camp(),'cistern'),'cistern');
  first.colony.supplies=1000;
  const end=runUntil(first,first.minute+125*1440);
  const g=await arrive(t,end);
  await g.click('.nav-item[data-id=journal]');
  await g.click('.story-book');
  const before=g.saved();
  assert.match(g.find('.story-inbox').textContent,/121 unread/);
  await g.click('.story-inbox');
  assert.equal(g.find('.return-lead').dataset.id,first.reports[0].id);
  assert.match(g.find('.return-lead').textContent,/Under your key/);
  assert.equal(g.saved(),before);
  const peer=await arrive(t,end,'enter','b');
  await peer.click('.nav-item[data-id=journal]');
  await peer.click('.story-book');
  assert.match(peer.find('.story-inbox').textContent,/120 unread/);
  assert.doesNotMatch(peer.find('.story-inbox').textContent,/Under your key/);
});

test('a concluded North Road vote leads the digest, with the original notice still in the timeline',async t=>{
  let s=camp();
  s.colony.supplies=120;
  for(const [op,target] of [['route','9'],['inspect','marigold'],['answer','terms'],['vote','shelter']])
    s=act(s,'north',{op,target});
  const call=s.reports.find(r=>r.outcome==='Voting open');
  const end=runUntil(s,s.north.deadline);
  const g=await arrive(t,end,'dispatches');
  const doc=g.window.document;
  assert.match(g.find('.return-lead').textContent,/Voting closed/);
  assert.equal(doc.querySelector('.return-lead[data-id='+call.id+']'),null);
  await g.click('.drawer-close');
  await g.click('.story-book');
  await g.click('.story-tabs [data-id=timeline]');
  assert.match(g.find('.story-event[data-id='+call.id+']').textContent,/Closed · Vote notice/);
  const before=g.saved();
  await g.click('.drawer [data-action=nav][data-id=journal]');
  assert.equal(doc.querySelector('.drawer'),null);
  assert.equal(g.saved(),before);
});
