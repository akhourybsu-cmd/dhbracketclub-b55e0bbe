import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { chapter, homecoming, inn, tune } = globalThis.VacancySpareData;
const add = (s, playerId) => E.apply(s, {
  type:'createSurvivor', playerId, name:playerId, background:'guide', strength:'Intelligence',
}, s.syncedAt);
const road = (s, op, target, playerId='A') => E.apply(s, {type:'north', playerId, op, target}, s.syncedAt);
const until = (s, minute) => E.sync(s, s.syncedAt + 60000 * (minute - s.minute));
const match = (s, playerId) => road(s, 'match', String(homecoming.outcome[s.north.ending].right), playerId);
function vote(ballot='shelter', answer='listen') {
  let s = add(E.create({now, seed:27}), 'A');
  s.colony.supplies = 100;
  s.survivors[0].goods.water = 3;
  s = road(s,'route','9');
  s = road(s,'inspect','marigold');
  s = road(s,'answer',answer);
  return road(s,'vote',ballot);
}
async function journal(t,s,member='A') {
  const sounds=[];
  const g = await launch(t,{save:JSON.stringify(s),member,sounds});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  return {...g, sounds, entries:(snapshot=s,id=member)=>g.window.VacancyStory.book(snapshot,id).byId,
    body:()=>g.find('.sk-road').textContent, go:id=>g.click('.sk-road [data-action=skGo][data-id="'+id+'"]')};
}

for(const [choice,ending,place] of [
  ['shelter','allied','Della is downstairs'], ['trade','wary','Union Market'], ['close','hostile','Mercy Hill']
]) test('the entire roll call is free and replayable from the saved '+ending+' vote',async t=>{
  let s = vote(choice);
  s = match(until(s,s.north.deadline));
  assert.equal(s.north.ending,ending);
  s.reports = [];
  const g = await journal(t,s);
  const before = g.saved();
  await g.click('.sk-link-north');
  await g.go('yard');
  assert.match(g.body(),/ending is free/);
  for(let i=0;i<6;i++){
    await g.go('last:'+i);
    assert.equal(g.sounds.at(-1),i===2||i===5?'knock':i===3&&ending==='hostile'?'gate':'page');
    assert.equal(g.window.document.querySelectorAll('.sk-taps i').length,i===2||i===5?2:0);
    assert.ok(g.body().includes((i+1)+' of 6'));
    assert.equal(g.window.document.querySelectorAll('.sk-road [data-action=skAct]').length,0);
    if(i===0)assert.match(g.body(),/round hole.*square hole/);
    if(i===1)assert.match(g.body(),/Sal and Ada/);
    if(i===2)assert.match(g.body(),/Otis Green/);
    if(i===3){
      assert.ok(g.body().includes(place));
      assert.ok(g.body().includes(homecoming.outcome[ending].keepsake));
      await g.click('.sk-road-post summary');
      const beforeRefresh=g.sounds.length;
      await g.refresh();
      assert.equal(g.sounds.length,beforeRefresh);
      assert.ok(g.find('.sk-road-post').open);
      assert.match(g.body(),/sleeping in her coat/);
    }
  }
  assert.match(g.body(),/BOB.*Are you home.*Twice, very softly/);
  await g.go('last:4');
  await g.go('last:5');
  await g.click('.sk-road [data-action=story][data-id=stories]');
  await g.click('.story-folder[data-id=north]');
  const link = '.story-page [data-action=road-page][data-id="last:0"]';
  const page = g.find(link).closest('details');
  page.querySelector('summary').click();
  await g.click(link);
  assert.match(g.body(),/The second punch/);
  assert.equal(g.saved(),before);
  assert.ok(!g.state().colony.town.raid);
});

test('a club unlock cannot disclose another member’s mail, promise or epilogue',async t=>{
  const pending = vote();
  let s = road(road(pending,'pledge','water'),'deliver','water');
  s = until(s,s.north.mail.still);
  for(const id of ['table','carbon','still'])s=road(s,'write',id+':0');
  const signed = add(match(until(s,s.north.deadline)),'B');
  const g = await journal(t,signed,'B');
  const pages=(snap,i=0)=>g.window.VacancyLastCall.pages(snap,snap.survivors[i]);
  assert.equal(pages(pending).length,0);
  assert.equal(pages(signed,1).length,0);
  assert.ok(!g.entries().north.entries.some(row=>row.go?.id==='last:0'));
  assert.match(pages(signed)[3].notes.join(' '),/pancake.*coffee ring.*second leaf.*your water/);
  const late = match(signed,'B');
  assert.equal(pages(late,1).length,6);
  assert.equal(pages(late,1)[3].notes.length,0);
  assert.ok(!pages(late,1)[3].reply);
  assert.ok(g.entries(late).north.entries.some(row=>row.go?.id==='last:0'));
  assert.equal(pages(late)[3].notes.length,4);
});

