import test from 'node:test';
import assert from 'node:assert/strict';
import {launch, now} from './vacancy-host.mjs';

async function checkIn(t) {
  const {window:{ColonyEngine:engine}}=await launch(t);
  const state=engine.apply(engine.create({now,seed:174}),{
    type:'createSurvivor',playerId:'sam',name:'Sam',background:'guide',strength:'Intelligence',
  },now);
  const g=await launch(t,{save:JSON.stringify(state)});
  g.window.WebGLRenderingContext=class {};
  const loads=[];
  g.window.VacancyStreetRenderer.create=()=>({load:m=>loads.push(m),draw(){}});
  await g.click('[data-arrival=enter]');
  return {...g,loads};
}

test('all fifteen modeled stations open the existing service and can return without a colony write',async t=>{
  const {window,saved,loads,click,find}=await checkIn(t);
  const before=saved();
  const rooms={
    'Motel office':['nav/board','desk','nav/journal'],
    Diner:['mission/pantry','hub-place/bar','mission/meal'],
    Clinic:['mission/clinic','hub-place/housing','nav/survivors'],
    Courtyard:['mission/garden','hub-place/depot','mission/cistern'],
    Garage:['mission/depot','hub-place/armory','hub-place/trade']
  };
  await click('.walk-open');
  for(const [place,choices] of Object.entries(rooms)){
    await click('.walk-routes');
    await click('.walk-direct[data-id="'+place+'"]');
    assert.equal(loads.at(-1).place,place);
    assert.equal(loads.at(-1).interior,true);
    assert.equal(loads.at(-1).walk,true);
    assert.equal(window.document.querySelectorAll('.walk-spot').length,3);
    for(const [index,item] of choices.entries()){
      const [action,id]=item.split('/');
      const button='[data-spot="'+index+'"]';
      assert.equal(find(button).dataset.action,action);
      assert.equal(find(button).dataset.id,id);
      await click(button);
      assert.equal(find('.walk-sheet [data-counter-view]').dataset.counterView,String(index));
      assert.equal(find('.walk-switch [aria-pressed=true]').dataset.id,String(index));
      assert.equal(saved(),before);
      if(action==='nav'||action==='hub-place'){
        await click('.walk-sheet .drawer-foot [data-action="'+action+'"][data-id="'+id+'"]');
        assert.equal(find('.game-shell').dataset.view,action==='nav'?id:'town');
        await click('.walk-return');
      }else{
        assert.equal(find('.drawer').dataset.panel,action);
        if(id)assert.equal(find('.drawer').dataset.item,id);
        await click('.drawer-close');
      }
      assert.equal(find('.walk-jobs').dataset.id,place);
      assert.equal(saved(),before);
    }
    await click('[data-action=walk-out]');
    assert.equal(find('.walk-enter').dataset.id,place);
  }
});

test('map shortcuts reach the same rooms and upgrades redirect completed work to its follow-up',async t=>{
  const {window,click,find,loads,state}=await checkIn(t);
  const {VacancyWalkRooms:rooms}=window;
  const s=state();
  await click('.map-pin[data-id="Diner"]');
  assert.equal(loads.at(-1).interior,true);
  assert.ok(!loads.at(-1).walk);
  await click('.walk-inside');
  assert.equal(find('.walk-jobs').dataset.id,'Diner');
  assert.equal(loads.at(-1).walk,true);
  s.colony.battery=true;
  assert.equal(rooms.actions('Garage',s)[0].id,'install');
  s.colony.van=true;
  assert.equal(rooms.actions('Garage',s)[0].id,'ferry');
  s.colony.garden=2;
  assert.equal(rooms.actions('Courtyard',s)[0].action,'ledger');
});

test('fast trips stay bounded, obey room walls and leave the survivor at the right door',async t=>{
  const {window}=await launch(t);
  const {VacancyWalkRooms:rooms,VacancyWalk:walk,VacancyMotelPaths:paths}=window;
  for(const door of paths.stops){
    const p=walk.start();
    assert.ok(walk.travel(p,door));
    for(let i=0;i<270&&p.route.length;i++)walk.advance(p,0,0,1/60,false);
    assert.equal(p.route.length,0,door.place+' took more than 4.5s');
    const room=rooms.enter(p,door.place);
    assert.equal(walk.near(room.outside).place,door.place);
    const surface=new Set();
    for(let i=0;i<90;i++)surface.add(walk.advance(room,0,-1,1/60,false));
    assert.equal(room.z,-.55);
    assert.ok(surface.has(['Motel office','Courtyard'].includes(door.place)?'boards':'tile'));
    for(const x of [-1,1]){
      for(let i=0;i<30;i++)walk.advance(room,x,-1,.16,true);
      assert.equal(room.x,x*2.9);
      assert.equal(room.z,-.55);
    }
    walk.travel(room,{x:0,z:22});
    for(let i=0;i<40;i++)walk.advance(room,0,0,.16,true);
    assert.equal(room.z,3.1);
    assert.equal(room.x,0);
  }
});

test('station reach and floor hit testing follow the camera across every viewport',async t=>{
  const {window}=await launch(t);
  const {VacancyStreetRenderer:renderer}=window;
  for(const aspect of [.48,.75,1.7,2.56]){
    for(const x of [-2.25,0,2.25]){
      const camera=renderer.trailCamera(aspect,{x,z:x?-.35:2.5,room:'Clinic'});
      const [u,v]=camera.project(x,1,-1.1);
      assert.ok(u>0&&u<1&&v>0&&v<1);
      assert.equal(camera.target(u,v).station,x/2.25+1);
      const point=camera.target(...camera.project(x,0,1));
      assert.ok(Math.abs(point.x-x)<1e-5&&Math.abs(point.z-1)<1e-5);
    }
  }
});

test('all walkable sets build without their exterior and fit one bounded mesh in both lighting extremes',async t=>{
  const {window,state}=await checkIn(t);
  const paint=()=>{};
  window.HTMLCanvasElement.prototype.getContext=()=>({
    save:paint,restore:paint,translate:paint,scale:paint,fillRect:paint,strokeRect:paint,fillText:paint,
    createRadialGradient:()=>({addColorStop:paint}),
  });
  for(const sky of ['day','night']){
    const unique=new Set();
    for(const {place} of window.VacancyMotelPaths.stops){
      const model=window.VacancyStreetModels.build({...window.VacancyStreet.snapshot(state(),place,sky),
        lens:'indoor',interior:true,walk:true,closed:sky==='night',garden:2,level:5,van:true,filter:true});
      assert.equal(model.lights.length,12);
      assert.ok(model.mesh.every(Number.isFinite));
      assert.ok(model.total>8000&&model.total<40000,place+' vertices '+model.total);
      unique.add(model.total);
    }
    assert.equal(unique.size,5);
  }
});
