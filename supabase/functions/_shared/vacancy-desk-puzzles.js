// Front desk, edition 1. The host rebuilds the board and replays button indices.
// One uppercase hex digit per tap keeps the same tape usable for undo and resume.
(() => {
  'use strict';
  const digits = '0123456789ABCDEF';
  const maxMoves = 64;
  const cells = Array.from({ length: 16 }, (_, i) => i);
  const row = i => Math.floor(i / 4);
  const col = i => i % 4;
  const neighbors = cells.map(i =>
    cells.filter(j => Math.abs(row(i) - row(j)) + Math.abs(col(i) - col(j)) === 1));

  function draws(seed) {
    return limit => {
      seed = (seed + 0x9e3779b9) >>> 0;
      let n = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
      n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
      return ((n ^ (n >>> 15)) >>> 0) % limit;
    };
  }
  function shuffled(values, draw) {
    const out = values.slice();
    for (let i = out.length - 1; i > 0; i--) {
      const j = draw(i + 1);
      [out[i], out[j]] = [out[j], out[i]];
    }
    return out;
  }

  // Carve a continuous delivery route before marking the flooded streets.
  // Every square is on a cycle covering the 4x4 grid, so any start can work.
  function route(draw) {
    const count = 10 + draw(5);
    const path = [draw(16)];
    const streets = neighbors.map(list => shuffled(list, draw));
    function grow() {
      if (path.length === count) return true;
      for (const cell of streets[path.at(-1)]) {
        if (path.includes(cell)) continue;
        path.push(cell);
        if (grow()) return true;
        path.pop();
      }
      return false;
    }
    grow();
    return { kind: 'route', size: 4, start: path[0], end: path.at(-1),
      blocked: cells.filter(i => !path.includes(i)) };
  }

  // A triangular rack has one forced room. Removing its row and column
  // repeats the deduction. Shuffle both axes to disguise that staircase.
  function keys(draw) {
    const rows = shuffled([0,1,2,3], draw);
    const columns = shuffled([0,1,2,3], draw);
    const blocked = cells.filter(cell => {
      const diff = columns[col(cell)] - rows[row(cell)];
      return diff < 0 || (diff > 1 && draw(2) === 0);
    });
    return { kind: 'keys', size: 4, blocked };
  }

  // 0/1 fill, 2/3 drain, 4/5 pour from left/right until empty or the other
  // jug fills. No-op taps don't move the water or append to the tape.
  function pour(capacities, levels, action) {
    const from = action % 2, to = 1 - from;
    const next = levels.slice();
    if (action < 2) next[from] = capacities[from];
    else if (action < 4) next[from] = 0;
    else {
      const amount = Math.min(levels[from], capacities[to] - levels[to]);
      next[from] -= amount;
      next[to] += amount;
    }
    return next[from] === levels[from] ? null : next;
  }

  // Breadth-first order yields the shortest tap sequence for each volume.
  function* measures(capacities, initial) {
    const seen = new Set([initial.join(',')]);
    const queue = [[initial, '']];
    for (const [levels, tape] of queue) {
      yield [levels, tape];
      for (let i = 0; i < 6; i++) {
        const next = pour(capacities, levels, i);
        if (!next || seen.has(next.join(','))) continue;
        seen.add(next.join(','));
        queue.push([next, tape + i]);
      }
    }
  }

  let batches;
  function water(draw) {
    if (!batches) {
      batches = [];
      for (let a = 2; a <= 12; a++) for (let b = 2; b <= 12; b++) {
        if (a === b) continue;
        const seen = new Set();
        for (const [levels, tape] of measures([a,b], [0,0])) {
          if (tape.length > 10) break;
          for (const v of levels) {
            if (tape.length >= 4 && !seen.has(v)) batches.push([a,b,v]);
            seen.add(v);
          }
        }
      }
    }
    const [a,b,target] = batches[draw(batches.length)];
    return { kind: 'water', capacities: [a,b], target };
  }

  function board(kind, seed) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Invalid desk seed.');
    const draw = draws(seed);
    switch (kind) {
      case 'route': return route(draw);
      case 'keys': return keys(draw);
      case 'water': return water(draw);
      default: throw Error('Unknown desk job.');
    }
  }

  function usable(b) {
    if (b?.kind === 'water') return Array.isArray(b.capacities) && b.capacities.length === 2 &&
      b.capacities.every(v => Number.isInteger(v) && v >= 2 && v <= 12) &&
      Number.isInteger(b.target) && b.target > 0 && b.target < Math.max(...b.capacities);
    if (b?.size !== 4 || !Array.isArray(b.blocked) || b.blocked.length > 12 ||
        !b.blocked.every(i => cells.includes(i)) || new Set(b.blocked).size !== b.blocked.length) return false;
    return b.kind === 'keys' || (b.kind === 'route' && b.start !== b.end &&
      [b.start, b.end].every(i => cells.includes(i) && !b.blocked.includes(i)));
  }

  function canVisit(b, path, i) {
    if (!neighbors[path.at(-1)].includes(i) || b.blocked.includes(i) || path.includes(i)) return false;
    return (i === b.end) === (path.length + b.blocked.length === 15);
  }
  function canHang(b, picks, i) {
    return !b.blocked.includes(i) && picks.every(j => row(i) !== row(j) && col(i) !== col(j));
  }

  const start = () => '';
  function inspect(b, tape) {
    const invalid = { valid: false, solved: false };
    if (typeof tape !== 'string' || tape.length > maxMoves || !usable(b)) return invalid;
    const state = { valid: true, solved: false };
    if (b.kind === 'route') state.path = [b.start];
    if (b.kind === 'keys') state.picks = [];
    if (b.kind === 'water') state.levels = [0,0];
    for (const symbol of tape) {
      const i = digits.indexOf(symbol);
      if (state.solved || i < 0) return invalid;
      if (b.kind === 'route') {
        if (!canVisit(b, state.path, i)) return invalid;
        state.path.push(i);
        state.solved = i === b.end;
      } else if (b.kind === 'keys') {
        if (!canHang(b, state.picks, i)) return invalid;
        state.picks.push(i);
        state.solved = state.picks.length === 4;
      } else {
        if (i > 5) return invalid;
        state.levels = pour(b.capacities, state.levels, i);
        if (!state.levels) return invalid;
        state.solved = state.levels.includes(b.target);
      }
    }
    return state;
  }
  function play(b, tape, i) {
    if (!Number.isInteger(i) || i < 0 || i >= digits.length ||
        typeof tape !== 'string' || tape.length >= maxMoves) return tape;
    const next = tape + digits[i];
    return inspect(b, next).valid ? next : tape;
  }

  // Search from the player's exact position, including alternate routes
  // and out-of-order key placements. Never steer farther into a dead end.
  function finishRoute(b, path) {
    if (path.at(-1) === b.end) return '';
    for (const i of neighbors[path.at(-1)]) {
      if (!canVisit(b, path, i)) continue;
      const tail = finishRoute(b, [...path, i]);
      if (tail !== null) return digits[i] + tail;
    }
    return null;
  }
  function finishKeys(b, picks) {
    if (picks.length === 4) return '';
    const open = cells.filter(i => canHang(b, picks, i));
    const forced = open.find(i => open.every(j => i === j || row(i) !== row(j)));
    if (forced === undefined) return null;
    const tail = finishKeys(b, [...picks, forced]);
    return tail === null ? null : digits[forced] + tail;
  }
  function continuation(b, tape) {
    const state = inspect(b, tape);
    if (!state.valid || state.solved) return null;
    if (b.kind === 'route') return finishRoute(b, state.path);
    if (b.kind === 'keys') return finishKeys(b, state.picks);
    for (const [levels, more] of measures(b.capacities, state.levels)) {
      if (tape.length + more.length > maxMoves) break;
      if (levels.includes(b.target)) return more;
    }
    return null;
  }
  function hint(b, tape) {
    const next = continuation(b, tape);
    return next ? digits.indexOf(next[0]) : null;
  }
  const verify = (b, tape) => inspect(b, tape).solved;
  const solve = b => continuation(b, start(b));
  globalThis.VacancyDeskPuzzles = { board, start, inspect, play, hint, verify, solve };
})();