test('the personal note remembers declined help, an apology, a missed delivery and the Mercy Hill reply',async t=>{
  const s = road(vote('close','terms'),'pledge','water');
  const broken = road(s,'cancel','water');
  const amended = road(broken,'amend','sorry');
  const g = await journal(t,s);
  function notes(snapshot,relief=false){
    let end=match(until(snapshot,snapshot.north.deadline));
    if(relief)end=road(end,'relief','mercy');
    return g.window.VacancyLastCall.pages(end,end.survivors[0])[3];
  }
  assert.match(notes(s).notes.join(' '),/signature stayed empty/);
  assert.match(notes(broken).notes.join(' '),/crate you took back/);
  assert.match(notes(amended).notes.join(' '),/glad you wrote/);
  assert.match(notes(amended).reply,/two apples/);
  const demanded = vote('close','demand');
  const sorry = road(demanded,'amend','sorry');
  assert.match(notes(demanded).reply,/covers every name/);
  assert.match(notes(sorry).reply,/phone number/);
  assert.match(notes(road(road(sorry,'pledge','water'),'cancel','water')).notes.join(' '),/crate you took back/);
  assert.match(notes(amended,true).lines.join(' '),/letter made it up the hill/);
  let replied=until(s,s.north.mail.still);
  for(const id of ['table','carbon','still'])replied=road(replied,'write',id+':1');
  assert.match(notes(replied).notes.join(' '),/plate.*blue pail.*Eight marks/);
});

test('all nine filed accounts unlock an additional story, independent of a raid victory',async t=>{
  const first = vote();
  const s = match(until(first,first.north.deadline));
  const g = await journal(t,s);
  const read=()=>g.window.VacancyLastCall.archive(s);
  const logged=()=>g.entries().watch.entries.find(row=>row.title==='The eighth umbrella');
  const files = {};
  s.colony.town.yard={won:true,files};
  for(let i=0;i<tune.yard.files;i++){
    assert.equal(read(),null);
    assert.ok(!logged());
    files[i]=0;
  }
  s.colony.town.yard.won=false;
  assert.match(logged().lines.join(' '),/one of the seven.*laughed/i);
  for(const i in files)files[i]=1;
  assert.match(logged().lines.join(' '),/wet ring.*willow/);
  s.north.yard=false;
  assert.equal(read(),null);
});

test('the journal preserves the motel origin and earned side stories when old reports expire',async t=>{
  const s = vote();
  const g = await journal(t,s);
  assert.match(g.entries().motel.entries[0].lines.join(' '),/own key.*make soup/);
  const found=(id,title)=>g.entries()[id].entries.some(e=>e.title===title);
  assert.ok(!found('stays','The booth by the window'));
  assert.ok(!found('line','Outgoing'));
  s.stays.signed=inn.stays.map(row=>({id:row.id,choice:0,date:2,by:'A'}));
  for(const call of globalThis.VacancyCalls)s.colony.line.album[call.id]={ends:[1,1],stamps:3};
  s.reports=[];
  assert.ok(found('stays','The booth by the window'));
  for(const page of g.window.VacancyLineUI.epilogues(s))assert.ok(found('line',page.title));
  assert.ok(found('line','Outgoing'));
});

test('all eight replies earn a distinct follow-up and staff shortcuts preserve the opening',async t=>{
  const s=add(E.create({now,seed:45}),'A');
  s.colony.supplies=100;
  const p=s.survivors[0];
  p.staff=globalThis.VacancyStaff.state(p);
  p.staff.radio=true;
  const g=await journal(t,s);
  await g.click('.sk-link-north');
  assert.ok(g.body().includes(homecoming.opening.firstWords));
  assert.ok(g.body().includes(homecoming.opening.radio));
  const callbacks=new Set();
  for(const answer of chapter.answers){
    const start=structuredClone(s);
    if(answer.skill)start.survivors[0].stats[answer.skill]=answer.minimum;
    let run=road(road(start,'inspect','marigold'),'answer',answer.id);
    run=match(until(run,run.north.deadline));
    const reply=g.window.VacancyLastCall.pages(run,run.survivors[0])[3].reply;
    assert.ok(reply);
    assert.notEqual(reply,answer.callback);
    callbacks.add(reply);
  }
  assert.equal(callbacks.size,8);
});
