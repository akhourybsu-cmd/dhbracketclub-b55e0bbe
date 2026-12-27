import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const window = {};
runInNewContext(readFileSync(new URL('../public/vacancy/motel-paths.js', import.meta.url), 'utf8'), { window });
const { start, stops, valid, move, corners, clear } = window.VacancyMotelPaths;
const near = (from, to) => Math.hypot(from.x - to.x, from.z - to.z) < 1e-8;

test('all five service entrances connect to the driveway in both directions', () => {
  assert.ok(valid(start));
  assert.deepEqual(Array.from(stops, s => s.place).sort(),
    ['Clinic', 'Courtyard', 'Diner', 'Garage', 'Motel office']);
  const nodes = [start, ...stops, ...corners];
  const reached = new Set([start]);
  for (const a of reached) {
    for (const b of nodes) {
      if (!clear(a, b)) continue;
      assert.ok(clear(b, a));
      assert.ok(near(move(a, b.x - a.x, b.z - a.z), b));
      reached.add(b);
    }
  }
  assert.equal(reached.size, nodes.length);
  for (const s of stops) {
    assert.ok(valid(s), s.place);
    assert.equal(clear(start, s), !['Motel office', 'Clinic'].includes(s.place), s.place);
  }
  // Every patch of accessible pavement should have a route out. Include
  // narrow spaces behind the cistern and beside the van.
  for (let z = -4.7; z <= 8.45; z += .1) {
    for (let x = -9.46; x <= 9.46; x += .1) {
      const p = { x, z };
      if (valid(p)) assert.ok(nodes.some(n => clear(p, n)), 'Isolated pocket ' + x + ', ' + z);
    }
  }
});

test('the player can navigate around the pool with only cardinal input', () => {
  for (const side of [-1, 1]) {
    let p = move(start, side * 3.43, 0);
    p = move(p, 0, -9.5);
    assert.ok(near(p, { x: side * 3.43, z: -2.25 }));
    p = move(p, side * 3.57, 0);
    assert.ok(near(p, stops.find(s => s.place === (side < 0 ? 'Motel office' : 'Clinic'))));
  }
});

test('the pool, props and porches remain solid at any frame rate', () => {
  for (const [x, z] of [
    [0, 0], [-1.5, 1.87], [-2.3, -2.52], [1.71, 2.53], // pool, ladder, cistern, depot crates
    [-7, -4.53], [7, -4.9], [-5.16, 1.5], [-7, 5.97], [7, 6.4],
    [8.64, 6.95], [3.95, 6.22], [-11, 0], [11, 0], [0, 10], [0, -5.8],
  ]) assert.equal(valid({ x, z }), false, 'Unexpectedly walkable at ' + x + ', ' + z);
  const againstPool = move(start, 0, -300);
  assert.ok(near(againstPool, { x: 0, z: 2.05 }));
  assert.ok(near(move(againstPool, 0, -1), againstPool));
  assert.ok(near(move(againstPool, -2.5, -1), { x: -.65, z: 2.05 }));
  assert.equal(clear(start, { x: 0, z: -4 }), false);
  assert.equal(clear(start, { x: -7, z: -4.53 }), false);
  assert.ok(near(move(start, 200, 0), { x: 7.64, z: 7.25 }));
  assert.ok(near(move(start, 0, 2), { x: 0, z: 8.45 }));
});

test('a glancing collision slides, stops at the next face and permits reversing', () => {
  const atWall = move({ x: -2.57, z: 4 }, -1.03, -94);
  assert.ok(near(atWall, { x: -3.6, z: 2.05 }));
  assert.ok(near(move(atWall, 0, -3), { x: -3.6, z: -.95 }));
  const corner = move(start, -3.6, -94);
  assert.ok(valid(corner));
  assert.ok(near(move(corner, -1, -1), corner));
  assert.ok(!near(move(corner, 1, 1), corner));
  let prev = start;
  for (let i = 1; i <= 5000; i++) {
    const next = move(prev, Math.sin(i * 2.14) * 19, Math.cos(i * .62) * 21);
    assert.ok(valid(next));
    prev = next;
  }
  assert.ok(near(move(start, NaN, 1), start));
  assert.ok(near(move({x:0, z:0}, 1, -1), start));
});
