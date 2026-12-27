import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const act=(s,playerId,type,options)=>E.apply(s,{playerId,type,...options},s.syncedAt);
const advance=(s,minute)=>E.sync(s,s.syncedAt+60000*(minute-s.minute));
function motel(){
  let s=E.create({now,seed:1550});
  for(const id of ['a','b']){
    s=act(s,id,'createSurvivor',{name:'Lee',background:'guide',strength:'Intelligence'});
  }
  return s;
}
function shift(s,id,missionId){
  const ready=act(s,id,'join',{missionId});
  return advance(ready,ready.runs[missionId].endsAt);
}
async function journal(t,s){
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  return g;
}
const filter=id=>'[data-action=journal-filter][data-id='+id+']';
const cards=g=>Array.from(g.window.document.querySelectorAll('#journal-stack .journal-row'),el=>el.dataset.id);

test('dividers filter by key and unread status without filing a receipt or mutating a save',async t=>{
  const own=shift(motel(),'a','cistern');
  const id=own.reports[0].id;
  const seen=act(own,'a','readReceipt',{reportId:id});
  const both=shift(seen,'b','pantry');
  const g=await journal(t,both);
  const original=g.saved();
  const all=both.reports.map(r=>r.id);
  assert.deepEqual(cards(g),all);
  const binding=g.find('.journal-binding');
  await g.click(filter('mine'));
  assert.deepEqual(cards(g),[id]);
  assert.equal(g.find('.journal-binding'),binding);
  assert.equal(g.window.document.activeElement,g.find(filter('mine')));
  assert.equal(g.find(filter('mine')).getAttribute('aria-pressed'),'true');
  await g.click(filter('new'));
  assert.deepEqual(cards(g),[both.reports[0].id]);
  await g.click(filter('raids'));
  assert.match(g.find('.journal-blank').textContent,/gate defenses/);
  await g.click(filter('all'));
  assert.deepEqual(cards(g),all);
  assert.equal(g.saved(),original);
});

test('gate call and result stay in order as the open file receives a fresh club snapshot',async t=>{
  const s=motel();
  s.colony.awareness=4;
  const open=advance(s,s.minute);
  const g=await journal(t,open);
  await g.click(filter('raids'));
  assert.deepEqual(cards(g),[open.reports[0].id]);
  const resolved=advance(open,open.colony.town.defense.endsAt);
  await g.refresh(JSON.stringify(resolved));
  assert.equal(g.find(filter('raids')).getAttribute('aria-pressed'),'true');
  assert.deepEqual(cards(g),[resolved.reports.find(r=>r.raidResult).id,open.reports[0].id]);
});

test('a saved personal report outside the retained day log can still be opened from Mine',async t=>{
  const s=shift(motel(),'a','cistern');
  s.colony.supplies=1000;
  const end=advance(s,s.minute+125*1440);
  const g=await journal(t,end);
  await g.click(filter('mine'));
  assert.deepEqual(cards(g),[s.reports[0].id]);
  await g.click('#journal-stack .journal-row');
  assert.match(g.find('.report-receipt').textContent,/shared supplies/);
  await g.click('.drawer-close');
  assert.equal(g.state().survivors[0].reportRead.saved,undefined);
  assert.deepEqual(cards(g),[]);
  assert.equal(g.state().colony.supplies,end.colony.supplies);
});
