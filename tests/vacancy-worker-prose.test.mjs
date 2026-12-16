import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { chapter, inn } = globalThis.VacancySpareData;
const A = globalThis.VacancyStaff;
const act = (s, op, target) => E.apply(s, {type:'staff', playerId:'a', op, target}, s.syncedAt);
const book = s => s.survivors[0].staff;
const hires = s => A.applicants(s, s.survivors[0]);
function start() {
  let s = E.apply(E.create({now,seed:46}), {
    type:'createSurvivor', playerId:'a', name:'Sam', background:'guide', strength:'Intelligence',
  },now);
  s.survivors[0].level = 2;
  s.colony.supplies = 60;
  s = act(s,'key','1');
  return act(s,'hire',hires(s)[0].id);
}
async function register(t,s) {
  const g = await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=survivors]');
  await g.click('[data-action=spare][data-id=staff]');
  return g;
}

test('all six staff stories have three earned beats tied to the original worker, even with a second trade',async t=>{
  const g = await register(t,start());
  const { memory } = g.window.VacancyStaffUI;
  for(const person of chapter.people) {
    const role = inn.roleNotes[person.trade];
    const worker = {name:person.name,portrait:person.id,trade:person.trade,second:person.apprenticeships[0]};
    const at = history => memory({...worker,history});
    assert.equal(at(2).memory,'');
    assert.equal(at(3).memory,'“'+person.memory+'”');
    assert.equal(at(5).scene,'');
    assert.equal(at(6).scene,person.returnLine);
    assert.equal(at(9).exchange.length,0);
    assert.equal(at(9).patch,'');
    assert.equal(at(10).patch,role.patch);
    assert.deepEqual(Array.from(at(10).exchange),inn.tenDutyScenes[person.id]);
    assert.equal(at(12).scene,at(6).scene);
    const successor = memory({...worker,name:'Holly Price',history:10});
    assert.equal(successor.memory,'“'+role.memory+'”');
    assert.equal(successor.scene,role.returnLine);
    assert.equal(successor.patch,role.patch);
    assert.equal(successor.exchange.length,0);
  }
});

test('a new hire with a transferred cook’s portrait gets a separate interview and record',async t=>{
  let s=start();
  const cook=chapter.people[0];
  const first=book(s).people[0];
  first.history=10;
  s=act(s,'transfer',first.id);
  s=E.sync(s,s.syncedAt + 2*1440*60000);
  const replacement=hires(s).find(w=>w.portrait===first.portrait);
  assert.notEqual(replacement.name,first.name);
  const g=await register(t,s);
  await g.click('.sk-reg [data-id=slate]');
  await g.click('.sk-reg [data-id^="interview~"]');
  const text=()=>g.find('.sk-reg').textContent;
  assert.ok(text().includes(replacement.name));
  assert.ok(text().includes(inn.roleNotes.Cook.interview));
  assert.ok(!text().includes(cook.interview));
  assert.ok(text().includes(cook.benefit));
  assert.equal(g.find('.sk-reg-face').getAttribute('aria-hidden'),'true');
  await g.click('.sk-reg [data-op=hire]');
  assert.equal(book(g.state()).people[0].history,0);
  await g.click('.sk-reg [data-id^="record~"]');
  assert.ok(!text().includes(cook.memory));
  const later=g.state();
  const successor=book(later).people[0];
  successor.history=6;
  successor.second='Nurse';
  await g.refresh(JSON.stringify(later));
  assert.ok(text().includes(inn.roleNotes.Cook.returnLine));
  assert.ok(text().includes(chapter.people.find(w=>w.trade==='Nurse').benefit));
  assert.ok(!text().includes(cook.returnLine));
  const story=g.window.VacancyStory.book(later,'a').byId.people;
  const lines=name=>story.entries.find(row=>row.title===name).lines;
  assert.ok(lines(first.name).includes(cook.returnLine));
  assert.ok(lines(replacement.name).includes(inn.roleNotes.Cook.returnLine));
  assert.ok(!lines(replacement.name).includes(cook.returnLine));
});

test('the personal register advances in place without making story scenes depend on training',async t=>{
  const s=start();
  const g=await register(t,s);
  const cook=chapter.people[0];
  await g.click('.sk-reg [data-id^="record~"]');
  const text=()=>g.find('.sk-reg').textContent;
  for(const history of [2,3,5,6,9,10]){
    book(s).people[0].history=history;
    await g.refresh(JSON.stringify(s));
    assert.equal(text().includes(cook.memory),history>=3);
    assert.equal(text().includes(cook.returnLine),history>=6);
    assert.equal(text().includes(inn.tenDutyScenes.cora[1]),history>=10);
    assert.equal(g.window.document.querySelectorAll('.sk-reg [data-id^="learn~"]').length,history>=6?2:0);
    assert.equal(book(g.state()).people[0].second,undefined);
  }
});
