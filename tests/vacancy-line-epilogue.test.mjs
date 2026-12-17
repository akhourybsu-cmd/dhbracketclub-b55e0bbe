import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const L=globalThis.VacancyLine;
const act=(s,action)=>E.apply(s,{playerId:'a',...action},s.syncedAt);
const create=()=>act(E.create({now,seed:1550}),{type:'createSurvivor',name:'Kit',background:'guide',strength:'Intelligence'});

function complete(s,ch,route){
  const jobs=L.jobs(s.colony.line.channels[ch].call);
  for(const job of [jobs[0],jobs[route]]){
    // A rested volunteer with a known successful roll. Earn the actual
    // stamps, favors and route credits through the two normal shifts.
    s.colony.supplies=30;
    s.survivors[0].energy=4;
    s.survivors[0].stats[job.roles[0].stat]=4;
    s.rng=1550;
    s=act(s,{type:'join',missionId:job.id});
    s=E.sync(s,s.syncedAt+(s.runs[job.id].endsAt-s.minute)*60000);
    assert.notEqual(s.reports[0].outcome,'Failure');
  }
  return s;
}
async function album(t,s){
  const late=act(s,{type:'createSurvivor',playerId:'b',name:'Lee',background:'medic',strength:'Strength'});
  const g=await launch(t,{save:JSON.stringify(late),member:'b'});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  await g.click('.album-link');
  return {...g,pages:g.window.VacancyLineUI.epilogues};
}

test('eight different callers earn a scene and repeating the same routes never completes a line',async t=>{
  let s=create();
  for(let i=0;i<7;i++)s=complete(s,0,1);
  const g=await album(t,s);
  assert.equal(g.window.document.querySelector('.line-mail'),null);
  assert.match(g.find('.line-dial [aria-pressed=true]').textContent,/7 \/ 8 cards/);
  s=complete(s,0,1);
  const late=await album(t,s);
  const before=late.saved();
  await late.click('.line-mail summary');
  const msg=late.find('.line-mail');
  assert.ok(msg.open);
  assert.match(msg.textContent,/Inez Vale.*The twelfth spoon/);
  assert.doesNotMatch(msg.textContent,/Many happy returns|kitten|Outgoing/);
  assert.match(late.find('.line-dial [aria-pressed=true]').textContent,/8 \/ 16 endings/);
  assert.equal(late.saved(),before);
  await late.refresh();
  assert.ok(late.find('.line-mail').open);
  for(let i=0;i<8;i++)s=complete(s,0,1);
  assert.equal(g.pages(s).length,1);
  for(let i=0;i<8;i++)s=complete(s,0,2);
  assert.equal(g.pages(s).length,2);
  assert.equal(g.pages(s)[1].title,'Many happy returns');
});

test('the last caller and last ending earn different shared scenes, independent of daily reports',async t=>{
  let s=create();
  const g=await album(t,s);
  for(const ch of [2,1,0]){
    for(let i=0;i<8;i++)s=complete(s,ch,2);
    assert.equal(g.pages(s).filter(p=>p.shared).length,ch?0:1);
    const page=g.pages(s).find(p=>!p.shared&&p.ch===ch);
    assert.ok(page.label.includes(L.story(page.art).caller));
  }
  assert.ok(!JSON.stringify(g.pages(s)).includes('Start at breakfast'));
  for(const ch of [1,0,2]){
    for(let i=0;i<8;i++){
      assert.equal(g.pages(s).filter(p=>p.shared).length,1);
      s=complete(s,ch,1);
    }
  }
  s.reports=[];
  const saved=JSON.stringify(s);
  const scenes=g.pages(s);
  assert.equal(new Set(scenes.map(p=>p.id)).size,8);
  assert.equal(JSON.stringify(s),saved);
  const late=await album(t,s);
  for(let ch=0;ch<3;ch++){
    await late.click('.line-dial [data-id="'+ch+'"]');
    await late.click('.line-mail summary');
    assert.match(late.find('.line-mail').textContent,/The other end of the line.*Outgoing.*Start at breakfast/);
    assert.equal(late.window.document.querySelectorAll('.line-mail section').length,4);
    for(const page of scenes){
      assert.equal(late.find('.line-mail').textContent.includes(page.title),page.shared||page.ch===ch);
    }
  }
  await late.click('.drawer-foot [data-action=line]');
  assert.equal(late.find('.line-dial [aria-pressed=true]').dataset.id,'2');
});
