import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyLine:L, VacancyCounty:county, VacancyWorld:W }=globalThis;
const act=(s,type,fields={},playerId='a')=>E.apply(s,{type,playerId,...fields},s.syncedAt);
const join=(s,missionId,id)=>act(s,'join',{missionId},id);
const arrive=(s,id)=>E.sync(s,s.syncedAt+(s.runs[id].endsAt-s.minute)*60000);
const hub=(s,verb,target,id)=>act(s,'hub',{verb,target},id);
const open=async(t,s,member='a')=>{
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  return g;
};
function camp(){
  let s=E.create({now,seed:937});
  for(const [id,background] of [['a','mechanic'],['b','guide']]){
    s=act(s,'createSurvivor',{name:'Lin',background,strength:'Charisma'},id);
  }
  return s;
}

test('every mission has a named destination or an explicit county route and assignments have distinct jobs',async t=>{
  const g=await open(t,camp());
  const map=g.window.VacancyMap;
  const direct=new Set(['Clinic','Diner','Garage','Motel office','Courtyard','County depot','Pumping station','Ferry landing']);
  const posts=W.missions.filter(m=>m.id!=='waterway');
  assert.equal(new Set(posts.map(m=>m.roles[0].name)).size,27);
  assert.equal(E.MISSIONS.length,124);
  for(const m of E.MISSIONS){
    const site=m.faction||(m.line&&L.story(m.line).faction);
    if(!site){assert.ok(direct.has(map.pin(m)),m.id);continue;}
    assert.equal(map.pin(m),site==='town-0'?'Ferry landing':'County roads',m.id);
    assert.equal(map.location(m),county.find(f=>f.id===site).place);
  }
});

test('a recruiting ferry crew and an off-map caller open from the right pins, with no marker after return',async t=>{
  const s=camp();
  const first=L.jobs('lunchpail')[0];
  const out=L.jobs(s.colony.line.channels[1].call)[0];
  const g=await open(t,join(join(s,first.id),out.id,'b'));
  await g.click('[data-action=map-layer][data-id="1"]');
  const pin='.map-pin[data-id="County roads"]';
  assert.equal(g.find('.map-pin.my-crew').dataset.id,'Ferry landing');
  await g.click('.map-pin.my-crew');
  assert.ok(g.find('.drawer').textContent.includes(first.location));
  await g.click('.drawer-foot [data-action=mission]');
  assert.ok(g.find('.drawer-head').textContent.includes(first.location));
  await g.click('.drawer-close');
  await g.click(pin);
  assert.ok(g.find('.drawer').textContent.includes(out.location));
  await g.click('.drawer-close');
  await g.advance(g.state().runs[out.id].endsAt);
  assert.ok(!g.window.document.querySelector(pin));
  await g.openReport();
  assert.ok(g.find('.drawer').textContent.includes(out.location));
});

test('motel changes have text equivalents without motion or audio',async t=>{
  const s=camp(),g=await open(t,s);
  assert.ok(!g.window.document.querySelector('.motel-changes'));
  Object.assign(s.colony,{van:true,garden:1});
  await g.refresh(JSON.stringify(s));
  assert.ok(g.find('[data-scene="beans"]'));
  assert.ok(g.find('[data-scene="van"]'));
  assert.match(g.find('[data-id=Courtyard]').getAttribute('aria-label'),/First bed/);
  W.damage(s,'depot');
  await g.refresh(JSON.stringify(s));
  assert.match(g.find('[data-id=Courtyard]').getAttribute('aria-label'),/Depot shut/);
  assert.ok(g.find('[data-scene=barred]'));
  s.colony.displaced=true;
  await g.refresh(JSON.stringify(s));
  assert.ok(g.find('[data-scene=flood]'));
  assert.match(g.find('.motel-sign').textContent,/Shelter lost/);
  s.colony.displaced=false;
  s.colony.settlement=2;
  Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+300});
  await g.refresh(JSON.stringify(s));
  assert.ok(!g.window.document.querySelector('[data-scene=flood]'));
  assert.match(g.find('.map-pin[data-id="Motel office"]').getAttribute('aria-label'),/Settlement 2/);
  await g.click('[data-action=map-layer][data-id="1"]');
  await g.click('.map-pin[data-id="Pumping station"]');
  assert.equal(g.find('.drawer-foot [data-action=mission]').dataset.id,'rescue');
});

