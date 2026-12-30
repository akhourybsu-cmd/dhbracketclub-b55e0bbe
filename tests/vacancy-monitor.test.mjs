import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyMarket: M, VacancyRaids: R, VacancySpareData: D } = globalThis;
const act = (s, action) => E.apply(s, action, s.syncedAt);
const reloadAt = (s, minute) => E.sync(JSON.parse(JSON.stringify(s)), s.syncedAt + (minute - s.minute) * 60000);

function motel() {
  let s = E.create({ now, seed: 43 });
  s.colony.supplies = 100;
  for (const playerId of ['a','b','c']) {
    s = act(s, { type:'createSurvivor', name:playerId, playerId, background:'guide', strength:'Intelligence' });
  }
  return s;
}

for (const [vote, ending] of [['shelter','allied'], ['close','hostile'], ['trade','wary']]) {
  test('North Road · a returning nonvoter can open Yard 17 for the group after ' + ending, () => {
    let s = motel();
    const yard = () => R.sites(s).some(r => r.id === 'yard-17');
    const start = () => act(s, { type:'raid', playerId:'a', verb:'launch', target:'yard-17' });
    const match = index => act(s, { type:'north', playerId:'c', op:'match', target:String(index) });
    for (const playerId of ['a','b']) {
      for (const [op, target] of [['route','9'], ['inspect','marigold'], ['answer','listen'], ['vote',vote]]) {
        s = act(s, { type:'north', playerId, op, target });
      }
    }
    const deadline = s.north.deadline;
    const clue = D.homecoming.outcome[ending].right;
    s = reloadAt(s, deadline - 1);
    assert.equal(yard(), false);
    assert.throws(() => match(clue));
    s = reloadAt(s, deadline + 1);
    assert.equal(s.north.ending, ending);
    assert.equal(yard(), false);
    assert.throws(start);
    assert.throws(() => match((clue + 1) % 3));
    s = match(clue);
    s = reloadAt(s, deadline + 2);
    assert.equal(yard(), true);
    for (const outcome of ['Voting closed', 'Yard 17']) {
      assert.equal(s.reports.filter(r => r.missionId === 'north' && r.outcome === outcome).length, 1);
    }
    const supplies = s.colony.supplies;
    s = start();
    assert.ok(s.colony.town.raid);
    assert.equal(s.colony.supplies, supplies - 1);
  });
}

test('only an affordable incoming tool gets a trade hint and still requires review', async t => {
  let s = motel();
  s.colony.town.levels.trade = 2;
  s.survivors[0].salvage = 10;
  s.survivors[1].salvage = 1;
  s = act(s, { type:'market', op:'buy', target:'cart/' + M.day(s), playerId:'a' });
  const tag = M.stamp(M.locker(s.survivors[0])[0]);
  s = act(s, { type:'market', op:'offer', target:tag + '/2/b', playerId:'a' });
  const [o] = M.offers(s);
  const g = await launch(t, { save:JSON.stringify(s), member:'b' });
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=town]');
  await g.click('[data-action=hub-place][data-id=trade]');
  await g.click('[data-action=spare][data-id=market]');
  const text = () => g.find('.sk-shop').textContent;
  assert.doesNotMatch(text(), /Ready to trade/);
  assert.match(text(), /Open offers/);
  s.survivors[1].salvage = 2;
  const full = structuredClone(s);
  full.survivors[0].salvage = M.limits.existingScrapCap;
  await g.refresh(JSON.stringify(full));
  assert.doesNotMatch(text(), /Ready to trade/);
  await g.refresh(JSON.stringify(s));
  assert.match(text(), /Ready to trade.*2 scrap.*−20 min.*Held until/);
  assert.equal(g.window.document.querySelectorAll('.sk-shop [data-id^="offer/"]').length, 1);
  await g.click('.sk-shop [data-id="offer/' + o.id + '"]');
  assert.match(text(), /You pay 2 scrap/);
  assert.equal(g.state().survivors[1].salvage, 2);
  await g.click('.drawer-head [aria-label="Back to Tool market"]');
  await g.advance(o.expires);
  assert.doesNotMatch(text(), /Ready to trade|Open offers/);
});
