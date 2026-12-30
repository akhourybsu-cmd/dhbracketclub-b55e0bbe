import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const guests = globalThis.VacancySpareData.inn.stays;
const clues = {
  'quiet-end': [/Honeysuckle/, /at six/],
  breakfast: [/my tea.*first stop/, /pencil line/],
  'second-ticket': [/fare/, /pear tree/],
};
const note = '.sk-stay-postscript';

function motel() {
  let s = E.create({ now, seed: 14 });
  for (const playerId of ['Kit', 'Lee']) {
    s = E.apply(s, { type: 'createSurvivor', playerId, name: playerId, background: 'guide', strength: 'Charisma' }, now);
  }
  s.colony.supplies = 150;
  return s;
}

async function read(t, s, member) {
  const g = await launch(t, { save: JSON.stringify(s), member });
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.sk-link-stays');
  return g;
}

test('follow-up notes belong only to signed replies and survive report rotation for other readers', async t => {
  const seen = new Set();
  for (const choice of [0, 1]) {
    let s = motel();
    for (const guest of guests) {
      if (s.stays.opens > s.minute) s = E.sync(s, s.syncedAt + (s.stays.opens - s.minute) * 60000);
      s.stays.credits = [{ post: 'stay0' }, { post: 'stay1' }];
      const g = await read(t, s, 'Kit');
      await g.click('.sk-stay [data-id="sign.' + guest.id + '.' + choice + '"]');
      assert.equal(g.window.document.querySelector(note), null);
      await g.click('.sk-stay [data-op=sign]');
      s = g.state();
      const signed = s.stays.signed.at(-1);
      const { from, body } = g.window.VacancyStaysUI.letterBack(signed);
      assert.match(body, clues[guest.id][choice]);
      assert.doesNotMatch(body, clues[guest.id][1 - choice]);
      assert.ok(g.find(note + ' summary').textContent.includes(from));
      assert.equal(g.find(note).open, false);
      const save = g.saved();
      await g.click(note + ' summary');
      await g.refresh();
      assert.equal(g.find(note).open, true);
      assert.equal(g.find(note + ' blockquote').textContent, body);
      assert.equal(g.saved(), save);
      seen.add(body);
    }
    s.reports = [];
    const peer = await read(t, s, 'Lee');
    const save = peer.saved();
    for (const entry of s.stays.signed.slice().reverse()) {
      if (entry !== s.stays.signed.at(-1)) await peer.click('.sk-stay [data-id="read.' + entry.id + '"]');
      const back = peer.window.VacancyStaysUI.letterBack(entry);
      assert.equal(peer.find(note + ' blockquote').textContent, back.body);
      assert.match(peer.find('.sk-stay-gift').textContent, /Signed by Kit/);
      assert.equal(peer.find(note).open, false);
      if (entry !== s.stays.signed.at(-1)) await peer.click('.drawer-head [aria-label="Back to Guestbook"]');
    }
    assert.equal(peer.saved(), save);
  }
  assert.equal(seen.size, 6);
});

test('unknown guests and invalid choices have no follow-up, even when a keepsake is on the shelf', async t => {
  const s = motel();
  s.stays.signed = [{ id: 'quiet-end', by: 'Kit', date: 1, choice: 2 }];
  s.stays.opens = s.minute + 120;
  const g = await read(t, s, 'Lee');
  assert.equal(g.window.document.querySelector(note), null);
  const { letterBack } = g.window.VacancyStaysUI;
  for (const record of [undefined, null, {}, { id: '__proto__', choice: 0 }, { id: 'breakfast', choice: '1' },
    { id: 'breakfast', choice: -1 }, { id: 'second-ticket', choice: 0.5 }]) {
    assert.equal(letterBack(record), undefined);
  }
});
