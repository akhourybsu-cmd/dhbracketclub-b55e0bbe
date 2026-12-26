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
  const initialSave=g.saved();
  await g.click('.story-continue');
  assert.equal(g.find('.story-tabs [aria-pressed=true]').textContent,'Stories');
  assert.match(g.find('.story-page[open]').textContent,/first shift list on the back/);
  await g.tab('now');
  assert.match(g.find('.story-first').textContent,/diner needs clean water/);
  assert.equal(g.saved(),initialSave);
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

test('each Night Line setback belongs to its trip and caller, independent of later successes',async t=>{
  const s=camp();
  const {window:g}=await journal(t,s);
  const replies=new Set();
  for(const row of g.VacancyCalls){
    for(const m of g.VacancyLine.jobs(row.id)){
      const report={missionId:m.id,outcome:'Failure',story:'earlier edition'};
      const text=g.VacancyStory.report(report,s);
      assert.ok(text.endsWith(' — '+row.caller));
      assert.ok(!text.includes(row.first[3])&&!row.routes.some(route=>text.includes(route[4])));
      replies.add(text.split(' — ')[0]);
      const later=structuredClone(s);
      later.colony.line.album[row.id]={ends:[1,1],stamps:5};
      assert.equal(g.VacancyStory.report(report,later),text);
    }
  }
  assert.equal(replies.size,72);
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

test('the desk sends the player directly to a ballot, a reserved crate and unopened mail without acting for them',async t=>{
  let s=camp();
  s.colony.supplies=90;
  s.survivors[0].goods.water=1;
  s=road(road(road(s,'route','9'),'inspect','marigold'),'answer','listen');
  async function follow(snapshot,target){
    const g=await journal(t,snapshot);
    const before=g.saved();
    const shortcut='.drawer-foot [data-action=road-page]';
    assert.equal(g.find(shortcut).dataset.id,target);
    await g.click(shortcut);
    assert.equal(g.saved(),before);
    return g.find('.sk-road').textContent;
  }
  assert.match(await follow(s,'ballot'),/where should the families stay/i);
  s=road(road(s,'vote','shelter'),'pledge','water');
  s=until(s,s.north.mail.table);
  assert.match(await follow(s,'relief'),/your crate is on hold/i);
  s=road(s,'deliver','water');
  assert.ok((await follow(s,'mail:table')).includes(homecoming.middle[0].body));
});

test('only earned North Road evidence is kept, and all three decisions remain accessible after matching',async t=>{
  for(const [vote,id] of [['shelter','allied'],['trade','wary'],['close','hostile']]){
    let s=camp();
    s.colony.supplies=90;
    s.survivors[0].goods.food=1;
    s=road(road(road(s,'route','9'),'inspect','marigold'),'answer','listen');
    s=road(road(s,'vote',vote),'pledge','food');
    s=until(s,s.north.deadline);
    const evidence=homecoming.outcome[id];
    const closed=await journal(t,s);
    const text=snapshot=>JSON.stringify(closed.book(snapshot).byId.north.entries);
    assert.ok(!text(s).includes(evidence.visit));
    s=road(s,'match',String(evidence.right));
    s.reports=[];
    const log=text(s);
    assert.ok(log.includes(evidence.visit)&&log.includes(evidence.morning));
    assert.ok(log.includes(chapter.story.yard));
    assert.ok(log.includes(chapter.answers.find(row=>row.id==='listen').callback));
    assert.equal(log.includes(homecoming.closing.coat),id==='allied');
    for(const [path,ending] of Object.entries(chapter.endings)){
      assert.equal(log.includes(ending.body),id===path);
    }
    const g=await journal(t,s);
    const before=g.saved();
    await g.tab('stories');
    await g.open('north');
    const button='.story-page [data-id=decision]';
    g.find(button).closest('details').open=true;
    await g.click(button);
    const result=g.find('.sk-road').textContent;
    assert.ok(result.includes(chapter.votes.find(v=>v.id===vote).label));
    assert.match(result,/Your vote.*food crate came back/);
    assert.equal(g.saved(),before);
  }
});

test('a refused request for passenger names stays refused, and an apology recalls the right choice',async t=>{
  let s=road(road(road(camp(),'route','9'),'inspect','marigold'),'answer','demand');
  s.colony.supplies=90;
  s=road(s,'amend','sorry');
  s=road(until(s,s.north.mail.still),'write','still:1');
  const g=await journal(t,until(s,s.north.deadline));
  const words=JSON.stringify(g.book().byId.north.entries);
  assert.match(words,/Eight pencil marks/);
  assert.ok(words.includes(homecoming.closing.apology));
  assert.ok(!words.includes(homecoming.closing.withdrawal));
  assert.doesNotMatch(words,/Eight family names/);
});

test('a guestbook errand in flight blocks signing, a signed record restores only its chosen ending',async t=>{
  const s=camp();
  const letter=inn.stays[0];
  const g=await journal(t,s);
  s.staff.stays.stay1=letter.id;
  s.stays.credits=[{date:1,label:'First'},{date:2,label:'Second'}];
  assert.equal(g.book().byId.stays.ready,false);
  assert.match(g.book().byId.stays.lead,/last staff slip/);
  delete s.staff.stays.stay1;
  assert.equal(g.book().byId.stays.ready,true);
  const report={missionId:'stays',outcome:'Answered',title:letter.title,tokens:[letter.keepsake],story:'Saved account'};
  assert.equal(g.window.VacancyStory.report(report,s),report.story);
  for(const choice of [0,1]){
    s.stays.signed=[{date:2,by:'Kit',id:letter.id,choice}];
    const restored=g.window.VacancyStory.report(report,s);
    assert.ok(restored.includes(letter.answers[choice][1]));
    assert.ok(!restored.includes(letter.answers[1-choice][1]));
    assert.equal(g.window.VacancyStory.report({...report,tokens:[]},s),report.story);
    assert.equal(report.story,'Saved account');
  }
});

test('catch up suggests an available return trip while the motel awaits mail',async t=>{
  let s=road(road(road(camp(),'route','9'),'inspect','marigold'),'answer','terms');
  s=road(s,'vote','trade');
  const [busy,free]=s.colony.line.channels;
  busy.branch=true;
  free.branch=true;
  const g=await journal(t,s);
  s.runs[globalThis.VacancyLine.jobs(busy.call)[1].id]={phase:'active'};
  const page=g.book();
  assert.equal(page.focus.id,'line');
  assert.equal(page.next.id,'1');
  assert.ok(page.lead.includes(globalThis.VacancyLine.story(free.call).title));
});
