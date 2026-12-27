import assert from 'node:assert/strict';
import test from 'node:test';
import { JSDOM } from 'jsdom';
import { read } from './vacancy-host.mjs';

function street(t,keys=[8,3,5]) {
  const { window } = new JSDOM('<main></main>',{runScripts:'outside-only'});
  t.after(()=>window.close());
  window.matchMedia = () => ({matches:true});
  for (const file of ['calendar','homes','home-art','home-street']) window.eval(read(file+'.js'));
  const homes = window.VacancyHomes;
  const street = window.VacancyHomeStreet;
  const state = homes.init({minute:720,survivors:keys.map(keyNo=>({keyNo,name:'Ada '+keyNo,id:'user'+keyNo}))});
  const host = window.document.querySelector('main');
  const draw = selected=>{
    host.innerHTML = street.view(state,state.survivors[0],selected);
    street.focus(host,selected);
  };
  return {window,state,street,draw,host};
}

test('one street in key order, including empty plots. Only my plot and built cabins open',t=>{
  const {state,draw,host} = street(t);
  const [me,neighbor,reserved] = state.survivors;
  neighbor.name = 'A & B <img src=x> "';
  neighbor.home.built = true;
  neighbor.home.starCount = 3;
  neighbor.home.stars = [];
  state.minute = 21*60;
  const before = JSON.stringify(state);
  draw();
  assert.deepEqual([...host.querySelectorAll('[data-lot]')].map(n=>n.dataset.lot),['3','5','8']);
  assert.equal(host.querySelectorAll('[data-action="lamp-visit"]').length,2);
  const visit = host.querySelector('[data-action="lamp-visit"][data-id="3"]');
  assert.ok(visit.querySelector('.lr-art'));
  assert.equal(visit.querySelector('bdi').textContent,neighbor.name);
  assert.ok(visit.getAttribute('aria-label').includes(neighbor.name));
  assert.equal(host.querySelector('img'),null);
  assert.equal(visit.querySelector('.vhr-stars').textContent,'★ 3');
  assert.ok(host.querySelector('.vhr-night'));
  assert.equal(host.querySelector('[aria-current]').dataset.lot,String(me.home.lot));
  assert.match(host.querySelector('.vhr-mine button').textContent,/Build free/);
  assert.equal(host.querySelector(`[data-lot="${reserved.keyNo}"] button`),null);
  assert.equal(JSON.stringify(state),before);
});

test('reopening on an old or unknown key lands on my cabin. A single lot needs no arrows',t=>{
  const {state,street:row,draw,host}=street(t,[7]);
  state.survivors[0].home.built=true;
  draw(4);
  assert.equal(row.current(host),7);
  assert.match(host.querySelector('.vhr-mine button').textContent,/Your cabin/);
  assert.equal(host.querySelector('[data-action="lamp-pan"]'),null);
  assert.equal(row.pan(host,1),7);
  assert.equal(host.querySelector('.vhr-position'),null);
});

test('swipes, arrows and keyboard travel between actual neighbors and remember the visible lot',t=>{
  const {window,state,street:row,draw,host}=street(t);
  state.survivors[1].home.built=true;
  draw(3);
  const track = host.querySelector('.vhr-scroll');
  // Emulate a 320px viewport with 240px plots and centered end caps.
  Object.defineProperty(track,'clientWidth',{value:320});
  Object.defineProperty(track,'scrollWidth',{value:800});
  for (const [i,n] of [...track.querySelectorAll('.vhr-lot')].entries()) {
    Object.defineProperty(n,'offsetWidth',{value:240});
    Object.defineProperty(n,'offsetLeft',{value:40+i*240});
  }
  const previous=host.querySelector('[data-action="lamp-pan"][data-id="-1"]');
  const next=host.querySelector('[data-action="lamp-pan"][data-id="1"]');
  assert.equal(previous.disabled,true);
  assert.equal(host.querySelector('.vhr-position').textContent,'1 / 3');
  track.scrollLeft=240;
  track.dispatchEvent(new window.Event('scroll'));
  assert.equal(row.current(host),5);
  assert.equal(previous.disabled,false);
  assert.equal(host.querySelector('.vhr-position').textContent,'2 / 3');
  assert.equal(row.pan(host,1),8);
  assert.equal(next.disabled,true);
  assert.equal(host.querySelector('.vhr-position').textContent,'3 / 3');
  assert.equal(row.pan(host,-1),5);
  track.dispatchEvent(new window.KeyboardEvent('keydown',{key:'ArrowLeft',bubbles:true}));
  assert.equal(row.current(host),3);
  assert.equal(window.document.activeElement.dataset.id,'3');
  track.dispatchEvent(new window.KeyboardEvent('keydown',{key:'End',bubbles:true}));
  assert.equal(row.current(host),8);
  draw(row.current(host));
  assert.equal(row.current(host),8);
});
