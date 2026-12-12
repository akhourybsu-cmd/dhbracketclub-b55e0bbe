import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const read = file => readFileSync(new URL('../public/vacancy/' + file, import.meta.url), 'utf8');
const room = 'club.member';
const saveKey = 'dh.vacancy.playtest.v1:' + room;
const now = Date.UTC(2026, 11, 12, 14);

async function launch(t, { save, mode = 'local' } = {}) {
  const { window } = new JSDOM(read('index.html'), {
    url: 'https://club.example/vacancy/index.html?mode=' + mode + '#room=' + room,
    runScripts: 'outside-only',
    pretendToBeVisual: true,
  });
  t.after(() => window.close());
  window.Date.now = () => now;
  window.matchMedia = () => ({ matches: true });
  window.scrollTo = () => {};
  if (save) window.localStorage.setItem(saveKey, save);

  // Exercise the same script order as the standalone page, without fetching artwork.
  const { document } = window;
  for (const script of document.scripts) window.eval(read(script.getAttribute('src')));
  const find = selector => {
    const el = document.querySelector(selector);
    assert.ok(el, 'Expected ' + selector);
    return el;
  };
  const click = async selector => {
    const el = find(selector);
    assert.equal(el.closest('[hidden], [inert], :disabled'), null, 'Unavailable ' + selector);
    el.focus();
    el.click();
    await setImmediate();
  };
  const saved = () => window.localStorage.getItem(saveKey);
  assert.ok(find('#app').hidden, 'Do not let players act while the save is loading');
  await setImmediate();
  return { find, click, saved, state: () => JSON.parse(saved()), window };
}

async function register(game) {
  const { find, click, window } = game;
  const name = find('#survivor-name');
  name.value = 'Kit';
  name.dispatchEvent(new window.Event('input', { bubbles: true }));
  await click('[name=background][value=cook]');
  assert.equal(find('#survivor-name').value, 'Kit');
  assert.equal(window.document.querySelector('input[name=strength][value=Charisma]'), null, 'The background already grants this skill');
  await click('[name=strength][value=Dexterity]');
  await click('[form=survivor-form]');
}

test('check-in explains the loop, supports backtracking and writes only on registration', async t => {
  const game = await launch(t);
  const { find, click, saved, state, window } = game;
  const empty = saved();
  await click('[data-arrival=intro]');
  assert.equal(window.document.activeElement, find('#arrival-title'));
  await click('[data-arrival=next]');
  assert.match(find('.arrival-hint').textContent, /clock/i);
  await click('[data-arrival=back]');
  find('#arrival-title').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  await click('[data-arrival=intro]');
  await click('[data-arrival=next]');
  await click('[data-arrival=enter]');
  assert.equal(saved(), empty);
  assert.ok(find('#arrival').hidden);
  await register(game);
  const [survivor] = state().survivors;
  assert.equal(survivor.name, 'Kit');
  assert.equal(survivor.background, 'cook');
  assert.equal(survivor.stats.Dexterity, 2);
  assert.equal(find('.shift-cue').dataset.id, 'cistern');
  assert.deepEqual(state().runs, {});
});

test('skip, first shift, continue, report and water donation use the real practice save', async t => {
  const game = await launch(t);
  await game.click('[data-arrival=enter]');
  await register(game);
  await game.click('.shift-cue');
  await game.click('[data-action=role][data-id=water1]');
  await game.click('[data-action=join]');
  assert.equal(game.state().runs.cistern.crew[0].role, 'water1');
  const { find, click, state } = await launch(t, { save: game.saved() });
  assert.match(find('.arrival-save').textContent, /Kit/);
  await click('[data-arrival=enter]');
  assert.equal(state().survivors.length, 1);
  assert.equal(find('.shift-cue').dataset.action, 'clock');
  await click('.shift-cue');
  await click('[data-action=advance]');
  assert.equal(state().runs.cistern.phase, 'active');
  await click('[data-action=advance]');
  assert.equal(state().reports[0].missionId, 'cistern');
  assert.equal(state().survivors[0].goods.water, 1);
  await click('.drawer [data-action=hub-place][data-id=water]');
  await click('[data-action=hub-command][data-id=give][data-target=water]');
  assert.equal(state().survivors[0].goods.water, 0);
  assert.equal(state().colony.town.stock.water, 1);
});

test('replaying the intro from the Journal leaves the registered survivor untouched', async t => {
  const game = await launch(t);
  const { find, click, saved } = game;
  await click('[data-arrival=enter]');
  await register(game);
  const before = saved();
  await click('[data-action=nav][data-id=journal]');
  await click('[data-action=guide]');
  await click('[data-action=replay]');
  assert.ok(find('#app').hidden);
  await click('[data-arrival=next]');
  await click('[data-arrival=enter]');
  assert.ok(find('#arrival').hidden);
  assert.equal(find('[data-action=nav][aria-current=page]').dataset.id, 'journal');
  assert.equal(saved(), before);
});

test('an unreadable local save offers recovery and is never silently replaced', async t => {
  const { find, saved } = await launch(t, { save: 'broken' });
  assert.ok(find('#arrival').hidden);
  assert.equal(find('#app').hidden, false);
  find('[data-action=retry]');
  find('[data-action=reset-broken]');
  assert.equal(saved(), 'broken');
});

test('opening club mode without the DH host cannot fall back to practice', async t => {
  const { find, saved } = await launch(t, { mode: 'club' });
  assert.ok(find('#arrival').hidden);
  assert.match(find('#app').textContent, /DH Games/);
  assert.equal(saved(), null);
});

test('another tab registering during the intro changes the next step without losing the save', async t => {
  const { find, click, window, saved } = await launch(t);
  await click('[data-arrival=intro]');
  await click('[data-arrival=next]');
  const other = await launch(t);
  await other.click('[data-arrival=enter]');
  await register(other);
  window.localStorage.setItem(saveKey, other.saved());
  window.dispatchEvent(new window.StorageEvent('storage', { key: saveKey, newValue: other.saved() }));
  await setImmediate();
  assert.ok(find('#app').hidden);
  await click('[data-arrival=enter]');
  assert.equal(window.document.getElementById('survivor-form'), null);
  assert.match(find('.actor-summary').textContent, /Kit/);
  assert.equal(saved(), other.saved());
});

test('a newcomer gets a different playable first shift when the cistern crew is already away', async t => {
  const game = await launch(t);
  const { find, click, state, window } = game;
  await click('[data-arrival=enter]');
  await register(game);
  await click('.shift-cue');
  await click('[data-action=join]');
  await click('.drawer [data-action=clock]');
  await click('[data-action=advance]');
  await click('[data-action=close]');
  await click('[data-action=nav][data-id=survivors]');
  await click('[data-action=create]');
  const name = find('#survivor-name');
  name.value = 'Jo';
  name.dispatchEvent(new window.Event('input', { bubbles: true }));
  await click('[form=survivor-form]');
  assert.equal(state().runs.cistern.phase, 'active');
  assert.notEqual(find('.shift-cue').dataset.id, 'cistern');
  await click('.shift-cue');
  assert.equal(find('[data-action=join]').disabled, false);
});
