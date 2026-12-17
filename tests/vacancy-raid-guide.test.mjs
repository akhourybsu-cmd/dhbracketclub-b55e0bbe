import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';

async function setup(t, configure = () => {}) {
  const { window } = await launch(t);
  const E = window.ColonyEngine;
  let camp = E.create({ now, seed: 1 });
  for (const playerId of ['Ava', 'Ben']) {
    camp = E.apply(camp, { type: 'createSurvivor', playerId, name: playerId, background: 'guide', strength: 'Intelligence' }, now);
  }
  configure(camp);
  const game = await launch(t, { save: JSON.stringify(camp) });
  await game.click('[data-arrival=enter]');
  return game;
}

test('the active base leads to the real crew and keeps the reason for the raid after rejoining', async t => {
  const { click, find, state, window } = await setup(t);
  await click('.watch-ticket');
  await click('.raid-site[data-id=regime-0]');
  await click('[data-action=raid-start]');
  const { id } = state().colony.town.raid;
  const spent = state().colony.supplies;
  await click('.drawer [data-action=raids]');
  await click('.raid-site[data-id="' + id + '"]');
  assert.match(find('.report-story').textContent, /stranded freight/);
  assert.match(find('.trail-copy').textContent, /Even a six falls short/);
  await click('[data-action=raid-stat][data-id=Dexterity]');
  assert.match(find('.trail-copy').textContent, /Update pledge/);
  assert.equal(find('[data-action=raid-pledge]').dataset.id, id);
  await click('.drawer [data-action=raid-open]');
  await click('[data-action=raid-explore][data-id="0"]');
  await click('[data-action=raid-back]');
  await click('[data-action=raid-withdraw]');
  assert.match(find('.trail-copy').textContent, /Rejoin/);
  await click('[data-action=raid-pledge]');
  assert.match(find('.trail-ticket').textContent, /Continue/);
  assert.equal(window.document.querySelector('[data-action=raid-start]'), null);
  assert.equal(state().colony.supplies, spent);
});

test('a raid started by a teammate while previewing links to their live crew', async t => {
  const { click, find, state, window, refresh } = await setup(t);
  await click('.watch-ticket');
  await click('.raid-site[data-id=bandit-0]');
  const active = window.ColonyEngine.apply(state(), {
    type: 'raid', playerId: 'Ben', verb: 'launch', target: 'bandit-0',
  }, now);
  await refresh(JSON.stringify(active));
  assert.equal(window.document.querySelector('[data-action=raid-start]'), null);
  await click('.drawer-foot [data-action=raids][data-id="' + active.colony.town.raid.id + '"]');
  assert.match(find('.raid-roster').textContent, /Ben/);
  assert.match(find('.report-story').textContent, /sold it twice/);
  assert.match(find('.trail-copy').textContent, /join the raid/);
  await click('[data-action=raid-pledge]');
  assert.match(find('.trail-copy').textContent, /automatic.*Journal/);
  assert.equal(state().colony.supplies, active.colony.supplies);
});

test('the watch explains why the patrol came and where to see its result after signing up', async t => {
  const game = await setup(t, camp => { camp.colony.awareness = 4; });
  await game.click('.alarm');
  assert.match(game.find('.raid-risk').textContent, /Four notoriety marks.*no energy/);
  await game.click('[data-action=raid-pledge]');
  const back = await launch(t, { save: game.saved() });
  await back.click('[data-arrival=enter]');
  await back.click('.alarm');
  assert.match(back.find('.report-story').textContent, /night clerk/);
  assert.match(back.find('.trail-copy').textContent, /automatic.*Journal/);
});

test('Yard 17 distinguishes duplicate accounts from new files and retires the paid action when complete', async t => {
  const game = await setup(t, camp => {
    camp.north.yard = true;
    camp.colony.town.yard = { won: true, files: { 0: 0, 1: 1, 2: 0 } };
  });
  await game.click('.watch-ticket');
  await game.click('.raid-site[data-id=yard-17]');
  await game.click('[data-action=raid-start]');
  assert.match(game.find('.report-story').textContent, /roll call/);
  await game.click('.drawer [data-action=raid-open]');
  assert.match(game.find('[data-action=raid-explore][data-id="0"]').textContent, /All filed/);
  await game.click('[data-action=raid-explore][data-id="0"]');
  assert.match(game.find('.trail-copy').textContent, /Already filed/);
  await game.click('[data-action=raid-choice][data-id="0"]');
  for (let i = 0; game.find('[data-action=raid-submit]').disabled; i++) {
    assert.ok(i < 10);
    await game.click('[data-action=raid-puzzle][data-id=hint]');
    await game.click('.rp-suggest');
  }
  await game.click('[data-action=raid-submit]');
  assert.match(game.find('.trail-copy').textContent, /Crew points only/);
  await game.click('[data-action=raid-back]');
  assert.match(game.find('.trail-ticket').textContent, /Already filed/);
  await game.advance(game.state().colony.town.raid.endsAt);
  assert.equal(Object.keys(game.state().colony.town.yard.files).length, 3);

  const complete = await setup(t, camp => {
    camp.north.yard = true;
    camp.colony.town.yard = { won: true, files: Object.fromEntries(Array.from({ length: 9 }, (_, i) => [i, 0])) };
  });
  await complete.click('.watch-ticket');
  assert.match(complete.find('.raid-site[data-id=yard-17]').textContent, /Archive complete/);
  await complete.click('.raid-site[data-id=yard-17]');
  assert.match(complete.find('.yard-book').textContent, /9\/9 files/);
  await complete.click('.yard-book > summary');
  await complete.click('.yard-afterword > summary');
  assert.equal(complete.find('.yard-afterword .visit-end a').getAttribute('href'),'/dh-games');
  assert.match(complete.find('.yard-afterword .visit-end').textContent,/All nine accounts are safe/);
  assert.equal(complete.window.document.querySelector('[data-action=raid-start]'), null);
});

test('the radio log points to a conflicting clue only after all calls are placed', async t => {
  const { window } = await launch(t);
  const radio = window.VacancyRaidPuzzleUI;
  for (let seed = 0; seed < 64; seed++) {
    assert.doesNotMatch(radio.render('signal', seed, { picks: '012' }), /rp-conflict/);
    for (const picks of ['0123','3210','1302','2031']) {
      const panel = radio.render('signal', seed, { picks });
      if (radio.answer('signal', seed, { picks })) {
        assert.doesNotMatch(panel, /rp-conflict/);
      } else {
        assert.match(panel, /Clue [123] doesn’t fit/);
        assert.equal(panel.match(/rp-conflict/g)?.length, 1);
      }
    }
  }
});
