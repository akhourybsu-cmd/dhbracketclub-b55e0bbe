import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';

for (const part of 'calendar county world pace loot shop raid-puzzles raids calls line requests patch engine'.split(' ')) {
  await import('../supabase/functions/_shared/vacancy-' + part + '.js');
}
const { ColonyEngine: E, ColonyCalendar, VacancyCounty, VacancyLine } = globalThis;
const act = (s, type, playerId, data) => E.apply(s, { type, playerId, ...data }, s.syncedAt);
const join = (s, id, missionId) => act(s, 'join', id, { missionId });
const nav = id => '.nav-item[data-id=' + id + ']';
const card = id => '.crew-pass[data-id=' + id + ']';
const filter = id => '[data-action=crew-filter][data-id=' + id + ']';
function crew(start = now) {
  let s = E.create({ now: start, seed: 1550 });
  for (const [id, name] of [['a','Ava'],['b','Bea'],['c','Cole'],['d','Dale'],['e','Eli']]) {
    s = act(s, 'createSurvivor', id, { name, background:'guide', strength:'Intelligence' });
  }
  return s;
}
async function open(t, s, member='a') {
  const game = await launch(t, { save:JSON.stringify(s), member });
  await game.click('[data-arrival=enter]');
  await game.click(nav('survivors'));
  return game;
}

test('the whole club roster distinguishes pending, working, assisting, free and depleted survivors', async t => {
  let s = join(crew(), 'a', 'garden');
  s = E.sync(s, now+3*60000);
  s = act(join(s,'b','depot'), 'assist','c',{ missionId:'depot' });
  s.survivors[3].energy = 0.75;
  s.survivors[4].health = 1;
  const game = await open(t,s);
  const { click, find, advance, window } = game;
  const ids = () => Array.from(window.document.querySelectorAll('.crew-pass'), b => b.dataset.id);
  const info = id => find(card(id)).textContent;
  assert.equal(ids().length, 5);
  assert.match(info('a'), /On shift.*Courtyard.*Finishes 9:11 AM · 8 min left/);
  assert.match(info('b'), /Signed up.*Motel → County depot.*Departs 9:33 AM.*Due back 11:33 AM/);
  assert.match(info('c'), /Camp assist.*Motel.*Starts 9:33 AM.*Finishes 11:33 AM/);
  assert.match(info('d'), /Low energy.*Refill 12:00 PM/);
  assert.match(info('e'), /Free now/);
  await click(filter('free'));
  assert.deepEqual(ids(), ['e']);
  await click(filter('off'));
  assert.deepEqual(ids(), ['d']);
  await click(filter('busy'));
  assert.deepEqual(ids(), ['a','b','c']);
  await click('[data-action=crew-layout]');
  await advance(s.runs.depot.departsAt);
  assert.deepEqual(ids(), ['b','c']);
  assert.match(info('b'), /On shiftCounty depot/);
  assert.match(info('c'), /Camp assistMotel/);
  assert.equal(find(filter('busy')).getAttribute('aria-pressed'), 'true');
  await advance(s.runs.depot.endsAt);
  assert.deepEqual(ids(), []);
  await click('.empty-card [data-action=crew-filter]');
  assert.equal(ids().length, 5);
  await advance(E.nextRefill(s.minute,s));
  assert.match(info('d'), /Free now/);
  assert.equal(window.document.querySelectorAll('.duty-row').length,5);
});

test('crew kit follows the register key and the next shift changes with club time', async t => {
  let s = join(crew(), 'b', 'garden');
  s = E.sync(s,now+3*60000);
  s = join(s,'c','depot');
  const { click, find, advance } = await open(t,s);
  const key = 'Key '+s.survivors[1].keyNo;
  assert.equal(find(card('b')+' .kit-tag').textContent,key);
  assert.equal(find('.crew-call').dataset.id,'garden');
  await click(card('b'));
  assert.equal(find('.crew-id .kit-tag').textContent,key);
  await click('.drawer-close');
  await click('[data-action=crew-layout]');
  await advance(s.runs.garden.endsAt);
  assert.equal(find('.crew-call').dataset.id,'depot');
  await click('.crew-call');
  assert.equal(find('.drawer').dataset.item,'depot');
});

