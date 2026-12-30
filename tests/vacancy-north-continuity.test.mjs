import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { chapter, homecoming, tune } = globalThis.VacancySpareData;
const add = (s, playerId) => E.apply(s, {
  type:'createSurvivor', playerId, name:playerId, background:'guide', strength:'Intelligence',
}, s.syncedAt);
const road = (s, op, target) => E.apply(s, {type:'north', playerId:'A', op, target}, s.syncedAt);
const close = s => E.sync(s, s.syncedAt + (s.north.deadline - s.minute) * 60000);
const match = s => road(s, 'match', String(homecoming.outcome[s.north.ending].right));

function vote(ballot, reply='terms') {
  let s=add(E.create({now,seed:19}),'A');
  s.colony.supplies=100;
  s.survivors[0].goods.food=1;
  s=road(s,'route','9');
  s=road(s,'inspect','marigold');
  s=road(s,'answer',reply);
  return road(s,'vote',ballot);
}

async function read(t, s, member='A') {
  const g=await launch(t,{member,save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.sk-link-north');
  return {...g,
    body:()=>g.find('.sk-road').textContent,
    go:id=>g.click('.drawer[data-panel=spare] [data-action=skGo][data-id="'+id+'"]'),
    has:selector=>!!g.window.document.querySelector('.sk-road '+selector)
  };
}

test('a late reader can trace the calls and two different punches without inheriting the first visit', async t=>{
  const g=await read(t,add(match(close(vote('shelter'))),'B'),'B');
  assert.match(g.body(),/cots made up/);
  const before=g.saved();
  await g.go('signal');
  assert.ok(g.body().includes(homecoming.opening.firstWords));
  await g.go('meeting');
  assert.ok(!g.body().includes(chapter.story.meetingPlace));
  assert.doesNotMatch(g.body(),/Frost is coming|LOST PROPERTY|Your reply/);
  assert.ok(g.has('.sk-fare [aria-label="Round punch at 6 AM"]'));
  assert.ok(g.has('.sk-fare [aria-label="Square punch at 6 PM"]'));
  await g.go('bus');
  assert.match(g.body(),/At noon.*six hours later.*Della’s voice/);
  await g.go('reveal');
  assert.match(g.body(),/Eddie ran to warn Della.*All eight families.*Sal Finch and Ada Pike/);
  await g.go('end');
  await g.go('clue');
  assert.match(g.body(),/match your own clue/i);
  assert.equal(g.saved(),before);
  await g.click('[data-op=match][data-id="1"]');
  await g.go('yard');
  assert.match(g.body(),/dispatch loudspeaker.*roll call/);
  await g.go('last:0');
  assert.match(g.body(),/REQUEST RETURN.*round hole.*square hole.*LOST PROPERTY.*Sweepers/);
  await g.go('last:1');
  assert.match(g.body(),/Eddie.*his coat.*Sal and Ada.*coat number/);
  await g.go('last:2');
  assert.match(g.body(),/Otis Green.*taps twice.*Take the footpath/);
  await g.go('last:3');
  assert.equal(g.has('.sk-road-post'),false);
});

test('a crate apology leaves the trade correspondence intact and no delivery is invented', async t=>{
  const pledged=road(vote('trade'),'pledge','food');
  const sorry=road(road(pledged,'cancel','food'),'amend','sorry');
  const g=await read(t,close(sorry));
  assert.match(g.body(),/Union Market.*took back the food/);
  await g.go('recap');
  assert.match(g.body(),/Sal Finch and Ada Pike/);
  assert.ok(g.body().includes(chapter.answers.find(row=>row.id==='terms').callback));
  assert.ok(g.body().includes(homecoming.closing.withdrawal));
  await g.go('clue');
  await g.click('[data-op=match][data-id="2"]');
  await g.go('home');
  await g.go('witnesses');
  assert.doesNotMatch(g.body(),/delivery receipt|green mitten for Eddie/);
});

test('only Rafi’s own service memory lets this member recognize the taps', async t=>{
  const s=match(close(vote('trade')));
  const g=await read(t,s);
  const person=chapter.people.find(row=>row.id==='rafi');
  const memory=(history,name=person.name)=>{
    const worker={name,history,portrait:person.id,trade:person.trade};
    const viewer={...s.survivors[0],staff:{people:[worker]}};
    return g.window.VacancyLastCall.pages(s,viewer)[2].lines.join(' ');
  };
  assert.doesNotMatch(memory(9),/Rafi/);
  assert.doesNotMatch(memory(10,'Another operator'),/Rafi/);
  assert.match(memory(10),/Rafi.*little brother.*I’m home.*tap twice in answer/);
});

test('Mercy Hill accepts a letter from the keepsake page once and Marta remembers the delivery', async t=>{
  const delivered=road(road(vote('close','wait'),'pledge','food'),'deliver','food');
  const g=await read(t,close(delivered));
  assert.match(g.body(),/bolt across the gate.*Marta signed/);
  await g.go('recap');
  assert.equal(g.has('[data-op=relief]'),false);
  await g.go('clue');
  await g.click('[data-op=match][data-id="0"]');
  await g.click('[data-op=relief]');
  assert.ok(g.body().includes(homecoming.closing.relief));
  assert.equal(g.state().north.ending,'hostile');
  await g.go('kept');
  assert.equal(g.has('[data-op=relief]'),false);
  await g.go('yard');
  await g.go('last:0');
  assert.match(g.body(),/funeral Della went to/);
  for(let i=1;i<=3;i++)await g.go('last:'+i);
  assert.match(g.body(),/letter made it up the hill.*evening driver’s widow.*Marta passed your food/);
  await g.go('home');
  await g.go('witnesses');
  assert.match(g.body(),/delivery receipt.*green mitten for Eddie/);
});

test('the ninth account reveals the umbrella even on a loss, while a win retires the paid trip', async t=>{
  const s=match(close(vote('shelter')));
  const files=Object.fromEntries(Array.from({length:tune.yard.files},(_,i)=>[i,0]));
  s.colony.town.yard={won:false,files};
  const g=await read(t,s);
  await g.go('yard');
  assert.ok(g.has('[data-action=raids]'));
  assert.ok(g.has('[data-action=story][data-id=watch]'));
  s.colony.town.yard.won=true;
  await g.refresh(JSON.stringify(s));
  assert.equal(g.has('[data-action=raids]'),false);
  assert.ok(g.has('[data-id="last:0"]'));
  const before=g.saved();
  await g.click('.sk-road [data-action=story][data-id=watch]');
  assert.match(g.find('.story-stack').textContent,/The eighth umbrella/);
  assert.equal(g.saved(),before);
});
