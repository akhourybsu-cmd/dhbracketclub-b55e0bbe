import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';

async function open(t, prepare) {
  const host = await launch(t);
  const E = host.window.ColonyEngine;
  const camp = E.apply(E.create({ now, seed: 1 }), {
    type: 'createSurvivor', playerId: 'ava', name: 'Ava', background: 'guide', strength: 'Intelligence',
  }, now);
  prepare(camp.colony, camp.survivors[0]);
  const game = await launch(t, { save: JSON.stringify(camp) });
  await game.click('[data-arrival=enter]');
  await game.click('.watch-ticket');
  return game;
}

test('raid preview and unsaved support describe who pays and when odds change', async t => {
  const { click, find, state } = await open(t, (c,p) => {
    c.town.favors = 1;
    p.items.push('County field kit');
    p.kitUses = 2;
  });
  await click('.raid-site[data-id=bandit-0]');
  assert.match(find('.raid-risk').textContent, /1 shared supply now, even if you withdraw/);
  assert.match(find('.raid-forecast').textContent, /Solo chance33%/);
  assert.equal(state().colony.supplies, 7);
  await click('[data-action=raid-start]');
  assert.match(find('.pledge-status').textContent, /1 energy held/);
  const hint = () => find('[data-action=raid-favor] small').textContent;
  assert.match(hint(), /33% → 67% to win/);
  await click('[data-action=raid-gear]');
  assert.match(hint(), /67% → 100% to win/);
  await click('[data-action=raid-favor]');
  assert.match(hint(), /67% → 100% to win/);
  assert.match(find('.pledge-status').textContent, /Unsaved · 33% → 100%/);
  assert.equal(state().colony.town.favors, 1);
  await click('[data-action=raid-pledge]');
  assert.match(find('.pledge-status').textContent, /100% to win/);
  assert.equal(state().colony.town.favors, 0);
  assert.match(hint(), /67% → 100% to win/);
  await click('[data-action=raid-withdraw]');
  assert.equal(state().colony.town.favors, 1);
  assert.equal(state().survivors[0].kitUses, 2);
  assert.equal(state().colony.supplies, 6);
});

test('the shared favor shows when the current crew would spend it without changing the result', async t => {
  for (const sure of [true, false]) {
    const { click, find, state } = await open(t, (c,p) => {
      c.town.favors = 1;
      if (sure) {
        p.stats.Intelligence = 4;
        p.items.push('County field kit');
        p.kitUses = 1;
      }
    });
    await click(sure ? '.raid-site[data-id=bandit-0]' : '.raid-site[data-id=regime-0]');
    await click('[data-action=raid-start]');
    if (sure) await click('[data-action=raid-gear]');
    const hint = () => find('[data-action=raid-favor] small').textContent;
    assert.match(hint(), sure ? /Already 100%/ : /Still 0%/);
    assert.equal(state().colony.town.favors, 1);
  }
});

test('motel defense estimates match separate stock and overflow losses if nobody volunteers', async t => {
  const { find, advance, state, window } = await open(t, c => {
    c.awareness = 4;
    c.town.stock.food = 1;
    c.town.overflow.food = 2;
  });
  const before = state();
  const copy = find('.drawer-body').textContent;
  assert.match(copy, /3 shared supplies, 2 food/);
  assert.ok(copy.includes('repairs cost ' + window.VacancyWorld.repairCost(before, 'depot')));
  assert.match(find('.raid-forecast').textContent, /If you join/);
  assert.match(find('.pledge-status').textContent, /0% →/);
  await advance(before.colony.town.defense.endsAt);
  const after = state();
  assert.equal(after.colony.supplies, before.colony.supplies - 3);
  assert.equal(after.colony.town.stock.food + after.colony.town.overflow.food, 1);
  assert.match(find('.trail-copy').textContent, /points? short/);
});

test('the freight scale explains what to change, then prompts for confirmation before credit', async t => {
  const { window } = await launch(t);
  const P = window.VacancyRaidPuzzles;
  const U = window.VacancyRaidPuzzleUI;
  const seed = 25;
  const { weights, target } = P.board('cargo', seed);
  const draft = { picks: P.valid('cargo', seed, '11100000') ? '11010000' : '11100000' };
  const delta = weights.reduce((n,w,i) => n + w * Number(draft.picks[i]), 0) - target;
  assert.ok(U.render('cargo', seed, draft).includes(Math.abs(delta) + ' lb too ' + (delta > 0 ? 'heavy' : 'light')));
  for (let i = 0; !U.answer('cargo', seed, draft); i++) {
    assert.ok(i < 7);
    U.edit('cargo', seed, draft, { dataset: { id: String(P.hint('cargo', seed, draft.picks)) } });
  }
  assert.match(U.render('cargo', seed, draft), /Solved · Unsaved.*Tap Finish route/);
});

