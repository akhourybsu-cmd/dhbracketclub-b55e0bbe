import assert from 'node:assert/strict';
import test from 'node:test';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

const act=(s,type,opts={},playerId='a')=>E.apply(s,{type,playerId,...opts},s.syncedAt);
const add=(s,id)=>act(s,'createSurvivor',{name:'Kit',background:'guide',strength:'Intelligence'},id);
const camp=(ids='a')=>[...ids].reduce(add,E.create({now,seed:17}));
const north=(s,op,target)=>act(s,'north',{op,target});
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const link='.recommendations-link';
const items='.recommendation-item';
const card=(action,id)=>items+'[data-action="'+action+'"]'+(id==null?'':'[data-id="'+id+'"]');
async function play(t,s=camp(),member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  const list=(state=s,id=member)=>g.window.VacancyRecommendations.list(state,state.survivors.find(v=>v.id===id));
  const query=selector=>g.window.document.querySelector(selector);
  return {...g,list,query};
}

test('an unsigned guest gets a check-in preview, a new survivor gets a solo shift',async t=>{
  const g=await play(t,E.create({now,seed:17}));
  const before=g.saved();
  await g.click('.drawer-close');
  await g.click(link);
  await g.click(card('create'));
  assert.equal(g.find('.drawer').dataset.panel,'create');
  assert.equal(g.saved(),before);
  const h=await play(t);
  await h.click(link);
  const first=h.find(items);
  assert.equal(first.dataset.id,'cistern');
  assert.match(first.textContent,/First pick.*diner.*9 min.*1 energy/);
  await h.click(card('mission','cistern'));
  h.find('[data-action=join]');
  await h.click('.drawer-close');
  assert.equal(h.window.document.activeElement,h.find(link));
});

test('top recommendation follows the midnight bill even with a new shift report',async t=>{
  const start=act(camp(),'join',{missionId:'cistern'});
  const s=until(start,start.runs.cistern.endsAt);
  Object.assign(s.colony,{shelter:1,shortageStreak:1,supplies:1});
  s.survivors[0].points=1;
  const g=await play(t,s);
  assert.equal(g.find('.shift-cue').dataset.id,'water');
  const before=g.saved();
  await g.click(link);
  assert.equal(g.find(items).dataset.id,'water');
  assert.match(g.find(items).textContent,/Urgent.*last room/);
  await g.click('.action-tabs [data-id=survivor]');
  assert.equal(g.query(card('hub-place','water')),null);
  await g.click(card('my-character','training'));
  assert.equal(g.window.document.activeElement,g.find('.crew-section-skills h3'));
  await g.click('.drawer-close');
  assert.equal(g.saved(),before);
  await g.click(link);
  await g.refresh(JSON.stringify(act(s,'hub',{verb:'give',target:'water'})));
  assert.equal(g.query(card('hub-place','water')),null);
  assert.match(g.find('.action-vitals').textContent,/Tonight covered/);
});

test('a pledge, outstanding ballot and road mail stay independent across names and saves',async t=>{
  let s=camp('ab');
  s.colony.supplies=100;
  s.survivors[0].goods.food=1;
  s=north(north(north(s,'route','9'),'inspect','marigold'),'answer','listen');
  s=north(s,'pledge','food');
  s=until(s,s.north.mail.table);
  const g=await play(t,s);
  const before=g.saved();
  await g.click(link);
  await g.click('.action-tabs [data-id=stories]');
  assert.match(g.find(card('road-page','relief')).textContent,/Marta/);
  g.find(card('road-page','ballot'));
  g.find(card('road-page','mail:table'));
  await g.click(card('road-page','ballot'));
  g.find('.sk-road [data-id="vote:shelter"]');
  assert.equal(g.saved(),before);
  assert.equal(g.list(s,'b').some(v=>v.next.action==='road-page'),false);
  const closed=until(s,s.north.deadline);
  const story=g.list(closed).filter(v=>v.group==='stories');
  assert.ok(story.some(v=>v.next.id==='north'));
  assert.equal(story.some(v=>['relief','ballot','mail:table'].includes(v.next.id)),false);
});

test('crew vacancies, assist costs and duplicate destinations follow the current sign-up',async t=>{
  const s=camp('abc');
  s.survivors[0].lastActive=1;
  let run=act(s,'join',E.station(s,'b','pump','intake').action,'b');
  const g=await play(t,run);
  await g.click(link);
  assert.match(g.find(card('mission','pump')).textContent,/partner.*4 energy/);
  run=act(run,'join',E.station(run,'c','pump','brace').action,'c');
  run=act(run,'join',E.station(run,'a','pump','lookout').action);
  await g.refresh(JSON.stringify(run));
  assert.equal(g.window.document.querySelectorAll(card('mission','pump')).length,1);
  assert.match(g.find(card('mission','pump')).textContent,/your shift/i);
  const depot=act(s,'join',{missionId:'depot'},'b');
  await g.refresh(JSON.stringify(depot));
  const wrap=g.find(card('mission','depot'));
  assert.match(wrap.textContent,/assist.*1 energy/);
  assert.doesNotMatch(wrap.textContent,/2 energy/);
  const full=act(act(depot,'join',{missionId:'depot'},'c'),'assist',{missionId:'depot'},'a');
  assert.equal(g.list(full).some(r=>r.assist),false);
});

