import assert from 'node:assert/strict';
import test from 'node:test';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

const {VacancyNorth:N,ColonyCalendar:C,VacancySpareData:D} = globalThis;
const apply = (s,a) => E.apply(s,a,s.syncedAt);
const resident = (s,id) => apply(s,{type:'createSurvivor',name:id,playerId:id,background:'guide',strength:'Intelligence'});
const move = (s,op,target,playerId='a') => apply(s,{type:'north',playerId,op,target});
const advance = (s,minute) => E.sync(structuredClone(s),s.syncedAt+(minute-s.minute)*60000);
const player = (s,id='a') => s.survivors.find(p => p.id===id);
const ticket = (s,id='a') => move(move(s,'route','9',id),'inspect','marigold',id);
const answer = (s,id='a',choice='listen') => move(ticket(s,id),'answer',choice,id);
function motel(members='a',start=now) {
  let s = E.create({now:start,seed:43});
  s.colony.supplies=100;
  for (const id of members) s=resident(s,id);
  return s;
}

test('a free route and saved ticket do not open voting, spend a crate or advance the clock',()=>{
  const s=motel();
  assert.throws(()=>move(s,'route','4'));
  assert.throws(()=>move(s,'answer','listen'));
  const read=advance(ticket(s),s.minute+5*1440);
  assert.equal(read.north.deadline,undefined);
  assert.equal(player(read).north.ticket,true);
  assert.equal(globalThis.VacancyStaff.state(player(read)).rooms,0);
  assert.deepEqual(player(read).goods,player(s).goods);
  assert.equal(read.rng,s.rng);
  const signed=move(read,'answer','listen');
  assert.equal(player(signed).north.vote,undefined);
  assert.equal(player(signed).north.trust,1);
  assert.throws(()=>move(signed,'answer','listen'));
});

test('staff leads and actual character skills open extra replies; plain answers always work',()=>{
  const s=motel(), p=player(s);
  p.staff=globalThis.VacancyStaff.state(p); p.staff.radio=true;
  const read=move(s,'inspect','marigold');
  for (const id of ['listen','terms','demand']) assert.equal(player(move(read,'answer',id)).north.answer,id);
  for (const id of ['times','peel','__proto__','constructor']) assert.throws(()=>move(read,'answer',id));
  p.stats.Intelligence=2.24;
  assert.equal(N.mayAnswer(s,p,N.option('times')),false);
  p.stats.Intelligence=2.25;
  assert.equal(N.mayAnswer(s,p,N.option('times')),true);
  read.colony.town.passbook='return';
  assert.equal(player(move(read,'answer','times')).north.answer,'times');
  player(read).staff.ticket=true;
  assert.equal(player(move(read,'answer','peel')).north.answer,'peel');
});

test('club noon after the first reply is strict, and the seven civil days span DST',()=>{
  for (const [start,delta] of [['2026-03-06T17:00:00Z',-60],['2026-10-30T16:00:00Z',60]]) {
    const s=motel('a',Date.parse(start));
    C.attach(s,'America/New_York',s.syncedAt);
    const opened=answer(s);
    assert.equal(opened.north.mail.table,s.minute+1440);
    assert.equal(opened.north.deadline,s.minute+8*1440+delta);
    for (const tick of [...Object.values(opened.north.mail),opened.north.deadline]) {
      assert.equal(C.civil(tick,opened)%1440,720);
    }
  }
});

test('votes stay personal until close, can change while free, and the opening roll excludes late arrivals',()=>{
  let s=answer(motel('ab'));
  s=move(s,'vote','close');
  s=move(s,'vote','shelter');
  s=answer(resident(s,'c'),'c');
  assert.throws(()=>move(s,'vote','shelter','c'),/opening roll/);
  assert.equal(s.north.electorate,2);
  const view=N.view(structuredClone(s),'b');
  assert.equal(player(view).north,undefined);
  assert.equal(player(view,'c').north,undefined);
  assert.equal(player(view,'b').north.eligible,true);
  assert.equal(view.north.counts,undefined);
  assert.equal(player(s).north.vote,'shelter');
  s=apply(s,{type:'join',playerId:'a',missionId:'garden'});
  assert.throws(()=>move(s,'vote','close'),/Return ready/);
  const next=advance(s,s.north.deadline);
  assert.equal(next.north.ending,'wary');
  assert.deepEqual(next.north.counts,{shelter:1,trade:0,close:0});
  assert.throws(()=>move(next,'vote','close'));
});

