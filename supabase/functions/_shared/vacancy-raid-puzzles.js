// Raid puzzles, edition 1. Rebuild the same board from the event seed on
// both sides. Submitted digits describe the controls, never a score.
(() => {
  'use strict';

  const titles = { relay: 'Relay board', cargo: 'Freight scale', signal: 'Radio log' };

  function shuffledBy(seed) {
    return values => {
      const out = [...values];
      for (let i = out.length - 1; i > 0; i--) {
        seed = (seed + 0x9e3779b9) >>> 0;
        let n = Math.imul(seed ^ (seed >>> 16), 0x21f0aaad);
        n = Math.imul(n ^ (n >>> 15), 0x735a2d97);
        const j = ((n ^ (n >>> 15)) >>> 0) % (i + 1);
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    };
  }

  // Switches are numbered row by row. A press flips a cross. Pressing
  // twice cancels, so only a single parity bit per key needs to travel.
  const switches = [0,1,2,3,4,5,6,7,8];
  const cross = switches.map(i => switches.reduce((bits, j) =>
    Math.abs(i % 3 - j % 3) + Math.abs(Math.floor(i / 3) - Math.floor(j / 3)) <= 1
      ? bits | (1 << j) : bits, 0));
  const allLit = 0x1ff;
  function lights(initial, picks) {
    return switches.reduce((bits, i) => picks[i] === '1' ? bits ^ cross[i] : bits, initial);
  }
  function relay(shuffle) {
    // Scramble from all on. Every 3x3 cross pattern is reversible.
    const presses = shuffle(switches).slice(0, shuffle([3,4,5,6])[0]);
    const solution = switches.map(i => Number(presses.includes(i))).join('');
    return { board: { initial: lights(allLit, solution) }, solution };
  }

  function cargo(shuffle) {
    const weights = shuffle(Array.from({ length: 22 }, (_, i) => i + 2)).slice(0, 8);
    const loads = new Map();
    for (let a = 0; a < 6; a++) {
      for (let b = a + 1; b < 7; b++) {
        for (let c = b + 1; c < 8; c++) {
          const sum = weights[a] + weights[b] + weights[c];
          loads.set(sum, loads.has(sum) ? null : [a, b, c]);
        }
      }
    }
    // Keep a unique manifest, excluding the lightest and heaviest triples.
    // The second-lightest and second-heaviest are unique for distinct weights.
    const choices = [...loads.keys()].sort((a,b) => a - b).slice(1,-1).filter(n => loads.get(n));
    const target = shuffle(choices)[0];
    const solution = weights.map((_, i) => Number(loads.get(target).includes(i))).join('');
    return { board: { weights, target }, solution };
  }

  // Three constraints on four calls. Each pattern admits exactly one order,
  // and removing any clue leaves at least two possibilities. The digits here
  // are positions in the correct order, remapped to the shuffled keys below.
  const patterns = [
    ['01before','02gap','03apart'],
    ['01before','02gap','13before'],
    ['01then','02gap','03apart'],
    ['01then','03apart','12beside'],
    ['01then','03apart','23then'],
    ['01then','12beside','23beside'],
    ['01beside','03apart','12then'],
    ['01beside','12then','23beside'],
    ['02before','03apart','13gap'],
    ['02before','13gap','23before'],
    ['02gap','03apart','12before'],
    ['02gap','03apart','13before'],
    ['02apart','03apart','12then'],
    ['03apart','12then','13gap'],
    ['03apart','12then','23beside'],
    ['03apart','13gap','23then'],
  ];
  function signal(shuffle) {
    const calls = shuffle(['Bell','Pine','Sun','Moon','Key','Star']).slice(0,4);
    const order = shuffle([0,1,2,3]);
    const clues = shuffle(shuffle(patterns)[0]).map(pattern =>
      [order[pattern[0]], pattern.slice(2), order[pattern[1]]]);
    return { board: { calls, clues }, solution: order.join('') };
  }

  const builders = { relay, cargo, signal };
  function puzzle(kind, seed) {
    if (!Object.hasOwn(builders, kind) || !Number.isInteger(seed) || seed < -0x80000000 || seed > 0xffffffff) {
      throw Error('Unknown raid puzzle.');
    }
    return builders[kind](shuffledBy(seed));
  }
  const board = (kind, seed) => puzzle(kind, seed).board;
  function valid(kind, seed, answer) {
    if (typeof kind !== 'string' || !Object.hasOwn(builders, kind) ||
        typeof answer !== 'string' || !Number.isInteger(seed) || seed < -0x80000000 || seed > 0xffffffff) return false;
    // Each board has a single legal encoding. No repeated presses, object
    // coercion, padding or client claims are accepted on the host.
    return answer === puzzle(kind, seed).solution;
  }

  function hint(kind, seed, picks) {
    const { solution } = puzzle(kind, seed);
    if (picks === solution) return -1;
    if (kind === 'signal') {
      // Preserve the correct prefix. Take out a misplaced call before
      // adding the next one, even if the log is only partially filled.
      for (let i = 0; i < picks.length; i++) {
        if (picks[i] !== solution[i]) return Number(picks[i]);
      }
      return Number(solution[picks.length]);
    }
    // For freight, make room first. A relay press works either way.
    const positions = [...solution].map((_, i) => i);
    const remove = positions.find(i => picks[i] === '1' && solution[i] === '0');
    return remove ?? positions.find(i => solution[i] !== picks[i]);
  }

  globalThis.VacancyRaidPuzzles = { titles, board, lights, hint, valid };
})();
