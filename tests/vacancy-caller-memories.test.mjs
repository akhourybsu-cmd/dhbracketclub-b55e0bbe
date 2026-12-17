import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

const L = globalThis.VacancyLine;
const act = (s, action) => E.apply(s, {playerId:'a', ...action}, s.syncedAt);
function camp() {
  return act(E.create({now, seed:1550}), {
    type:'createSurvivor', name:'Kit', background:'guide', strength:'Intelligence',
  });
}

function trip(s, job) {
  s.survivors[0].energy = 4;
  s.survivors[0].stats[job.roles[0].stat] = 4;
  s.colony.supplies = 30;
  s.rng = 1550;
  const signed = act(s, {type:'join', missionId:job.id});
  const arrival = signed.runs[job.id].endsAt;
  const after = E.sync(signed, signed.syncedAt + (arrival - signed.minute) * 60000);
  assert.ok(after.reports.some(r => r.missionId === job.id && r.outcome.endsWith('success')));
  return after;
}

async function phone(t, s, member='a') {
  const g = await launch(t, { save:JSON.stringify(s), member });
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  await g.click('.line-desk [data-action=line]');
  await g.click('.line-dial [data-id="0"]');
  return g;
}

test('each caller remembers both possible outcomes, never the order, dates, or frequency', async t => {
  const g = await phone(t,camp());
  const { reply } = g.window.VacancyCallerMemories;
  const messages = new Set();
  for (const {id} of g.window.VacancyCalls) {
    assert.equal(reply(id), '');
    assert.equal(reply(id,{ends:[0,0]}), '');
    for(const [a,b] of [[1,0],[0,1],[1,1]]) {
      const entry = Object.freeze({ends:Object.freeze([a,b]), stamps:1});
      const line = reply(id,entry);
      assert.ok(line && line.length < 165,id);
      assert.equal(reply(id,{ends:[a*17,b*2], stamps:255}), line);
      assert.equal(reply(id,{ends:[a,b*15], stamps:7}), line);
      messages.add(line);
    }
  }
  assert.equal(messages.size,72);
  assert.equal(reply('constructor',{ends:[1,1]}), '');
});

test('the caller, both job slips and the postcard respect the shared album, even on a late arrival', async t => {
  let s = camp();
  const [first,diner,scow] = L.jobs('lunchpail');
  const call = L.story(first.line);
  // Let the schedule itself bring Inez back. Do not rewind the channel.
  do {
    const [out,back] = L.jobs(s.colony.line.channels[0].call);
    s = trip(trip(s,out),back);
    assert.ok(s.colony.line.channels[0].cleared < 20);
  } while(s.colony.line.channels[0].call !== first.line);
  s.reports = [];
  s = act(s, {type:'createSurvivor', playerId:'b', name:'Lou', background:'medic', strength:'Strength'});
  const g = await phone(t,s,'b');
  const before = g.saved();
  const checkDiner = () => {
    assert.match(g.find('.line-memory').textContent,/Inez Vale.*recipe/);
    assert.doesNotMatch(g.find('.line-memory').textContent,/coats|photograph/);
    assert.ok(!g.find('.drawer-body').textContent.includes(call.routes[1][4]));
  };
  assert.match(g.find('.line-hint').textContent,/Repeat the first trip.*favor/);
  checkDiner();
  await g.click('.line-transcript summary');
  await g.refresh();
  assert.ok(g.find('.line-transcript').open);
  assert.ok(g.find('.line-transcript').textContent.includes(call.intro));
  await g.click('.line-job[data-id="'+first.id+'"]');
  checkDiner();
  assert.ok(g.find('.line-transcript').textContent.includes(first.description));
  assert.equal(g.saved(),before);
  s = trip(s,first);
  const late = await phone(t,s,'b');
  await late.click('.line-transcript summary');
  assert.match(late.find('.line-transcript').textContent,/recipe/);
  assert.match(late.find('.line-job[data-id="'+diner.id+'"]').textContent,/Revisit/);
  await late.click('.line-job[data-id="'+scow.id+'"]');
  assert.ok(late.find('.line-message').textContent.includes(scow.description));
  assert.ok(late.find('.line-transcript').textContent.includes(call.first[3]));
  assert.match(late.find('.line-transcript').textContent,/recipe/);
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.album-link');
  await g.click('.line-photo[data-id=lunchpail]');
  checkDiner();
  assert.equal(g.saved(),before);
  await g.refresh(JSON.stringify(trip(s,scow)));
  assert.match(g.find('.line-memory').textContent,/Inez Vale.*thumbprint/);
  assert.equal(g.window.document.querySelectorAll('.line-ending').length,2);
});

test('the first call, a failed retry and an unfinished first trip have no follow-up, even if another caller has a card',async t => {
  const s = camp();
  s.colony.line.album.doublebill = {ends:[1,1], stamps:1};
  const g = await phone(t,s);
  const message = () => g.window.document.querySelector('.line-memory');
  assert.equal(message(),null);
  assert.ok(g.find('.line-message').textContent.includes(L.story('lunchpail').intro));
  const [first] = L.jobs('lunchpail');
  await g.click('.line-job');
  assert.equal(message(),null);
  assert.ok(g.find('.line-message').textContent.includes(first.description));
  s.colony.line.channels[0].misses = 1;
  await g.refresh(JSON.stringify(s));
  assert.equal(message(),null);
  await g.refresh(JSON.stringify(trip(s,first)));
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.album-link');
  await g.click('.line-photo[data-id=lunchpail]');
  assert.equal(message(),null);
  const active = trip(trip(s,first), L.jobs('lunchpail')[2]);
  await g.refresh(JSON.stringify(active));
  assert.match(message().textContent,/Eleven coats/);
  assert.doesNotMatch(message().textContent,/recipe|flour/);
});
