import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const {chapter, homecoming}=globalThis.VacancySpareData;
const act=(s,type,opts={},playerId='a')=>E.apply(s,{type,playerId,...opts},s.syncedAt);
const add=(s,id='a')=>act(s,'createSurvivor',{name:'Kit',background:'guide',strength:'Intelligence'},id);
const camp=()=>add(E.create({now,seed:19}));
const road=(s,op,target)=>act(s,'north',{op,target});
const close=s=>E.sync(s,s.syncedAt+(s.north.deadline-s.minute)*60000);
const match=s=>road(s,'match',String(homecoming.outcome[s.north.ending].right));
const mine=(g,s)=>g.window.VacancyLetters.read(s,s.survivors[0]).mine;

function vote(answer='terms',ballot='trade'){
  let s=camp();
  s.colony.supplies=100;
  const p=s.survivors[0],skill=chapter.answers.find(row=>row.id===answer).skill;
  p.goods.food=p.goods.water=1;
  if(skill)p.stats[skill]=4;
  s=road(s,'route','9');
  s=road(s,'inspect','marigold');
  s=road(s,'answer',answer);
  return road(s,'vote',ballot);
}

async function journal(t,s,member='a'){
  const g=await launch(t,{save:JSON.stringify(s),member});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  return g;
}

test('the first water haul leaves a letter, and reading it is free across refreshes',async t=>{
  const s=camp(),g=await journal(t,s);
  assert.equal(g.window.document.querySelector('.mail-link'),null);
  const run=act(s,'join',{missionId:'cistern'});
  const done=E.sync(run,run.syncedAt+(run.runs.cistern.endsAt-run.minute)*60000);
  await g.refresh(JSON.stringify(done));
  const before=g.saved();
  await g.click('.mail-link');
  assert.match(g.find('.mail-stack').textContent,/For the motel.*The good pail/);
  assert.equal(g.find('.mail-note').open,true);
  await g.click('.mail-note summary');
  await g.refresh();
  assert.equal(g.find('.mail-note').open,false);
  assert.equal(g.window.document.activeElement,g.find('.mail-note summary'));
  assert.equal(g.saved(),before);
});

test('Della answers all eight first replies only after the vote closes',async t=>{
  const g=await launch(t),replies=new Set();
  for(const answer of chapter.answers){
    const s=vote(answer.id);
    assert.equal(mine(g,s).length,0);
    const [letter]=mine(g,close(s));
    assert.equal(letter.from,'Della Shaw');
    assert.ok(letter.about.includes(answer.line));
    assert.ok(letter.lines[0]);
    replies.add(letter.lines[0]);
  }
  assert.equal(replies.size,8);
  const offer=road(vote(),'offer','food');
  const deal=road(offer,'swap','food:'+offer.survivors[0].north.offer.until);
  assert.match(mine(g,close(offer))[0].lines[0],/empty crate/);
  assert.match(mine(g,close(deal))[0].lines[0],/first trade/);
});

test('mail follows the room key even when two people share a name',async t=>{
  const s=add(close(road(vote(),'pledge','food')),'b');
  s.colony.town.decisions['bandit-0']='stock';
  const g=await journal(t,s);
  await g.click('.mail-link');
  assert.match(g.find('.mail-stack').textContent,/Under your key.*Della Shaw.*Bob.*Still on the counter/);
  assert.match(g.find('[data-project=letter-marta]').textContent,/before you could deliver/);
  const other=await journal(t,s,'b');
  await other.click('.mail-link');
  assert.match(other.find('.mail-stack').textContent,/For the motel.*toll office/);
  assert.doesNotMatch(other.find('.drawer').textContent,/Under your key|Still on the counter|The first thing you said/);
  assert.equal(other.window.document.querySelectorAll('.road-mail button').length,3);
  assert.doesNotMatch(other.find('.road-mail').textContent,/Read and reply/);
});

test('road mail opens exactly when delivered and switches from reply to archive',async t=>{
  const s=vote();
  const g=await journal(t,s);
  assert.equal(g.window.document.querySelector('.mail-link'),null);
  await g.advance(s.north.mail.table);
  assert.match(g.find('.mail-link').textContent,/1 awaiting reply/);
  await g.click('.mail-link');
  assert.equal(g.window.document.querySelectorAll('.road-mail button').length,1);
  assert.match(g.find('.road-mail').textContent,/Reply by .*Read and reply/);
  const open='.road-mail [data-id="mail:table"]';
  await g.click(open);
  assert.ok(g.find('.sk-road').textContent.includes(homecoming.middle[0].body));
  await g.click('[data-op=write][data-id="table:0"]');
  assert.equal(g.state().survivors[0].north.vote,'trade');
  await g.click('.drawer-close');
  await g.click('.mail-link');
  assert.match(g.find(open).textContent,/Read your reply/);
  await g.advance(s.north.deadline);
  assert.equal(g.window.document.querySelectorAll('.road-mail button').length,3);
  assert.match(g.find('[data-id="mail:carbon"]').textContent,/Filed without a reply/);
  await g.click(open);
  assert.ok(g.find('.sk-road').textContent.includes(homecoming.middle[0].choices[0][1]));
  assert.equal(g.window.document.querySelector('[data-op=write]'),null);
});

