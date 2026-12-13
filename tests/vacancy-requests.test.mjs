import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const {VacancyWorld:W,VacancyLoot:L,VacancyRequests:Q}=globalThis;
function motel(){
  const survivors=['Kay','Jess','Pat'].map(name=>({name,id:name}));
  return Q.init(L.init(W.init({survivors,minute:500,syncedAt:0,runs:{},colony:{supplies:7,shelter:4}})));
}
function trip(s,{tier=1,location='Diner',crew=1,line=false,stat='Charisma'}={}){
  const actors=s.survivors.slice(0,crew).map(p=>({role:p.id,playerId:p.id}));
  const m={id:'work',tier,location,line,roles:actors.map(c=>({id:c.role,stat}))};
  const r=s.runs[m.id]={missionId:m.id,phase:'active',endsAt:++s.minute,crew:actors};
  return {m,r};
}
function finish(s,options){
  const {m,r}=trip(s,options),tokens=[];
  Q.credit(s,r,m,{outcome:m.tier===1?'Complete':'Clean success'},tokens);
  delete s.runs[m.id];
  return tokens;
}
const progress=s=>Q.cards(s).map(card=>card.progress);
function almost(s,id,completed){
  const slot=s.colony.requests[id];
  slot.completed=completed;
  const card=Q.cards(s).find(c=>c.id===id);
  slot.progress=card.target-1;
  return card.title;
}

test('motel requests start empty on old saves and persist across reload, absence and relocation',()=>{
  const s=motel();
  delete s.colony.requests;
  assert.equal(Q.init(s),s);
  assert.deepEqual(progress(s),[0,0,0]);
  finish(s,{location:'Courtyard',crew:2});
  assert.deepEqual(progress(s),[2,0,2]);
  const next=Q.init(JSON.parse(JSON.stringify(s)));
  next.minute+=120*1440;
  W.relocate(next);
  assert.deepEqual(Q.cards(Q.init(next)),Q.cards(s));
});

test('only an active, completed run can stamp each qualifying request once',()=>{
  const s=motel(),{m,r}=trip(s),tokens=[];
  const stamp=(outcome='Complete',run=r)=>Q.credit(s,run,m,{outcome},tokens);
  for(const label of ['Failure','Closed','Did not depart','Called off'])stamp(label);
  r.phase='recruiting';
  stamp();
  r.phase='active';
  r.endsAt++;
  stamp();
  s.minute++;
  stamp('Complete',{...r});
  assert.deepEqual(progress(s),[0,0,0]);
  stamp();
  stamp();
  delete s.runs[m.id];
  stamp();
  assert.deepEqual(progress(s),[1,0,1]);
  assert.deepEqual(tokens,[]);
});

test('field, camp and any-job bonuses count a successful assignment rather than individual crew members',()=>{
  const s=motel();
  finish(s,{tier:2,location:'Ferry landing',crew:3});
  assert.deepEqual(progress(s),[0,2,2]);
  finish(s,{tier:3});
  assert.deepEqual(progress(s),[0,3,3]);
  s.colony.requests.field.completed=2;
  s.colony.requests.flex.completed=1;
  finish(s,{tier:2,line:true,crew:2,stat:'Dexterity'});
  assert.deepEqual(progress(s),[0,5,5]);
  finish(s,{tier:1,stat:'Dexterity'});
  assert.deepEqual(progress(s),[1,5,7]);
});

test('crew items respect capacity and name their recipients, with one shared favor when all packs are full',()=>{
  const s=motel(),[kay,jess,pat]=s.survivors;
  kay.pack.mint=9;
  const title=almost(s,'camp',0);
  const [receipt]=finish(s,{crew:2});
  assert.ok(receipt.includes(title)&&receipt.includes('Jess')&&!receipt.includes('Kay'));
  assert.deepEqual([kay.pack.mint,jess.pack.mint,pat.pack.mint],[9,1,undefined]);
  assert.deepEqual(s.colony.requests.camp,{completed:1,progress:0});
  kay.pack.bandage=jess.pack.bandage=9;
  almost(s,'camp',1);
  assert.match(finish(s,{crew:2})[0],/\+1 favor/);
  assert.equal(s.colony.town.favors,1);
  assert.equal(kay.pack.bandage,9);
  assert.equal(jess.pack.bandage,9);
});

test('a single return can fill two requests without bypassing storage, damage or shortage rules',()=>{
  const s=motel(),town=s.colony.town;
  town.short=['food','materials'];
  W.damage(s,'depot');
  almost(s,'field',2);
  almost(s,'flex',1);
  const paid=finish(s,{tier:2});
  assert.equal(paid.length,2);
  assert.deepEqual(town.short,['materials']);
  assert.equal(town.stock.parts,0);
  assert.equal(town.overflow.parts,1);
  assert.ok(town.damage.depot);
  assert.equal(town.favors,0);
  almost(s,'field',3);
  finish(s,{tier:2});
  assert.equal(s.colony.supplies,8);
  town.short=[];
  almost(s,'camp',3);
  finish(s);
  assert.equal(town.favors,1);
});

test('solo repeat play clears every card, cycles endlessly without adjacent repeats, and keeps a bounded book',()=>{
  const s=motel();
  const seen={camp:[],field:[],flex:[]};
  for(let n=0;n<1000;n++){
    const before=Q.cards(s);
    finish(s,{tier:1+n%2});
    Q.cards(s).forEach((card,i)=>{
      assert.ok(card.progress>=0&&card.progress<card.target);
      if(before[i].completed===card.completed)return;
      assert.notEqual(card.title,before[i].title);
      assert.ok(card.person&&card.reward&&card.goal);
      seen[card.id].push(before[i].title);
    });
  }
  for(const titles of Object.values(seen)){
    assert.ok(titles.length>=48);
    for(let j=0;j+8<=titles.length;j+=8)assert.equal(new Set(titles.slice(j,j+8)).size,8);
  }
  assert.ok(JSON.stringify(s.colony.requests).length<200);
});


test('a pledge can be withdrawn and a returning offline crew earns the promised item exactly once',()=>{
  const E=globalThis.ColonyEngine;
  let s=E.apply(E.create({now:0,seed:93}),{type:'createSurvivor',name:'Kay',playerId:'k',background:'guide',strength:'Intelligence'},0);
  const title=almost(s,'camp',0);
  const act=type=>E.apply(s,{type,missionId:'cistern',playerId:'k'},0);
  s=act('join');
  assert.deepEqual(Q.cards(act('leave')),Q.cards(s));
  const now=60000*(s.runs.cistern.endsAt-s.minute);
  const paid=E.sync(s,now);
  assert.deepEqual(paid.survivors[0].pack,{mint:1});
  assert.ok(paid.reports[0].tokens.some(t=>t.includes(title)&&t.includes('Kay')));
  assert.deepEqual(Q.cards(paid).map(v=>v.completed),[1,0,0]);
  assert.deepEqual(E.sync(JSON.parse(JSON.stringify(paid)),now),paid);
});
