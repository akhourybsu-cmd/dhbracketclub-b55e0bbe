import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { chapter, homecoming } = globalThis.VacancySpareData;
const add = (s, id) => E.apply(s, {
  type:'createSurvivor', playerId:id, name:id, background:'guide', strength:'Intelligence',
}, s.syncedAt);
const action = (s, op, target) => E.apply(s, {type:'north', playerId:'A', op, target}, s.syncedAt);
const elapsed = (s, at) => E.sync(s, s.syncedAt + 60000 * (at - s.minute));
function voting() {
  let s = add(E.create({now, seed:27}), 'A');
  s.colony.supplies = 100;
  s = action(s, 'route', '9');
  s = action(s, 'inspect', 'marigold');
  return action(s, 'answer', 'terms');
}

async function read(t, s, member='A') {
  const g = await launch(t, {save:JSON.stringify(s), member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('[data-action=spare][data-id=north]');
  return {
    ...g,
    body: () => g.find('.sk-road').textContent,
    go: id => g.click('.drawer[data-panel=spare] [data-action=skGo][data-id="'+id+'"]'),
    actions: () => g.window.document.querySelectorAll('.sk-road [data-action=skAct]'),
  };
}

test('first-call replay stays read-only for the author and a late arrival, with only their own reply', async t => {
  const s = voting();
  const closed = add(elapsed(s, s.north.deadline), 'B');
  const answer = chapter.answers.find(row => row.id === 'terms');
  for (const member of ['A','B']) {
    const g = await read(t, closed, member);
    const before = g.saved();
    assert.match(g.body(), /No ballots came in/);
    await g.go('signal');
    assert.ok(g.body().includes(chapter.story.call));
    await g.go('meeting');
    assert.ok(g.body().includes(chapter.story.meeting));
    assert.equal(g.body().includes(answer.line), member === 'A');
    assert.equal(g.body().includes(answer.reply), member === 'A');
    assert.equal(g.actions().length, 0);
    await g.go('bus');
    assert.ok(g.body().includes(chapter.story.last));
    await g.go('reveal');
    assert.ok(g.body().includes(homecoming.closing.safe));
    await g.go('end');
    assert.ok(g.body().includes(chapter.endings.wary.body));
    assert.equal(g.saved(), before);
  }
});

test('North Road remembers earned Night Line endings only, including after a keepsake is claimed', async t => {
  let s = action(voting(), 'vote', 'close');
  const album = s.colony.line.album;
  album.lunchpail = {ends:[1,1], stamps:3};
  album.halftime = {ends:[1,0], stamps:1};
  s = action(elapsed(s, s.north.deadline), 'match', String(homecoming.outcome.hostile.right));
  const g = await read(t, s);
  const before = g.saved();
  await g.go('signal');
  await g.go('meeting');
  for (const line of homecoming.opening.formerLunch) assert.ok(g.body().includes(line));
  await g.go('home');
  await g.go('end');
  assert.ok(g.body().includes(homecoming.opening.formerHill[0]));
  assert.ok(!g.body().includes(homecoming.opening.formerHill[1]));
  assert.equal(g.saved(), before);
});

test('a late visitor during voting reaches Marigold after the frost without seeing the ending early', async t => {
  const s = voting();
  const g = await read(t, add(elapsed(s, s.north.mail.still), 'B'), 'B');
  await g.click('.sk-road [data-op=route]');
  await g.click('.sk-road [data-op=inspect]');
  assert.match(g.body(), /first frost has come/);
  assert.doesNotMatch(g.body(), /Frost is coming|Sweepers|Yard 17/);
  assert.match(g.body(), /Voting was already open/);
});
