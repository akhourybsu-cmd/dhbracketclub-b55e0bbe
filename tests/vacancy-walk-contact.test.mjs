import assert from 'node:assert/strict';
import test from 'node:test';
import { E } from './vacancy-spare.mjs';
import { launch,now } from './vacancy-host.mjs';

function motel(){
  return E.apply(E.create({now,seed:84}),{
    type:'createSurvivor',playerId:'sam',name:'Sam',background:'guide',strength:'Intelligence'
  },now);
}

async function walk(t,s){
  const g=await launch(t,{save:JSON.stringify(s)});
  const w=g.window;
  let player,crowd;
  Object.defineProperties(w.HTMLElement.prototype,{clientWidth:{get:()=>320},clientHeight:{get:()=>568}});
  w.WebGLRenderingContext=class {};
  w.VacancyStreetRenderer.create=()=>({load(){},draw(_t,_pan,_tilt,_entry,p,c){player=p;crowd=c;}});
  await g.click('[data-arrival=enter]');
  await g.click('.walk-open');
  const meet=async index=>{
    Object.assign(player,{x:crowd.poses[index*4],z:crowd.poses[index*4+1]+.9});
    w.dispatchEvent(new w.Event('pageshow'));
    await g.click('.walk-neighbor');
  };
  return {...g,meet,text:()=>g.find('.walk-sheet').textContent};
}

test('the same key, coat and current duty travel from the courtyard to Clinic and the survivor file',async t=>{
  const s=E.apply(motel(),{type:'createSurvivor',playerId:'kay',name:'Kay',background:'medic',strength:'Strength'},now);
  const g=await walk(t,s);
  const before=g.saved();
  await g.meet(0);
  assert.match(g.text(),/Club survivor · Key 2 · Level 1/);
  assert.match(g.text(),/Free now/);
  assert.match(g.text(),/first-aid pouch/i);
  const portrait=g.find('.wc-print').outerHTML;
  assert.ok(portrait.includes(g.window.VacancyShiftWatch.colourFor(s.survivors[1]).toString(16)));
  await g.click('[data-action=walk-details]');
  assert.ok(g.find('.crew-id'));
  await g.click('[data-action=walk-collapse]');
  await g.click('.drawer-close');
  await g.click('.walk-routes');
  await g.click('.walk-direct[data-id="Clinic"]');
  await g.click('.walk-spot[data-id=survivors]');
  await g.click('.walk-stub[data-id=kay]');
  assert.equal(g.find('.wc-print').outerHTML,portrait);
  assert.equal(g.saved(),before);
  const away=E.apply(s,{type:'join',playerId:'kay',missionId:'cistern'},now);
  await g.refresh(JSON.stringify(away));
  assert.match(g.text(),/Signed up/);
  assert.ok(g.text().includes(E.MISSIONS.find(m=>m.id==='cistern').name));
  assert.match(g.text(),/Finishes/);
  assert.doesNotMatch(g.text(),/first-aid pouch/i);
  s.survivors[1].energy=0;
  await g.refresh(JSON.stringify(s));
  assert.match(g.text(),/Low energy/);
  assert.match(g.text(),/Refill/);
  assert.match(g.text(),/switchboard/);
});

test('staff show their own portrait and only earned memories, even on a replacement hire',async t=>{
  const s=motel(),me=s.survivors[0],staff=globalThis.VacancyStaff;
  me.staff=staff.state(me);
  me.staff.rooms=1;
  const first=staff.applicants(s,me)[0];
  me.staff.people.push(first);
  const g=await walk(t,s);
  await g.meet(0);
  assert.match(g.text(),/Hired staff/);
  assert.equal(g.find('#drawer-title').textContent,first.name);
  assert.ok(g.find('.wc-print img').src.endsWith('/'+g.window.VacancySpareData.art[first.portrait].url));
  const named=g.window.VacancySpareData.chapter.people.find(b=>b.id===first.portrait);
  assert.ok(g.text().includes(named.benefit));
  assert.ok(!g.text().includes(named.memory));
  first.history=3;
  await g.refresh(JSON.stringify(s));
  assert.ok(g.text().includes(named.memory));
  first.name='Other cook';
  await g.refresh(JSON.stringify(s));
  assert.ok(!g.text().includes(named.memory));
  assert.ok(g.text().includes(g.window.VacancySpareData.inn.roleNotes[first.trade].memory));
  first.restUntil=s.minute+60;
  await g.refresh(JSON.stringify(s));
  assert.match(g.text(),/Off duty/);
  await g.click('[data-action=walk-details]');
  assert.ok(g.find('.sk-reg'));
});

test('the guest wing explains a real matching check and stops offering a companion who just left',async t=>{
  const s=motel();
  const guest={id:'guest-1',name:'Hal',background:'mechanic',strength:'Strength'};
  s.colony.town.guests.push(guest);
  const g=await walk(t,s);
  await g.meet(0);
  assert.match(g.text(),/Motel guest/);
  assert.match(g.text(),/Mechanic/);
  assert.match(g.text(),/Strength/);
  assert.match(g.text(),/Gear and help share/);
  s.survivors[0].support={...guest,stat:guest.strength,until:5};
  await g.refresh(JSON.stringify(s));
  assert.match(g.text(),/Back inside/);
  assert.doesNotMatch(g.text(),/Invite/);
  assert.equal(g.find('.walk-sheet [data-action=hub-place]').dataset.id,'housing');
});

test('rounds reflect the engine’s midnight forecast and the current light',async t=>{
  const s=motel();
  const g=await walk(t,s);
  await g.meet(0);
  assert.match(g.text(),/Desk runner/);
  assert.match(g.text(),/Covered tonight/);
  assert.ok(g.text().includes(E.night(s).left+' free supplies'));
  s.minute=1260;
  s.colony.supplies=0;
  s.colony.shortageStreak=1;
  await g.refresh(JSON.stringify(s));
  assert.match(g.text(),/Night watch/);
  assert.ok(g.text().includes('Short by '+E.night(s).short));
  assert.match(g.text(),/shortage will cost us shelter/);
  await g.click('[data-action=walk-details]');
  assert.equal(g.find('.drawer').dataset.panel,'ledger');
});
