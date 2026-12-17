import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createContext, runInContext } from 'node:vm';

// The browser produces button tapes. A separate copy of the host rules must
// be able to settle those exact actions after a save or a different device.
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
function rules(prefix) {
  const realm = createContext({});
  for (const name of ['calendar', 'county', 'world', 'pace', 'loot', 'shop', 'raid-puzzles',
    'raids', 'calls', 'line', 'requests', 'patch', 'desk-puzzles', 'desk', 'engine']) {
    const filename = prefix + name + '.js';
    runInContext(read(filename), realm, { filename });
  }
  return realm;
}
const browser = rules('../public/vacancy/');
const host = rules('../supabase/functions/_shared/vacancy-');
const { ColonyEngine: E, VacancyDesk: D } = host;
const copy = data => JSON.parse(JSON.stringify(data));
const player = (s, id = 'Jo') => s.survivors.find(row => row.id === id);
const quote = (s, id) => D.quote(s, player(s, id));
const apply = (s, action) => E.apply(s, action, s.syncedAt);
const later = (s, minutes) => E.sync(s, s.syncedAt + minutes * 60000);
const join = (s, missionId, playerId = 'Jo') => apply(s, { type: 'join', playerId, missionId });

function crew() {
  let s = E.create({ now: Date.UTC(2026, 11, 12, 14), seed: 42 });
  for (const [name, background] of [['Jo','mechanic'], ['Alex','guide'], ['Lee','medic']]) {
    s = apply(s, { type: 'createSurvivor', playerId: name, name, background, strength: 'Strength' });
  }
  return s;
}
function action(s, kind = 'route', playerId = 'Jo') {
  const p = player(s, playerId);
  const { VacancyDesk: client, VacancyDeskPuzzles: puzzles } = browser;
  return { type: 'desk', playerId, kind, ticket: String(client.serial(p, kind)),
    shift: client.quote(s, p).shift, moves: puzzles.solve(client.board(s, p, kind)) };
}
const file = (s, kind, id) => apply(s, action(s, kind, id));
const card = (s, id) => ['route','keys','water'].reduce((state, kind) => file(state, kind, id), s);

test('front desk files match and browser actions survive save and host replay', () => {
  for (const name of ['desk-puzzles','desk','engine']) {
    assert.equal(read('../public/vacancy/' + name + '.js'), read('../supabase/functions/_shared/vacancy-' + name + '.js'));
  }
  let s = join(crew(), 'ferry');
  const original = copy(s);
  for (const kind of ['keys','water','route','route']) {
    const move = action(s, kind);
    const local = browser.ColonyEngine.apply(copy(s), move, s.syncedAt);
    const next = apply(s, move);
    assert.deepEqual(copy(next), copy(local));
    s = later(copy(next), 0);
  }
  assert.equal(s.minute, original.minute);
  assert.equal(s.runs.ferry.departsAt, original.runs.ferry.departsAt);
  assert.equal(s.runs.ferry.endsAt, original.runs.ferry.endsAt - 20);
  assert.deepEqual(copy(player(s).desk.counts), { route: 2, water: 1, keys: 1 });
  assert.equal(player(s).desk.cards, 1);
  assert.deepEqual(copy(player(s).desk.stamps), ['route']);
});

test('one shared time budget covers recruitment, active crew and the battery wrap assistant', () => {
  let s = join(crew(), 'depot');
  const { departsAt, endsAt } = s.runs.depot;
  const held = action(s);
  s = join(s, 'depot', 'Alex');
  s = apply(s, { type: 'assist', playerId: 'Lee', missionId: 'depot' });
  assert.equal(quote(s, 'Lee').shift, held.shift);
  s = apply(s, held);
  assert.equal(s.runs.depot.endsAt, endsAt - 4);
  assert.equal(s.runs.depot.departsAt, departsAt);
  assert.equal(E.availableEnergy(s, 'Jo'), 2);
  assert.equal(E.availableEnergy(s, 'Lee'), 3);
  assert.equal(s.colony.supplies, 7);
  s = later(s, departsAt - s.minute);
  assert.equal(s.runs.depot.phase, 'active');
  assert.equal(s.colony.supplies, 6);
  const plans = copy(s.runs.depot.plans);
  s = file(s, 'water', 'Lee');
  assert.equal(player(s, 'Lee').desk.last.minutes, 4);
  for (let i = 0; i < 5; i++) s = file(s, 'keys', 'Alex');
  assert.equal(quote(s).minutes, 2);
  s = file(s);
  assert.equal(player(s).desk.last.minutes, 2);
  s = file(s, 'water', 'Lee');
  assert.equal(player(s, 'Lee').desk.last.minutes, 0);
  assert.equal(quote(s, 'Alex').saved, 30);
  assert.equal(quote(s).limit, 30);
  assert.equal(s.runs.depot.endsAt, endsAt - 30);
  assert.equal(quote(s).minutes, 0);
  assert.deepEqual(copy(s.runs.depot.plans), plans);
  assert.equal(player(s).energy, 2);
  assert.equal(player(s, 'Lee').energy, 3);
  const finished = later(copy(s), 90);
  assert.equal(finished.runs.depot, undefined);
  assert.equal(finished.reports[0].minute, endsAt - 30);
  assert.ok(finished.reports[0].tokens.includes('Front desk · 30 min saved'));
});

