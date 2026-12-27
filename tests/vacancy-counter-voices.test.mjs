import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, now } from './vacancy-host.mjs';

async function setup(t) {
  const {window}=await launch(t);
  const engine=window.ColonyEngine;
  const state=engine.apply(engine.create({now,seed:12}),{
    type:'createSurvivor',playerId:'private-id',name:'Mabel',background:'guide',strength:'Intelligence'
  },now);
  return {state,engine,line:window.VacancyCounterVoices.line};
}

const stops=['Motel office','Diner','Garage','Clinic','Courtyard'];
const voices=['Desk clerk','The cook','Attendant','Bob'];

test('counter visits are brief, repeatable and private, including on advanced saves',async t=>{
  const {state:s,line}=await setup(t);
  const pages=new Set();
  for(const advanced of [false,true]){
    if(advanced)Object.assign(s.colony,{lastHaul:1,van:true,filter:true,garden:2,shelter:5});
    const before=JSON.stringify(s);
    for(const place of stops)for(const sky of ['dawn','day','dusk','night']){
      const greeting=line(s,place,'private-id',sky);
      assert.deepEqual(greeting,line(s,place,'private-id',sky));
      assert.ok(greeting.speaker && greeting.text.length>0 && greeting.text.length<=86);
      assert.doesNotMatch(JSON.stringify(greeting),/private-id|Mabel/);
      pages.add(greeting.text);
    }
    assert.equal(JSON.stringify(s),before);
  }
  assert.ok(pages.size>=15);
  assert.equal(line(s,'County depot','private-id','night'),null);
});

test('closures, displacement and empty counters never summon a missing worker',async t=>{
  const {state:s,line,engine}=await setup(t);
  const speaker=place=>line(s,place,'private-id','day').speaker;
  assert.deepEqual(stops.map(speaker),['Desk clerk','The cook','Van bay','Attendant','Bob']);
  s.colony.town.short=['food','water','parts','materials'];
  for(const room of stops)assert.equal(speaker(room),'Counter notice');
  s.colony.town.damage.depot={cost:8,paid:0};
  assert.match(line(s,'Courtyard').text,/repairs/);
  s.colony.displaced=true;
  for(const room of stops)assert.equal(speaker(room),'Office notice');
  const empty=engine.create({now,seed:1});
  for(const room of stops)if(room!=='Courtyard')assert.ok(!voices.includes(line(empty,room).speaker));
  // Bob works the depot independently of player availability.
  assert.equal(line(empty,'Courtyard').speaker,'Bob');
});

test('the diner reflects the actual shift, then the completed meal, never just a pledge',async t=>{
  const {state,engine,line}=await setup(t);
  let s=engine.apply(state,{type:'join',missionId:'meal',playerId:'private-id'},now);
  const diner=()=>line(s,'Diner','private-id','day');
  const {departsAt,endsAt}=s.runs.meal;
  const at=minute=>engine.sync(s,s.syncedAt+60000*(minute-s.minute));
  assert.ok(!voices.includes(diner().speaker));
  assert.doesNotMatch(diner().text,/on the way|Hot stew/);
  s=at(departsAt);
  assert.equal(diner().speaker,'Kitchen');
  assert.match(line(s,'Motel office','private-id','day').text,/home sooner/);
  assert.doesNotMatch(line(s,'Motel office','someone-else','day').text,/home sooner/);
  assert.match(diner().text,/on the way/);
  s=at(endsAt);
  assert.equal(diner().speaker,'The cook');
  assert.match(diner().text,/Hot stew/);
  s=at(s.colony.wellFedUntil);
  assert.doesNotMatch(diner().text,/Hot stew/);
});

test('callbacks respect actual rescue, repair, battery, and garden states',async t=>{
  const {state:s,line}=await setup(t);
  const text=place=>line(s,place,'private-id','night').text;
  s.survivors[0].condition='Stranded';
  assert.match(text('Motel office'),/rescue deadline/);
  s.survivors[0].condition='Ready';
  s.colony.lastHaul=1;
  s.colony.garden=1;
  assert.match(text('Courtyard'),/One more bed/);
  s.colony.shelter=1;
  assert.match(text('Clinic'),/patch/);
  s.colony.shelter=5;
  assert.match(text('Clinic'),/fixed|Dry as a bone/);
  s.colony.battery=true;
  s.colony.batteryDryAt=s.minute+1;
  assert.match(text('Garage'),/still drying/);
  s.minute++;
  assert.match(text('Garage'),/fit it/);
  s.colony.van=true;
  assert.doesNotMatch(text('Garage'),/battery/);
});