for (const [ballots,expected] of [
  ['shelter','allied'],['close','hostile'],['trade','wary'],['','wary'],
  ['shelter shelter close','allied'],['close close trade','hostile'],['shelter close','wary'],
  ['shelter shelter trade close','wary']
]) test('tally and optional clue reward · '+(ballots || 'no votes'),()=>{
  const rows=ballots.split(' ');
  let s=motel('abcd'.slice(0,rows.length));
  for (const [i,vote] of rows.entries()) {
    const id=s.survivors[i].id;
    s=answer(s,id,'terms');
    if (vote) s=move(s,'vote',vote,id);
  }
  const clue=D.homecoming.outcome[expected].right;
  assert.throws(()=>move(s,'match',String(clue)));
  s=advance(s,s.north.deadline+30*1440);
  assert.equal(s.north.ending,expected);
  assert.equal(s.north.yard,false);
  assert.throws(()=>move(s,'match',String((clue+1)%3)));
  const supplies=s.colony.supplies;
  s=move(s,'match',String(clue));
  assert.equal(s.north.yard,true);
  assert.throws(()=>move(s,'match',String(clue)));
  s=move(resident(s,'late'),'match',String(clue),'late');
  assert.equal(player(s,'late').north.matched,true);
  assert.equal(s.colony.supplies,supplies);
  assert.equal(s.reports.filter(r=>r.missionId==='north' && r.outcome==='Yard 17').length,1);
  assert.equal(s.reports.filter(r=>r.missionId==='north' && r.outcome==='Voting closed').length,1);
  if (expected==='hostile') {
    const later=move(s,'relief','mercy');
    assert.equal(player(later).north.relief,true);
    assert.equal(later.north.ending,'hostile');
  } else assert.throws(()=>move(s,'relief','mercy'));
});

test('all three letters remain readable and notes can be sent only once before close',()=>{
  let s=answer(motel());
  for (const id of ['table','carbon','still']) {
    const t=s.north.mail[id];
    assert.throws(()=>move(advance(s,t-1),'write',id+':0'));
    s=move(advance(s,t),'write',id+':1');
    assert.throws(()=>move(s,'write',id+':0'));
  }
  const closed=advance(s,s.north.deadline);
  assert.deepEqual(player(closed).north.letters,{table:1,carbon:1,still:1});
  assert.equal(player(closed).north.trust,1);
  assert.throws(()=>move(closed,'write','still:0'));
});

test('held crates leave the spendable pack, return once and never silently spend or penalize inactivity',()=>{
  let s=answer(motel());
  player(s).goods.water=20;
  s=move(s,'pledge','water');
  assert.equal(player(s).goods.water,19);
  assert.equal(N.capacity(player(s),'water'),19);
  assert.throws(()=>move(s,'pledge','water'));
  assert.throws(()=>move(s,'deliver','food'));
  const broken=move(s,'cancel','water');
  assert.equal(player(broken).goods.water,20);
  assert.equal(player(broken).north.trust,0);
  assert.throws(()=>move(broken,'cancel','water'));
  const end=advance(s,s.north.deadline);
  assert.equal(player(end).north.aid.status,'returned');
  assert.equal(player(advance(end,end.minute+1)).goods.water,20);
  assert.equal(player(end).north.trust,1);
  assert.throws(()=>move(end,'deliver','water'));
  const delivered=move(s,'deliver','water');
  assert.equal(player(advance(delivered,end.minute)).goods.water,19);
  assert.equal(player(delivered).north.trust,2);
});

