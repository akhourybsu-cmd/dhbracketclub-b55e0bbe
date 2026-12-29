import test from 'node:test';
import assert from 'node:assert/strict';
import {E} from './vacancy-spare.mjs';
import {launch,now} from './vacancy-host.mjs';

const apply=(s,a)=>E.apply(s,{playerId:'a',...a},s.syncedAt);
const camp=()=>apply(E.create({now,seed:13}),{type:'createSurvivor',name:'Kit',background:'guide',strength:'Intelligence'});
const start=s=>apply(s,globalThis.VacancyFronts.quote(s,s.survivors[0],'start'));
const advance=(s,m)=>E.sync(s,s.syncedAt+m*60000);
async function open(t,s=camp()){
  const g=await launch(t,{save:JSON.stringify(s),member:'a'});
  await g.click('[data-arrival=enter]');
  return g;
}
const nav=id=>'.nav-item[data-id='+id+']';

test('the motel opens with a single shift and local directories survive refresh and rail navigation',async t=>{
  const g=await open(t);
  const before=g.saved();
  assert.equal(g.find('.shift-cue').dataset.id,'cistern');
  assert.match(g.find('.shift-cue').textContent,/9 min.*1 energy/);
  assert.ok(!g.find('.fold-places').open);
  await g.click('.fold-places>summary');
  await g.refresh();
  assert.ok(g.find('.fold-places').open);
  assert.equal(g.window.document.activeElement,g.find('.fold-places>summary'));
  await g.click(nav('town'));
  assert.equal(g.find('.fold-town').open,false);
  await g.click('.fold-town>summary');
  await g.click('.town-places [data-id=water]');
  assert.equal(g.find('.fold-town').open,false);
  assert.equal(g.find('.town-sign').dataset.service,'water');
  assert.equal(g.window.document.activeElement,g.find('.fold-town>summary'));
  await g.click(nav('map'));
  assert.equal(g.find('.fold-places').open,true);
  await g.click(nav('survivors'));
  await g.click('.fold-staff>summary');
  assert.ok(g.find('.fold-staff [data-id=staff]'));
  await g.click(nav('journal'));
  assert.equal(g.find('.ticket-journal').closest('details'),null);
  assert.equal(g.find('.fold-archive').open,false);
  await g.click('.fold-archive>summary');
  assert.ok(g.find('.fold-archive [data-id=north]'));
  assert.equal(g.saved(),before);
});

test('changing a safe job is optional and the slip and receipt agree on ownership',async t=>{
  const g=await open(t);
  const before=g.saved();
  await g.click('.shift-cue');
  assert.equal(g.find('.fold-role').open,false);
  assert.match(g.find('.fold-role>summary').textContent,/Draw water/);
  await g.click('.fold-role>summary');
  await g.click('[data-action=role][data-id=water2]');
  assert.ok(g.find('.fold-role').open);
  assert.match(g.find('.fold-role>summary').textContent,/Check the line/);
  assert.equal(g.saved(),before);
  await g.click('[data-action=join]');
  assert.equal(g.state().runs.cistern.crew[0].role,'water2');
  await g.advance();
  await g.advance();
  await g.openReport();
  const receipt=g.find('.report-receipt').textContent;
  assert.match(receipt,/Motel\+2 shared supplies/);
  assert.match(receipt,/Your pack\+1 water crate/);
  assert.match(receipt,/Your pack\+1 scrap/);
  const finished=g.saved();
  await g.click('.drawer-foot [data-id=water]');
  assert.equal(g.find('.town-sign').dataset.service,'water');
  assert.equal(g.saved(),finished);
});

test('only the current room key can claim a named pack on a historical report',async t=>{
  const s=advance(apply(camp(),{type:'join',missionId:'cistern'}),10);
  const receipt=s.reports.find(r=>r.missionId==='cistern');
  receipt.crewKeys=[42];
  const g=await open(t,s);
  await g.openReport();
  assert.match(g.find('.report-receipt').textContent,/Kit · Pack/);
  assert.doesNotMatch(g.find('.report-receipt').textContent,/Your pack/);
});

test('optional tools fold away but risk, urgent calls, active crews and their deadlines stay outside',async t=>{
  const s=camp();
  s.colony.awareness=3;
  const g=await open(t,s);
  assert.equal(g.find('.operations .watch-ticket.high').closest('details'),null);
  await g.click(nav('board'));
  assert.equal(g.find('.fold-desk').open,false);
  assert.equal(g.find('.desk-links .watch-ticket.high').closest('details'),null);
  await g.click('.fold-desk>summary');
  assert.ok(g.find('.fold-desk [data-action=desk]'));
  await g.click('[data-action=board-tier][data-id="2"]');
  assert.equal(g.find('.board-panel [data-id=depot]').closest('details'),null);
  await g.click('.board-panel [data-id=depot]');
  assert.equal(g.find('.shift-roles').closest('details'),null);
  assert.equal(g.find('.shift-risk').closest('details'),null);
  await g.click('.drawer-close');
  await g.click('[data-action=board-tier][data-id="0"]');
  await g.refresh(JSON.stringify(apply(s,{type:'join',missionId:'depot'})));
  assert.equal(g.find('.board-panel [data-id=depot]').closest('details'),null);
  await g.click(nav('map'));
  assert.match(g.find('.shift-cue').textContent,/Leaves.*Back/);
});

test('yard displays immediate stock changes, separate pack costs and capacity limits using the real settlement rules',async t=>{
  const s=start(camp()),p=s.survivors[0],f=s.fronts;
  const g=await open(t,s);
  const F=globalThis.VacancyFronts;
  const panel=id=>g.window.VacancyFrontUI.panel(s,p,id).body;
  const act=(op,arg)=>apply(s,F.quote(s,p,op,arg));
  f.stock.steel=F.cap(f);
  assert.match(panel('mission0'),/Motel gets 1 timber.*No room for 1 steel/);
  assert.deepEqual(act('scout','0').fronts.stock,{...f.stock,wood:f.stock.wood+1});
  f.explored=[0];
  f.stock.steel--;
  const g0=F.factions[0];
  f.stock[g0.yieldKey]=F.cap(f)-1;
  assert.match(panel('mission0'),/Motel gets 1 \w+ · 3 supplies\. No room for 3/);
  const next=act('take','0');
  assert.equal(next.fronts.stock[g0.yieldKey],F.cap(f));
  assert.equal(next.colony.supplies,s.colony.supplies+3);
  assert.equal(next.survivors[0].energy,p.energy-2);
  f.scores[0]=-2;
  assert.ok(!panel('mission0').includes('do/force'));
  assert.match(panel('risk0'),/−3.*Spend 2 energy.*No room for 3/);
  f.npcs[0].job='idle';
  f.stock.food=3;
  assert.match(panel('depot'),/Leaves us short 2 food/);
  f.stock.food=1;
  assert.match(panel('depot'),/Needed tonight/);
  assert.doesNotMatch(panel('depot'),/data-section="runs"/);
  await g.click(nav('board'));
  await g.click('.board-grid [data-id=garden]');
  assert.match(g.find('.job-return').textContent,/Yard.*timber storage full|Yard.*timber \+1/);
});
