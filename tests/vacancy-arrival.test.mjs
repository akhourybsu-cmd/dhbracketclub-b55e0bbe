import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { setImmediate } from 'node:timers/promises';
import { JSDOM } from 'jsdom';

const read = file => readFileSync(new URL('../public/vacancy/' + file, import.meta.url), 'utf8');
const room = 'club.member';
const saveKey = 'dh.vacancy.playtest.v1:' + room;
const now = Date.UTC(2026, 11, 12, 14);

async function launch(t, { save, mode = 'local', sounds } = {}) {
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
  for (const script of document.scripts) {
    const src = script.getAttribute('src');
    window.eval(read(src));
    if (src === 'audio.js' && sounds) {
      window.VacancyAudio = { ...window.VacancyAudio, play: cue => sounds.push(cue) };
    }
  }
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

test('the map, clock, report and survivor card follow the same shift after a reload', async t => {
  const game = await launch(t);
  await game.click('[data-arrival=enter]');
  await register(game);
  assert.equal(game.find('.map-pin.objective').dataset.id, 'Courtyard');
  assert.equal(game.find('.hud-item.energy').getAttribute('aria-label'), 'Energy 4 of 4');
  await game.click('.shift-cue');
  await game.click('[data-action=join]');
  assert.equal(game.find('.map-pin.my-crew').dataset.id, 'Courtyard');
  assert.equal(game.find('.shift-cue progress').max, 9);
  assert.equal(game.find('.shift-cue progress').value, 0);
  assert.equal(game.find('.hud-item.energy').getAttribute('aria-label'), 'Energy 3 of 4');
  await game.click('.drawer [data-action=clock]');
  await game.click('[data-action=advance]');
  assert.equal(game.find('.clock-shift progress').value, 1);
  const { find, click, state, window } = await launch(t, { save: game.saved() });
  await click('[data-arrival=enter]');
  assert.equal(find('.shift-cue progress').value, 1);
  assert.equal(find('.map-pin.my-crew').dataset.id, 'Courtyard');
  await click('.shift-cue');
  await click('[data-action=advance]');
  assert.equal(find('.report-seal').textContent, state().reports[0].outcome);
  assert.equal(window.document.querySelectorAll('.report-receipt .token').length, state().reports[0].tokens.length);
  find('.report-receipt .report-emblem');
  await click('[data-action=close]');
  assert.equal(window.document.querySelector('.my-crew, .shift-meter, .lodge-badge'), null);
  assert.equal(find('.hud-item.resource strong').textContent, String(state().colony.supplies));
  await click('.lodge-id');
  assert.equal(find('.crew-xp progress').value, state().survivors[0].xp);
  assert.ok(find('.crew-xp progress').value > 0);
});

test('map lighting follows saved time and the illustrated controls resolve on both maps, Town and Board', async t => {
  const game = await launch(t);
  const { find, click, state, window } = game;
  const checkArt = () => {
    const icons = window.document.querySelectorAll('.field-art use');
    assert.ok(icons.length > 5);
    for (const use of icons) {
      const [path, id] = use.getAttribute('href').split('#');
      assert.ok(read(path).includes('id="' + id + '"'), 'Missing ' + path + '#' + id);
    }
  };
  await click('[data-arrival=enter]');
  await register(game);
  checkArt();
  find('.map-stage.day');
  await click('[data-action=map-layer][data-id="1"]');
  checkArt();
  for (const page of ['town','board','map']) {
    await click('[data-action=nav][data-id=' + page + ']');
    checkArt();
  }
  await click('.lodge-clock');
  for (let i = 0; i < 5 && state().minute < 1200; i++) await click('[data-action=advance]');
  find('.map-stage.night');
  assert.equal(find('.lodge-clock use').getAttribute('href'), 'assets/field.svg#moon');
});

test('a promotion in the journal opens the earned upgrade and clears the point badge after spending', async t => {
  const setup = await launch(t);
  await setup.click('[data-arrival=enter]');
  await register(setup);
  const almost = setup.state();
  almost.survivors[0].xp = 5;
  const { click, find, state, window } = await launch(t, { save: JSON.stringify(almost) });
  await click('[data-arrival=enter]');
  await click('.hud-item.resource');
  assert.equal(find('.shelter-status progress').value, almost.colony.shelter);
  assert.match(find('.upkeep-result').textContent, /Covered/);
  await click('[data-action=close]');
  await click('[data-action=nav][data-id=board]');
  await click('[data-action=mission][data-id=pantry]');
  await click('[data-action=join]');
  await click('.drawer [data-action=clock]');
  await click('[data-action=advance]');
  await click('[data-action=advance]');
  assert.match(find('.report-receipt .promotion').textContent, /Kit reached level 2/);
  find('.nav-item[data-id=survivors] .lodge-badge');
  await click('.drawer [data-action=my-character]');
  assert.equal(find('.crew-xp progress').value, 0);
  await click('[data-action=upgrade][data-id=Dexterity]');
  assert.equal(state().survivors[0].stats.Dexterity, 2.25);
  assert.equal(state().survivors[0].points, 0);
  assert.equal(window.document.querySelector('.nav-item[data-id=survivors] .lodge-badge'), null);
});

test('Enter on a job selects it without committing the register', async t => {
  const { window, find, click, state } = await launch(t);
  await click('[data-arrival=enter]');
  const name = find('#survivor-name');
  name.value = 'Bo';
  name.dispatchEvent(new window.Event('input', { bubbles:true }));
  const enter = () => new window.KeyboardEvent('keydown', { key:'Enter', cancelable:true, bubbles:true });
  assert.equal(name.dispatchEvent(enter()), false);
  assert.equal(window.document.activeElement, find('[name=background]:checked'));
  assert.equal(find('[name=background][value=guide]').dispatchEvent(enter()), false);
  assert.equal(find('[name=background]:checked').value, 'guide');
  assert.equal(state().survivors.length, 0);
  await click('[form=survivor-form]');
  assert.equal(state().survivors[0].background, 'guide');
});

test('a role changes the preview, the clock keeps keyboard focus, and a confirmed delivery explains its benefit', async t => {
  const sounds = [];
  const game = await launch(t, { sounds });
  const { find, click, state, window } = game;
  await click('[data-arrival=enter]');
  await register(game);
  await click('.map-pin.objective');
  assert.equal(find('.drawer-foot [data-action=mission]').dataset.id, 'cistern');
  await click('.drawer-foot [data-action=mission]');
  await click('[data-action=role][data-id=water1]');
  await click('[data-action=join]');
  assert.equal(find('.shift-ticket.stamped strong').textContent, 'Fold filters');
  await click('.drawer [data-action=clock]');
  assert.match(find('[data-action=advance]').textContent, /departure/);
  await click('[data-action=advance]');
  assert.equal(window.document.activeElement, find('[data-action=advance]'));
  assert.match(find('[data-action=advance]').textContent, /return/);
  await click('[data-action=advance]');
  await click('.drawer [data-action=hub-place][data-id=water]');
  await click('[data-action=hub-command][data-target=water]');
  assert.match(find('.delivery-receipt').textContent,/Covers 1 supply tonight/);
  assert.equal(window.ColonyEngine.upkeep(state()).due, 1);
  assert.deepEqual(sounds.filter(c => ['checkin','join','depart','reward','water'].includes(c)),
    ['checkin','join','depart','reward','water']);
  await click('.delivery-receipt [data-id=board]');
  await click('[data-action=mission][data-id=depot]');
  for (const role of ['repair','route']) {
    await click('[data-action=role][data-id='+role+']');
    const s = state();
    const odds = window.ColonyEngine.forecast(s,'depot',s.survivors[0].id,role).checks[0].odds;
    assert.equal(find('.forecast-check meter').value, odds);
    assert.equal(find('.role-options .selected').dataset.id,role);
  }
});

test('a rejected pledge plays an error without a signed ticket or success cue', async t => {
  const sounds = [];
  const game = await launch(t, { sounds });
  const { click, window, state, find } = game;
  await click('[data-arrival=enter]');
  await register(game);
  await click('.shift-cue');
  const act = window.ColonyStore.act;
  window.ColonyStore.act = async () => { throw Error('Disconnected'); };
  await click('[data-action=join]');
  assert.equal(sounds.at(-1), 'error');
  assert.equal(sounds.includes('join'), false);
  assert.equal(window.document.querySelector('.shift-ticket'), null);
  assert.match(find('[role=alert]').textContent, /Disconnected/);
  assert.deepEqual(state().runs, {});
  window.ColonyStore.act = act;
  await click('[data-action=join]');
  find('.shift-ticket');
  assert.equal(sounds.filter(c => c==='join').length,1);
});

test('county pin opens a costed raid, persists one pledge across reload and returns the correct journal receipt', async t => {
  const setup = await launch(t);
  const E = setup.window.ColonyEngine;
  const colony = E.apply(E.create({ now, seed: 1 }), {
    type: 'createSurvivor', playerId: 'ava', name: 'Ava', background: 'guide', strength: 'Intelligence',
  }, now);
  colony.survivors[0].items.push('County field kit');
  colony.survivors[0].kitUses = 2;
  colony.colony.town.favors = 1;
  const game = await launch(t, { save: JSON.stringify(colony) });
  await game.click('[data-arrival=enter]');
  await game.click('[data-action=map-layer][data-id="1"]');
  await game.click('.raid-pin');
  await game.click('.raid-site[data-id=bandit-0]');
  assert.match(game.find('.raid-forecast').textContent, /33%/);
  assert.equal(game.state().colony.supplies, 7);
  await game.click('[data-action=raid-start]');
  assert.equal(game.state().colony.supplies, 6);
  assert.equal(game.find('[data-action=raid-pledge]').disabled, true);
  await game.click('[data-action=raid-gear]');
  await game.click('[data-action=raid-favor]');
  assert.match(game.find('.raid-forecast').textContent, /100%/);
  assert.equal(game.find('[data-action=raid-skip]').disabled, true);
  await game.click('[data-action=raid-pledge]');
  const back = await launch(t, { save: game.saved() });
  await back.click('[data-arrival=enter]');
  await back.click('.outbound');
  assert.equal(back.find('[data-action=raid-favor]').getAttribute('aria-pressed'), 'true');
  assert.equal(back.state().colony.town.raid.crew.length, 1);
  await back.click('[data-action=raid-skip]');
  assert.match(back.find('.report-seal').textContent, /Raid won/);
  assert.equal(back.state().colony.supplies, 10);
  assert.equal(back.state().survivors[0].kitUses, 1);
});

test('incoming raid opens a defense, then a loss links directly to the broken depot', async t => {
  const setup = await launch(t);
  const E = setup.window.ColonyEngine;
  const colony = E.apply(E.create({ now, seed: 1 }), {
    type: 'createSurvivor', playerId: 'ava', name: 'Ava', background: 'guide', strength: 'Intelligence',
  }, now);
  colony.colony.awareness = 4;
  colony.survivors[0].salvage = 2;
  const game = await launch(t, { save: JSON.stringify(colony) });
  await game.click('[data-arrival=enter]');
  assert.match(game.find('.alarm').textContent, /Defend the motel/);
  await game.click('.alarm');
  await game.click('[data-action=raid-pledge]');
  assert.equal(game.state().colony.town.defense.crew.length, 1);
  await game.click('[data-action=raid-withdraw]');
  await game.click('[data-action=raid-skip]');
  assert.match(game.find('.report-seal').textContent, /Failure/);
  await game.click('.drawer [data-action=hub-place][data-id=depot]');
  await game.click('[data-id=repair][data-target="depot/personal"]');
  assert.equal(game.state().colony.town.damage.depot.paid, 1);
});

test('Night Line plays through the Board, resumes a choice after reload, and keeps the ending in the Journal',async t=>{
  const game=await launch(t);
  const E=game.window.ColonyEngine;
  const s=E.apply(E.create({seed:1550,now}),{type:'createSurvivor',playerId:'kit',name:'Kit',background:'guide',strength:'Intelligence'},now);
  const first=await launch(t,{save:JSON.stringify(s)});
  await first.click('[data-arrival=enter]');
  await first.click('[data-action=nav][data-id=board]');
  await first.click('[data-action=requests]');
  assert.equal(first.window.document.querySelectorAll('.request-slip').length,3);
  await first.click('[data-action=request-board][data-id=field]');
  await first.click('.line-desk [data-action=line]');
  assert.equal(first.find('.line-print h3').textContent,'The lunch pail');
  await first.click('.line-job');
  await first.click('[data-action=join]');
  await first.click('.drawer [data-action=clock]');
  await first.click('[data-action=advance]');
  await first.click('[data-action=advance]');
  assert.match(first.find('.report-story').textContent,/stranded road crew/);
  await first.click('.drawer [data-action=line]');
  assert.equal(first.window.document.querySelectorAll('.line-job').length,2);
  const second=await launch(t,{save:first.saved()});
  await second.click('[data-arrival=enter]');
  await second.click('[data-action=nav][data-id=board]');
  await second.click('.line-desk [data-action=line]');
  await second.click('.line-job[data-id=line-lunchpail-2]');
  await second.click('[data-action=join]');
  await second.click('.drawer [data-action=clock]');
  await second.click('[data-action=advance]');
  await second.click('[data-action=advance]');
  await second.click('.drawer [data-action=postcard]');
  assert.match(second.find('.line-ending p').textContent,/eleven men/);
  assert.equal(second.window.document.querySelectorAll('.line-ending').length,1);
  await second.click('[data-action=close]');
  await second.click('[data-action=nav][data-id=journal]');
  await second.click('.album-link');
  await second.click('.line-photo[data-id=lunchpail]');
  assert.equal(second.window.document.querySelectorAll('.line-stamps .stamped').length,1);
  assert.equal(second.state().colony.line.channels[0].cleared,1);
});

test('the office puzzle uses local turns, keyboard focus and only commits an actual connection',async t=>{
  const game=await launch(t);
  const {click,find,state,window}=game;
  await click('[data-arrival=enter]');
  await register(game);
  await click('[data-action=nav][data-id=board]');
  await click('.line-desk [data-action=line]');
  await click('.drawer [data-action=patch]');
  assert.equal(find('[data-action=patch-submit]').disabled,true);
  const tile='[data-action=patch-turn][data-id="0"]';
  const initial=find(tile).getAttribute('aria-label');
  await click(tile);
  assert.equal(window.document.activeElement,find(tile));
  assert.notEqual(find(tile).getAttribute('aria-label'),initial);
  assert.equal(state().survivors[0].patch,undefined);
  await click('[data-action=patch-reset]');
  assert.equal(find(tile).getAttribute('aria-label'),initial);
  for(let i=0;i<9&&find('[data-action=patch-submit]').disabled;i++)await click('[data-action=patch-hint]');
  assert.equal(find('.patch-counter').textContent,'All lines lit');
  await click('[data-action=patch-submit]');
  assert.equal(state().survivors[0].patch.solved,1);
  assert.equal(state().survivors[0].salvage,1);
  assert.equal(find('[data-action=patch-submit]').disabled,true);
  assert.match(find('.patch-heading').textContent,/Board 2/);
});