test('time-boxed porter quote, one exchange per date, two per chapter, one combined trust reward',()=>{
  let s=answer(motel(),'a','demand');
  player(s).goods.food=4;
  assert.throws(()=>move(s,'offer','food'));
  s=move(s,'amend','sorry');
  assert.throws(()=>move(s,'amend','sorry'));
  player(s).staff=globalThis.VacancyStaff.state(player(s)); player(s).staff.hold=true;
  s=move(s,'offer','food');
  const until=player(s).north.offer.until;
  assert.equal(until,s.minute+1500);
  assert.equal(player(s).staff.hold,false);
  assert.throws(()=>move(advance(s,until),'swap','food:'+until));
  assert.throws(()=>move(s,'swap','food:'+(until-1)));
  s=move(s,'swap','food:'+until);
  assert.throws(()=>move(s,'offer','food'));
  assert.equal(player(s).goods.water,1);
  s=move(move(s,'pledge','water'),'deliver','water');
  assert.equal(player(s).north.trust,1);
  s=move(advance(s,s.minute+1440),'offer','food');
  assert.equal(player(s).north.offer.until,s.minute+60);
  s=move(s,'swap','food:'+(s.minute+60));
  assert.equal(player(s).goods.water,1);
  assert.equal(player(s).north.trust,1);
  assert.throws(()=>move(advance(s,s.minute+1440),'offer','water'));
});

test('a new leader inherits a vote, and a real ticket punch reveals each note only once',()=>{
  let s=move(answer(motel()),'vote','close');
  player(s).condition='Lost'; player(s).successorAt=s.minute;
  s=resident(s,'a');
  assert.equal(player(s).north.vote,'close');
  s=move(advance(s,s.north.deadline),'match','0');
  assert.throws(()=>move(s,'punch','marta'));
  s.colony.town.levels.trade=2;
  s.colony.town.short=[];
  player(s).salvage=6;
  s=apply(s,{type:'market',playerId:'a',op:'buy',target:'punch/'+globalThis.VacancyMarket.day(s)});
  for (const id of ['marta','tessera','eli']) {
    s=move(s,'punch',id);
    assert.throws(()=>move(s,'punch',id));
  }
  assert.equal(player(s).market.locker[0].charges,0);
});

const go = id => '.drawer[data-panel=spare] [data-action=skGo][data-id="'+id+'"]';
const act = (op,id) => '.sk-road [data-op="'+op+'"]'+(id!=null?'[data-id="'+id+'"]':'');
async function journal(t,s,member) {
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('[data-action=spare][data-id=north]');
  return g;
}
test('Journal plays the route, vote, mail, delayed return and witness account using the app transport',async t=>{
  const g=await journal(t,motel());
  const {click,find,advance,state}=g;
  const scene=()=>find('.sk-road').textContent;
  await click(go('hint'));
  assert.match(scene(),/nine miles north/);
  await click(act('route'));
  assert.match(scene(),/your side of it/);
  await click(go('map'));
  assert.equal(g.window.document.querySelectorAll('.sk-road-pin').length,2);
  await click('.sk-road-pin[data-id=signal]');
  await click(act('inspect'));
  assert.match(scene(),/MARIGOLD/);
  await click(go('talk'));
  await click(go('answer:listen'));
  assert.equal(state().north.deadline,undefined);
  await click(act('answer'));
  await click(go('ballot'));
  await click(go('vote:shelter'));
  await click(act('vote'));
  assert.equal(player(state()).north.vote,'shelter');
  await advance(state().north.mail.table);
  await click(go('mail'));
  await click(go('mail:table'));
  await click(act('write','table:0'));
  assert.match(scene(),/thumbprint/);
  await click(go('home'));
  await advance(state().north.deadline);
  assert.match(scene(),/Allied/);
  await click(go('bus'));
  await click(go('reveal'));
  await click(go('end'));
  await click(go('clue'));
  await click(go('hint'));
  assert.match(scene(),/blue thread/);
  await click(act('match','1'));
  assert.match(scene(),/Greenhouse pane/);
  await click(go('yard'));
  assert.match(scene(),/roll call/);
  assert.equal(g.window.document.querySelectorAll(go('home')).length,1);
  assert.equal(find(go('home')).getAttribute('aria-label'),'Back to North Road');
  await click(go('home'));
  const again=await journal(t,state());
  assert.match(again.find('.sk-road').textContent,/following morning/);
  await again.click(go('mail'));
  await again.click(go('mail:still'));
  assert.match(again.find('.sk-road').textContent,/Filed without/);
});

