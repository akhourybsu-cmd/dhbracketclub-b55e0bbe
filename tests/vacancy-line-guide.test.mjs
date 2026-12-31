import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const L = globalThis.VacancyLine;
const [first, left, right] = L.jobs('lunchpail');
const act = (s, action) => E.apply(s, action, s.syncedAt);
const join = (s, job, playerId = 'a') => act(s, {type:'join', playerId, missionId:job.id});
const finish = (s, job) => E.sync(s, s.syncedAt + (s.runs[job.id].endsAt - s.minute) * 60000);
function initial() {
  let s = E.create({now, seed:1550});
  for (const [playerId,name] of [['a','Kit'],['b','Lou'],['c','Jim']]) {
    s = act(s, {type:'createSurvivor', playerId, name, background:'guide', strength:'Intelligence'});
  }
  return s;
}
async function open(t, s, member='a') {
  const g = await launch(t, {save:JSON.stringify(s), member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  await g.click('.line-desk [data-action=line]');
  await g.click('.line-dial [data-id="0"]');
  return g;
}
const body = g => g.find('.drawer-body').textContent;

test('Night Line signups have one route back and quote the selected role before spending energy', async t => {
  const s = initial();
  Object.assign(s.colony.line.channels[1], {call:'wakecall',branch:true});
  const id='line-wakecall-1';
  const g=await open(t,s);
  await g.click('.line-dial [data-id="1"]');
  await g.click('.line-job[data-id="'+id+'"]');
  assert.equal(g.find('.trail-back').getAttribute('aria-label'),'Back to Night Line');
  assert.equal(g.window.document.querySelector('.drawer-foot [data-action=line]'),null);
  for(const role of ['lead','help']){
    await g.click('.shift-roles [data-id='+role+']');
    const odds=g.find('.shift-roles .selected .role-odds').textContent;
    assert.equal(g.find('.drawer-foot [data-action=join] .action-detail').textContent,'1 energy · Success '+odds);
  }
  await g.click('.trail-back');
  assert.equal(g.find('.line-dial [aria-pressed=true]').dataset.id,'1');
  assert.deepEqual(g.state().runs,s.runs);
});

test('a recruit opening a call from the schedule can still visit that frequency',async t=>{
  const s=join(initial(),first);
  const g=await launch(t,{save:JSON.stringify(s),member:'b'});
  await g.click('[data-arrival=enter]');
  await g.click('.lodge-clock');
  await g.click('.clock-shift [data-id="'+first.id+'"]');
  await g.click('.drawer-foot [data-action=line]');
  assert.equal(g.find('.line-dial [aria-pressed=true]').dataset.id,'0');
  assert.deepEqual(g.state().runs,s.runs);
});

test('the second crew can recover the first call and its report from both the line and job', async t => {
  const s = initial(), g = await open(t,s);
  const call = L.story(first.line);
  assert.match(body(g), /Part 1 of 2 · New call/);
  assert.ok(body(g).includes(call.intro));
  assert.ok(!body(g).includes(call.first[3]));
  assert.match(body(g), /start a crew.*anyone at the motel/);
  const late = await open(t,finish(join(s,first),first),'b');
  assert.match(body(late), /Part 2 of 2 · Pick a route/);
  assert.ok(late.find('.line-transcript summary').textContent.includes(call.caller));
  assert.ok(late.find('.line-transcript').textContent.includes(call.intro));
  assert.ok(body(late).includes(call.first[3]));
  assert.match(body(late), /first sign-up picks one for the motel/);
  await late.click('.line-job[data-id="'+right.id+'"]');
  await late.click('.line-transcript summary');
  assert.ok(late.find('.line-transcript').open);
  assert.ok(body(late).includes(call.first[3]));
  assert.ok(body(late).includes(call.intro));
  assert.ok(!body(late).includes(call.routes[1][4]));
});

test('the live call follows sign-up, the last withdrawal, a full crew and departure', async t => {
  let s = finish(join(initial(),first),first);
  const g = await open(t,s,'b');
  s = join(s,left);
  await g.refresh(JSON.stringify(s));
  assert.match(body(g), /One seat left.*Both routes reopen/);
  assert.equal(g.window.document.querySelectorAll('.line-job').length,1);
  const mine = await open(t,s);
  assert.match(body(mine), /Signed up.*leaves automatically.*withdraw/);
  s = act(s,{type:'leave',missionId:left.id,playerId:'a'});
  await g.refresh(JSON.stringify(s));
  assert.equal(g.window.document.querySelectorAll('.line-job').length,2);
  s = join(join(s,right),right,'c');
  await g.refresh(JSON.stringify(s));
  assert.match(body(g), /Both seats are taken/);
  await g.advance(s.runs[right.id].departsAt);
  assert.match(body(g), /Part 2 of 2 · Crew out.*Journal.*Postcards/);
  assert.doesNotMatch(body(g), /One seat left|reopen|withdraw/);
});

test('turning back keeps both routes and explains the retry bonus without awarding an ending', async t => {
  let s = finish(join(initial(),first),first);
  s.rng = 1972;
  s.survivors[0].health = 0;
  s.survivors[0].stats.Strength = 1;
  s = finish(join(s,left),left);
  assert.equal(s.colony.line.channels[0].misses,1);
  const g = await open(t,s,'b');
  assert.match(body(g), /Try either route/);
  assert.match(body(g), /turned back.*\+1 on the roll/);
  await g.click('.drawer [data-action=album]');
  await g.click('.line-photo[data-id=lunchpail]');
  assert.ok(body(g).includes(L.story(first.line).first[3]));
  assert.equal(g.window.document.querySelectorAll('.line-ending').length,0);
});

test('a retry slip separates the patrol risk for everyone from my own practice and injury', async t => {
  let s=finish(join(initial(),first),first);
  s.rng=1972;
  s.survivors[0].health=2;
  s.colony.awareness=2;
  s=finish(join(s,left),left);
  const g=await open(t,s);
  assert.match(body(g),/Another miss earns you no XP/);
  await g.click('.line-job[data-id="'+right.id+'"]');
  assert.match(body(g),/One miss brings a patrol to the gate/);
  assert.match(body(g),/At 1 health or less/);
  assert.match(body(g),/Success earns 1 XP.*Another miss gives no XP/);
  const partner=await open(t,s,'b');
  await partner.click('.line-job[data-id="'+right.id+'"]');
  assert.match(body(partner),/Only your first miss on this part earns 1 XP/);
});

test('the album distinguishes a future caller, a saved ending and a replay', async t => {
  let s = finish(join(initial(),first),first);
  s = finish(join(s,right,'b'),right);
  const g = await open(t,s);
  await g.click('.drawer [data-action=album]');
  const future = L.decks[0][2];
  await g.click('.line-photo[data-id="'+future.id+'"]');
  assert.ok(!body(g).includes(future.intro));
  assert.match(body(g), /Keep answering calls on Local/);
  await g.click('.drawer [data-action=line]');
  assert.equal(g.find('.line-print h3').textContent,L.story(s.colony.line.channels[0].call).title);
  await g.click('.drawer [data-action=album]');
  await g.click('.line-photo[data-id=lunchpail]');
  assert.match(body(g), /other route to earn a favor/);
  assert.match(body(g), /Postmarks · 1 \/ 8/);
  assert.equal(g.find('.line-ending p').textContent,L.story(first.line).routes[1][4]);
  assert.ok(!body(g).includes(L.story(first.line).routes[0][4]));
  Object.assign(s.colony.line.channels[0],{call:first.line,cleared:10,branch:true});
  const replay = await open(t,s);
  assert.match(replay.find('.line-job[data-id="'+left.id+'"]').textContent,/Other ending · Bonus favor/);
  assert.match(replay.find('.line-job[data-id="'+right.id+'"]').textContent,/Revisit/);
  s.colony.line.album[first.line] = {ends:[1,1], stamps:3};
  Object.assign(s.colony.line.channels[0],{call:L.decks[0][3].id,cleared:11,branch:false});
  await replay.refresh(JSON.stringify(s));
  await replay.click('.drawer [data-action=album]');
  await replay.click('.line-photo[data-id=lunchpail]');
  assert.match(body(replay),/Both endings are here/);
  assert.equal(replay.window.document.querySelectorAll('.line-ending').length,2);
  assert.equal(replay.window.document.querySelectorAll('.line-stamps .stamped').length,2);
});

test('blocked callers see the next available step before opening a job', async t => {
  const s = initial();
  s.survivors[0].energy = 0;
  const g = await open(t,s);
  assert.match(body(g),/need 1 energy.*refill at/);
  s.colony.displaced = true;
  await g.refresh(JSON.stringify(s));
  assert.match(body(g), /On hold.*relocation job on the Board/);
  assert.doesNotMatch(body(g), /start a crew/);
});
