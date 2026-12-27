import assert from 'node:assert/strict';
import test from 'node:test';
import { launch, now } from './vacancy-host.mjs';
import { E } from './vacancy-spare.mjs';

const at=(id,value)=>'[data-action="lamp-'+id+'"]'+(value?'[data-id="'+value+'"]':'');
function save(){
  const s=['Sal','Rae'].reduce((s,id)=>E.apply(s,{
    type:'createSurvivor',playerId:id,name:id,background:'guide',strength:'Intelligence'
  },now),E.create({now,seed:477}));
  const [p,q]=s.survivors;
  p.salvage=2;
  const H=globalThis.VacancyHomes;
  return JSON.stringify(E.apply(s,H.quote(s,q,'build',{...H.defaults,paint:'plum'}).action,now));
}
async function play(t,initial=save()){
  const game=await launch(t,{save:initial});
  await game.click('[data-arrival=enter]');
  return game;
}

test('a cabin introduction can be dismissed or replayed. A design is still a preview on refresh',async t=>{
  const {click,find,state,window,refresh}=await play(t);
  const doc=window.document;
  await click('.lr-colony');
  assert.equal(find('.lr-panel').dataset.page,'intro');
  assert.match(find('.lr-info').textContent,/\+1 energy/);
  await click(at('close'));
  assert.ok(!doc.querySelector('.lr-colony'));
  await click('.nav-item[data-id=town]');
  await click('.lr-town');
  assert.equal(find('.lr-panel').dataset.page,'row');
  await click(at('intro'));
  await click(at('mine'));
  const shell=find('.game-shell');
  await click(at('pick','clay'));
  assert.equal(find('.game-shell'),shell);
  await click(at('pin','yard'));
  assert.equal(doc.querySelectorAll('.lr-tile').length,2);
  await click(at('pick','planters'));
  assert.equal(state().survivors[0].home.built,false);
  await refresh();
  assert.equal(find(at('pick','planters')).getAttribute('aria-pressed'),'true');
  await click(at('build'));
  assert.equal(state().survivors[0].home.design.paint,'clay');
  assert.equal(state().survivors[0].salvage,2);
  await click(at('edit'));
  await click(at('slot','shelf'));
  await click(at('pick','telescope'));
  assert.equal(find(at('review')).disabled,true);
  assert.match(find(at('review')).textContent,/Short by 1 scrap/);
  await click(at('pick','tools'));
  await click(at('review'));
  assert.equal(state().survivors[0].salvage,2);
  await click(at('save'));
  assert.equal(state().survivors[0].salvage,0);
  await click(at('edit'));
  await click(at('slot','shelf'));
  assert.match(find(at('pick','tools')).textContent,/Owned/);
  await click(at('pick','jars'));
  await click(at('close'));
  await click(at('discard'));
  assert.equal(state().survivors[0].home.design.shelf,'tools');
});

test('Crew opens the correct neighbor. A visitor cannot edit or leave another star after reloading',async t=>{
  const {click,find,saved,window}=await play(t);
  await click('.nav-item[data-id=survivors]');
  await click('.crew-pass[data-id=Rae]');
  await click('.lr-profile');
  assert.equal(find('#drawer-title').textContent,'Rae’s cabin');
  assert.ok(!window.document.querySelector(at('edit')));
  await click(at('face','outside'));
  assert.match(find('.lr-finds').textContent,/Plum/);
  await click(at('star'));
  const second=await play(t,saved());
  await second.click('.lr-colony');
  await second.click(at('row'));
  await second.click(at('visit',2));
  assert.equal(second.find(at('star')).disabled,true);
  assert.match(second.find('.lr-stars').textContent,/1 star/);
});

test('an old host hides Lamp Row and stale editor previews cannot overwrite another tab',async t=>{
  const game=await play(t);
  const s=game.state(),p=s.survivors[0];
  const ui=game.window.VacancyHomeUI({room:'other',esc:String,icon:()=>''});
  assert.equal(ui.link({...s,lampRow:undefined},p,'town'),'');
  ui.open(s,p);
  ui.choose(s,p,'mine');
  ui.choose(s,p,'pick','harbor');
  p.home.version++;
  p.home.built=true;
  assert.equal(ui.choose(s,p,'save'),undefined);
  assert.match(ui.panel(s,p,false,true,'',false),/Load latest design/);
});
