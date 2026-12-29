import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

const initial = E.apply(E.create({ now, seed: 1 }), {
  type: 'createSurvivor', playerId: 'pat', name: 'Pat', background: 'guide', strength: 'Intelligence',
}, now);
const newSave = JSON.stringify(initial);
initial.survivors[0].level=2;
const save = JSON.stringify(initial);

function checkTitle({ find }) {
  assert.equal(find('#arrival').hidden, false);
  assert.ok(find('#app').hidden);
  const title = find('#arrival-title').textContent;
  assert.match(title, /Vacancy/i);
  assert.match(title, /Spare\s+Keys/i);
}

function checkShortcuts({ window }) {
  for (const id of ['north', 'staff']) {
    assert.equal(window.document.querySelectorAll(`#arrival [data-arrival=${id}]`).length, 1, id);
  }
}

for (const [id, page] of [['north', 'journal'], ['staff', 'survivors']]) {
  test(`the Spare Keys welcome opens ${id} directly and closes to ${page} without changing the save`, async t => {
    const game = await launch(t, { save });
    const { click, find, saved, window } = game;
    checkTitle(game);
    checkShortcuts(game);
    await click(`[data-arrival=${id}]`);
    assert.ok(find('#arrival').hidden);
    assert.equal(find('#app').hidden, false);
    find(`.drawer[data-panel=spare][data-item=${id}]`);
    assert.equal(saved(), save);

    await click('.drawer-close');
    assert.equal(window.document.querySelector('.drawer'), null);
    assert.equal(find('[data-action=nav][aria-current=page]').dataset.id, page);
    const destination=find('.sk-link-'+id);
    assert.ok(destination.closest('.vac-fold').open);
    assert.equal(window.document.activeElement,destination);
    assert.equal(saved(), save);
  });
}

test('refreshing the welcome keeps a single pair of shortcuts and Continue still opens the map', async t => {
  const game = await launch(t, { save });
  const { advance, click, find, saved, state, window } = game;
  await advance(state().minute + 1);
  checkTitle(game);
  checkShortcuts(game);

  const refreshed = saved();
  await click('[data-arrival=enter]');
  assert.ok(find('#arrival').hidden);
  assert.equal(find('#app').hidden, false);
  assert.equal(find('[data-action=nav][aria-current=page]').dataset.id, 'map');
  assert.equal(window.document.querySelector('.drawer'), null);
  assert.equal(saved(), refreshed);
});

test('a new member sees the Spare Keys title but needs a survivor before using shortcuts', async t => {
  const game = await launch(t, { save, member: 'newcomer' });
  const { click, find, saved, window } = game;
  checkTitle(game);
  assert.equal(window.document.querySelector('[data-arrival=north], [data-arrival=staff]'), null);
  await click('[data-arrival=enter]');
  find('#survivor-form');
  assert.equal(saved(), save);
});

test('the invitation is optional, follows the current club and colony, and survives blocked storage', async t => {
  const game = await launch(t, { save });
  const { window: w, click, find, state } = game;
  const s = state(), player = s.survivors[0];
  const invites = (room, colony=s) => w.VacancySpareUI.invitations(colony, player, room, String);
  const key = invites('club.pat').key;
  assert.equal(w.localStorage.getItem(key), null);
  await click('[data-arrival=enter]');
  assert.equal(w.localStorage.getItem(key), 'seen');
  for (const other of [invites('club.jules'),invites('different.pat'),
    invites('club.pat',{...s, colony:{...s.colony, established:s.colony.established+1}})]) {
    assert.equal(w.localStorage.getItem(other.key), null);
  }
  assert.equal(invites('club.pat',{...s,spareKeys:undefined}), null);
  assert.equal(invites('club.pat',{...s,colony:{...s.colony,displaced:true}}), null);
  const storage = Object.getOwnPropertyDescriptor(w, 'localStorage');
  try {
    Object.defineProperty(w, 'localStorage', {configurable:true, get(){ throw new Error('Unavailable'); }});
    w.VacancyArrival.replay();
    await click('[data-arrival=back]');
    await click('[data-arrival=explore]');
    await click('[data-arrival=staff]');
    find('.sk-view-staff');
    assert.deepEqual(state(),s);
  } finally {
    Object.defineProperty(w, 'localStorage', storage);
  }
});

test('the invitations use the current story and key requirements without promising a locked room', async t => {
  const game = await launch(t, { save:newSave });
  assert.equal(game.window.document.querySelector('.arrival-posts'),null);
  await game.click('[data-arrival=explore]');
  const { find, state, refresh, window:w } = game;
  const button = find('[data-arrival=north]');
  button.focus();
  assert.match(find('[data-arrival=staff]').textContent, /level 2/i);
  const s=state();
  s.survivors[0].level=2;
  s.survivors[0].north={ticket:true,stop:true};
  await refresh(JSON.stringify(s));
  assert.equal(w.document.activeElement,button);
  assert.match(button.textContent,/Della/);
  assert.match(find('[data-arrival=staff]').textContent,/free staff key/i);
  s.survivors[0].condition='Lost';
  await refresh(JSON.stringify(s));
  assert.equal(w.document.querySelector('[data-arrival=north], [data-arrival=staff]'),null);
  find('[data-arrival=enter]');
});
