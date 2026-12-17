import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyDesk:desk, VacancyDeskPuzzles:puzzles, VacancyLine:line } = globalThis;
function camp(){
  let s=E.create({now,seed:1550});
  for(const playerId of ['Kit','Em']){
    s=E.apply(s,{type:'createSurvivor',playerId,name:playerId,background:'guide',strength:'Intelligence'},now);
  }
  return s;
}
async function board(t,s){
  const g=await launch(t,{save:JSON.stringify(s)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=board]');
  return g;
}

test('a repeated front desk puzzle distinguishes crew time saved from another card stamp',async t=>{
  let s=E.apply(camp(),{type:'join',missionId:'ferry',playerId:'Kit'},now);
  const p=s.survivors[0];
  const filed=desk.board(s,p,'keys');
  s=E.apply(s,{type:'desk',playerId:p.id,shift:desk.quote(s,p).shift,kind:'keys',ticket:'0',moves:puzzles.solve(filed)},now);
  const quote=desk.quote(s,s.survivors[0]);
  const g=await board(t,s);
  await g.click('.board-view [data-action=desk]');
  assert.ok(g.find('.fd-ticket').textContent.includes('Save '+quote.minutes+' min for the crew'));
  assert.match(g.find('.fd-ticket').textContent,/even a repeat/);
  await g.click('[data-action=desk-open][data-id=keys]');
  assert.match(g.find('.drawer-head').textContent,/Repeat job/);
  assert.match(g.find('.vd-instruction').textContent,/row and column.*boarded/);
  const before=g.saved();
  await g.click('[data-action=desk-hint]');
  assert.match(g.find('.fd-clue').textContent,/Hints are free/);
  assert.equal(g.saved(),before);
  for(const digit of puzzles.solve(desk.board(s,s.survivors[0],'keys'))){
    await g.click('[data-action=desk-play][data-id="'+parseInt(digit,16)+'"]');
  }
  await g.click('[data-action=desk-submit]');
  assert.match(g.find('.drawer-body').textContent,/min saved.*Already stamped.*Delivery map/);
  assert.deepEqual(g.state().survivors[0].desk.stamps,['keys']);
  assert.equal(g.state().runs.ferry.endsAt,s.runs.ferry.endsAt-quote.minutes);
});

test('all 48 route receipts distinguish a new card from the other ending and a full circuit',async t=>{
  const state=camp();
  const g=await board(t,state);
  const {reward}=g.window.VacancyLineUI;
  for(const job of line.missions){
    const s=structuredClone(state);
    const track=s.colony.line.channels[job.channel];
    Object.assign(track,{call:job.line,cleared:7,branch:!!job.stage});
    if(!job.stage){
      assert.match(reward(s,job),/Unlock two routes/);
      continue;
    }
    assert.match(reward(s,job),/New postcard/);
    const album=s.colony.line.album;
    album[job.line]={ends:job.stage===1?[0,1]:[1,0],stamps:1};
    const before=JSON.stringify(s);
    const value=reward(s,job);
    assert.match(value,/\+1 favor for both endings.*\+1 favor for finishing the circuit/);
    assert.equal(JSON.stringify(s),before);
    const oldFavors=s.colony.town.favors;
    const prize=line.story(job.line).routes[job.stage-1][5];
    if(prize==='quiet'){
      s.colony.awareness=0;
      s.colony.town.defense={};
      assert.match(reward(s,job),/patrol keeps its 4 marks/);
      delete s.colony.town.defense;
    }
    const tokens=[];
    line.resolve(s,{crew:[]},job,{outcome:'Clean success',why:''},tokens);
    assert.equal(s.colony.town.favors-oldFavors,['favor','quiet'].includes(prize)?3:2);
    if(prize==='quiet')assert.match(value,/1 favor if none can be cleared/);
    else if(prize==='favor')assert.ok(value.startsWith('1 favor'));
    else assert.ok(value.includes('1 '+prize+' crate for the motel'));
    assert.doesNotMatch(reward(s,job),/New postcard|both endings|circuit/);
  }
});

test('a rush on a returning call shows the combined target and pay, including while a crew is forming',async t=>{
  const s=camp();
  const track=s.colony.line.channels[1];
  Object.assign(track,{cleared:11,call:line.decks[1][3].id,branch:true});
  const job=line.jobs(track.call)[1];
  assert.equal(line.signal(s,job).extra,2);
  const joined=E.apply(s,{type:'join',missionId:job.id,playerId:'Em'},now);
  const g=await board(t,joined);
  await g.click('.line-desk [data-action=line]');
  await g.click('.line-dial [data-id="1"]');
  assert.match(g.find('.line-job').textContent,/Leaves.*Back.*1 energy/);
  assert.match(g.find('.line-signal').textContent,/Rush order.*Target \+2.*2 extra scrap/);
  assert.match(g.find('.drawer-body').textContent,/3 scrap and 1 materials crate/);
});

test('request rewards explain how to use a consumable and where the card leads',async t=>{
  const s=camp();
  s.colony.requests.camp.completed=(8-(s.colony.established>>>0)%8)%8;
  const g=await board(t,s);
  await g.click('.line-desk [data-action=requests]');
  assert.match(g.find('.request-slip[data-id=camp]').textContent,/Peppermint tin.*Restore 1 energy/);
  assert.match(g.find('.drawer-body').textContent,/station trips.*finishing crew.*favor instead/);
  assert.match(g.find('.request-slip[data-id=field]').textContent,/View scouting jobs/);
  const before=g.saved();
  await g.click('.request-slip[data-id=field]');
  assert.match(g.find('.board-view').textContent,/Scouting/);
  assert.equal(g.saved(),before);
});
