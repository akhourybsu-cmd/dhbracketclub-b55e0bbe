import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const letters = globalThis.VacancySpareData.inn.stays;
function camp() {
  let s = E.create({ now, seed: 14 });
  for (const playerId of ['Kit', 'Lee']) {
    s = E.apply(s, { type: 'createSurvivor', playerId, name: playerId, background: 'guide', strength: 'Charisma' }, now);
  }
  s.colony.supplies = 150;
  return s;
}
function prepare(s) {
  if (s.stays.opens > s.minute) s = E.sync(s, s.syncedAt + (s.stays.opens - s.minute) * 60000);
  s.stays.credits = [{post:'stay0'}, {post:'stay1'}];
  return s;
}
function sign(s, choice) {
  const index = s.stays.signed.length;
  const letter = letters[index];
  s = prepare(s);
  return E.apply(s, {
    type: 'stays', playerId: index === 1 ? 'Lee' : 'Kit', op: 'sign', target: letter.id + '.' + choice,
  }, s.syncedAt);
}

async function guestbook(t, s, member = 'Kit') {
  const g = await launch(t, { save: JSON.stringify(s), member });
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.sk-link-stays');
  return g;
}

test('the final page requires all three signed replies and reflects all eight possible combinations', async t => {
  const empty = camp();
  const g = await guestbook(t, empty);
  const { finale } = g.window.VacancyStaysUI;
  assert.equal(finale({}), null);
  assert.equal(finale(empty), null);
  const variants = new Set();
  for (const first of [0,1]) for (const second of [0,1]) for (const third of [0,1]) {
    const two = sign(sign(empty, first), second);
    assert.equal(finale(two), null);
    const full = sign(two, third);
    const before = JSON.stringify(full);
    const page = finale(full);
    assert.equal(JSON.stringify(full), before);
    assert.match(page.lines[0], third ? /pear tree/ : /by the phone/);
    assert.match(page.lines[1], first ? /private mail/ : /Mrs. Honeysuckle/);
    assert.match(page.lines[2], second ? /pencil line/ : /scratched/);
    assert.match(page.lines.at(-1), /Marian and her husband/);
    variants.add(page.lines.join(' '));
  }
  assert.equal(variants.size, 8);
  const invalid = sign(sign(sign(empty, 1), 1), 0);
  invalid.stays.signed[2].choice = 2;
  assert.equal(finale(invalid), null);
  invalid.stays.signed[2] = invalid.stays.signed[0];
  assert.equal(finale(invalid), null);
});

test('the whole motel can reread Marian’s story without another signature or a retained report', async t => {
  const s = prepare(sign(sign(camp(), 1), 0));
  const g = await guestbook(t, s);
  const last = '.sk-stay [data-id=finale]';
  await g.click('.sk-stay [data-id="sign.second-ticket.1"]');
  assert.equal(g.window.document.querySelector(last), null);
  assert.equal(g.window.VacancyStaysUI.finale(g.state()), null);
  await g.click('.sk-stay [data-op=sign]');
  const complete = g.state();
  const page = g.window.VacancyStaysUI.finale(complete);
  const before = g.saved();
  await g.click(last);
  assert.equal(g.find('.sk-stay-banner h3').textContent, page.title);
  assert.equal(g.find('.sk-stay-finale').textContent, page.lines.join(''));
  await g.refresh();
  await g.click('.drawer-head [aria-label="Back to Guestbook"]');
  await g.click('.sk-stay [data-id="read.breakfast"]');
  assert.match(g.find('.sk-stay').textContent, /I’ll drive/);
  await g.click('.drawer-head [aria-label="Back to Guestbook"]');
  await g.click(last);
  assert.equal(g.saved(), before);
  complete.reports = [];
  const peer = await guestbook(t, complete, 'Lee');
  const peerSave = peer.saved();
  await peer.click(last);
  assert.equal(peer.find('.sk-stay-finale').textContent, page.lines.join(''));
  assert.equal(peer.saved(), peerSave);
});
