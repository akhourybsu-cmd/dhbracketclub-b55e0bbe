import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { JSDOM } from 'jsdom';
import '../public/vacancy/raid-puzzles.js';

const puzzles = globalThis.VacancyRaidPuzzles;
await import('../supabase/functions/_shared/vacancy-raid-puzzles.js');
const server = globalThis.VacancyRaidPuzzles;
const kinds = ['relay', 'cargo', 'signal'];
const seeds = [-2147483648, -1, 4294967295, ...Array.from({ length: 512 }, (_, i) => i)];
const binary = n => Array.from({ length: 2 ** n }, (_, i) => i.toString(2).padStart(n, '0'));
const triples = binary(8).filter(s => s.split('1').length === 4);

// Solve from the controls the player can actually see, independently of hint() and valid().
const toggles = binary(9).map(keys => {
  let flips = 0;
  for (const [i, bit] of [...keys].entries()) {
    if (bit === '0') continue;
    flips ^= 1 << i;
    if (i >= 3) flips ^= 1 << (i - 3);
    if (i < 6) flips ^= 1 << (i + 3);
    if (i % 3 !== 0) flips ^= 1 << (i - 1);
    if (i % 3 !== 2) flips ^= 1 << (i + 1);
  }
  return [keys, flips];
});
function orders(left) {
  return left.length ? [...left].flatMap(c => orders(left.replace(c, '')).map(tail => c + tail)) : [''];
}
const sequences = orders('0123');
function fits(keys, [a, op, b]) {
  const distance = keys.indexOf(b) - keys.indexOf(a);
  switch (op) {
    case 'before': return distance > 0;
    case 'then': return distance === 1;
    case 'beside': return Math.abs(distance) === 1;
    case 'apart': return Math.abs(distance) > 1;
    case 'gap': return Math.abs(distance) === 2;
    default: assert.fail('Unreadable clue ' + op);
  }
}
function solve(kind, board) {
  if (kind === 'relay') {
    assert.notEqual(board.initial, 511);
    return toggles.filter(([, flips]) => (board.initial ^ flips) === 511).map(([keys]) => keys);
  }
  if (kind === 'cargo') {
    assert.equal(new Set(board.weights).size, 8);
    return triples.filter(keys =>
      board.weights.reduce((lbs, weight, i) => lbs + weight * Number(keys[i]), 0) === board.target);
  }
  assert.equal(new Set(board.calls).size, 4);
  assert.equal(board.clues.length, 3);
  for (const clue of board.clues) {
    const others = board.clues.filter(c => c !== clue);
    assert.ok(sequences.filter(keys => others.every(c => fits(keys, c))).length > 1);
  }
  return sequences.filter(keys => board.clues.every(c => fits(keys, c)));
}

for (const kind of kinds) {
  test(kind + ' admits exactly one visible solution and the host accepts it across seeds', () => {
    const layouts = new Set();
    for (const seed of seeds) {
      const board = puzzles.board(kind, seed);
      layouts.add(JSON.stringify(board));
      assert.deepEqual(board, server.board(kind, seed));
      const solutions = solve(kind, board);
      assert.equal(solutions.length, 1);
      const [answer] = solutions;
      assert.equal(server.valid(kind, seed, answer), true);
      assert.equal(puzzles.valid(kind, seed, answer), true);
      assert.equal(puzzles.hint(kind, seed, answer), -1);
      if (kind === 'relay') {
        assert.equal(puzzles.lights(board.initial, answer), 511);
        assert.ok([3,4,5,6].includes(answer.split('1').length - 1));
      }
      for (const bad of ['', answer + '0', answer.slice(1), answer + '\n', Number(answer), [answer], null, {},
        String((Number(answer[0])+1) % 4) + answer.slice(1)]) {
        assert.equal(server.valid(kind, seed, bad), false);
      }
    }
    assert.ok(layouts.size > 200, kind + ' needs variety');
  });
}
test('raid puzzle rules are identical, handle invalid inputs and reject stale solutions', () => {
  const source = file => readFileSync(new URL(file, import.meta.url), 'utf8');
  assert.equal(source('../public/vacancy/raid-puzzles.js'), source('../supabase/functions/_shared/vacancy-raid-puzzles.js'));
  for (const kind of kinds) {
    const [answer] = solve(kind, puzzles.board(kind, 0));
    for (const seed of [null, undefined, '0', NaN, 0.01, -2147483649, 4294967296]) assert.equal(server.valid(kind, seed, answer), false);
    for (const invalid of ['__proto__', 'constructor', 'fake', null, [kind]]) assert.equal(server.valid(invalid, 0, answer), false);
    const another = seeds.find(seed => solve(kind, puzzles.board(kind, seed))[0] !== answer);
    assert.equal(server.valid(kind, another, answer), false);
  }
});

function mount(t) {
  const dom = new JSDOM('', { runScripts: 'outside-only' });
  t.after(() => dom.window.close());
  const { window } = dom;
  window.VacancyRaidPuzzles = puzzles;
  window.eval(readFileSync(new URL('../public/vacancy/raid-puzzle-ui.js', import.meta.url), 'utf8'));
  return { panel: window.document.body, ui: window.VacancyRaidPuzzleUI };
}

test('every device can be solved manually, reset and recovered from mistakes using one hint at a time', t => {
  const { panel, ui } = mount(t);
  for (const kind of kinds) {
    const seed = 13030;
    let draft = {};
    const click = id => {
      panel.innerHTML = ui.render(kind, seed, draft);
      const button = panel.querySelector('[data-action=raid-puzzle][data-id="' + id + '"]');
      assert.ok(button && !button.disabled);
      ui.edit(kind, seed, draft, button);
      draft = JSON.parse(JSON.stringify(draft));
    };
    const [answer] = solve(kind, puzzles.board(kind, seed));
    assert.equal(ui.answer(kind, seed, draft), null);
    if (kind === 'signal') {
      for (const key of answer) click(key);
    } else {
      for (let i = 0; i < answer.length; i++) if (answer[i] === '1') click(i);
    }
    assert.equal(ui.answer(kind, seed, draft), answer);
    assert.match(ui.render(kind, seed, draft), /rp-done/);
    click('reset');
    assert.equal(ui.answer(kind, seed, draft), null);
    for (const i of [0, 1, 2]) click(i);
    for (let n = 0; ui.answer(kind, seed, draft) === null; n++) {
      assert.ok(n < 9);
      click('hint');
      panel.innerHTML = ui.render(kind, seed, draft);
      const suggestions = panel.querySelectorAll('.rp-suggest');
      assert.equal(suggestions.length, 1);
      click(suggestions[0].dataset.id);
    }
    assert.equal(ui.answer(kind, seed, draft), answer);
    const malformed = { picks: '<img src=x>', suggest: true, last: {} };
    assert.equal(ui.answer(kind, seed, malformed), null);
    assert.doesNotMatch(ui.render(kind, seed, malformed), /<img/);
  }
});
