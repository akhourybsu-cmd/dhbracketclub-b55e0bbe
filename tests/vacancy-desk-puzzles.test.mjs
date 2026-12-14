import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import '../public/vacancy/desk-puzzles.js';

const desk = globalThis.VacancyDeskPuzzles;
await import('../supabase/functions/_shared/vacancy-desk-puzzles.js');
const host = globalThis.VacancyDeskPuzzles;
const kinds = ['route', 'keys', 'water'];
const cells = Array.from({ length: 16 }, (_, i) => i);
const encode = i => i.toString(16).toUpperCase();
const decode = tape => [...tape].map(ch => parseInt(ch, 16));
const adjacent = (i, j) => Math.abs(i % 4 - j % 4) + Math.abs((i >> 2) - (j >> 2)) === 1;

// Independent checks use only visible board data.
function streets(b, tape) {
  const path = [b.start, ...decode(tape)];
  assert.equal(b.size, 4);
  assert.equal(path.at(-1), b.end);
  assert.ok(path.length >= 10 && path.length <= 14);
  assert.deepEqual([...path, ...b.blocked].sort((a,b) => a - b), cells);
  assert.ok(path.every((cell, i) => !i || adjacent(path[i-1], cell)));
}
function racks(b, tape) {
  // Try every permutation of the columns, one room per row.
  const solutions = [];
  function visit(used) {
    if (used.length === 4) solutions.push(used);
    else for (let col = 0; col < 4; col++) {
      const cell = 4 * used.length + col;
      if (!b.blocked.includes(cell) && !used.some(i => i % 4 === col)) visit([...used, cell]);
    }
  }
  visit([]);
  assert.equal(b.size, 4);
  assert.deepEqual(solutions, [decode(tape).sort((x,y) => x - y)]);
  assert.equal(host.verify(b, [...tape].reverse().join('')), true, 'hang keys in any order');
}
function pours([a,b], [x,y]) {
  return [[a,y], [x,b], [0,y], [x,0],
    [Math.max(0,x+y-b), Math.min(b,x+y)], [Math.min(a,x+y), Math.max(0,x+y-a)]];
}
function measure(b, tape) {
  assert.ok(tape.length >= 4 && tape.length <= 10);
  const pair = b.capacities;
  assert.ok(pair.every(v => v >= 2 && v <= 12));
  const final = decode(tape).reduce((levels, i) => pours(pair, levels)[i], [0,0]);
  assert.ok(final.includes(b.target));
  // No possible sequence lands on the target before the proposed solution.
  const reached = new Set();
  let queue = [[0,0]];
  for (let i = 0; i < tape.length; i++) {
    queue = queue.flatMap(levels => {
      assert.ok(!levels.includes(b.target));
      return pours(pair, levels).filter(next => {
        const id = next[0] * 13 + next[1];
        if (reached.has(id)) return false;
        reached.add(id);
        return true;
      });
    });
  }
}

for (const kind of kinds) {
  test(kind + ' is varied, playable by taps and reproducible on the server', () => {
    const boards = new Set();
    const check = { route: streets, keys: racks, water: measure }[kind];
    for (let seed = 0; seed < 2048; seed++) {
      const b = desk.board(kind, seed), copy = host.board(kind, seed);
      assert.deepEqual(b, copy);
      assert.equal(b.kind, kind);
      boards.add(JSON.stringify(b));
      const answer = desk.solve(b);
      check(b, answer);
      let tape = desk.start(b);
      assert.equal(tape, '');
      for (const action of decode(answer)) {
        assert.equal(desk.inspect(b, tape).solved, false);
        assert.equal(desk.hint(b, tape), action);
        tape = desk.play(b, tape, action);
      }
      assert.equal(tape, answer);
      assert.equal(desk.hint(b, tape), null);
      assert.equal(host.verify(copy, tape), true);
      assert.equal(host.verify(copy, tape + '0'), false);
      assert.equal(desk.play(b, tape, 0), tape);
      assert.deepEqual(b, copy);
    }
    assert.ok(boards.size > (kind === 'water' ? 300 : 1500));
  });
}

