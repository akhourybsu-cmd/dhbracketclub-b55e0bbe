import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyStays: G, VacancyStaff: A, ColonyCalendar: C } = globalThis;
const send = (s, type, playerId, action) => E.apply(s, { type, playerId, ...action }, s.syncedAt);
const sign = (s, target, playerId='a') => send(s, 'stays', playerId, { op:'sign', target });
const staff = (s, op, target, playerId='b') => send(s, 'staff', playerId, { op, target });
const join = (s, missionId, who='a') => send(s, 'join', who, { missionId });
const until = (s, minute) => E.sync(s, s.syncedAt + (minute - s.minute) * 60000);
const finish = (s, id) => until(s, s.runs[id].endsAt);
const tomorrow = s => until(s, C.next(s.minute, s, 1440));

function hotel(start=now) {
  let s = E.create({ now:start, seed:1550 });
  C.attach(s, 'America/New_York', start);
  for (const id of ['a','b']) {
    s = send(s, 'createSurvivor', id, {
      name:id==='a' ? 'Alice' : 'Ben', background:'guide', strength:'Charisma',
    });
  }
  s.colony.supplies = 200;
  return s;
}

function staffAtDesk(s, who='b') {
  s.survivors.find(p=>p.id===who).level = 2;
  s = staff(s, 'key', '1', who);
  const person = A.applicants(s, s.survivors.find(p=>p.id===who))[0];
  return staff(s, 'hire', person.id, who);
}

function dispatch(s, who, post) {
  const p = s.survivors.find(p=>p.id===who);
  p.goods.water = 1;
  return staff(s, 'dispatch', JSON.stringify([{ id:p.staff.people[0].id, post, pay:'water', guestId:'quiet-end' }]), who);
}

test('one motel credit per civil day survives a second volunteer, another hire and a reload', () => {
  let s = hotel();
  delete s.stays;
  s = finish(join(join(s, 'cistern'), 'cistern', 'b'), 'cistern');
  assert.equal(s.stays.credits.length, 1);
  assert.ok(s.reports[0].tokens.includes('Guestbook · 1 of 2'));
  s = finish(join(s,'clinic','b'),'clinic');
  assert.equal(s.stays.credits.length, 1);
  assert.throws(() => sign(s,'quiet-end.0'), /twice/);
  s = staffAtDesk(s);
  s = tomorrow(JSON.parse(JSON.stringify(s)));
  s = finish(join(s,'cistern'),'cistern');
  assert.deepEqual(s.stays.credits.map(c => c.date), [1,2]);
  assert.throws(() => sign(s,'quiet-end.2'), /no longer/);
  assert.throws(() => sign(s,'breakfast.0'), /no longer/);
  assert.throws(() => sign(s,'quiet-end.0','visitor'), /own survivor/);
  s = join(s,'ferry');
  assert.throws(() => sign(s,'quiet-end.0'), /free survivor/);
  s = sign(s,'quiet-end.1','b');
  assert.equal(s.reports[0].missionId, 'stays');
  assert.deepEqual(s.reports[0].tokens, ['Folding screen']);
  assert.match(s.reports[0].story, /opens it in the sun/);
  assert.deepEqual(s.stays.signed, [{ id:'quiet-end', choice:1, date:2, by:'Ben', keyNo:s.survivors[1].keyNo }]);
  assert.throws(() => sign(s,'quiet-end.0','b'), /No letter/);
  assert.deepEqual(G.offers(s), {});
  assert.equal(G.current(until(s,s.stays.opens-1)), undefined);
  assert.equal(G.current(until(s,s.stays.opens)).id,'breakfast');
});

test('staff reservations are shared and each distinct paid job stamps the guestbook once', () => {
  let s = staffAtDesk(staffAtDesk(hotel()), 'a');
  s = dispatch(s, 'a', 'stay0');
  assert.deepEqual(Object.keys(G.offers(s)), ['stay1']);
  assert.throws(() => dispatch(s, 'b', 'stay0'));
  s = dispatch(s, 'b', 'stay1');
  const slips={stay0:s.survivors[0].staff.jobs[0].ends,stay1:s.survivors[1].staff.jobs[0].ends};
  assert.deepEqual(s.staff.guestSlips,slips);
  delete s.staff.guestSlips; // Legacy duty already in progress.
  s=E.sync(s,s.syncedAt);
  assert.deepEqual(s.staff.guestSlips,slips);
  const recalled=staff(s,'withdraw',s.survivors[1].staff.jobs[0].token);
  assert.deepEqual(recalled.staff.guestSlips,{stay0:slips.stay0});
  assert.deepEqual(G.offers(s), {});
  assert.equal(s.stays.credits.length, 0);
  assert.equal(G.remaining(s), 0);
  s = until(s, Math.max(...s.survivors.map(p => p.staff.jobs[0].ends)));
  assert.deepEqual(s.stays.credits.map(c => c.post).sort(), ['stay0','stay1']);
  assert.deepEqual(s.staff.guestSlips,{});
  assert.equal(G.reason(s, s.survivors[0]), '');
  const reloaded = E.sync(JSON.parse(JSON.stringify(s)), s.syncedAt);
  assert.deepEqual(reloaded.stays, s.stays);
  assert.equal(sign(s,'quiet-end.0').stays.signed.length, 1);
});

