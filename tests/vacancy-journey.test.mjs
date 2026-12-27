import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

function ferry(){
  let s=E.create({now,seed:23});
  for(const playerId of ['a','b','c','d','e','f']){
    s=E.apply(s,{type:'createSurvivor',playerId,name:'Lee '+playerId,background:'dispatcher',strength:'Strength'},now);
  }
  Object.assign(s.colony,{supplies:40,van:true,ferryFilled:true});
  for(const playerId of ['a','b'])s=E.apply(s,{playerId,type:'join',missionId:'ferry'},now);
  return s;
}

test('both legs move forward across the cut, with the home route reversed and a clean replay',async t=>{
  const {window:w}=await launch(t);
  const J=w.VacancyJourney;
  for(const home of [false,true]){
    const reel=J.prepare({},{key:'ferry@1',missionId:'ferry',home},0,'day');
    const legs=[];
    for(let step=0;step<=100;step++){
      reel.seconds=reel.length*step/100;
      const {stage,progress,done}=J.cut(reel);
      assert.equal(done,step===100);
      assert.ok(progress>=0&&progress<=1);
      if(legs.at(-1)?.stage!==stage)legs.push({stage,p:-1});
      assert.ok(progress>legs.at(-1).p);
      legs.at(-1).p=progress;
    }
    assert.deepEqual(legs.map(l=>l.stage),home?['road','grounds']:['grounds','road']);
    assert.equal(legs[1].p,1);
    reel.paused=true;
    J.toggle(reel);
    assert.equal(reel.seconds,0);
    assert.equal(reel.paused,false);
    J.toggle(reel);
    assert.equal(J.cut(reel).stage,legs[1].stage);
    J.toggle(reel);
    assert.equal(J.cut(reel).done,true);
  }
});

test('a fresh departure or return crosses the yard once without duplicating residents or overrunning the crowd',async t=>{
  const {window:w}=await launch(t);
  const s=ferry();
  const sync=minute=>E.sync(s,now+60000*(minute-s.minute));
  const run=s.runs.ferry;
  const away=sync(run.departsAt),back=sync(run.endsAt);
  const {transition}=w.VacancyJourney;
  assert.equal(transition(away,away,'c'),null);
  assert.equal(transition(s,sync(run.departsAt+3),'c'),null);
  assert.equal(transition(away,sync(run.endsAt+3),'c'),null);
  assert.equal(transition(back,back,'c'),null);
  for(const [first,last,home] of [[s,away,false],[away,back,true]]){
    const passage=transition(first,last,'c');
    assert.equal(passage.trip.home,home);
    const life=w.VacancyMotelLife.create(last,'c','day',{},passage);
    const count=life.models.length;
    assert.equal(count,5);
    assert.deepEqual(life.models.slice(-2).map(p=>p.coat),passage.trip.people.map(p=>p.coat));
    const index=4*(count-2)+1;
    life.update(0,null);
    const start=life.poses[index];
    passage.seconds=passage.duration;
    life.update(1,null);
    assert.ok((life.poses[index]-start)*(home?-1:1)>5);
    const small=w.VacancyMotelLife.create({...last,survivors:last.survivors.slice(0,3)},'c','day',{},passage);
    assert.equal(small.models.length,3,'two travellers and the desk runner');
    const walker=w.VacancyMotelPaths.start;
    for(let frame=0;frame<=100;frame++){
      passage.seconds=frame/100*passage.duration;
      small.update(passage.seconds,walker);
      for(const i of [4,8]){
        assert.ok(Math.hypot(small.poses[i]-walker.x,small.poses[i+1]-walker.z)>.58,'clear the walking player');
      }
    }
  }
});

test('a reduced motion player can follow the trip, skip into the site and replay the filed haul without store actions',async t=>{
  const s=ferry();
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  const act=id=>g.click('[data-action=journey][data-id='+id+']');
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=board]');
  await g.click('.board-panel [data-action=mission][data-id=ferry]');
  assert.equal(g.window.document.querySelector('.travel'),null);
  await g.advance(s.runs.ferry.departsAt);
  g.find('.travel-play[aria-label="Replay departure"]');
  await act('wide');
  await act('play');
  assert.match(g.find('.travel-mark').textContent,/On the road/);
  await act('skip');
  g.find('.field-watch');
  await g.advance(s.runs.ferry.endsAt);
  const saved=g.saved();
  const haul=g.find('.travel-result').textContent;
  assert.match(haul,/suppl/);
  await act('wide');
  await act('play');
  assert.match(g.find('.travel-mark').textContent,/Coming home/);
  g.window.document.dispatchEvent(new g.window.KeyboardEvent('keydown',{key:'Escape',bubbles:true}));
  assert.equal(g.find('.travel-result').textContent,haul);
  assert.equal(g.saved(),saved);
});
