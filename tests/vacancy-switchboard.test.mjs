import assert from 'node:assert/strict';
import test from 'node:test';
import '../public/vacancy/calendar.js';
import '../public/vacancy/county.js';
import '../public/vacancy/world.js';
import '../public/vacancy/patch.js';

const client = globalThis.VacancyPatch;
await import('../supabase/functions/_shared/vacancy-patch.js');
const server = globalThis.VacancyPatch;

const state = (established) => ({ minute: 0, colony: { established } });
const player = (solved) => ({ condition: 'Ready', salvage: 0, patch: { solved } });
const [N, E, S, W] = [1, 2, 4, 8];
const clockwise = (mask) => ((mask * 2) % 16) + Math.floor(mask / 8);

// Build a graph from neighboring rows and columns, independently of trace().
function powered({ size, source }, tiles) {
  const links = tiles.map(() => []);
  function connect(a, b) {
    links[a].push(b);
    links[b].push(a);
  }
  tiles.forEach((mask, i) => {
    if (i % size && mask & W && tiles[i - 1] & E) connect(i, i - 1);
    if (i >= size && mask & N && tiles[i - size] & S) connect(i, i - size);
  });
  const lit = new Set([source]);
  for (const socket of lit) for (const neighbor of links[socket]) lit.add(neighbor);
  return lit;
}

// Use only the visible wires. A board with n sockets and 2(n-1) wire ends
// needs every end paired to connect all n sockets. Fit north and west to
// the previous tiles, forbid wires off the board, then check for islands.
function solve({ tiles, size, source }) {
  const layout = [],
    taps = [];
  function place(i) {
    if (i === tiles.length) return powered({ size, source }, layout).size === tiles.length;
    const north = i >= size && Boolean(layout[i - size] & S);
    const west = i % size !== 0 && Boolean(layout[i - 1] & E);
    let mask = tiles[i];
    for (let count = 0; count < 4; count++, mask = clockwise(mask)) {
      if (count && mask === tiles[i]) break; // straight wires and four-way junctions
      if (north !== Boolean(mask & N) || west !== Boolean(mask & W)) continue;
      if ((i % size === size - 1 && mask & E) || (i + size >= tiles.length && mask & S)) continue;
      layout[i] = mask;
      taps[i] = count;
      if (place(i + 1)) return true;
    }
    return false;
  }
  assert.ok(place(0), 'No connected rotation for ' + JSON.stringify({ tiles, size, source }));
  return taps;
}

test('visible wires alone solve all board sizes across settlement seeds and advance the server', () => {
  const serials = [1, 2, 3, 4, 5, 6, 7, 8, 9, 23, 120, 5000, 999999999];
  for (let index = 0; index < 128; index++) {
    const s = state(29000000 + index * 7919);
    // Board zero is a shared introduction. Later layouts use the colony's establishment minute.
    for (const serial of index ? serials : [0, ...serials]) {
      const p = player(serial);
      const b = client.board(s, p);
      assert.equal(b.size, serial < 3 ? 3 : serial < 8 ? 4 : 5);
      assert.equal(b.tiles.length, b.size ** 2);
      assert.ok(b.tiles.every((mask) => Number.isInteger(mask) && mask > 0 && mask <= 15));
      const ends = b.tiles.reduce((n, mask) => n + [N, E, S, W].filter((dir) => dir & mask).length, 0);
      assert.equal(ends, 2 * (b.tiles.length - 1));
      const initial = powered(b, b.tiles);
      assert.ok(initial.size < b.tiles.length);
      assert.deepEqual(client.trace(b, '0'.repeat(b.tiles.length)).lit, initial);
      const taps = solve(b);
      assert.equal(client.trace(b, taps).complete, true);
      server.submit(s, p, serial + '/' + taps.join(''));
      assert.equal(p.patch.solved, serial + 1);
      assert.equal(p.salvage, 1);
    }
  }
});

