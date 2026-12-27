import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now, read } from './vacancy-host.mjs';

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
  assert.match(find('.arrival-hint').textContent, /working while you’re away/i);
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

test('first shift, continue, report and water donation use the saved club colony', async t => {
  const game = await launch(t);
  await game.click('[data-arrival=enter]');
  await register(game);
  await game.click('.shift-cue');
  await game.click('[data-action=role][data-id=water1]');
  await game.click('[data-action=join]');
  assert.equal(game.state().runs.cistern.crew[0].role, 'water1');
  const { find, click, state, advance, openReport } = await launch(t, { save: game.saved() });
  assert.match(find('.arrival-save').textContent, /Kit/);
  await click('[data-arrival=enter]');
  assert.equal(state().survivors.length, 1);
  assert.equal(find('.shift-cue').dataset.action, 'mission');
  await click('.shift-cue');
  await advance();
  assert.equal(state().runs.cistern.phase, 'active');
  await advance();
  await openReport();
  assert.equal(state().reports[0].missionId, 'cistern');
  assert.match(find('.drawer').textContent, /boy wakes to the smell of soup/);
  assert.equal(state().survivors[0].goods.water, 1);
  await click('.drawer [data-action=hub-place][data-id=water]');
  await click('[data-action=hub-command][data-id=give][data-target=water]');
  assert.equal(state().survivors[0].goods.water, 0);
  assert.equal(state().colony.town.stock.water, 1);
});