test('each optional route quotes the saved crew’s odds, with both coin results and the personal scrap cap', async t => {
  for (const route of [0, 1, 2]) {
    const { click, find, state, window } = await open(t, (_, p) => { p.salvage = 99; });
    await click('.raid-site[data-id=bandit-0]');
    await click('[data-action=raid-start]');
    await click('.drawer [data-action=raid-open]');
    const event = state().colony.town.raid;
    const R = window.VacancyRaids;
    const odds = points => {
      const trial = { ...event, trails: [{ playerId: 'ava', points }] };
      return Math.round(R.forecast(trial).odds * 100) + '%';
    };
    assert.equal(find('.trail-chance b').textContent, odds(0));
    await click('[data-action=raid-explore][data-id="' + route + '"]');
    const choice = i => find('[data-action=raid-choice][data-id="' + i + '"]').textContent;
    assert.ok(choice(0).includes(odds(route ? 1 : 2)));
    if (!route) {
      assert.ok(choice(1).includes(odds(3) + ' or ' + odds(1)));
      assert.match(choice(1), /Heads \+3, tails \+1/);
    } else if (route === 1) {
      assert.match(choice(0), /shared supply on a win/);
      assert.match(choice(1), /personal scrap if you have room/);
      assert.match(find('.drawer-body').textContent, /scrap is full/);
    } else {
      assert.match(choice(0), /extra notoriety mark/);
      assert.match(choice(1), /shared favor on a win/);
    }
    assert.equal(R.forecast(state().colony.town.raid).points, R.forecast(event).points);
  }
});

test('the raid shows both hauls before launch and joining, and credits the split in the Journal', async t => {
  const { window } = await launch(t);
  const E = window.ColonyEngine;
  let camp = E.create({ now, seed: 1 });
  for (const name of ['Ava', 'Ben', 'Kit']) {
    camp = E.apply(camp, { type:'createSurvivor', playerId:name, name, background:'guide', strength:'Intelligence' }, now);
  }
  for (const p of camp.survivors.slice(0,2)) {
    p.stats.Intelligence = 4;
    p.raidWins = [camp.minute-180, camp.minute-60];
  }
  Object.assign(camp.colony, { supplies:90, shelter:4 });
  camp.colony.freight.sent = 11;
  const lead = await launch(t, { save:JSON.stringify(camp) });
  await lead.click('[data-arrival=enter]');
  await lead.click('.watch-ticket');
  const site = '.raid-site[data-id=bandit-0]';
  assert.match(lead.find(site).textContent, /Up to 4 supplies/);
  await lead.click(site);
  assert.match(lead.find('.raid-cover').textContent, /Solo win.*4 shared supplies/);
  assert.match(lead.find('.raid-quote summary').textContent, /2 to motel · 2 to county freight/);
  assert.match(lead.find('.raid-quote').textContent, /2 group raid wins in the last 5 days/);
  await lead.click('[data-action=raid-start]');
  const ben = await launch(t, { save:lead.saved(), member:'Ben' });
  await ben.click('[data-arrival=enter]');
  await ben.click('.outbound');
  assert.match(ben.find('.raid-quote summary').textContent, /if you join.*2 to motel · 2 to county freight/);
  assert.equal(ben.state().colony.town.raid.crew.length, 1);
  await ben.click('[data-action=raid-pledge]');
  assert.match(ben.find('.raid-quote summary').textContent, /this crew.*2 to motel · 2 to county freight/);

  // A donation can restore the launch terms during recruitment.
  const stocked = ben.saved();
  const low = ben.state();
  low.colony.supplies = 10;
  await ben.refresh(JSON.stringify(low));
  assert.match(ben.find('.raid-quote summary').textContent, /recovers by the roll.*2 to motel · 2 to county freight/);
  assert.match(ben.find('.raid-risk').textContent, /a win brings all 4 supplies home/);
  await ben.refresh(stocked);
  assert.match(ben.find('.raid-quote summary').textContent, /this crew.*2 to motel · 2 to county freight/);

  // A first-time volunteer sees that joining puts the entire load back in the motel.
  const guest = await launch(t, { save:ben.saved(), member:'Kit' });
  await guest.click('[data-arrival=enter]');
  await guest.click('.outbound');
  assert.match(guest.find('.raid-risk').textContent, /If you join, a win brings all 4 supplies home/);
  await guest.click('[data-action=raid-pledge]');
  assert.match(guest.find('.raid-risk').textContent, /Win 4 shared supplies/);
  assert.equal(guest.window.document.querySelector('.raid-quote'), null);
  await guest.click('[data-action=raid-withdraw]');
  await ben.refresh(guest.saved());
  await ben.advance(ben.state().colony.town.raid.endsAt);
  assert.match(ben.find('.report-seal').textContent, /Raid won/);
  assert.equal(ben.state().colony.supplies, 91);
  assert.equal(ben.state().colony.freight.sent, 13);
  assert.match(ben.find('.drawer .cargo-ticket').textContent, /2 to motel · 2 to county freight.*earned 1 favor/);
  await ben.click('.drawer .cargo-ticket');
  assert.match(ben.find('.cargo-note[open]').textContent, /East Terminal/);
});