test('two identical finds by namesakes retain their actual key and viewer across reload',async t=>{
  const ready=join(join(camp(),'depot'),'depot','b');
  ready.lootSeed=5;
  const s=arrive(ready,'depot');
  const r=s.reports[0];
  assert.deepEqual(r.finds.map(f=>f.id),['map','map']);
  assert.deepEqual(r.finds.map(f=>f.keyNo),r.crewKeys);
  for(const [i,id] of ['a','b'].entries()){
    const g=await open(t,s,id);
    await g.openReport();
    const labels=[...g.window.document.querySelectorAll('.report-receipt .find-effect')].map(el=>el.closest('li').textContent);
    assert.equal(labels.length,2);
    assert.ok(labels[i].includes('Lin · Key '+(i+1)+' · You · Found Route notes'));
    assert.ok(!labels[1-i].includes('You'));
    const links=g.window.document.querySelectorAll('.report-receipt .receipt-link');
    assert.equal(links.length,1);
    assert.ok(links[0].closest('li').textContent.includes('You'));
    await g.click('.report-receipt .receipt-link');
    assert.match(g.find('.find-label').textContent,/Route notes/);
    assert.doesNotMatch(g.find('.find-label').textContent,/Just added/);
    await g.click('[data-action=panel-back]');
    assert.ok(g.find('.report-receipt'));

  }
});

for(const [first,next] of [['keep','return'],['return','keep']]){
  test('passenger lists survive relocation and receipt rollover, '+first+' then '+next,async t=>{
    let s=camp();
    const mid='lead-town-0';
    s=arrive(join(join(hub(s,'listen'),mid),mid,'b'),mid);
    s=hub(s,'passbook',first);
    assert.equal(s.reports[0].outcome,first==='keep'?'Kept':'Returned');
    assert.deepEqual(s.reports[0].crewKeys,[1]);
    assert.throws(()=>hub(s,'passbook',next,'b'),/settled/);
    assert.match(W.brief(s,W.missions.find(m=>m.id===mid)),first==='keep'?/kept the last list/:/brought the names back/);
    s.colony.town.passbook='held';
    s=hub(s,'passbook',next,'b');
    W.relocate(s);
    s.reports=[];
    const g=await open(t,s,'b');
    const entries=g.window.VacancyStory.book(s,'b').byId.county.entries;
    const latest=entries.find(row=>row.title==='The passenger list');
    assert.ok(latest.lines.some(v=>v.includes('Lin · Key 2 · You')));
    assert.match(latest.lines[0],next==='keep'?/kept/:/gave the list back/);
    const old=entries.find(row=>row.title==='Passenger lists');
    assert.match(old.lines[0],/Lin · Key 1/);
    assert.ok(!old.lines[0].includes('You'));
  });
}

test('the bar never replaces an open decision or the water offer and a repeat visit respects the sealed envelope',()=>{
  let s=camp();
  s.colony.town.passbook='held';
  assert.notEqual(hub(s,'listen').reports[0].missionId,'lead-town-0');
  const returned=hub(s,'passbook','return');
  assert.notEqual(hub(returned,'listen').reports[0].missionId,'lead-town-0');
  const id='lead-enclave-0';
  s.colony.town.visits=1;
  s=arrive(join(join(hub(s,'listen'),id),id,'b'),id);
  s=hub(s,'decision','enclave-0/favor');
  assert.equal(s.colony.town.signatures['enclave-0'].keyNo,1);
  const m=W.missions.find(v=>v.id===id);
  assert.match(W.brief(s,m),/remember that seal/);
  const result=W.resolve(s,{crew:[]},m,{outcome:'Clean success'},[]);
  assert.ok(!result.story.includes(m.ending));
  assert.equal(s.colony.town.decisions['enclave-0'],'favor');
});

test('all eight epilogues open directly from Journal, completed calls replay with a memory',async t=>{
  const s=camp();
  for(const call of globalThis.VacancyCalls)s.colony.line.album[call.id]={ends:[1,1],stamps:1};
  const g=await open(t,s);
  await g.click('.nav-item[data-id=journal]');
  await g.click('.album-link-scenes');
  assert.equal(g.window.document.querySelectorAll('.reading-room article').length,8);
  assert.match(g.find('.reading-room').textContent,/Start at breakfast/);
  await g.click('.drawer-foot [data-action=line]');
  assert.match(g.find('.line-memory').textContent,/thumbprint/);
  assert.match(g.find('.line-job').textContent,/Replay first trip/);
});

test('callers with an unheard route come ahead of replays within a circuit',()=>{
  const s=camp(),deck=L.decks[0],line=s.colony.line,slot=line.channels[0];
  for(const call of deck)line.album[call.id]={ends:[1,1],stamps:1};
  line.album[deck[5].id].ends=[1,0];
  slot.branch=true;
  L.resolve(s,{crew:[{playerId:'a'}]},L.jobs(slot.call)[1],{outcome:'Clean success'},[]);
  assert.equal(slot.call,deck[5].id);
});