test('the clock and profiles link to the saved assignment and keep the camp assistant out of the field', async t => {
  const s = act(join(crew(),'a','depot'), 'assist','b',{ missionId:'depot' });
  const { click, find, window, advance, state } = await open(t,s,'b');
  await click(card('b'));
  assert.match(find('.crew-post').textContent,/Motel.*Wrap the battery at camp/);
  await click('.drawer-foot [data-action=mission]');
  await click('.crew-list [data-action=character][data-id=a]');
  assert.match(find('.crew-post').textContent,/Test the battery/);
  await click('.drawer-close');
  await click('.crew-desk [data-action=clock]');
  assert.match(find('.clock-shift').textContent,/Ava, Bea \(camp assist\).*Departs 9:30 AM · Returns 11:30 AM/);
  await click('.clock-shift button');
  assert.equal(find('.drawer').dataset.item,'depot');
  await click('.drawer-close');
  await click(nav('map'));
  assert.match(find('.shift-cue').textContent,/Camp assist.*Ends 11:30 AM/);
  await click('[data-action=map-layer][data-id="1"]');
  const depot = '.map-pin[data-id="County depot"]';
  assert.equal(find(depot+' b').textContent,'1');
  assert.ok(!window.document.querySelector(depot+'.my-crew'));
  await advance(s.runs.depot.departsAt);
  assert.match(find(depot).getAttribute('aria-label'),/1 working/);
  await click(nav('town'));
  await click('.main-view [data-action=mission][data-id=depot]');
  assert.match(find('.shift-ticket').textContent,/Camp assist/);
  assert.equal(state().runs.depot.assistants.length,1);
});

test('a full crew still has room for a camp assist and the board shows the correct cost', async t => {
  const s = join(join(crew(),'a','depot'),'b','depot');
  s.survivors[2].energy=1;
  const { click, find, state } = await open(t,s,'c');
  await click(nav('board'));
  const slip = '.board-view .mission-row.enlisting[data-id=depot]';
  assert.match(find(slip).textContent,/County depot.*Assist at camp/);
  assert.equal(find(slip+' .mission-price').textContent,'1');
  await click(slip);
  await click('[data-action=assist]');
  assert.deepEqual(state().runs.depot.assistants,['c']);
  await click('.drawer-close');
  await click(nav('survivors'));
  assert.match(find(card('c')).textContent, /Camp assist.*Energy 0\/4.*Energy refills 12:00 PM/);
  await click(card('c'));
  await click('.drawer-foot [data-action=mission]');
  await click('[data-action=leave]');
  assert.equal(state().runs.depot.assistants.length,0);
  assert.match(find(card('c')).textContent,/Free now/);
});

test('an understaffed crew shows its minimum and drops out of the schedule on cancellation', async t => {
  const initial=crew();
  const s=E.apply(initial,E.station(initial,'b','pump','intake').action,initial.syncedAt);
  const { click, find, advance, window } = await open(t,s);
  assert.match(find(card('b')).textContent,/Needs 1 more to leave/);
  await click('.lodge-clock');
  assert.match(find('.clock-shift').textContent,/Needs 1 more/);
  await advance(s.runs.pump.departsAt);
  assert.ok(!window.document.querySelector('.clock-shift'));
  await click('.drawer-close');
  assert.match(find(card('b')).textContent,/Free now.*Energy 4\/4/);
});

