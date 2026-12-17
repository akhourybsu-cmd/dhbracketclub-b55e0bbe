import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

function camp(){
  let s=E.create({now,seed:3});
  for(const [playerId,name,background,strength] of [['a','Kit','mechanic','Charisma'],['b','Sam','guide','Strength'],['c','Theo','cook','Intelligence']])
    s=E.apply(s,{type:'createSurvivor',playerId,name,background,strength},now);
  return s;
}
const signup=(s,missionId,playerId='a')=>E.apply(s,{type:'join',missionId,playerId},s.syncedAt);
function finish(s,id){return E.sync(s,s.syncedAt+(s.runs[id].endsAt-s.minute)*60000);}
async function play(t,s,member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  return g;
}
const posted=id=>'.board-view .mission-row[data-id="'+id+'"]';

test('first job separates sign-up, work, shared rewards and personal goods, then points to the tanks',async t=>{
  const g=await play(t,camp());
  await g.click('.shift-cue');
  const text=selector=>g.find(selector).textContent;
  assert.match(text('.shift-time'),/Sign-up1\s*m.*Shift8\s*m.*9:09 AM/);
  assert.match(text('.job-return'),/1 supply per worker.*first haul.*Your pack.*1 water.*1 scrap/);
  assert.match(text('.shift-tip'),/go alone.*once a day/);
  await g.click('[data-action=join]');
  assert.match(text('.shift-ticket'),/Withdraw|withdraw/);
  await g.advance();
  await g.advance();
  assert.equal(g.state().colony.supplies,9);
  assert.equal(g.state().survivors[0].goods.water,1);
  await g.openReport();
  assert.match(text('.report-receipt'),/1 XP/);
  await g.click('.drawer-foot [data-action=hub-place][data-id=water]');
  assert.equal(g.state().survivors[0].goods.water,1,'opening the tanks does not donate');
});

test('guide topics have a working destination, retain focus and never submit game actions',async t=>{
  const g=await play(t,camp());
  const before=g.saved();
  for(const [page,link,panel] of [['start','ledger','ledger'],['work','clock','clock'],['town','hub-place',null],['road','line','line']]){
    await g.click('.nav-item[data-id=journal]');
    await g.click('[data-action=guide]');
    const choice='.guide-tabs [data-id='+page+']';
    await g.click(choice);
    assert.equal(g.find(choice).getAttribute('aria-pressed'),'true');
    assert.equal(g.window.document.activeElement,g.find(choice));
    if(page==='town')await g.click('.guide-chapter[data-section=town-1] summary');
    await g.click('.guide-chapter[open] [data-action='+link+']');
    if(panel){
      assert.equal(g.find('.drawer').dataset.panel,panel);
      await g.click('.drawer-close');
    }else assert.equal(g.find('.nav-item[aria-current=page]').dataset.id,'town');
  }
  assert.equal(g.saved(),before);
});

test('the helper is told how to save a day at the depot, without being promised the field haul',async t=>{
  const s=signup(signup(camp(),'depot'),'depot','b');
  const g=await play(t,s,'c');
  await g.click('.nav-item[data-id=board]');
  await g.click(posted('depot'));
  assert.match(g.find('.job-return').textContent,/Camp assist.*battery dry.*stay at the motel/);
  assert.doesNotMatch(g.find('.job-return').textContent,/Your pack/);
  assert.match(g.find('[data-action=assist]').textContent,/1 energy/);
  await g.click('[data-action=assist]');
  assert.deepEqual(g.state().runs.depot.assistants,['c']);
  assert.match(g.find('.shift-ticket').textContent,/Camp assist/);
});

test('risky jobs distinguish the crossing from the cargo and lead to rescue while it is still needed',async t=>{
  const s=camp();
  const g=await play(t,s,'c');
  await g.click('.nav-item[data-id=board]');
  await g.click(posted('pump'));
  assert.match(g.find('.shift-risk').textContent,/strands.*intake worker.*24 hours/);
  assert.match(g.find('.forecast').textContent,/Get filter.*Get home/);
  assert.match(g.find('.shift-breakdown').textContent,/Target 8.*Target 7/);
  const first=E.apply(s,E.station(s,'a','pump','intake').action,s.syncedAt);
  const ready=E.apply(first,E.station(first,'b','pump','brace').action,s.syncedAt);
  let end;
  for(let i=0;i<150;i++){
    ready.rng=Math.imul(i,2654435761)>>>0;
    const attempt=finish(ready,'pump');
    if(attempt.colony.filter&&attempt.survivors[0].condition==='Stranded'){end=attempt;break;}
  }
  assert.ok(end);
  const witness=await play(t,ready,'b');
  await witness.advance(ready.runs.pump.endsAt);
  assert.match(witness.find('[data-moment=rescue]').textContent,/Kit is stranded.*Finish a rescue by/);
  const j=await play(t,end,'c');
  assert.equal(j.window.VacancyFeedback.setback(end.reports.find(r=>r.missionId==='pump')),true);
  await j.openReport();
  assert.match(j.find('.report-seal').textContent,/Survivor stranded/);
  assert.match(j.find('.report-legs').textContent,/Get filter.*success.*Get homeFailure/);
  await j.click('.drawer-foot [data-id=rescue]');
  assert.match(j.find('.job-purpose').textContent,/Kit is cut off/);
  await j.click('[data-action=join]');
  await j.advance(j.state().runs.rescue.endsAt);
  assert.equal(j.state().survivors[0].condition,'Ready');
  await j.click('.drawer-close');
  await j.click('.journal-row[data-id="'+end.reports.find(r=>r.missionId==='pump').id+'"]');
  assert.equal(j.window.document.querySelector('.drawer-foot [data-id=rescue]'),null);
});

test('a finished garden report links to the remaining job and then the nightly bill',async t=>{
  const once=finish(signup(camp(),'garden'),'garden');
  const g=await play(t,once);
  await g.openReport();
  await g.click('.drawer-foot [data-id=garden]');
  assert.match(g.find('.job-return').textContent,/second bed.*1 supply every midnight/);
  await g.click('[data-action=join]');
  await g.advance(g.state().runs.garden.endsAt);
  await g.openReport();
  await g.click('.drawer-foot [data-action=ledger]');
  assert.equal(g.find('.drawer').dataset.panel,'ledger');
});
