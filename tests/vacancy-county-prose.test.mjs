import test from 'node:test';
import assert from 'node:assert/strict';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';
await import('../public/vacancy/county-prose.js');

const { VacancyCounty: county, VacancyWorld: world, VacancyCountyProse: prose } = globalThis;
const group = id => county.find(f => f.id === id);
const job = id => world.missions.find(m => m.id === 'lead-' + id);

test('each lead names its assignment and each note describes one relationship in either direction', () => {
  for (const f of county) {
    assert.equal(job(f.id).description, f.hook);
    for (const link of f.links) {
      const other = county.find(g => g.name === link.name);
      const reciprocal = other.links.find(l => l.name === f.name && l.kind === link.kind);
      assert.equal(link.note, reciprocal.note);
      for (const extra of f.links) assert.ok(!link.note.includes('. ' + extra.name + '. '), f.name);
    }
  }
});

test('legacy fieldbook, overheard ticket and mission result agree on the original link and exclude the next faction', () => {
  const office = group('regime-0');
  const note = office.links.find(l => l.name === 'Soundings Detachment').note;
  const old = note + ' Candleglass. A proposed toll gate crosses the bottleworks. Survey crews disturb the nest whenever they try to reclaim the site.';
  const item = Object.freeze({from:office.name, to:'Soundings Detachment', kind:'rival', status:'Verified', note:old});
  assert.equal(prose.evidence(item), note);
  assert.equal(prose.evidence({...item, from:item.to, to:item.from}), note);
  assert.equal(prose.evidence({...item, kind:'ally'}), old);
  const m = job(office.id);
  const post = Object.freeze({missionId:m.id, outcome:'Overheard', story:'The night cook at The Ice Machine · Escort a family to a hearing and discover whose seal the gate will honor.'});
  assert.equal(prose.report(post), 'The night cook at The Ice Machine · ' + m.description);
  assert.equal(prose.token(post, old),note);
  const ending = 'The gate clerk accepts a county library stamp. For the first time in weeks, the whole family walks through together.';
  const check = Object.freeze({missionId:m.id, outcome:'Clean success', story:ending+' The crew verifies a connection. '+old});
  assert.equal(prose.report(check),world.fieldReport(m,true,note));
  const hearsay = {missionId:m.id, outcome:'Costly success', story:ending+' One witness offers a secondhand account. '+old};
  assert.equal(prose.report(hearsay),world.fieldReport(m,false,note));
  const unrecognized = old + ' The crew added a second page.';
  assert.equal(prose.token(post,unrecognized),unrecognized);
  assert.equal(prose.evidence({...item,note:unrecognized}),unrecognized);
  assert.equal(prose.report({...check,story:unrecognized}),unrecognized);
});

test('failed trips and costly ferry visits do not reveal identities from a later success', () => {
  const m = job('town-0');
  const report = Object.freeze({missionId:m.id,outcome:'Costly success',story:'The crew dries the passbook by the stove. The collector was gone before anyone could identify him.'});
  assert.equal(prose.report(report), world.reportText.costlyFerry);
  assert.doesNotMatch(prose.report(report), /Tally House/);
  for (const mission of world.missions) {
    const s = E.create({now:123456,seed:1});
    const result = world.resolve(s,{crew:[]},mission,{outcome:'Failure'},[]);
    assert.equal(result.story,world.reportText.failure);
    assert.doesNotMatch(prose.report({...result,missionId:mission.id}),/Tally House|Verified|Overheard/);
    assert.deepEqual(s.colony.town.heard,[]);
    assert.deepEqual(s.colony.town.decisions,{});
    assert.equal(s.colony.town.passbook,undefined);
  }
});

test('only the selected decision is retold, including a pre-update journal entry', () => {
  const row=world.decisions['enclave-0'];
  const prior = {missionId:'town',title:row[0],outcome:'Decision'};
  assert.equal(prose.report({...prior,story:'The clerk remembers that the seal was intact.'}),row[3]);
  assert.equal(prose.report({...prior,story:'The map leads to a stocked delivery van. Someone has noted its new visitors.'}),row[4]);
  assert.equal(prose.report({...prior,story:'Someone left a letter.'}),'Someone left a letter.');
  for(const [id,decision] of Object.entries(world.decisions)){
    for(const choice of ['stock','favor']){
      const s=E.apply(E.create({now,seed:1}),{type:'createSurvivor',playerId:'a',name:'Sam',background:'guide',strength:'Strength'},now);
      s.colony.town.decisions[id]='open';
      const result=E.apply(s,{type:'hub',playerId:'a',verb:'decision',target:id+'/'+choice},now);
      assert.equal(prose.report(result.reports[0]),decision[choice==='favor'?3:4]);
      assert.equal(result.colony.town.decisions[id],choice);
      assert.notEqual(result.reports[0].story,decision[choice==='favor'?4:3]);
    }
  }
});

test('a returning player sees just the earned clue at the News desk without rewriting the shared save', async t => {
  const s = E.apply(E.create({ now, seed: 1 }), {
    type: 'createSurvivor', playerId: 'sam', name: 'Sam', background: 'cook', strength: 'Dexterity',
  }, now);
  const office = group('regime-0');
  const note = office.links.find(l => l.name === 'Soundings Detachment').note;
  const old = note + ' Candleglass. A proposed toll gate crosses the bottleworks. Survey crews disturb the nest whenever they try to reclaim the site.';
  s.colony.town.heard.push({
    from: office.name, to: 'Soundings Detachment', kind: 'rival', note: old, status: 'Verified',
    minute: s.minute, crew: ['Sam'], source: 'The night cook',
  });
  const game = await launch(t, { save: JSON.stringify(s) });
  await game.click('[data-arrival=enter]');
  await game.click('[data-action=nav][data-id=town]');
  await game.click('.town-places [data-id=news]');
  assert.equal(game.find('.field-note p').textContent, note);
  assert.equal(game.state().colony.town.heard[0].note, old);
});