test('a raid, a watch and a routine job share one chronological schedule with separate release times', async t => {
  let s=act(crew(),'raid','b',{verb:'launch',target:'bandit-0'});
  s.colony.awareness=4;
  s=E.sync(s,now);
  const { defense, raid } = s.colony.town;
  s=act(s,'raid','c',{verb:'pledge',target:defense.id,stat:'Composure'});
  s=join(s,'a','pantry');
  const game=await open(t,s,'b');
  const { click, find, advance, window }=game;
  assert.ok(find(card('b')).textContent.includes(raid.place));
  assert.match(find(card('b')).textContent,/Raiding.*Raid ends 10:00 AM/);
  assert.match(find(card('c')).textContent,/On watch.*Motel gate.*Watch ends 3:00 PM/);
  await click('.lodge-clock');
  assert.deepEqual(Array.from(window.document.querySelectorAll('.clock-shift button'),b=>b.dataset.id),['pantry',raid.id,defense.id]);
  await click('.clock-shift [data-id="'+defense.id+'"]');
  await click('.raid-person[data-id=c]');
  assert.match(find('.crew-id').textContent,/Motel gate/);
  await click('.drawer-foot [data-action=raids]');
  assert.equal(find('.drawer').dataset.item,defense.id);
  await click('.drawer-close');
  await advance(raid.endsAt);
  assert.match(find(card('b')).textContent,/Free now/);
  assert.match(find(card('c')).textContent,/On watch/);
});

test('overnight returns keep the day, member names are escaped and an old save retains the original time', async t => {
  let s=crew();
  s.minute=23*60;
  s.survivors[1].name='<img src=x onerror=boom>';
  s=join(s,'b','ferry');
  const run=s.runs.ferry;
  delete run.pace;
  const { find, click, advance, window } = await open(t,s);
  assert.match(find(card('b')).textContent,/Due back Day 2 · 1:45 AM/);
  await click('.lodge-clock');
  assert.ok(find('.clock-shift').textContent.includes(s.survivors[1].name));
  assert.ok(!window.document.querySelector('.clock-shift img,.crew-pass img'));
  await advance(run.departsAt);
  assert.match(find('.clock-shift').textContent,/Returns Day 2 · 1:45 AM/);
});

test('the club clock follows spring daylight saving while countdowns measure elapsed time', async t => {
  const start=Date.UTC(2026,2,8,6,15);
  let s=crew(start);
  ColonyCalendar.attach(s,'America/New_York',start);
  s=join(s,'b','depot');
  const { find, advance }=await open(t,s);
  assert.match(find(card('b')).textContent,/Departs 1:45 AM.*Due back 4:45 AM · 2h 30m left/);
  await advance(s.runs.depot.departsAt);
  assert.match(find(card('b')).textContent,/Due back 4:45 AM · 2h left/);
});

test('rescue deadlines and successor eligibility are never described as a shift finish', async t => {
  let s=crew();
  Object.assign(s.survivors[1],{condition:'Stranded',rescueBy:s.minute+240});
  Object.assign(s.survivors[2],{condition:'Lost',successorAt:s.minute+1});
  s=join(s,'a','rescue');
  const { find, advance, click }=await open(t,s);
  assert.match(find(card('b')).textContent,/Stranded.*Pumping station.*Rescue by 1:00 PM/);
  assert.match(find(card('c')).textContent,/Lost.*Successor from 9:01 AM/);
  assert.match(find(card('b')).textContent,/Ava signed up/);
  assert.match(find(card('a')).textContent,/Bring Bea home/);
  await advance(s.runs.rescue.departsAt);
  assert.match(find(card('b')).textContent,/Ava is on the way.*Rescue due/);
  assert.match(find(card('c')).textContent,/Successor available/);
  await click(card('b'));
  assert.equal(find('.drawer-foot [data-action=mission]').dataset.id,'rescue');
  await advance(s.runs.rescue.endsAt);
  assert.match(find('.crew-id').textContent,/Free now/);
});

test('county and Night Line crews list the actual site and open the right job', async t => {
  let s=crew();
  const f=VacancyCounty[0];
  const lead='lead-'+f.id;
  s.colony.town.leads[lead]=s.minute+180;
  s=join(s,'a',lead);
  const job=VacancyLine.jobs(s.colony.line.channels[0].call)[0];
  s=join(s,'b',job.id);
  const { find, click }=await open(t,s);
  assert.ok(find(card('a')).textContent.includes(f.place));
  assert.ok(find(card('b')).textContent.includes(job.location));
  await click(card('b'));
  await click('.drawer-foot [data-action=mission]');
  assert.equal(find('.drawer').dataset.item,job.id);
  assert.ok(find('.drawer-head').textContent.includes(job.location));
});
