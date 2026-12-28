import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const R = globalThis.VacancyRaids;
async function dossier(t, prepare=()=>{}) {
  const s = ['Ali','Rio'].reduce((state,id)=>E.apply(state,{
    type:'createSurvivor',playerId:id,name:id,background:'guide',strength:'Intelligence'
  },now),E.create({now,seed:902}));
  prepare(s,s.survivors[0]);
  const game = await launch(t,{save:JSON.stringify(s)});
  await game.click('[data-arrival=enter]');
  await game.click('.watch-ticket');
  return game;
}

test('base cards show the true opening chance and warn about an impossible solo raid before payment',async t=>{
  const {click,find,state}=await dossier(t);
  const before=state();
  const [ali]=before.survivors;
  for(const b of R.sites(before)){
    const event={...b,crew:[]};
    const best=R.contribution(before,event,ali,{stat:R.best(ali,event)});
    const pct=Math.round(R.forecast(event,best).odds*100);
    assert.equal(find('.raid-site[data-id="'+b.id+'"] .site-chance').textContent,'Solo '+pct+'%');
  }
  await click('.raid-site[data-id=regime-0]');
  assert.match(find('.trail-copy').textContent,/can’t win alone/);
  assert.match(find('.raid-cost').textContent,/7 → 6 now.*1 energy.*at roll/);
  assert.deepEqual(state(),before);
  await click('[data-action=raid-start]');
  const after=state();
  assert.equal(after.colony.supplies,before.colony.supplies-1);
  assert.equal(E.availableEnergy(after,ali.id),ali.energy-1);
  assert.equal(after.survivors[0].energy,ali.energy);
  assert.match(find('.trail-copy').textContent,/Even a six falls short. Add support/);
  assert.match(find('.raid-brief').textContent,/stranded freight/);
});

test('a free puzzle, gear and a shared favor are distinct paths to better odds',async t=>{
  const {click,find,state}=await dossier(t,(s,p)=>{
    p.items.push('County field kit');
    p.kitUses=2;
    s.colony.town.favors=1;
  });
  await click('.raid-site[data-id=bandit-2]');
  assert.match(find('.trail-copy').textContent,/Crew route for \+2/);
  assert.match(find('.raid-forecast').textContent,/Add 1 pt to win on a 6/);
  await click('[data-action=raid-start]');
  assert.match(find('.trail-ticket').textContent,/Free puzzle/);
  await click('[aria-label="One item"] [data-action=raid-gear]');
  await click('[aria-label="One favor"] [data-action=raid-favor]');
  assert.match(find('.pledge-status').textContent,/Unsaved.*1 kit use.*1 shared favor/);
  assert.equal(state().colony.town.favors,1);
  await click('[data-action=raid-pledge]');
  assert.equal(state().colony.town.favors,0);
  assert.equal(state().survivors[0].kitUses,2);
  await click('[data-action=raid-withdraw]');
  assert.equal(state().colony.town.favors,1);
  assert.equal(state().survivors[0].kitUses,2);
});

test('a blocked launch gives the reason and a teammate starting it removes the launch price',async t=>{
  const {click,find,refresh,state,window}=await dossier(t,(s,p)=>{p.energy=0;});
  const d=window.document;
  assert.equal(d.querySelector('.site-chance'),null);
  await click('.raid-site[data-id=bandit-0]');
  assert.equal(find('[data-action=raid-start]').disabled,true);
  assert.match(find('.notice').textContent,/need 1 energy/);
  let latest=state();
  latest.survivors[0].energy=1;
  await refresh(JSON.stringify(latest));
  assert.ok(find('.raid-cost'));
  latest=E.apply(latest,{type:'raid',verb:'launch',target:'bandit-0',playerId:'Rio'},now);
  await refresh(JSON.stringify(latest));
  assert.equal(d.querySelector('[data-action=raid-start],.raid-cost'),null);
  assert.match(find('.trail-copy').textContent,/already paid/);
  await click('.drawer-foot [data-action=raids][data-id="'+latest.colony.town.raid.id+'"]');
  await click('[data-action=raid-pledge]');
  assert.equal(state().colony.supplies,6);
  assert.equal(state().colony.town.raid.crew.length,2);
});
