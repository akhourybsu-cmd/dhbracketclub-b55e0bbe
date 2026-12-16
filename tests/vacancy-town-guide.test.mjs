import test from 'node:test';
import assert from 'node:assert/strict';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const apply=(s,action)=>E.apply(s,{playerId:'ada',...action},s.syncedAt);
const listen=s=>apply(s,{type:'hub',verb:'listen'});
const first='lead-town-0';
function camp(){
  const s=apply(E.create({now,seed:937}),{type:'createSurvivor',name:'Ada',background:'mechanic',strength:'Charisma'});
  return apply(s,{type:'createSurvivor',playerId:'lee',name:'Lee',background:'guide',strength:'Strength'});
}
async function open(t,s,id){
  const g=await launch(t,{save:JSON.stringify(s)});
  const visit=key=>g.click('.town-places [data-id='+key+']');
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=nav][data-id=town]');
  await visit(id);
  return {...g,visit,text:()=>g.find('.counter').textContent};
}

test('a new tip explains where to sign up without giving away who sent the collector',async t=>{
  const g=await open(t,camp(),'bar');
  assert.match(g.text(),/Ask around for free.*Board for everyone/);
  await g.click('[data-action=hub-command][data-id=listen]');
  await g.click('.drawer-close');
  assert.match(g.text(),/Inez sets two brass passes.*Sign up by.*Ask around again at/);
  await g.visit('news');
  assert.match(g.text(),/We still need the ferryman/);
  assert.doesNotMatch(g.text(),/Tally House/);
  const before=g.saved();
  await g.click('.counter [data-action=mission][data-id=lead-town-0]');
  assert.match(g.find('.drawer').textContent,/Interview the ferryman/);
  assert.equal(g.saved(),before);
});

test('a signed crew retains its places past expiry and its evidence leads back to the decision',async t=>{
  let s=listen(camp());
  s.colony.town.leads[first]=s.minute+2;
  for(const playerId of ['ada','lee'])s=apply(s,{type:'join',playerId,missionId:first});
  const g=await open(t,s,'news');
  await g.advance(s.minute+2);
  assert.match(g.text(),/View crew.*Sign-up closed/);
  assert.doesNotMatch(g.text(),/Sign up by/);
  await g.advance(s.runs[first].endsAt);
  assert.match(g.text(),/The passenger list.*Decide at the bar/);
  assert.match(g.text(),/Verified.*confirmed this connection/s);
  assert.match(g.text(),/Corroborated.*Another source backs this up/s);
  await g.click('.counter [data-id=bar]');
  await g.click('[data-id=passbook][data-target=return]');
  assert.match(g.text(),/full water can.*Carry water from Six Bells.*Sign up by/);
  assert.equal(g.state().colony.town.stock.water,0);
});

test('an expired job leaves a readable tip, with the new sign-up clock and story link kept separate',async t=>{
  const s=camp();
  s.colony.town.visits=1;
  const posted=listen(s);
  posted.colony.town.leads['lead-enclave-0']=posted.minute+1;
  const g=await open(t,posted,'news');
  await g.advance(posted.minute+1);
  assert.match(g.text(),/Ask around again at.*A satchel at closing” expired/);
  assert.equal(g.window.document.querySelector('.counter [data-id=lead-enclave-0]'),null);
  await g.click('.field-note summary');
  assert.match(g.find('.field-note[open]').textContent,/Overheard.*crew hasn’t confirmed/s);
  await g.advance(posted.minute+2);
  assert.ok(g.find('.field-note').open);
  await g.click('.counter [data-action=story][data-id=county]');
  assert.match(g.find('.story-cover').textContent,/County leads/);
});

test('a food shortage gives the club a working path back to an unresolved choice',async t=>{
  const s=camp();
  s.colony.town.short=['food'];
  s.colony.town.decisions['insurgent-0']='open';
  s.survivors[0].goods.food=1;
  const g=await open(t,s,'news');
  assert.match(g.text(),/The tide log.*Help reopen the bar/);
  await g.click('.counter [data-id=bar]');
  assert.match(g.text(),/The Ice Machine and Food stores are short of food/);
  assert.ok(g.find('.counter [data-id=service-food]'));
  const accept='[data-target="insurgent-0/favor"]';
  assert.equal(g.find(accept).disabled,true);
  await g.click('.counter [data-id=food]');
  await g.click('.delivery [data-target=food]');
  await g.click('.delivery-receipt [data-id=bar]');
  assert.match(g.text(),/pilots’ names.*patrol.*shared supplies.*notoriety/);
  await g.click(accept);
  assert.equal(g.state().colony.town.decisions['insurgent-0'],'favor');
  assert.equal(g.state().colony.town.favors,1);
});

test('a stranded visitor sees their rescue deadline, then how to return after a loss',async t=>{
  const s=camp();
  Object.assign(s.survivors[0],{condition:'Stranded',rescueBy:s.minute+300});
  const g=await open(t,s,'bar');
  assert.match(g.text(),/A teammate has to bring you back by/);
  assert.ok(g.find('.counter [data-id=rescue]'));
  assert.equal(g.find('.counter [data-id=listen]').disabled,true);
  await g.advance(s.survivors[0].rescueBy);
  assert.match(g.text(),/The motel lost Ada. Choose a successor at/);
  await g.advance(g.state().survivors[0].successorAt);
  await g.click('.counter [data-action=my-character]');
  assert.ok(g.find('.drawer [data-action=successor]'));
});