test('possible first actions lead to a valid hint or an actual dead end', () => {
  for (const kind of kinds) {
    const b = desk.board(kind, 0);
    for (const i of cells) {
      const move = desk.play(b, '', i);
      if (!move) continue;
      const option = desk.hint(b, move);
      if (kind === 'keys') assert.equal(option !== null, desk.solve(b).includes(move));
      if (kind === 'water') assert.notEqual(option, null);
      if (kind === 'route') {
        const open = cells.filter(j => j !== b.start && j !== i && j !== b.end && !b.blocked.includes(j));
        function canReach(at, rest) {
          if (!rest.length) return adjacent(at, b.end);
          return rest.some(j => adjacent(at,j) && canReach(j,rest.filter(k => k !== j)));
        }
        assert.equal(option !== null, canReach(i, open));
      }
      if (option === null) continue;
      let tape = move;
      while (!desk.verify(b, tape)) {
        const next = desk.play(b, tape, desk.hint(b, tape));
        assert.notEqual(next, tape);
        tape = next;
      }
      assert.equal(host.verify(b, tape), true);
    }
  }
});

test('the motel gate stays locked until the route covers every stop', () => {
  const b = { kind: 'route', size: 4, start: 3, end: 2, blocked: [7,11] };
  for (const tape of ['3', '4', '0', '7', '2']) assert.equal(desk.inspect(b, tape).valid, false);
  const path = { ...b, end: 13 };
  assert.deepEqual(desk.inspect(path, '21').path, [3,2,1]);
  assert.equal(desk.play(path, '21', 2), '21');
  assert.equal(host.verify(path, '21'), false);
});

test('wrong rooms, blocked rooms and partial racks cannot score', () => {
  const b = desk.board('keys', 0);
  assert.equal(desk.play(b, '', b.blocked[0]), '');
  const cell = decode(desk.solve(b))[0];
  const first = encode(cell);
  for (const i of cells) {
    if (i % 4 === cell % 4 || (i >> 2) === (cell >> 2)) {
      assert.equal(desk.play(b, first, i), first);
      assert.equal(desk.inspect(b, first + encode(i)).valid, false);
    }
  }
  assert.equal(host.verify(b, first), false);
});

test('jug levels reject no-ops and allow different solutions up to the replay limit', () => {
  const b = desk.board('water', 0);
  for (const tape of ['2', '3', '4', '5', '00', '11', '014', '015', '6', 'F']) {
    assert.equal(desk.inspect(b, tape).valid, false);
  }
  const answer = desk.solve(b);
  const limit = '02'.repeat((64 - answer.length) / 2) + answer;
  assert.equal(limit.length, 64);
  assert.equal(host.verify(b, limit), true);
  assert.equal(host.verify(b, '02' + limit), false);
  assert.equal(desk.hint(b, '02'.repeat(31)), null);
  assert.equal(desk.play(b, '02'.repeat(32), 0), '02'.repeat(32));
});

test('both puzzle modules match exactly and reject malformed actions', () => {
  const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
  assert.equal(read('../public/vacancy/desk-puzzles.js'), read('../supabase/functions/_shared/vacancy-desk-puzzles.js'));
  for (const kind of kinds) {
    for (const seed of [NaN, undefined, null, 0.5, '1', -1, 0x100000000]) assert.throws(() => desk.board(kind, seed));
    const b = desk.board(kind, 0xffffffff);
    const answer = desk.solve(b);
    for (const input of [null, undefined, {}, [answer], '', Number(answer), NaN, -1, 0.5, 16, 'A', 'G', 'f', '\n', '０', '0'.repeat(65)]) {
      assert.equal(desk.play(b, '', input), '');
      assert.equal(host.verify(b, input), false);
    }
    for (const bad of [null, [], 'route', {}, { kind: 'keys' }, { kind: 'water' }]) {
      assert.equal(desk.play(bad, '', 0), '');
      assert.equal(host.verify(bad, answer), false);
    }
    assert.equal(host.verify(b, answer), true);
    assert.equal(host.verify(b, answer.slice(0,-1)), false);
    assert.equal(host.verify(b, answer + '\n'), false);
  }
  for (const kind of ['__proto__', 'constructor', {}, ['keys'], undefined]) assert.throws(() => desk.board(kind, 0));
});