test('the motel menu returns to the title and back to the same tab, with a host exit in both places', async t => {
  const game = await launch(t);
  const { find, click, saved, window } = game;
  await click('[data-arrival=enter]');
  await register(game);
  await click('[data-action=nav][data-id=journal]');
  const before = saved();
  const exits = [];
  window.parent.postMessage = ({ source, op }, origin) => exits.push([source, op, origin]);
  await click('.lodge-menu');
  assert.equal(find('#drawer-title').textContent, 'Game menu');
  await click('[data-panel=game-menu] [data-action=guide]');
  await click('[data-action=panel-back]');
  await click('[data-panel=game-menu] .drawer-foot [data-action=close]');
  assert.equal(window.document.activeElement, find('.lodge-menu'));
  await click('.lodge-menu');
  await click('[data-panel=game-menu] [data-vacancy-exit]');
  await click('[data-action=title]');
  assert.ok(find('#app').hidden);
  assert.equal(find('#arrival').hidden, false);
  await click('.arrival-exit');
  assert.deepEqual(exits, Array(2).fill(['vacancy-client', 'exit', window.location.origin]));
  await click('[data-arrival=enter]');
  assert.equal(find('[data-action=nav][aria-current=page]').dataset.id, 'journal');
  assert.equal(saved(), before);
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

for (const mode of ['club', 'local', '']) {
  test('a standalone Vacancy page cannot open a colony with mode=' + mode, async t => {
    const { find, saved, window } = await launch(t, { mode, hosted: false });
    assert.ok(find('#arrival').hidden);
    assert.equal(find('#app [data-vacancy-exit]').getAttribute('href'), '/dh-games');
    assert.match(find('#app').textContent, /DH Games/);
    assert.equal(saved(), null);
    assert.equal(window.document.querySelector('[data-action=reset-broken]'), null);
  });
}

test('another tab registering during the intro changes the next step without losing the save', async t => {
  const { find, click, window, saved, refresh } = await launch(t);
  await click('[data-arrival=intro]');
  await click('[data-arrival=next]');
  const other = await launch(t);
  await other.click('[data-arrival=enter]');
  await register(other);
  await refresh(other.saved());
  assert.ok(find('#app').hidden);
  await click('[data-arrival=enter]');
  assert.equal(window.document.getElementById('survivor-form'), null);
  assert.match(find('.actor-summary').textContent, /Kit/);
  assert.equal(saved(), other.saved());
});

test('a newcomer gets a different playable first shift when the cistern crew is already away', async t => {
  const game = await launch(t);
  await game.click('[data-arrival=enter]');
  await register(game);
  await game.click('.shift-cue');
  await game.click('[data-action=join]');
  await game.advance();
  const { find, click, state, window } = await launch(t, { save: game.saved(), member: 'jo' });
  await click('[data-arrival=enter]');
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
  await game.click('.drawer-close');
  await game.click('.lodge-clock');
  await game.advance();
  assert.equal(game.find('.clock-shift progress').value, 1);
  const { find, click, state, window, advance, openReport } = await launch(t, { save: game.saved() });
  await click('[data-arrival=enter]');
  assert.equal(find('.shift-cue progress').value, 1);
  assert.equal(find('.map-pin.my-crew').dataset.id, 'Courtyard');
  await click('.shift-cue');
  await advance();
  await openReport();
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
  await game.advance(1200);
  find('.map-stage.night');
  assert.equal(find('.lodge-clock use').getAttribute('href'), 'assets/field.svg#moon');
});

test('a promotion in the journal opens the earned upgrade and clears the point badge after spending', async t => {
  const setup = await launch(t);
  await setup.click('[data-arrival=enter]');
  await register(setup);
  const almost = setup.state();
  almost.survivors[0].xp = 5;
  const { click, find, state, window, advance, openReport } = await launch(t, { save: JSON.stringify(almost) });
  await click('[data-arrival=enter]');
  await click('.hud-item.resource');
  assert.equal(find('.shelter-status progress').value, almost.colony.shelter);
  assert.match(find('.upkeep-result').textContent, /Covered/);
  await click('[data-action=close]');
  await click('[data-action=nav][data-id=board]');
  await click('[data-action=mission][data-id=pantry]');
  await click('[data-action=join]');
  await advance();
  await advance();
  assert.match(find('.report-story').textContent,/pantry|flour/);
  assert.equal(window.document.querySelector('[data-moment=promotion]'),null);
  await click('.drawer-close');
  await click('[data-reward=dismiss]');
  await openReport();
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
  await click('.drawer-close');
  await click('.lodge-clock');
  assert.equal(window.document.querySelector('[data-action=advance]'), null);
  assert.match(find('.clock-shift').textContent, /Departs/);
  find('.drawer-close').focus();
  await game.advance();
  assert.equal(window.document.activeElement, find('.drawer-close'));
  assert.match(find('.clock-shift').textContent, /Returns/);
  await game.advance();
  await game.openReport();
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
  assert.equal(game.window.document.querySelector('[data-action=raid-skip]'), null);
  await game.click('[data-action=raid-pledge]');
  const back = await launch(t, { save: game.saved() });
  await back.click('[data-arrival=enter]');
  await back.click('.outbound');
  assert.equal(back.find('[data-action=raid-favor]').getAttribute('aria-pressed'), 'true');
  assert.equal(back.state().colony.town.raid.crew.length, 1);
  await back.advance(back.state().colony.town.raid.endsAt);
  assert.match(back.find('.report-seal').textContent, /Raid won/);
  assert.equal(back.state().colony.supplies, 10);
  assert.equal(back.state().survivors[0].kitUses, 1);
  await back.click('.drawer-close');
  assert.match(back.find('[data-moment=raid]').textContent,/Raid won.*\+4 shared supplies/);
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
  await game.advance(game.state().colony.town.defense.endsAt);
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
  await first.advance();
  await first.advance();
  await first.openReport();
  assert.match(first.find('.report-story').textContent,/stranded road crew/);
  await first.click('.drawer [data-action=line]');
  assert.equal(first.window.document.querySelectorAll('.line-job').length,2);
  const second=await launch(t,{save:first.saved()});
  await second.click('[data-arrival=enter]');
  await second.click('[data-action=nav][data-id=board]');
  await second.click('.line-desk [data-action=line]');
  await second.click('.line-job[data-id=line-lunchpail-2]');
  await second.click('[data-action=join]');
  await second.advance();
  await second.advance();
  assert.match(second.find('[data-moment=postcard]').textContent,/New postcard/);
  await second.openReport();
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
  const once=find(tile).getAttribute('aria-label');
  assert.notEqual(once,initial);
  for(let i=0;i<4;i++)await click(tile);
  assert.equal(find(tile).getAttribute('aria-label'),once);
  assert.equal(state().survivors[0].patch,undefined);
  await click('[data-action=patch-reset]');
  assert.equal(find(tile).getAttribute('aria-label'),initial);
  for(let i=0;i<8;i++)await click(tile);
  for(let i=0;i<9&&find('[data-action=patch-submit]').disabled;i++)await click('[data-action=patch-hint]');
  assert.equal(find('.patch-counter').textContent,'All lines lit');
  await click('[data-action=patch-submit]');
  assert.match(find('[data-moment=switchboard]').textContent,/Lines connected.*\+1 scrap/);
  assert.equal(state().survivors[0].patch.solved,1);
  assert.equal(state().survivors[0].salvage,1);
  assert.equal(find('[data-action=patch-submit]').disabled,true);
  assert.match(find('.patch-heading').textContent,/Board 2/);
});

test('a route can switch puzzles without losing moves and locks just one bonus into the saved roll',async t=>{
  const game=await launch(t);
  const {click,find,state,window}=game;
  const action=(name,id)=>click('.drawer [data-action=raid-'+name+']'+(id===undefined?'':'[data-id="'+id+'"]'));
  await click('[data-arrival=enter]');
  await register(game);
  await click('.watch-ticket');
  await click('.raid-site[data-id=bandit-0]');
  await action('start');
  const base=state().colony.town.raid;
  await action('open');
  await action('explore',0);
  const trip=state().colony.town.raid.trails[0];
  assert.equal(trip.route,0);
  assert.equal(trip.points,undefined);
  await action('choice',0);
  const title=find('#drawer-title').textContent;
  await action('puzzle','hint');
  await click('.rp-suggest');
  const first=find('.rp-grid').innerHTML;
  await action('open');
  await action('choice',1);
  assert.notEqual(find('#drawer-title').textContent,title);
  await action('open');
  await action('choice',0);
  assert.equal(find('.rp-grid').innerHTML,first);
  for(let n=0;find('[data-action=raid-submit]').disabled;n++){
    assert.ok(n<10);
    await action('puzzle','hint');
    await click('.rp-suggest');
  }
  assert.equal(state().colony.town.raid.trails[0].choice,undefined);
  await action('submit');
  assert.match(find('.trail-finish').textContent,/\+2 crew points/);
  assert.match(find('.trail-bonus').textContent,/Still needed · Haul, Goodwill/);
  await action('back');
  assert.match(find('.raid-roster').textContent,/Side route \+2/);
  await action('open');
  assert.equal(window.document.querySelector('[data-action=raid-choice]'),null);
  await game.advance(base.endsAt);
  const r=state().reports[0];
  assert.equal(r.raidResult.points,base.crew[0].points+2);
  assert.equal(window.document.querySelectorAll('.trail-dice .pip').length,r.raidResult.roll);
  assert.match(find('.trail-receipt').textContent,/Kit/);
});

test('a defense deadline can arrive in the middle of a puzzle without granting a bonus or blocking the report',async t=>{
  const first=await launch(t);
  await first.click('[data-arrival=enter]');
  await register(first);
  const save=first.state();
  save.colony.awareness=4;
  const game=await launch(t,{save:JSON.stringify(first.window.ColonyEngine.sync(save,now))});
  const {click,find,state}=game;
  await click('[data-arrival=enter]');
  await click('.alarm');
  await click('[data-action=raid-pledge]');
  await click('.drawer [data-action=raid-open]');
  await click('[data-action=raid-explore][data-id="2"]');
  await click('[data-action=raid-choice][data-id="0"]');
  await click('[data-action=raid-puzzle][data-id="hint"]');
  const watch=state().colony.town.defense;
  await game.advance(watch.endsAt);
  assert.equal(find('.drawer').dataset.panel,'report');
  assert.equal(state().reports[0].eventId,watch.id);
  assert.deepEqual(state().reports[0].raidResult.trails,[]);
});

test('Fix one tile explains changing power, marks the corrected tile, and never charges for help', async t => {
  const game = await launch(t);
  const { click, find, window, state, saved, advance } = game;
  await click('[data-arrival=enter]');
  await register(game);
  const start = saved();
  await click('.lodge-clock');
  await click('[data-action=patch]');
  const hint = '[data-action=patch-hint]';
  const reset = '[data-action=patch-reset]';
  const turn = i => click('[data-action=patch-turn][data-id="' + i + '"]');
  assert.equal(find(hint).textContent, 'Fix one tile');
  assert.match(find('.patch-pay').textContent, /Free fixes/);
  await click(hint);
  assert.equal(find('.traced').dataset.id, '1');
  assert.match(find('.patch-guide').textContent, /Row 1, column 2 fixed. 2 more sockets lit/);
  await click(reset);
  await turn(4);
  await click(hint);
  assert.match(find('.patch-guide').textContent, /A lit wire needed turning/);
  await click(reset);
  for (const i of [3, 3, 3, 4]) await turn(i);
  assert.equal(find('.patch-counter').textContent, '3 / 9 lit');
  await click(hint);
  assert.equal(find('.patch-counter').textContent, '2 / 9 lit');
  assert.match(find('.patch-guide').textContent, /Row 2, column 2 fixed. Reconnect the dark branch/);
  assert.equal(find('.traced').dataset.id, '4');
  assert.equal(saved(), start);
  await advance(state().minute + 1);
  assert.equal(find('.traced').dataset.id, '4');
  await turn(0);
  assert.equal(window.document.querySelector('.traced'), null);
  await click(reset);
  assert.match(find('.patch-guide').textContent, /Tap wires/);
  for (let k = 0; k < 9 && !find(hint).disabled; k++) await click(hint);
  assert.equal(window.document.activeElement, find('[data-action=patch-submit]'));
  assert.match(find('.patch-guide').textContent, /Press Connect/);
  const p = () => state().survivors[0];
  const before = p();
  await click('[data-action=patch-submit]');
  assert.equal(p().energy, before.energy);
  assert.equal(p().salvage, before.salvage + 1);
  assert.equal(window.document.querySelector('.traced'), null);
  await click('.drawer-foot [data-action=clock]');
  assert.equal(find('.drawer').dataset.panel, 'clock');
});

test('the journal distinguishes clearing a notoriety mark from gaining one on the same raid', async t => {
  const game = await launch(t);
  const { click, state, refresh, openReport, window } = game;
  await click('[data-arrival=enter]');
  await register(game);
  const s = state();
  s.reports.unshift({
    id: 'return', title: 'Carbon Copy', missionId: 'raid', outcome: 'Failure', minute: s.minute,
    crew: ['Kit'], story: 'The gate stays shut.', tokens: ['Notoriety +1', 'Kit · Notoriety −1'],
  });
  await refresh(JSON.stringify(s));
  await openReport();
  const tokens = window.document.querySelectorAll('.report-receipt .token');
  assert.equal(tokens.length, 2);
  assert.ok(tokens[0].classList.contains('warning'));
  assert.ok(!tokens[1].classList.contains('warning'));
});