test('rescue, relocation, gate watch and lost keys take priority over ordinary work',async t=>{
  const s=camp('ab'), g=await play(t,s);
  const missing=structuredClone(s);
  Object.assign(missing.survivors[1],{condition:'Stranded',rescueBy:s.minute+1440});
  assert.equal(g.list(missing)[0].next.id,'rescue');
  assert.match(g.list(missing,'b')[0].why,/can’t rescue yourself/);
  assert.equal(g.list(missing,'b').some(row=>row.next.id==='cistern'),false);
  const move=structuredClone(s);
  move.colony.displaced=true;
  assert.equal(g.list(move)[0].next.id,'resettle');
  assert.ok(g.list(move).every(row=>row.next.action!=='hub-place'));
  const lost=structuredClone(s);
  Object.assign(lost.survivors[0],{condition:'Lost',successorAt:s.minute+10});
  assert.equal(g.list(lost).length,1);
  assert.equal(g.list(lost)[0].next.action,'my-character');
  s.colony.awareness=4;
  const watch=act(s,'north',{op:'route',target:'9'});
  assert.equal(g.list(watch)[0].next.id,watch.colony.town.defense.id);
});

test('the active raid links straight to a free side route and retires that option once solved',async t=>{
  const s=act(camp(),'raid',{verb:'launch',target:'bandit-0'});
  const id=s.colony.town.raid.id;
  const g=await play(t,s);
  const before=g.saved();
  await g.click(link);
  await g.click(card('raid-open',id));
  assert.equal(g.find('.drawer').dataset.panel,'raid-path');
  assert.equal(g.saved(),before);
  const explored=act(s,'raid',{verb:'explore',target:id,route:'0'});
  assert.match(g.list(explored).find(v=>v.next.action==='raid-open').title,/Finish/);
  explored.colony.town.raid.trails[0].points=1;
  assert.equal(g.list(explored).some(v=>v.next.action==='raid-open'),false);
});

test('closed services, full crews and high notoriety suppress unsafe or unavailable trips',async t=>{
  const s=camp('abc');
  s.survivors[0].lastActive=1;
  s.colony.town.leads['lead-enclave-0']=s.minute+300;
  const g=await play(t,s);
  const lead=list=>list.find(r=>r.next.id==='lead-enclave-0');
  assert.ok(lead(g.list()));
  let full=act(s,'join',{missionId:'lead-enclave-0'},'b');
  full=act(full,'join',{missionId:'lead-enclave-0'},'c');
  assert.equal(lead(g.list(full)),undefined);
  s.colony.town.leads['lead-enclave-0']=s.minute;
  s.colony.town.short=['food'];
  assert.equal(g.list().some(v=>v.next.id==='bar'),false);
  assert.equal(lead(g.list()),undefined);
  assert.ok(g.list().some(v=>v.next.action==='line'));
  s.colony.awareness=3;
  const caution=g.list();
  assert.ok(caution.some(v=>v.next.id==='camp'));
  assert.equal(caution.some(v=>v.next.action==='line'),false);
});

test('ranking is stable, non-mutating and only offers previews as the club changes',async t=>{
  const g=await play(t);
  const safe=new Set(['my-character','desk','line','nav','ledger','mission','patch','clock','spare','requests','story',
    'hub-place','request-board','raids','raid-open','road-page']);
  for(const energy of [0,.25,1,2,4])for(const supplies of [0,1,15])for(const short of [[],['water','materials']]){
    const s=camp('ab');
    const p=s.survivors[0];
    Object.assign(p,{energy,lastActive:1,points:1,level:2,salvage:6});
    Object.assign(s.colony,{supplies,shelter:1,garden:1});
    s.colony.town.short=short;
    const before=JSON.stringify(s),rows=g.list(s);
    assert.equal(JSON.stringify(rows),JSON.stringify(g.list(s)));
    assert.equal(JSON.stringify(s),before);
    assert.ok(rows.length>0);
    assert.equal(new Set(rows.map(v=>v.next.action+'/'+v.next.id)).size,rows.length);
    for(const [i,{priority,title,why,next}] of rows.entries()){
      if(i)assert.ok(priority<=rows[i-1].priority);
      assert.ok(title&&why&&next.label&&safe.has(next.action),next.action);
      if(next.action==='mission')assert.equal(E.canJoin(s,p.id,next.id),'');
    }
  }
});
