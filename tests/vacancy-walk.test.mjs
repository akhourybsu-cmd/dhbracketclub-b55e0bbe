import test from 'node:test';
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { launch, now, read } from './vacancy-host.mjs';

const world = {};
for (const file of ['motel-paths.js','motel-walk.js','street-renderer.js']) {
  runInNewContext(read(file), { window:world });
}
const { VacancyWalk:walking, VacancyMotelPaths:paths, VacancyStreetRenderer:renderer } = world;

test('every stop is reachable from every other stop, with or without stride animation', () => {
  for (const reduced of [true,false]) {
    for (const from of [paths.start,...paths.stops]) {
      for (const to of paths.stops) {
        const p = { ...walking.start(), x:from.x, z:from.z };
        assert.equal(walking.travel(p,to),true);
        for (let frame=0; frame<1300 && (p.route.length||p.facingDoor); frame++) {
          const previous = { ...p };
          walking.advance(p,0,0,[.016,.047,.034,.092][frame%4],reduced);
          assert.ok(paths.clear(previous,p), from.place+' to '+to.place+' through a wall');
          if (reduced) assert.equal(p.pace,0);
        }
        assert.equal(p.route.length,0);
        assert.equal(walking.near(p)?.place,to.place);
        assert.equal(p.yaw,0);
        assert.equal(p.goal,'');
      }
    }
  }
});

test('manual input takes over a route, steps respect distance, and hidden time cannot jump the pool', () => {
  const p = walking.start();
  walking.travel(p,paths.stops[0]);
  assert.equal(walking.advance(p,0,-1,60,false),undefined);
  assert.ok(p.pace>0);
  assert.equal(p.route.length,0);
  assert.equal(p.goal,'');
  assert.ok(p.z>7);
  const heard = new Set();
  for (let i=0;i<100;i++) {
    const sound = walking.advance(p,0,-1,.05,false);
    if (sound) heard.add(sound);
  }
  assert.deepEqual([...heard],['gravel','puddle']);
  assert.equal(walking.near(p)?.place,'Courtyard');
  assert.equal(walking.advance(p,0,-1,.1,false),undefined);
  assert.equal(p.pace,0);
  assert.equal(walking.travel(p,{x:0,z:0}),false);
});

test('phone and desktop taps resolve storefronts, pool rim and bare gravel in camera coordinates', () => {
  for (const aspect of [.55,1.03,2.4]) {
    for (const stop of paths.stops) {
      const eyeX=stop.x*.91;
      const camera=renderer.trailCamera(aspect,{x:eyeX,z:stop.z+1});
      const project=(x,y,z)=>{
        const dy=y-camera.eye[1],dz=z-camera.eye[2];
        const k=.5*camera.f/(dy*camera.forward[1]+dz*camera.forward[2]);
        return camera.target(.5+k*(x-eyeX)/aspect,.5-k*(camera.up[1]*dy+camera.up[2]*dz));
      };
      const pool=stop.place==='Courtyard';
      assert.equal(project(stop.x,pool ? .55 : 1,pool?1.8:stop.z-1.25).place,stop.place);
      const hit=project(stop.x,0,stop.z+.38);
      assert.ok(Math.abs(hit.x-stop.x)<1e-6 && Math.abs(hit.z-stop.z-.38)<1e-6);
    }
  }
});

test('return from a visit or club refresh preserves position with no change to a game save', async t => {
  const { window: { ColonyEngine: engine } } = await launch(t);
  const state = engine.apply(engine.create({now,seed:158}), {
    type:'createSurvivor',playerId:'sam',name:'Sam',background:'guide',strength:'Intelligence',
  }, now);
  const { window, click, find, saved, refresh } = await launch(t,{save:JSON.stringify(state)});
  window.WebGLRenderingContext = class {};
  const loads=[];
  window.VacancyStreetRenderer.create=()=>({load:m=>loads.push(m),draw(){}});
  const walk = window.VacancyWalk;
  const sounds=[];
  window.VacancyAudio={...window.VacancyAudio,location:room=>sounds.push(room)};
  const p = walk.start();
  walk.start=()=>p;
  const bind=walk.bind;
  let controls;
  walk.bind=(...args)=>{controls=bind(...args);return controls;};
  await click('[data-arrival=enter]');
  const before=saved();
  await click('.walk-open');
  assert.equal(loads.at(-1).walk,true);
  assert.equal(window.document.querySelector('.walk-tour'),null);
  await click('.walk-routes');
  await click('[data-walk-to="Motel office"]');
  controls.update(.12,true);
  await click('.walk-stop');
  assert.equal(controls.moving(),false);
  assert.equal(p.goal,'');
  assert.equal(window.document.querySelector('.walk-enter,.drawer'),null);
  await click('.walk-routes');
  await click('[data-walk-to="Clinic"]');
  assert.equal(p.goal,'Clinic');
  for(let i=0;i<500&&p.route.length;i++)controls.update(.07,true);
  assert.equal(find('.walk-enter').dataset.id,'Clinic');
  assert.equal(sounds.at(-1),'Clinic');
  await refresh();
  assert.equal(find('.walk-enter').dataset.id,'Clinic');
  await click('.walk-enter');
  assert.equal(loads.at(-1).place,'Clinic');
  assert.equal(loads.at(-1).interior,true);
  assert.equal(window.document.querySelector('.drawer'),null);
  await click('.walk-jobs');
  assert.equal(find('.drawer').dataset.item,'Clinic');
  await click('.drawer-close');
  assert.equal(find('.walk-jobs').dataset.id,'Clinic');
  await click('[data-action=walk-out]');
  assert.equal(find('.walk-enter').dataset.id,'Clinic');
  await click('.walk-map');
  assert.equal(window.document.querySelector('.walk-stage'),null);
  assert.equal(saved(),before);
});

test('a shift arriving during a walk changes the coat to a guide without moving or recalling the worker',async t=>{
  const { window:{ ColonyEngine:engine } }=await launch(t);
  const state=engine.apply(engine.create({now,seed:159}), {
    type:'createSurvivor',playerId:'lee',name:'Lee',background:'cook',strength:'Intelligence',
  },now);
  const { window, click, find, saved, refresh }=await launch(t,{save:JSON.stringify(state)});
  const loads=[];
  window.WebGLRenderingContext=class {};
  window.VacancyStreetRenderer.create=()=>({load:m=>loads.push(m),draw(){}});
  await click('[data-arrival=enter]');
  await click('.walk-open');
  await click('.walk-routes');
  await click('[data-walk-to="Garage"]');
  const worker=loads.at(-1).coat;
  const busy=engine.apply(state,{type:'join',playerId:'lee',missionId:'cistern'},now);
  await refresh(JSON.stringify(busy));
  find('.walk-tour');
  assert.match(find('.walk-stop').textContent,/Garage/);
  assert.notEqual(loads.at(-1).coat,worker);
  const before=saved();
  const lost=new window.Event('webglcontextlost',{cancelable:true});
  find('.map-stage canvas').dispatchEvent(lost);
  assert.equal(window.document.querySelector('.world-scene.interactive'),null);
  find('.map-pin[data-id="Diner"]');
  await click('.nav-item[data-id=board]');
  assert.equal(saved(),before);
});