test('fifth and subsequent taps always match the visible wires and the saved quarter turns', () => {
  const s = state(29949000);
  for (const serial of [0, 3, 8]) {
    const p = player(serial),
      b = client.board(s, p);
    const taps = solve(b);
    const repeated = taps.map((count, i) => count + 4 * (i + 1));
    const expected = client.trace(b, taps.join(''));
    for (const engine of [client, server]) {
      assert.deepEqual(engine.trace(b, repeated), expected);
      const turns = Array(b.tiles.length).fill(0);
      const wires = [...b.tiles];
      for (let i = 0; i < wires.length; i++) {
        for (let t = 1; t <= 36; t++) {
          turns[i] = t;
          wires[i] = clockwise(wires[i]);
          const lit = powered(b, wires);
          assert.deepEqual(engine.trace(b, turns), {
            tiles: wires,
            lit,
            complete: lit.size === wires.length,
          });
        }
      }
    }
  }
});

test('a loop of matched wires, a one-sided contact and adjacent row ends cannot bridge a gap', () => {
  for (const { size, tiles, source, expected } of [
    { size: 3, tiles: [6, 12, 4, 3, 9, 5, 2, 10, 9], source: 4, expected: [0, 1, 3, 4] },
    { size: 2, tiles: [E, S, N, W], source: 0, expected: [0] },
    { size: 2, tiles: [N, E, W, S], source: 1, expected: [1] },
  ]) {
    for (const engine of [client, server]) {
      const info = engine.trace({ size, source, tiles }, '0'.repeat(tiles.length));
      assert.deepEqual(info.lit, new Set(expected));
      assert.equal(info.complete, false);
    }
  }
});

test('one misaligned tile, malformed turns or a replay cannot award scrap or advance the board', () => {
  const s = state(29949000);
  for (const serial of [0, 3, 8]) {
    const p = player(serial),
      b = client.board(s, p);
    const taps = solve(b),
      valid = serial + '/' + taps.join('');
    const tile = b.tiles.findIndex((mask) => mask !== 15);
    taps[tile] = (taps[tile] + 1) % 4;
    assert.equal(client.trace(b, taps).complete, false);
    for (const bad of [
      serial + '/' + taps.join(''),
      valid.slice(0, -1),
      valid.slice(0, -1) + '4',
      valid + '/',
    ]) {
      assert.throws(() => server.submit(s, p, bad), /board/);
      assert.deepEqual(p, player(serial));
    }
    server.submit(s, p, valid);
    const done = structuredClone(p);
    assert.throws(() => server.submit(s, p, valid), /board/);
    assert.deepEqual(p, done);
  }
});

test('hints extend the intended circuit from power even after many manual turns and a reload', () => {
  for (let index = 0; index < 96; index++) {
    const s = state(29949000 + index);
    const p = player(index % 12),
      b = client.board(s, p);
    const taps = b.tiles.map((_, i) => 5 + ((index * 7 + i * 11) % 60));
    const fixed = new Set();
    const encode = () => taps.map((n) => n % 4).join('');
    while (!client.trace(b, taps).complete) {
      const next = client.hint(b, taps);
      assert.ok(next, 'an incomplete board needs a hint');
      assert.deepEqual(client.hint(b, encode()), next);
      const { i, steps } = next;
      assert.ok(Number.isInteger(i) && i >= 0 && i < b.tiles.length);
      assert.ok([1, 2, 3].includes(steps));
      assert.ok(!fixed.has(i), 'hints must finish in at most one correction per socket');
      assert.notEqual(client.trace(b, taps).tiles[i], b.solution[i]);
      fixed.add(i);
      taps[i] += steps;
      const { tiles } = client.trace(b, taps);
      assert.equal(tiles[i], b.solution[i]);
      // A glowing, misaligned wire can temporarily power other sockets.
      // Only count the continuous, correctly wired section as lasting progress.
      const solid = powered(
        b,
        tiles.map((mask, k) => (mask === b.solution[k] ? mask : 0)),
      );
      for (const socket of fixed) assert.ok(solid.has(socket), 'hint disconnected from power');
    }
    assert.equal(client.hint(b, taps), null);
    server.submit(s, p, b.serial + '/' + encode());
    assert.equal(p.patch.solved, b.serial + 1);
  }
});

test('a valid alternative routing is complete even when different from the hinted answer', () => {
  const s = state(29949020),
    p = player(1);
  const b = client.board(s, p);
  const taps = solve(b);
  const info = client.trace(b, taps);
  assert.notDeepEqual(info.tiles, b.solution);
  assert.equal(info.complete, true);
  assert.equal(client.hint(b, taps), null);
  server.submit(s, p, b.serial + '/' + taps.join(''));
  assert.equal(p.patch.solved, 2);
});
