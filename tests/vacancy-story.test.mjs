import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { chapter, homecoming, inn, yard } = globalThis.VacancySpareData;
const apply = (s, action) => E.apply(s, {playerId:'a', ...action}, s.syncedAt);
const add = (s, playerId) => apply(s, {
  type:'createSurvivor', playerId, name:playerId==='a'?'Kit':'Lee', background:'guide', strength:'Intelligence',
});
const camp = () => add(E.create({now, seed:13}), 'a');
const road = (s, op, target) => apply(s, {type:'north', op, target});
const until = (s, minute) => E.sync(s, s.syncedAt + (minute-s.minute)*60000);
const shift = (s, missionId) => {
  const started = apply(s, {type:'join', missionId});
  return until(started, started.runs[missionId].endsAt);
};
async function journal(t,s,member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.story-book');
  const book=(snapshot=s,id=member)=>g.window.VacancyStory.book(snapshot,id);
  return {...g,book,tab:id=>g.click('.story-tabs [data-id='+id+']'),open:id=>g.click('.story-folder[data-id='+id+']')};
}

test('the opening points to the tape, then the first haul and garden pay off in dated order',async t=>{
  const s=camp();
  const g=await journal(t,s);
  assert.match(g.find('.story-cover').textContent,/The last key/);
  assert.equal(g.book().topics.length,8);
  assert.equal(g.book().reports.length,0);
  assert.equal(g.book().next.id,'north');
  const water=shift(s,'cistern');
  const beds=shift(water,'garden');
  const before=JSON.stringify(beds);
  const page=g.book(beds);
  assert.equal(page.opening,false);
  assert.equal(JSON.stringify(page.reports.map(r=>r.missionId)),'["garden","cistern"]');
  assert.equal(JSON.stringify(beds),before);
  const returning=await journal(t,beds);
  const save=returning.saved();
  assert.match(returning.find('.story-recent').textContent,/depth marker/);
  await returning.tab('timeline');
  await returning.click('.story-event');
  assert.match(returning.find('.report-story').textContent,/depth marker/);
  await returning.click('.story-back');
  assert.equal(returning.find('.story-tabs [aria-pressed=true]').textContent,'Timeline');
  assert.equal(returning.window.document.activeElement.dataset.id,beds.reports[0].id);
  assert.equal(returning.saved(),save);
});

test('North Road logs only arrived letters and keeps each reply separate from the club decision',async t=>{
  let s=road(road(road(camp(),'route','9'),'inspect','marigold'),'answer','terms');
  s.colony.supplies=120;
  s=add(road(s,'vote','shelter'),'b');
  const g=await journal(t,s);
  const account=(snapshot,id)=>JSON.stringify(g.book(snapshot,id).byId.north);
  const letter=homecoming.middle[0];
  assert.ok(!account(s,'a').includes(letter.body));
  assert.ok(!account(s,'a').includes(chapter.story.reveal));
  assert.match(g.book().lead,/You voted/);
  assert.match(g.book(s,'b').lead,/before you arrived/);
  s=road(until(s,s.north.mail[letter.id]),'write',letter.id+':0');
  assert.ok(account(s,'a').includes(letter.choices[0][1]));
  assert.ok(!account(s,'b').includes(letter.choices[0][1]));
  s=until(s,s.north.deadline);
  s.reports=[];
  const personal=chapter.answers.find(row=>row.id==='terms');
  for(const member of ['a','b']){
    const text=account(s,member);
    assert.ok(text.includes(chapter.endings.allied.body));
    assert.ok(!text.includes(chapter.endings.hostile.body));
    assert.equal(text.includes(personal.line),member==='a');
    assert.equal(text.includes('Your ballot'),member==='a');
    assert.equal(text.includes(letter.choices[0][1]),member==='a');
    assert.equal(g.book(s,member).opening,false);
  }
});

test('Night Line files only earned routes, including both on replay, and preserves the open page',async t=>{
  const s=camp();
  s.colony.line.album.lunchpail={ends:[1,0],stamps:1};
  s.colony.line.channels[0].cleared=1;
  const g=await journal(t,s);
  const call=g.window.VacancyLine.story('lunchpail');
  const text=()=>JSON.stringify(g.book().byId.line);
  assert.ok(text().includes(call.routes[0][4]));
  assert.ok(!text().includes(call.routes[1][4]));
  assert.equal(g.book().byId.line.status,'1 / 48 endings');
  await g.tab('stories');
  await g.open('line');
  const card='.story-page [data-action=postcard]';
  g.find(card).closest('details').open=true;
  g.find('.story-page').open=false;
  await g.refresh();
  assert.equal(g.find('.story-page').open,false);
  assert.equal(g.find(card).closest('details').open,true);
  await g.click(card);
  await g.click('.story-back');
  assert.equal(g.find(card).closest('details').open,true);
  assert.equal(g.find('.story-page').open,false);
  s.colony.line.album.lunchpail.ends=[2,1];
  assert.equal(g.book().byId.line.status,'2 / 48 endings');
  assert.ok(text().includes(call.routes[1][4]));
  for(const row of g.window.VacancyCalls){
    for(const m of g.window.VacancyLine.jobs(row.id)){
      const report={missionId:m.id,outcome:'Clean success',story:'old version'};
      assert.equal(g.window.VacancyStory.report(report),m.stage?row.routes[m.stage-1][4]:row.first[3]);
    }
  }
});

test('a signed guestbook is shared, but the suitcase and staff memories belong to the room key',async t=>{
  const s=add(camp(),'b');
  const g=await journal(t,s);
  const guest=inn.stays[0];
  s.stays.signed.push({date:1,by:'Kit',id:guest.id,choice:0});
  const a=s.survivors[0];
  a.desk={cards:1};
  const staff=globalThis.VacancyStaff.state(a);
  const worker=chapter.people[0];
  staff.people.push({trade:worker.trade,name:worker.name,portrait:worker.id,history:2});
  a.staff=staff;
  assert.equal(g.book().byId.people.entries.length,0);
  staff.people[0].history=3;
  assert.ok(JSON.stringify(g.book().byId.people).includes(worker.memory));
  assert.equal(g.book(s,'b').byId.people.entries.length,0);
  assert.equal(g.book(s,'a').byId.suitcase.entries.length,1);
  assert.equal(g.book(s,'b').byId.suitcase.entries.length,0);
  const shared=JSON.stringify(g.book(s,'b').byId.stays);
  assert.ok(shared.includes(guest.answers[0][1]));
  assert.ok(!shared.includes(guest.answers[1][1]));
});

test('the yard and county preserve earned accounts without revealing other routes or unvisited leads',async t=>{
  const s=camp();
  const g=await journal(t,s);
  const town=s.colony.town;
  const m=globalThis.VacancyWorld.missions[0];
  town.leads[m.id]=s.minute+30;
  assert.ok(!JSON.stringify(g.book().byId.county).includes(m.ending));
  town.standing[m.faction]=1;
  assert.ok(JSON.stringify(g.book().byId.county).includes(m.ending));
  s.north.yard=true;
  town.yard={won:false,files:{0:1}};
  const watch=JSON.stringify(g.book().byId.watch);
  const scene=yard.routes[0].encounters[0];
  assert.ok(watch.includes(scene.choices[1].end));
  assert.ok(!watch.includes(scene.choices[0].end));
  assert.ok(!watch.includes(yard.won));
  const report=g.window.VacancyStory.report({raidResult:{},site:'defense',outcome:'Failure',tokens:['Depot broken · repair for 5']});
  assert.match(report,/hinges/);
});
