import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const act = (s, type, options = {}) => E.apply(s, { type, playerId: 'a', ...options }, s.syncedAt);
function camp() {
  return act(E.create({ now, seed: 1550 }), 'createSurvivor', {
    name: 'Kit', background: 'guide', strength: 'Intelligence',
  });
}
async function play(t, s) {
  const g = await launch(t, { save: JSON.stringify(s) });
  await g.click('[data-arrival=enter]');
  return g;
}
const join = (s, missionId) => act(s, 'join', { missionId });
const finish = (s, id) => E.sync(s, s.syncedAt + (s.runs[id].endsAt - s.minute) * 60000);

test('Items lists every tool and find, reads free stock and survives a refresh without changing a save', async t => {
  const s = join(camp(), 'ferry');
  s.survivors[0].pack.coffee = 2;
  const g = await play(t, s);
  const before = g.saved();
  const { VacancyHandbook: book, VacancyPack: pack, VacancyWorld: world, VacancyLoot: loot } = g.window;
  await g.click('.nav-item[data-id=journal]');
  await g.click('[data-action=guide]');
  await g.click('.guide-tabs [data-id=items]');
  const guide = g.find('.drawer-body').textContent;
  for (const name of [...E.BACKGROUNDS.map(bg => bg.item), ...world.equipment]) {
    assert.ok(book.gear(name) && guide.includes(book.gear(name)), name);
  }
  for (const [id, item] of Object.entries(loot.items)) {
    assert.ok(guide.includes(item.name) && guide.includes(pack.description(id)), id);
  }
  assert.ok(guide.includes(E.availableSupplies(s) + ' free'));
  assert.match(g.find('[data-section=items-provisions]').textContent, /×2/);
  const job = '[data-section=items-job]';
  await g.click(job + ' summary');
  await g.refresh();
  assert.equal(g.find(job).open, true);
  assert.equal(g.window.document.activeElement, g.find(job + ' summary'));
  await g.click(job + ' [data-action=my-character]');
  assert.ok(g.find('.crew-section-gear').textContent.includes(book.gear('Survey compass')));
  assert.equal(g.saved(), before);
});

test('the receipt describes the find and opens the right item even with earlier finds in the pack', async t => {
  const s = camp();
  s.lootSeed = 1;
  s.survivors[0].pack.mint = 1;
  const result = finish(join(s, 'ferry'), 'ferry');
  const id = result.reports[0].finds[0].id;
  assert.notEqual(id, 'mint');
  const g = await play(t, result);
  await g.openReport();
  assert.equal(g.find('.report-receipt .find-effect').textContent, g.window.VacancyPack.description(id));
  await g.click('.drawer-foot [data-action=my-character][data-id=pack]');
  assert.equal(g.find('.find-grid [aria-pressed=true]').dataset.id, id);
});

test('the recovery notice gives the amount that fit rather than the full value of the item', async t => {
  const s = camp();
  Object.assign(s.survivors[0], { pack: { coffee: 1 }, energy: 3.75 });
  const g = await play(t, s);
  await g.click('.hud-item.energy');
  await g.click('[data-action=crew-tab][data-id=pack]');
  await g.click('.find-label [data-action=item]');
  assert.equal(g.state().survivors[0].energy, 4);
  assert.match(g.find('.toast').textContent, /\+¼ energy/);
});

test('a qualifying return links to its guest, with a shared limit measured on the club day of return', async t => {
  const g = await play(t, camp());
  await g.click('[data-action=nav][data-id=board]');
  await g.click('[data-action=mission][data-id=cistern]');
  const title = g.window.VacancyStays.current(g.state()).title;
  assert.ok(g.find('.shift-guest').textContent.includes(title));
  await g.click('[data-action=join]');
  await g.advance(g.state().runs.cistern.endsAt);
  if (g.window.document.querySelector('.drawer')) await g.click('.drawer-close');
  await g.openReport();
  assert.match(g.find('.report-receipt').textContent, /Guestbook · 1 of 2/);
  await g.click('.drawer-body [data-action=spare][data-id=stays]');
  assert.ok(g.find('.drawer-body').textContent.includes(title));
  const s = g.state(), p = s.survivors[0];
  const preview = (id, back) => g.window.VacancyBriefing.brief(s, p, E.MISSIONS.find(m => m.id === id),
    { phase: 'open', crew: [] }, back, String).guest;
  assert.match(preview('clinic', s.minute + 20), /already helped/);
  assert.match(preview('clinic', s.minute + 1440), /first crew/);
  assert.equal(preview('ferry', s.minute + 1440), '');
  s.stays.credits.push({ post: 'stay1' });
  assert.equal(preview('clinic', s.minute + 1440), '');
});

test('a damaged depot explains the parts restriction while the delivery job still clears the shortage', async t => {
  const s = camp();
  globalThis.VacancyWorld.damage(s, 'depot');
  s.colony.town.short = ['parts'];
  s.survivors[0].goods.parts = 1;
  const g = await play(t, s);
  await g.click('.hud-item.energy');
  await g.click('[data-action=crew-tab][data-id=pack]');
  assert.match(g.find('.crew-delivery').textContent, /Parts and materials can’t be donated/);
  await g.click('[data-action=guide][data-id=items]');
  assert.match(g.find('[data-section=items-deliveries]').textContent, /delivery shift can still clear a shortage/);
  const done = finish(join(s, 'service-parts'), 'service-parts');
  assert.deepEqual(done.colony.town.short, []);
  assert.ok(globalThis.VacancyWorld.broken(done, 'depot'));
});

test('retrying a call preserves the setback in the journal and completing the pair awards one card, two endings', async t => {
  const first = 'line-lunchpail-0', stove = 'line-lunchpail-1', scow = 'line-lunchpail-2';
  let s = finish(join(camp(), first), first);
  s.colony.line.album.lunchpail = { ends: [1, 0], stamps: 1 };
  s.rng = 1972;
  s = finish(join(s, stove), stove);
  const setback = s.reports[0];
  assert.equal(setback.outcome, 'Failure');
  const g = await play(t, s);
  await g.openReport();
  assert.match(g.find('.report-story').textContent, /stove.*Inez Vale/);
  assert.match(g.find('.report-receipt').textContent, /Next try on this call · \+1 to the roll/);
  await g.click('.drawer [data-action=line]');
  assert.equal(g.window.document.querySelectorAll('.line-job').length, 2);
  s.rng = 1550;
  const again = await play(t, join(s, scow));
  await again.advance(again.state().runs[scow].endsAt);
  const saved = again.state();
  assert.deepEqual(saved.colony.line.album.lunchpail.ends, [1, 1]);
  assert.equal(saved.colony.town.favors, s.colony.town.favors + 2);
  assert.match(again.find('[data-moment=postcard]').textContent, /Both endings found.*\+2 favors/);
  await again.openReport();
  assert.match(again.find('.report-receipt').textContent, /Route reward · \+1 favor.*Both endings · \+1 favor/);
  assert.equal(again.window.VacancyStory.report(saved.reports.find(r => r.id === setback.id), saved), g.window.VacancyStory.report(setback, s));
});