test('the story explains the stakes before sending a reply, and previews never cast a vote', async t => {
  const g = await journal(t,ticket(motel('ab')));
  const page = () => g.find('.sk-road').textContent;
  assert.match(page(),/Della Shaw.*eight families.*Frost is coming/);
  assert.doesNotMatch(page(),/Sweepers|Yard 17/);
  await g.click(go('talk'));
  await g.click(go('answer:demand'));
  assert.match(page(),/stop trading.*can’t change this reply.*opens the club vote/);
  assert.equal(g.state().north.deadline,undefined);
  await g.click(go('talk'));
  await g.click(go('answer:terms'));
  await g.click(act('answer'));
  assert.match(page(),/Your replySent.*Your voteNot cast yet/);
  await g.click(go('ballot'));
  assert.match(page(),/two matching votes/);
  await g.click(go('vote:shelter'));
  assert.match(page(),/Change until.*two matching votes.*final totals/);
  assert.equal(player(g.state()).north.vote,undefined);
  await g.click(act('vote'));
  await g.click(go('ballot'));
  await g.click(go('vote:shelter'));
  assert.match(page(),/already your vote/);
  assert.equal(g.window.document.querySelector(act('vote')),null);
  await g.click(go('ballot'));
  await g.click(go('vote:trade'));
  assert.match(page(),/Current voteOffer shelter.*Change my vote/);
  assert.equal(player(g.state()).north.vote,'shelter');
  await g.click(act('vote'));
  assert.equal(player(g.state()).north.vote,'trade');
});

test('Della remembers the actual reason for an apology, and the porter hold is disclosed before use', async t => {
  const s=answer(motel(),'a','terms');
  player(s).goods.food=1;
  player(s).staff=globalThis.VacancyStaff.state(player(s));
  player(s).staff.hold=true;
  const g=await journal(t,s);
  const page=()=>g.find('.sk-road').textContent;
  await g.click(go('exchange'));
  assert.match(page(),/uses your porter’s hold/);
  assert.ok(player(g.state()).staff.hold);
  await g.click(go('home'));
  await g.click(go('relief'));
  assert.match(page(),/Marta Bell.*from your pack.*lose 1 trust/);
  await g.click(act('pledge','food'));
  assert.match(page(),/Reserved1 foodDeliveryNot sent.*Deadline.*crate comes back/);
  await g.click(go('home'));
  assert.match(page(),/Marta’s crateHeld · not delivered.*Send it by/);
  await g.click(go('relief'));
  await g.click(go('cancel'));
  await g.click(act('cancel'));
  assert.equal(player(g.state()).goods.food,1);
  await g.click(act('amend'));
  assert.match(page(),/promised that crate/);
  assert.doesNotMatch(page(),/hand over their names/);
  await g.advance(g.state().north.deadline);
  await g.click(go('recap'));
  assert.match(page(),/promised that crate/);
});

test('a visitor arriving after the vote can follow the story and unlock the yard without a raid', async t => {
  const s=answer(motel());
  const g=await journal(t,resident(advance(s,s.north.deadline),'b'), 'b');
  const page=()=>g.find('.sk-road').textContent;
  assert.match(page(),/Della Shaw called the motel.*Eight families/);
  await g.click(go('recap'));
  await g.click(go('clue'));
  assert.match(page(),/open a new stop for the club/);
  await g.click('.sk-road [data-op=match].sk-road-back');
  await g.click(go('yard'));
  assert.match(page(),/optional raid costs nothing/);
  assert.ok(g.state().north.yard);
  assert.ok(player(g.state(),'b').north.matched);
  assert.ok(!g.state().colony.town.raid);
});

test('the counter explains when today’s trade was the last chance before the vote closes', async t => {
  let s=answer(motel());
  player(s).goods.food=2;
  s=move(advance(s,s.north.deadline-120),'offer','food');
  s=move(s,'swap','food:'+player(s).north.offer.until);
  const g=await journal(t,s);
  await g.click(go('exchange'));
  assert.match(g.find('.sk-road').textContent,/vote closes before the next trade/);
  assert.equal(g.window.document.querySelector(act('offer')),null);
});
