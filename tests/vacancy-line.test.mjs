import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

const {ColonyEngine:E,VacancyLine:N,VacancyWorld:W,VacancyCalls:calls}=globalThis;
const now=Date.UTC(2026,11,13,14);
const act=(s,type,fields)=>E.apply(s,{type,playerId:'jo',...fields},s.syncedAt);
const join=(s,missionId,playerId='jo',role)=>act(s,'join',{missionId,playerId,role});
const tick=(s,minutes)=>act(s,'advance',{minutes});
const finish=(s,id)=>tick(s,s.runs[id].endsAt-s.minute);
const slot=(s,i=0)=>s.colony.line.channels[i];
const choices=(s,i=0)=>N.jobs(slot(s,i).call).filter(m=>W.visible(s,m)).map(m=>m.id);
function create(seed=1550){
  let s=E.create({now,seed});
  for(const id of ['jo','ed'])s=act(s,'createSurvivor',{playerId:id,name:id,background:'guide',strength:'Intelligence'});
  return s;
}
test('every story has a distinct postcard and all sprite and paint references resolve',()=>{
  const sheet=readFileSync(new URL('../public/vacancy/assets/night-line.js',import.meta.url),'utf8');
  const ids=[...sheet.matchAll(/id="([^"]+)"/g)].map(m=>m[1]);
  assert.equal(new Set(ids).size,ids.length);
  const symbols=[...sheet.matchAll(/<symbol id="nl-([^"]+)"/g)].map(m=>m[1]);
  assert.deepEqual(symbols.sort(),['handset',...calls.map(c=>c.id)].sort());
  for(const [,id] of sheet.matchAll(/(?:href="#|url\(#)([\w-]+)/g)) assert.ok(ids.includes(id),id);
});
test('the switchboard has 24 different places, 72 distinct jobs, two real endings per call and known resources',()=>{
  assert.equal(calls.length,24);
  assert.equal(new Set(calls.map(c=>c.faction)).size,24);
  assert.equal(N.missions.length,72);
  assert.equal(new Set(N.missions.map(m=>m.id)).size,72);
  assert.equal(new Set(N.missions.map(m=>m.name)).size,72);
  for(const call of calls){
    assert.match(call.id,/^[a-z]+$/);
    assert.ok(call.caller&&call.intro&&call.first[3]);
    assert.equal(call.routes.length,2);
    assert.notEqual(call.routes[0][4],call.routes[1][4]);
    assert.notEqual(call.routes[0][5],call.routes[1][5]);
    for(const job of N.jobs(call.id)){
      assert.ok(job.location&&job.name&&job.description);
      assert.doesNotMatch(job.reward,/undefined/);
      assert.notEqual(job.roles[0].stat,job.roles[1].stat);
      assert.ok(job.roles.every(v=>E.STATS.includes(v.stat)));
    }
  }
});
test('only one branch recruits at a time, members can hand off, withdrawals and reloads reopen choices safely',()=>{
  let s=create();
  const [start,left,right]=N.jobs(slot(s).call).map(m=>m.id);
  assert.deepEqual(choices(s),[start]);
  assert.throws(()=>join(s,left),/not available/);
  assert.throws(()=>join(s,N.jobs(N.decks[0][2].id)[0].id),/not available/);
  s=join(s,start);
  const later=now+(s.runs[start].endsAt-s.minute)*60000;
  s=E.sync(JSON.parse(JSON.stringify(s)),later);
  assert.deepEqual(choices(s),[left,right]);
  assert.deepEqual(E.sync(s,later),s);
  assert.throws(()=>join(s,start),/not available/);
  s=join(s,left,'ed');
  assert.deepEqual(choices(s),[left]);
  assert.throws(()=>join(s,right),/not available/);
  s=act(s,'leave',{missionId:left,playerId:'ed'});
  assert.deepEqual(choices(s),[left,right]);
  s=join(s,right,'ed');
  s=finish(s,right);
  assert.equal(slot(s).cleared,1);
  assert.equal(slot(s,1).cleared,0);
  assert.deepEqual(s.colony.line.album.lunchpail.ends,[0,1]);
  assert.equal(s.colony.town.favors,1);
  assert.equal(s.survivors[1].energy,3);
  assert.throws(()=>join(s,left),/not available/);
  const snapshot=structuredClone(s.colony.line);
  W.relocate(s);
  assert.deepEqual(E.sync(s,s.syncedAt).colony.line,snapshot);
});
test('a failed choice leaves both routes available with a real, capped bonus and no ending or request credit',()=>{
  let s=create();
  const [id]=choices(s);
  s=finish(join(s,id),id);
  const [a,b]=choices(s);
  const progress=structuredClone(s.colony.requests);
  for(let i=1;i<=5;i++){
    s.rng=1972; // next die is one
    s.survivors[0].energy=4;
    s.survivors[0].health=0;
    s.survivors[0].stats.Strength=1;
    s=finish(join(s,a),a);
    assert.equal(s.reports.find(r=>r.missionId===a).outcome,'Failure');
    assert.deepEqual(choices(s),[a,b]);
    assert.equal(slot(s).misses,Math.min(i,3));
    assert.equal(E.forecast(s,a,'jo','lead').checks[0].points,slot(s).misses);
    assert.deepEqual(s.colony.requests,progress);
    assert.deepEqual(s.colony.line.album,{});
  }
  assert.equal(s.colony.town.defense.mode,'defense');
  s.rng=1550;
  s=finish(join(s,b,'ed'),b);
  assert.equal(slot(s).misses,0);
  assert.equal(slot(s).cleared,1);
});
test('both solo and paired trips get the bonuses shown, including rush target, pay and clock',()=>{
  let s=create();
  const [pair]=choices(s,2);
  assert.ok(N.signal(s,N.jobs(slot(s,2).call)[0]).mark.pair);
  const solo=finish(join(s,pair),pair);
  const duo=finish(join(join(s,pair),pair,'ed'),pair);
  assert.equal(duo.colony.supplies,solo.colony.supplies+1);
  const [skill]=choices(s,1);
  const fc=()=>E.forecast(s,skill,'jo','help').checks[0];
  const withSkill=fc();
  s.survivors[0].stats.Intelligence=1;
  assert.equal(withSkill.points,fc().points+1);
  slot(s).cleared=5;
  slot(s).call=N.decks[0][5].id;
  const [rush]=choices(s);
  assert.equal(E.forecast(s,rush,'jo').checks[0].target,6);
  const launched=join(s,rush);
  assert.equal(launched.runs[rush].endsAt-s.minute,15);
  assert.equal(finish(launched,rush).survivors[0].salvage,2);
});
test('eight circuits on every channel collect both endings and every postmark without repeating at a boundary',()=>{
  let s=create();
  const all=new Set();
  for(let lane=0;lane<3;lane++){
    let last;
    for(let lap=0;lap<8;lap++){
      const seen=new Set();
      for(let n=0;n<8;n++){
        const call=slot(s,lane).call;
        assert.notEqual(last,call);
        assert.ok(!seen.has(call));
        seen.add(call);last=call;
        for(const stage of [0,1+lap%2]){
          const m=N.jobs(call)[stage];
          assert.ok(choices(s,lane).includes(m.id));
          all.add(m.id);
          // A rested, experienced solo volunteer with a known successful roll.
          s.colony.supplies=20;
          s.survivors[0].energy=4;
          s.survivors[0].stats[m.roles[0].stat]=4;
          s.rng=1550;
          s=finish(join(s,m.id),m.id);
          assert.notEqual(s.reports[0].outcome,'Failure');
        }
        assert.equal(slot(s,lane).cleared,lap*8+n+1);
        s=E.sync(JSON.parse(JSON.stringify(s)),s.syncedAt);
      }
    }
  }
  assert.equal(all.size,72);
  assert.equal(s.reports.length,120);
  assert.equal(Object.keys(s.colony.line.album).length,24);
  for(const record of Object.values(s.colony.line.album)){
    assert.deepEqual(record.ends,[4,4]);
    assert.equal(record.stamps,255);
  }
  assert.ok(JSON.stringify(s.colony.line).length<2500);
});

const Patch=globalThis.VacancyPatch;
function solve(b){
  return b.tiles.map((tile,i)=>{
    for(let n=0;n<4;n++){
      if(tile===b.solution[i])return n;
      tile=((tile<<1)|(tile>>3))&15;
    }
    throw Error('Disconnected tile');
  }).join('');
}
test('2,000 successive switchboards are solvable, distinct, reproducible and never start complete',()=>{
  const s=create(),p=s.survivors[0],layouts=new Set();
  const rng=s.rng;
  for(let solved=0;solved<2000;solved++){
    p.patch={solved};
    const b=Patch.board(s,p);
    const size=solved<3?3:solved<8?4:5;
    assert.equal(b.size,size);
    assert.deepEqual(Patch.board(s,p),b);
    assert.ok(!Patch.trace(b,'0'.repeat(size*size)).complete);
    assert.ok(Patch.trace(b,solve(b)).complete);
    const key=b.tiles.join('.');
    assert.ok(!layouts.has(key));
    layouts.add(key);
  }
  assert.equal(s.rng,rng);
  assert.equal(s.colony.line.channels[0].cleared,0);
});
test('switchboard runs alongside a crew without changing mission outcomes or minting unlimited scrap',()=>{
  let s=join(create(),'ferry');
  s=tick(s,30);
  const noGame=finish(s,'ferry');
  const submit=(input,target)=>act(input,'patch',{target});
  for(const target of ['0/000000000','1/132203112','0/132203112/','0/999999999','0/13220311','00/132203112']){
    assert.throws(()=>submit(s,target),/board/);
  }
  const seated=s.survivors[0];
  for(let k=0;k<15;k++){
    const code=solve(Patch.board(s,s.survivors[0]));
    const target=k+'/'+code;
    s=submit(s,target);
    assert.throws(()=>submit(s,target),/board/);
    assert.equal(s.survivors[0].salvage,1);
    assert.equal(s.survivors[0].energy,seated.energy);
    assert.equal(s.survivors[0].patch.solved,k+1);
  }
  s=finish(s,'ferry');
  assert.deepEqual(s.reports,noGame.reports);
  const before=s.survivors[0].salvage;
  s=tick(s,720-s.minute);
  s=submit(s,'15/'+solve(Patch.board(s,s.survivors[0])));
  assert.equal(s.survivors[0].salvage,before+1);
  s.colony.displaced=true;
  assert.throws(()=>submit(s,'16/'+solve(Patch.board(s,s.survivors[0]))),/working motel/);
});

test('quiet endings protect an active patrol and award a favor if no extra marks remain', () => {
  const job = N.missions.find(m => m.stage && N.story(m.line).routes[m.stage-1][5] === 'quiet');
  for (const [marks, final, favors] of [[0, 0, 1], [3, 2, 0], [4, 4, 1], [5, 4, 0]]) {
    let s = create();
    s.colony.awareness = marks;
    const ch = slot(s, job.channel);
    ch.call = job.line;
    ch.branch = true;
    s = E.sync(s, now);
    const watch = s.colony.town.defense?.id;
    const tokens = [];
    N.resolve(s, { crew: [{playerId:'jo'}] }, job, {outcome:'Clean success',why:'test'}, tokens);
    assert.equal(s.colony.awareness, final);
    assert.equal(s.colony.town.favors, favors);
    assert.equal(s.colony.town.defense?.id, watch);
    assert.ok(tokens.includes(favors ? '+1 favor' : 'Notoriety −1'));
  }
});
