import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const letters = globalThis.VacancySpareData.inn.stays;
function stay(index) {
  let s = E.create({now, seed:13});
  for (const [playerId, name] of [['a','Kit'],['b','Louis']]) {
    s = E.apply(s, {type:'createSurvivor', playerId, name, background:'guide', strength:'Charisma'}, now);
  }
  s.stays.signed = letters.slice(0,index).map(({id}) => ({id, by:'Louis', date:1, choice:0}));
  return s;
}
async function open(t, s) {
  const g = await launch(t, {save:JSON.stringify(s), member:'a'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.sk-link-stays');
  return g;
}

for (const [index, letter] of letters.entries()) {
  test(letter.id+' keeps both outcomes sealed until signing, then files the same account in all three places', async t => {
    const s = stay(index);
    const g = await open(t, s);
    const page = () => g.find('.sk-stay').textContent;
    assert.ok(page().includes(letter.letter));
    assert.ok(page().includes(letter.human));
    for (const [, name] of letter.staff) assert.ok(page().includes(name));
    s.stays.credits = letter.staff.map(([,label],i) => ({label,date:1,post:'stay'+i}));
    await g.refresh(JSON.stringify(s));
    const before = g.saved();
    for (const choice of [0,1]) {
      await g.click('.sk-stay [data-id="sign.'+letter.id+'.'+choice+'"]');
      assert.ok(page().includes(letter.answers[choice][0]));
      for (const [, ending] of letter.answers) assert.ok(!page().includes(ending));
      assert.equal(g.saved(),before);
      if (!choice) await g.click('.sk-stay [data-id=home]');
    }
    await g.click('.sk-stay [data-op=sign]');
    await g.refresh();
    const state = g.state();
    const report = state.reports[0];
    const journal = g.window.VacancyStory.book(state,'b').byId.stays.entries[index];
    assert.equal(state.stays.signed[index].choice,1);
    assert.ok(journal.label.includes('Kit'));
    for (const view of [page(),report.story,journal.lines.join(' ')]) {
      assert.ok(view.includes(letter.answers[1][0]));
      assert.ok(view.includes(letter.answers[1][1]));
      assert.ok(!view.includes(letter.answers[0][1]));
    }
    assert.equal(report.tokens[0],letter.keepsake);
    assert.ok(g.find('div.sk-stay-gift').textContent.includes(letter.keepsake));
  });
}

test('guestbook directs the traveler to the open second trip when the first route is already claimed', async t => {
  let s = stay(2);
  s.colony.line.channels[0].branch = s.colony.line.channels[1].branch = true;
  const job = globalThis.VacancyLine.jobs(s.colony.line.channels[0].call)[1];
  s = E.apply(s, {type:'join', playerId:'b', missionId:job.id}, now);
  const g = await open(t, s);
  assert.match(g.find('.sk-stay').textContent,/successful second trip/);
  await g.click('.sk-stay [data-action=line][data-id="1"]');
  assert.equal(g.find('.line-dial [aria-pressed=true]').dataset.id,'1');
  assert.equal(g.window.document.querySelectorAll('.line-job').length,2);
});

test('the day limit belongs to the motel and does not close staff errands', async t => {
  let s = stay(0);
  s = E.apply(s, {type:'join', playerId:'b', missionId:'cistern'}, now);
  const run = s.runs.cistern;
  const g = await open(t, E.sync(s, now + (run.departsAt-s.minute)*60000));
  assert.match(g.find('.sk-stay [data-id=cistern]').textContent,/Back /);
  await g.advance(run.endsAt);
  assert.equal(g.window.document.querySelector('.sk-stay [data-action=mission]'),null);
  assert.match(g.find('.sk-stay').textContent,/again at midnight/);
  assert.ok(g.find('.sk-stay [data-id=staff]'));
});