test('Marta distinguishes food, water, withdrawals and which promise got an apology',async t=>{
  const g=await launch(t);
  for(const item of ['water','food']){
    const s=road(road(vote('listen'),'pledge',item),'deliver',item);
    const [della,marta]=mine(g,close(s));
    assert.match(della.lines[1],/breakfast/);
    assert.equal(marta.from,'Marta');
    assert.ok(marta.about.endsWith(item+'.'));
    assert.match(marta.lines[0],item==='food'?/loaf/:/bottle cap/);
  }
  const withdraw=s=>road(road(s,'pledge','food'),'cancel','food');
  const cancel=withdraw(vote());
  assert.match(mine(g,close(cancel))[1].lines[0],/promises/);
  assert.match(mine(g,close(road(cancel,'amend','sorry')))[1].lines[0],/apology/);
  const [della,marta]=mine(g,close(withdraw(road(vote('demand'),'amend','sorry'))));
  assert.match(della.lines[0],/apology/);
  assert.doesNotMatch(marta.lines[0],/apology/);
});

test('a witness writes only after the right clue, and Eddie acknowledges Mercy Hill mail',async t=>{
  const g=await launch(t);
  for(const [ballot,from] of [['shelter','Della Shaw'],['trade','Nell Ward'],['close','Eddie']]){
    const s=close(vote('listen',ballot));
    assert.equal(mine(g,s).length,1);
    const seen=match(s),clue=mine(g,seen)[1];
    assert.equal(clue.id,'clue');
    assert.equal(clue.from,from);
    if(ballot==='close'){
      assert.doesNotMatch(clue.lines[0],/letter reached/);
      assert.match(mine(g,road(seen,'relief','mercy'))[1].lines[0],/letter reached/);
    }
  }
});

test('all six county decisions survive a move and an empty report log',async t=>{
  const g=await launch(t);
  const county=s=>g.window.VacancyLetters.county(s.colony.town);
  const replies=new Set();
  for(const id of Object.keys(globalThis.VacancyWorld.decisions)){
    for(const choice of ['stock','favor']){
      const s=camp();
      s.colony.town.decisions[id]='open';
      assert.equal(county(s).length,0);
      const done=act(s,'hub',{verb:'decision',target:id+'/'+choice});
      done.reports=[];
      globalThis.VacancyWorld.relocate(done);
      const [letter]=county(done);
      assert.equal(letter.id,id);
      replies.add(letter.lines[0]);
    }
  }
  assert.equal(replies.size,6);
});

test('the bar opens the right report and a county letter returns to the same page',async t=>{
  const s=camp();
  s.colony.town.decisions['bandit-0']='open';
  const g=await journal(t,s);
  await g.click('.nav-item[data-id=town]');
  await g.click('[data-action=hub-place][data-id=bar][aria-pressed]');
  await g.click('[data-id=decision][data-target="bandit-0/favor"]');
  assert.equal(g.find('.drawer').dataset.panel,'report');
  const reply='[data-id="letters/bandit-0"]';
  await g.click(reply);
  assert.match(g.find('.mail-note[open]').textContent,/gave both receipts/);
  await g.click('.drawer-close');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.story-book');
  await g.click('.story-tabs [data-id=stories]');
  await g.click('.story-folder[data-id=county]');
  g.find(reply).closest('details').open=true;
  await g.click(reply);
  await g.click('.story-back');
  assert.ok(g.find(reply).closest('details').open);
  assert.equal(g.window.document.activeElement,g.find(reply));
});

test('a new list arriving mid-read retires the old note without opening unrelated mail',async t=>{
  let s=camp();
  s.colony.town.passbook='held';
  s.colony.town.decisions['bandit-0']='favor';
  s=act(s,'hub',{verb:'passbook',target:'return'});
  const g=await journal(t,s);
  await g.click('.story-book');
  await g.click('.story-tabs [data-id=stories]');
  await g.click('.story-folder[data-id=county]');
  await g.click('[data-id="letters/list-return"]');
  assert.match(g.find('.mail-note[open]').textContent,/schoolboy/);
  s.colony.town.passbook='held';
  await g.refresh(JSON.stringify(s));
  assert.match(g.find('.drawer').textContent,/newer passenger list/);
  assert.equal(g.window.document.querySelector('.mail-note[open]'),null);
  await g.click('.drawer [data-id=county]');
  assert.match(g.find('.story-page').textContent,/Decide at The Ice Machine/);
  s=act(s,'hub',{verb:'passbook',target:'keep'});
  await g.refresh(JSON.stringify(s));
  await g.click('[data-id="letters/list-keep"]');
  assert.match(g.find('.mail-note[open]').textContent,/her brother/);
  assert.doesNotMatch(g.find('.drawer').textContent,/schoolboy/);
});