test('an old run without a pace or issuance number retains its actual pre-upgrade duration', () => {
  const old = join(crew(), 'cistern');
  const run = old.runs.cistern;
  delete old.colony.frontDesk;
  delete run.pace;
  delete run.dispatchId;
  run.departsAt = old.minute + 5;
  run.endsAt = run.departsAt + 35;
  assert.equal(D.open(old, player(old)), false);
  let s = later(copy(old), 6);
  assert.equal(D.open(s, player(s)), true);
  assert.equal(quote(s).limit, 8);
  assert.equal(quote(s).minutes, 2);
  for (let i = 0; i < 5; i++) s = file(copy(s));
  assert.equal(s.runs.cistern.endsAt, run.endsAt - 8);
  assert.equal(s.runs.cistern.departsAt, run.departsAt);
  assert.equal(quote(s).minutes, 0);
  assert.equal(later(s, 26).reports[0].missionId, 'cistern');
});

test('partial stamps, repeat solves and full cards pay once per day for the motel and once per refill for each member', () => {
  let s = crew();
  const water = action(s, 'water');
  s = file(file(s, 'keys'), 'keys');
  assert.equal(player(s).desk.last.fresh, false);
  assert.deepEqual(copy(player(s).desk.stamps), ['keys']);
  s = file(s, 'route');
  assert.equal(player(s).salvage, 0);
  assert.equal(s.colony.supplies, 7);
  assert.deepEqual(action(s, 'water'), water, 'other solves do not change an open ticket');
  s = apply(s, water);
  assert.equal(player(s).desk.cards, 1);
  assert.equal(player(s).salvage, 1);
  assert.equal(s.colony.supplies, 8);
  assert.deepEqual(copy(player(s).desk.stamps), []);
  s = card(s, 'Alex');
  assert.equal(player(s, 'Alex').salvage, 1);
  assert.equal(player(s, 'Alex').desk.last.supply, false);
  for (let i = 0; i < 8; i++) s = card(s);
  assert.equal(player(s).desk.cards, 9);
  assert.equal(player(s).desk.last.scrap, false);
  assert.equal(player(s).salvage, 1);
  assert.equal(s.colony.supplies, 8);
  assert.equal(s.colony.town.ledger.filter(e => e.text.includes('Front desk')).length, 1);
  s = card(later(s, 720 - s.minute));
  assert.equal(player(s).salvage, 2);
  assert.equal(s.colony.supplies, 8);
  s = later(s, 1440 - s.minute);
  const morning = card(s);
  assert.equal(morning.colony.supplies, s.colony.supplies + 1);
  assert.equal(player(morning).salvage, 3);
});

test('a full purse cannot overflow and a replacement cannot collect a second payout', () => {
  let s = crew();
  player(s).salvage = 99;
  s = card(s);
  assert.equal(player(s).salvage, 99);
  assert.equal(player(s).desk.last.scrap, false);
  assert.equal(player(s).desk.last.supply, true);
  player(s).salvage = 98;
  s = card(s);
  assert.equal(player(s).salvage, 99);
  assert.equal(player(s).desk.last.scrap, true);
  player(s).condition = 'Lost';
  player(s).successorAt = s.minute;
  s = apply(s, { type: 'createSurvivor', playerId: 'Jo', name: 'June', background: 'medic', strength: 'Strength' });
  assert.equal(player(s).desk.cards, 2);
  s = card(s);
  assert.equal(player(s).salvage, 0);
  assert.equal(player(s).desk.cards, 3);
});

test('a stale ticket, invalid tape or ineligible survivor cannot change a reward or a return time', () => {
  const s = join(crew(), 'depot');
  const valid = action(s), snapshot = copy(s);
  for (const bad of [{ ticket: 0 }, { ticket: '01' }, { kind: 'constructor' }, { moves: null },
    { moves: '' }, { moves: valid.moves.slice(1) }, { moves: valid.moves + '0' }, { playerId: 'unknown' }]) {
    assert.throws(() => apply(s, { ...valid, ...bad }));
  }
  const closed = copy(s);
  closed.colony.displaced = true;
  assert.throws(() => apply(closed, valid));
  for (const condition of ['Stranded', 'Lost']) {
    const unavailable = copy(s);
    player(unavailable).condition = condition;
    assert.throws(() => apply(unavailable, valid));
  }
  const next = apply(s, valid);
  assert.throws(() => apply(copy(next), valid), /already filed/);
  assert.equal(player(next).desk.counts.route, 1);
  assert.equal(quote(next).saved, 4);
  assert.deepEqual(copy(s), snapshot);
});

