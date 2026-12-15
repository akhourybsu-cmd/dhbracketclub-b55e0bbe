import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

const playerId = 'a';
const act = (s, op, target) => E.apply(s, { type:'staff', playerId, op, target },s.syncedAt);
function colony(people = 0) {
  let s = E.apply(E.create({ now, seed:1550 }), { type:'createSurvivor', playerId, name:'Leo',
    background:'guide', strength:'Intelligence' },now);
  const p = s.survivors[0];
  p.level = 3;
  p.salvage = 7;
  p.goods.food = 2;
  p.goods.water = 1;
  s.colony.town.levels.housing = 2;
  if (people === 2) (p.staff ??= globalThis.VacancyStaff.state(p)).duties = 2;
  for (let n = 1; n <= people; n++) {
    s = act(s,'key',String(n));
    s = act(s,'hire',globalThis.VacancyStaff.applicants(s,s.survivors[0])[0].id);
  }
  return s;
}

async function open(t, s) {
  const game = await launch(t,{save:JSON.stringify(s),member:playerId});
  const { click, window, find, state } = game;
  await click('[data-arrival=enter]');
  await click('.nav-item[data-id=survivors]');
  await click('[data-action=spare][data-id=staff]');
  const body = () => find('.sk-reg').textContent;
  async function pick(label) {
    const buttons = [...window.document.querySelectorAll('.sk-reg button')];
    const choices = buttons.filter(el => label.test(el.textContent.trim()));
    assert.equal(choices.length,1,'Expected ' + label + ' within ' + body());
    choices[0].setAttribute('data-register-test','');
    await click('[data-register-test]');
  }
  return { ...game, body, pick, leader:() => state().survivors[0] };
}

test('the first key has real gates, a free room, optional interviews and a permanent hire', async t => {
  const s = colony();
  s.survivors[0].level = 1;
  const { body, pick, leader, refresh, window } = await open(t,s);
  await pick(/first staff key/);
  assert.match(body(),/Level1 \/ 2/);
  assert.equal(window.document.querySelector('[data-op=key]'),null);
  s.survivors[0].level = 2;
  await refresh(JSON.stringify(s));
  await pick(/Fit my first room/);
  assert.equal(leader().staff.rooms,1);
  assert.equal(leader().staff.people.length,0);
  await pick(/Meet the applicants/);
  await pick(/Cora Venn/);
  assert.match(body(),/kitchen key/);
  await pick(/Pin interview/);
  assert.ok(leader().staff.pin);
  await pick(/Meet the applicants/);
  await pick(/Cora Venn.*pinned/);
  await pick(/Give Cora a key/);
  assert.equal(leader().staff.people[0].name,'Cora Venn');
  assert.equal(leader().staff.jobs.length,0);
  assert.equal(leader().salvage,7);
  assert.equal(leader().goods.food,2);
});

test('two staff can share a reviewed order, correct the crate split and read both slips after returning', async t => {
  const { body, pick, leader, advance, window, refresh } = await open(t,colony(2));
  await pick(/Plan duties/);
  await pick(/Cora Venn/);
  await pick(/Keep supper warm/);
  await pick(/^1 water/);
  await pick(/Review plan/);
  await pick(/Add a duty/);
  await pick(/Trace the call/);
  await pick(/^1 water/);
  assert.match(body(),/another water crate/);
  assert.equal(window.document.querySelector('[data-op=dispatch]'),null);
  await pick(/^1 food/);
  await pick(/Review plan/);
  assert.match(body(),/1 food · 1 water/);
  assert.equal(leader().staff.jobs.length,0);
  await pick(/Start 2 duties/);
  const p = leader();
  assert.equal(p.staff.jobs.length,2);
  assert.equal(p.energy,4);
  assert.deepEqual([p.goods.food,p.goods.water],[1,0]);
  assert.match(body(),/Back 10:00 AM/);
  await refresh();
  assert.equal(leader().staff.jobs.length,2);
  await advance(p.staff.jobs[0].ends);
  assert.equal(leader().staff.jobs.length,0);
  assert.match(body(),/North Road/);
  await pick(/Duty slips/);
  assert.match(body(),/record|call/);
  assert.match(body(),/plate is warm/);
  await pick(/Back to the register/);
  await pick(/Tonight’s bill/);
  assert.match(body(),/Emergency plateNot needed/);
});

test('solo loss needs separate named consent and offers an immediate refund during the grace period', async t => {
  const s = colony(2);
  s.survivors[0].staff.safeWalks = 3;
  const { body, pick, leader, window } = await open(t,s);
  await pick(/Plan duties/);
  await pick(/Cora Venn/);
  await pick(/^Field/);
  await pick(/Go alone/);
  assert.match(body(),/Permanent loss 1 in 12/);
  assert.match(body(),/Success 9 in 12/);
  await pick(/Review plan/);
  assert.equal(window.document.querySelector('[data-op=dispatch]'),null);
  await pick(/Review Cora’s risk/);
  assert.match(body(),/Cora Venn dies/);
  await pick(/Risk Cora Venn’s life/);
  assert.equal(leader().goods.food,1);
  await pick(/Withdraw before 9:05 AM/);
  assert.equal(leader().goods.food,2);
  assert.equal(leader().staff.jobs.length,0);
  assert.match(body(),/Ready for a duty/);
});

test('a signed pair uses two separate provisions and never shows permanent loss odds', async t => {
  const s = colony(2);
  Object.assign(s.survivors[0].staff,{safeWalks:3,note:true});
  const { body, pick, leader, window, advance } = await open(t,s);
  await pick(/Plan duties/);
  await pick(/Rafi Cole/);
  await pick(/^Field/);
  await pick(/Send two people/);
  assert.match(body(),/Success 11 in 12/);
  assert.doesNotMatch(body(),/Permanent loss/);
  await pick(/Review plan/);
  await pick(/Review Rafi’s risk/);
  await pick(/Send the pair/);
  const p = leader();
  assert.deepEqual([p.goods.food,p.goods.water],[1,0]);
  assert.equal(p.staff.jobs[0].partner,p.staff.people[0].id);
  assert.equal(p.staff.note,false);
  await advance(p.staff.jobs[0].withdrawUntil);
  assert.equal(window.document.querySelector('[data-op=withdraw]'),null);
  await advance(p.staff.jobs[0].ends);
  assert.equal(leader().staff.people.length,2);
});

test('stale payroll review cannot spend crates after a different device uses the cook', async t => {
  let s = colony(1);
  const { pick, window, refresh, body } = await open(t,s);
  await pick(/Plan duties/);
  await pick(/Keep supper warm/);
  await pick(/Review plan/);
  const id = s.survivors[0].staff.people[0].id;
  s = act(s,'dispatch',JSON.stringify([{ id, post:'walk', pay:'food' }]));
  await refresh(JSON.stringify(s));
  assert.equal(window.document.querySelector('[data-op=dispatch]'),null);
  assert.match(body(),/different person|rest/);
  await pick(/Discard plan/);
  assert.match(body(),/Walk the route/);
});
