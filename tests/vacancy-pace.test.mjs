import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/pace.js';
import '../public/vacancy/loot.js';
import '../public/vacancy/shop.js';
import '../public/vacancy/raids.js';
import '../public/vacancy/calls.js';
import '../public/vacancy/line.js';
import '../public/vacancy/requests.js';
import '../public/vacancy/patch.js';
import '../public/vacancy/engine.js';

const {ColonyEngine:E,VacancyPace:P,VacancyWorld:W}=globalThis;
const camp=()=>E.create({now:Date.UTC(2026,11,12,14),seed:3});
const mission=id=>E.MISSIONS.find(m=>m.id===id);
const plan=(s,id)=>P.plan(s,mission(id));

test('the colony host and practice table use identical pacing rules',()=>{
  assert.deepEqual(readFileSync('public/vacancy/pace.js'),readFileSync('supabase/functions/_shared/vacancy-pace.js'));
});

test('camp work starts at five to twelve minutes, with no change to county or rescue trips',()=>{
  const s=camp(),before=structuredClone(s);
  for(const m of E.MISSIONS){
    const quote=P.plan(s,m);
    if(m.tier===1){
      assert.equal(quote.window,1,m.id);
      assert.ok(quote.duration>=5&&quote.duration<=12,m.id);
    }else{
      assert.equal(quote.window,m.window,m.id);
      assert.equal(quote.duration,m.duration,m.id);
    }
    assert.equal(quote.challenge,0,m.id);
    assert.equal(quote.bonus,0,m.id);
  }
  assert.equal(plan(s,'cistern').duration,8);
  assert.equal(plan(s,'pantry').duration,5);
  assert.deepEqual(P.plan(s,{...mission('ferry'),window:0,duration:1}),plan(s,'ferry'));
  assert.throws(()=>P.plan(s,{id:'constructor'}),/Unknown assignment/);
  assert.deepEqual(s,before);
});

test('water infrastructure helps the cistern while town improvements, van and winch help other shifts',()=>{
  const s=camp(),t=s.colony.town;
  const base=plan(s,'cistern'),trade=plan(s,'ferry');
  t.levels.water=2;
  const tanks=plan(s,'cistern');
  assert.ok(tanks.duration<base.duration);
  assert.match(tanks.reason,/Water tanks/);
  assert.deepEqual(plan(s,'ferry'),trade);
  t.short.push('water');
  assert.deepEqual(plan(s,'cistern'),base);
  t.short=[];
  t.levels.water=5;
  const built=plan(s,'ferry');
  s.colony.van=true;
  const van=plan(s,'ferry');
  t.fixtures={winch:true};
  const winch=plan(s,'ferry');
  assert.ok(winch.duration<van.duration&&van.duration<built.duration&&built.duration<trade.duration);
  assert.match(winch.reason,/winch/);
  W.damage(s,'depot');
  assert.deepEqual(plan(s,'ferry'),van);
});

test('every facility upgrade preserves or shortens work, with bounded field and camp discounts',()=>{
  const s=camp(),initial=E.MISSIONS.map(m=>P.plan(s,m));
  let previous=initial;
  for(let level=2;level<=5;level++){
    for(const facility of W.facilities){
      s.colony.town.levels[facility.id]=level;
      s.colony.van=true;
      s.colony.town.fixtures={winch:true};
      previous=E.MISSIONS.map((m,i)=>{
        const next=P.plan(s,m);
        assert.ok(Number.isSafeInteger(next.duration)&&next.duration>0,m.id);
        assert.ok(next.duration<=previous[i].duration,m.id);
        assert.ok(next.duration*100>=initial[i].duration*(m.tier===1?35:65),m.id);
        assert.equal(next.window,initial[i].window,m.id);
        return next;
      });
    }
  }
});

test('long hauls only pay extra for advanced repeat work, never for vital services or first visits',()=>{
  const s=camp(),t=s.colony.town;
  t.standing['town-0']=2;
  t.levels.depot=5;
  t.levels.bar=4;
  assert.equal(plan(s,'lead-town-0').challenge,0);
  assert.equal(plan(s,'spillway').challenge,0);
  t.levels.bar=5;
  for(const m of E.MISSIONS){
    const quote=P.plan(s,m);
    const harder=['lead-town-0','spillway'].includes(m.id);
    assert.equal(quote.challenge,harder?1:0,m.id);
    assert.equal(quote.bonus,harder?2:0,m.id);
    if(harder)assert.match(quote.reason,/Long haul.*scrap/);
  }
  t.standing['town-0']=1;
  assert.equal(plan(s,'lead-town-0').bonus,0);
});

test('changing the town does not reprice active or legacy sign-ups',()=>{
  const s=camp(),t=s.colony.town;
  const pace=plan(s,'spillway');
  s.runs.spillway={pace};
  t.levels.bar=t.levels.depot=5;
  t.fixtures={winch:true};
  assert.deepEqual(plan(s,'spillway'),pace);
  delete s.runs.spillway;
  assert.equal(plan(s,'spillway').challenge,1);
  s.runs.cistern={departsAt:545,endsAt:580};
  assert.deepEqual(plan(s,'cistern'),{window:5,duration:35,challenge:0,bonus:0,reason:''});
});