test('a survivor cannot shorten a different crew’s job or a same-minute replacement shift', () => {
  let s = join(join(crew(), 'depot'), 'ferry', 'Alex');
  const previous = action(s);
  const copyOfRuns = copy(s.runs);
  for (const member of ['Alex','Lee']) {
    s = apply(s, { ...action(s, 'water', member), shift: previous.shift });
    assert.equal(player(s, member).desk.last.minutes, 0);
    assert.deepEqual(copy(s.runs), copyOfRuns);
  }
  s = apply(s, { type: 'leave', playerId: 'Jo', missionId: 'depot' });
  s = join(s, 'depot');
  assert.equal(s.runs.depot.departsAt, copyOfRuns.depot.departsAt);
  assert.notEqual(previous.shift, quote(s).shift);
  s = apply(s, previous);
  assert.equal(player(s).desk.last.minutes, 0);
  assert.equal(s.runs.depot.endsAt, copyOfRuns.depot.endsAt);
  assert.equal(player(s).desk.counts.route, 1);
});

test('the last minute settles immediately exactly once without moving any other clock', () => {
  let s = join(join(crew(), 'pantry'), 'depot', 'Alex');
  const end = s.runs.pantry.endsAt;
  s = later(s, end - s.minute - 1);
  const other = copy(s.runs.depot);
  const solved = action(s);
  const next = apply(s, solved);
  assert.equal(next.minute, end - 1);
  assert.equal(next.syncedAt, s.syncedAt);
  assert.equal(player(next).desk.last.endsAt, end - 1);
  assert.deepEqual(copy(next.runs.depot), other);
  assert.equal(next.runs.pantry, undefined);
  assert.equal(next.colony.pantryDay, 1);
  assert.equal(next.reports[0].minute, end - 1);
  assert.equal(later(next, 2).reports.length, 1);
  assert.throws(() => apply(next, solved));
  // On another timeline the board was solved before the return, but sent after it.
  const late = E.apply(s, solved, s.syncedAt + 60000);
  assert.equal(late.reports.length, 1);
  assert.equal(late.reports[0].minute, end);
  assert.equal(player(late).desk.last.minutes, 0);
  assert.deepEqual(copy(player(late).desk.stamps), ['route']);
});

test('filing desk work does not reroll a deployed crew’s checks or loot', () => {
  const pending = later(join(crew(), 'depot'), 30);
  let shorter = pending;
  for (let i = 0; i < 10; i++) shorter = file(shorter);
  assert.equal(shorter.rng, pending.rng);
  assert.equal(shorter.lootSeed, pending.lootSeed);
  const baseline = later(pending, 120), expedited = later(shorter, 120);
  assert.equal(expedited.rng, baseline.rng);
  assert.equal(expedited.lootSeed, baseline.lootSeed);
  for (const key of ['outcome', 'why', 'finds']) {
    assert.deepEqual(expedited.reports[0][key], baseline.reports[0][key]);
  }
});

test('a fully committed survivor can help with the longest job for free', () => {
  let s = crew();
  s = apply(s,E.station(s,'Jo','pump','intake').action);
  s = later(apply(s,E.station(s,'Alex','pump','brace').action),45);
  assert.equal(player(s).energy, 0);
  assert.equal(quote(s).limit, 90);
  const { endsAt } = s.runs.pump;
  s = file(s);
  assert.equal(s.runs.pump.endsAt, endsAt - 5);
  assert.equal(player(s).energy, 0);
});

test('the fall-back hour does not unlock desk payouts ahead of local noon', () => {
  let s = crew();
  s.syncedAt = Date.UTC(2026, 10, 1, 4, 30); // 00:30 EDT. The clock repeats 01:00.
  host.ColonyCalendar.attach(s, 'America/New_York', s.syncedAt);
  s = card(s);
  assert.equal(E.nextRefill(s.minute, s) - s.minute, 750);
  const beforeNoon = card(later(s, 749));
  assert.equal(player(beforeNoon).salvage, 1);
  const noon = card(later(beforeNoon, 1));
  assert.equal(player(noon).salvage, 2);
  assert.equal(noon.colony.supplies, s.colony.supplies);
});