test('human help remains valid while an employee is on the clock, without carrying work to the next guest', () => {
  let s = staffAtDesk(hotel());
  s = tomorrow(finish(join(s,'cistern'),'cistern'));
  s = dispatch(s, 'b', 'stay1');
  s = finish(join(s,'cistern'),'cistern');
  assert.equal(s.stays.credits.length, 2);
  assert.throws(() => sign(s,'quiet-end.0'), /last staff slip/);
  s = until(s,s.survivors[1].staff.jobs[0].ends);
  assert.equal(s.stays.credits.length, 2);
  assert.equal(s.survivors[1].staff.duties, 1);
  s = sign(s,'quiet-end.0');
  assert.equal(until(s,s.stays.opens).stays.credits.length, 0);
});

test('only qualifying, completed returns count, including either Night Line ending', () => {
  const s = hotel();
  s.stays.signed.push({ id:'quiet-end', choice:0, by:'Ben', date:1 });
  const stamp = (m, phase, outcome, due=s.minute) => {
    const tokens = [];
    const run = s.runs[m.id] = { phase, crew:[{ playerId:'a' }], endsAt:due };
    G.human(s,run,m,{outcome},tokens);
    G.human(s,run,m,{outcome},tokens);
    delete s.runs[m.id];
    return tokens;
  };
  const ferry = E.MISSIONS.find(m=>m.id==='ferry');
  assert.deepEqual(stamp(ferry, 'active', 'Failure'), []);
  assert.deepEqual(stamp(ferry, 'active', 'Clean success', s.minute+1), []);
  assert.deepEqual(stamp(ferry, 'recruiting', 'Clean success'), []);
  assert.deepEqual(stamp(ferry, 'active', 'Costly success'), ['Guestbook · 1 of 2']);
  s.minute += 1440;
  assert.deepEqual(stamp(ferry, 'active', 'Exceptional success'), ['Guestbook · 2 of 2']);
  const breakfast = sign(s, 'breakfast.0');
  assert.deepEqual(breakfast.reports[0].tokens, ['Breakfast tray']);
  s.stays = breakfast.stays;
  s.minute = s.stays.opens;
  for (const stage of [0,1,2]) {
    const m = E.MISSIONS.find(m=>m.line && m.stage===stage);
    assert.deepEqual(stamp(m, 'active', 'Failure'), []);
    assert.equal(stamp(m, 'active', 'Clean success').length, Number(stage>0));
    s.minute += 1440;
  }
  const complete = sign(s, 'second-ticket.1');
  assert.deepEqual(complete.reports[0].tokens, ['Ticket on the wall']);
  assert.equal(complete.stays.signed.length, 3);
  assert.equal(complete.stays.opens, null);
  assert.equal(G.current(tomorrow(complete)), undefined);
  assert.throws(() => sign(complete,'second-ticket.0'), /No letter/);
});

test('next guest arrives on the next club Monday at noon across both clock changes', () => {
  for (const [start, expected] of [
    ['2026-03-07T17:00Z', '2026-03-09T16:00Z'],
    ['2026-10-31T16:00Z', '2026-11-02T17:00Z'],
    ['2026-11-02T17:00Z', '2026-11-09T17:00Z'],
  ]) {
    let s = hotel(Date.parse(start));
    s.stays.credits = [{ post:'stay0' }, { post:'stay1' }];
    s = sign(s, 'quiet-end.1');
    assert.equal((s.calendar.origin + s.stays.opens) * 60000, Date.parse(expected));
  }
});

test('a survivor can read a note, review a reply, sign and reopen the keepsake through the club frame', async t => {
  let s = finish(join(hotel(), 'cistern'), 'cistern');
  s = finish(join(tomorrow(s), 'cistern'), 'cistern');
  const {click, find, state, refresh} = await launch(t, {save:JSON.stringify(s)});
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=survivors]');
  await click('[data-action=spare][data-id=stays]');
  assert.match(find('.sk-stay').textContent,/2 of 2/);
  await click('.sk-stay [data-id="sign.quiet-end.0"]');
  assert.equal(state().stays.signed.length,0);
  await click('.sk-stay [data-id="home"]');
  await click('.sk-stay [data-id="sign.quiet-end.1"]');
  await click('.sk-stay [data-op="sign"]');
  await refresh();
  assert.equal(state().stays.signed.length,1);
  assert.match(find('.sk-stay').textContent,/opens it in the sun/);
  assert.match(find('.sk-stay-gift').textContent,/Folding screen/);
});

test('the guestbook tells the motel when both errands are covered and who is still on duty', async t => {
  let s = staffAtDesk(staffAtDesk(hotel()), 'a');
  s = dispatch(s,'a','stay0');
  s = dispatch(s,'b','stay1');
  const { click, find, window, refresh } = await launch(t,{save:JSON.stringify(s)});
  await click('[data-arrival=enter]');
  await click('[data-action=nav][data-id=survivors]');
  await click('[data-action=spare][data-id=stays]');
  const letter = () => find('.sk-stay').textContent;
  assert.match(letter(),/errands covered/i);
  assert.equal(window.document.querySelector('.sk-stay [data-action=mission]'),null);
  assert.match(letter(),/On duty · Back \d+:\d+.*Check back at \d+:\d+/);
  await click('.sk-stay [data-action=spare][data-id=staff]');
  await click('.sk-reg-active [data-action=skGo]');
  assert.match(find('.sk-reg').textContent,/Guest room/);
  await click('.drawer-close');
  await click('[data-action=spare][data-id=stays]');
  const token = s.survivors[1].staff.jobs[0].token;
  await refresh(JSON.stringify(staff(s,'withdraw',token,'b')));
  assert.match(letter(),/one more/i);
  assert.ok(window.document.querySelector('.sk-stay [data-action=mission]'));
});
