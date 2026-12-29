import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { E } from './vacancy-spare.mjs';
import { launch, now } from './vacancy-host.mjs';

const { VacancyFronts:F, VacancySpareData:{chapter,homecoming}, VacancyLine:L }=globalThis;
const apply=(s,action)=>E.apply(s,{playerId:'a',...action},s.syncedAt);
const add=(s,id)=>apply(s,{type:'createSurvivor',playerId:id,name:id==='a'?'Kit':'Jo',background:'guide',strength:'Intelligence'});
const camp=()=>add(E.create({now,seed:13}),'a');
const until=(s,minute)=>E.sync(s,s.syncedAt+(minute-s.minute)*60000);
const shift=(s,missionId)=>{
  const started=apply(s,{type:'join',missionId});
  return until(started,started.runs[missionId].endsAt);
};
const cut=(g,s,member='a')=>{
  const before=JSON.stringify(s);
  const reel=Array.from(g.window.VacancyReel.cut(s,member));
  assert.equal(JSON.stringify(s),before);
  const dated=reel.filter(x=>x.minute!==null).map(x=>x.minute);
  assert.deepEqual(dated,[...dated].sort((a,b)=>a-b));
  assert.equal(new Set(reel.map(row=>row.id)).size,reel.length);
  for(const row of reel){
    assert.ok(row.title&&row.place);
    for(const {art,text} of row.frames){
      assert.ok(text.length<=151&&!/undefined|\[object Object\]/.test(text),text);
      const asset=art+(art==='gate'?'.jpg':'.webp');
      assert.ok(existsSync(new URL('../public/vacancy/assets/'+asset,import.meta.url)),asset);
    }
  }
  return reel;
};
const words=rows=>rows.flatMap(r=>Array.from(r.frames,f=>f.text)).join(' ');
const key=(g,key)=>g.window.document.activeElement.dispatchEvent(new g.window.KeyboardEvent('keydown',{key,bubbles:true,cancelable:true}));

test('Day 1 is playable before check-in, ends cleanly and cannot create a survivor',async t=>{
  const g=await launch(t);
  const before=g.saved();
  assert.deepEqual(cut(g,g.state()).map(r=>r.id),['opening','bellwether']);
  await g.click('.ticket-title');
  assert.match(g.find('.vf-copy').textContent,/Day 1.*The last key.*little boy/);
  assert.ok(g.find('[data-film=prev]').disabled);
  await g.click('[data-film=toggle]');
  await g.click('[data-film=next]');
  assert.match(g.find('.vf-copy p').textContent,/bridge/);
  await g.click('[data-film=list]');
  assert.equal(g.find('[data-chapter="0"]').getAttribute('aria-current'),'true');
  await g.click('[data-chapter="1"]');
  assert.match(g.find('.vf-copy h2').textContent,/returns counter/);
  key(g,'ArrowLeft');
  assert.match(g.find('.vf-copy p').textContent,/shift list/);
  key(g,'End');key(g,'ArrowRight');
  assert.equal(g.find('.vf-end').hidden,false);
  await g.click('[data-film=again]');
  assert.match(g.find('.vf-copy p').textContent,/little boy/);
  key(g,'Escape');
  assert.equal(g.window.document.activeElement,g.find('.ticket-title'));
  assert.equal(g.find('#app').hidden,true);
  assert.equal(g.saved(),before);
});

test('Journal playback follows the calendar, holds a snapshot across refresh and closes on access loss',async t=>{
  const water=shift(camp(),'cistern');
  const g=await launch(t,{save:JSON.stringify(water)});
  await g.click('[data-arrival=enter]');
  await g.click('.nav-item[data-id=journal]');
  const before=g.saved();
  await g.click('.ticket-journal');
  await g.click('[data-film=list]');
  assert.match(g.find('.vf-index').textContent,/first pail/);
  assert.equal(g.saved(),before);
  const later=shift(water,'garden');
  await g.refresh(JSON.stringify(later));
  assert.doesNotMatch(g.find('.vf-index').textContent,/shallow end/);
  await g.click('[data-film=close]');
  await g.click('.ticket-journal');
  await g.click('[data-film=list]');
  assert.match(g.find('.vf-index').textContent,/first pail.*shallow end/);
  assert.equal(g.saved(),JSON.stringify(later));
  g.window.dispatchEvent(new g.window.CustomEvent('vacancy-access-lost'));
  assert.equal(g.window.document.querySelector('.vac-film'),null);
  assert.equal(g.window.document.body.classList.contains('vf-open'),false);
});

test('the original water run survives 120 newer receipts, repeats and a reload, without inventing a date on an old save',async t=>{
  const g=await launch(t);
  const s=shift(camp(),'cistern'),at=s.minute;
  while(s.reports.length<120)s.reports.unshift({minute:at,id:'r'+(++s.seq),missionId:'upkeep',outcome:'Complete',story:'Dinner.'});
  const later=shift(s,'garden');
  assert.ok(!later.reports.some(r=>r.firstPail));
  const restored=JSON.parse(JSON.stringify(later));
  const reel=cut(g,restored);
  const first=reel.filter(r=>r.id==='job-cistern');
  assert.equal(first.length,1);
  assert.equal(first[0].minute,at);
  assert.match(words(first),/spoonful/);
  assert.ok(reel.indexOf(first[0])<reel.findIndex(r=>r.id==='job-garden'));
  delete restored.register.film;
  assert.equal(cut(g,restored).find(r=>r.id==='old-cistern').day,null);
});

test('all three North Road decisions use the actual ballot and personal evidence, with no unreached endings',async t=>{
  const g=await launch(t);
  const road=(s,op,target)=>apply(s,{type:'north',op,target});
  for(const [vote,id] of [['shelter','allied'],['trade','wary'],['close','hostile']]){
    let s=camp();
    s.colony.supplies=90;
    s.survivors[0].goods.food=1;
    s=road(road(road(s,'route','9'),'inspect','marigold'),'answer','listen');
    s=road(road(s,'vote',vote),'pledge','food');
    s=add(s,'b');
    assert.ok(!words(cut(g,s)).includes(chapter.story.reveal));
    s=until(s,s.north.deadline);
    const ending=homecoming.outcome[id];
    const closed=words(cut(g,s));
    assert.ok(!closed.includes(ending.visit));
    for(const [path,record] of Object.entries(chapter.endings))
      assert.equal(closed.includes(record.body),path===id);
    s=road(s,'match',String(ending.right));
    const full=cut(g,s);
    assert.equal(full.filter(e=>e.id.startsWith('ending-')).length,6);
    assert.ok(words(full).includes(ending.visit));
    assert.ok(words(full).includes(chapter.story.yard));
    const friend=words(cut(g,s,'b'));
    assert.ok(!friend.includes(ending.visit));
    assert.ok(!friend.includes(chapter.answers.find(a=>a.id==='listen').line));
  }
});

test('Six Fronts first broadcast, all six clues and final night follow the actual scouting sequence after log rollover',async t=>{
  const g=await launch(t);
  let s=camp();
  const order=(op,arg='')=>{s=apply(s,F.quote(s,s.survivors[0],op,String(arg)));};
  assert.ok(!cut(g,s).some(x=>x.topic==='fronts'));
  order('start');
  s.colony.supplies=80;
  for(let j=0;j<12;j++){
    if(s.survivors[0].energy<1)s=until(s,E.nextRefill(s.minute,s));
    const site=s.fronts.known.find(id=>!s.fronts.explored.includes(id));
    order('scout',site);
    const titles=cut(g,s).map(r=>r.title);
    assert.equal(titles.includes('The night operator'),s.fronts.evidence.length>=3);
    assert.equal(titles.includes('Leave a light on'),s.fronts.evidence.length>=6);
  }
  s.fronts.log=[];
  const recorded=cut(g,s).filter(x=>x.topic==='fronts');
  assert.equal(recorded[0].id,'yard');
  assert.ok(recorded.every(r=>r.day!==null));
  assert.deepEqual(recorded.filter(r=>r.id.startsWith('clue-')).map(r=>r.title),s.fronts.evidence.map(i=>F.evidence[i][0]));
  assert.equal(recorded.at(-1).id,'broadcast-5');
});

test('postcards, memories and desk papers require the actual discoveries',async t=>{
  const g=await launch(t);
  const s=camp();
  s.colony.line.album.lunchpail={ends:[1,0],stamps:1};
  s.colony.line.channels[0].cleared=1;
  const member=s.survivors[0];
  member.desk={...member.desk,cards:2};
  const reel=cut(g,s);
  assert.ok(words(reel).includes(L.story('lunchpail').routes[0][4]));
  assert.ok(!words(reel).includes(L.story('lunchpail').routes[1][4]));
  assert.equal(reel.filter(r=>r.topic==='desk').length,2);
  assert.ok(!reel.some(r=>r.topic==='staff'));
});

test('a late arrival gets their real day, private staff flashbacks and only their own book of pages',async t=>{
  const g=await launch(t);
  const s=until(add(until(camp(),1520),'b'),1610);
  const me=s.survivors[1];
  me.desk={cards:2,pageTimes:{1:s.minute-2,2:s.minute-1}};
  me.staff=globalThis.VacancyStaff.state(me);
  const w=chapter.people[0];
  me.staff.people.push({id:'staff1',trade:w.trade,name:w.name,portrait:w.id,history:10,
    memoriesAt:{3:s.minute-50,6:s.minute-30,10:s.minute}});
  const guest=globalThis.VacancySpareData.inn.stays[0];
  s.stays.signed.push({date:1,by:'Kit',id:guest.id,choice:0});
  const film=cut(g,s,'b');
  assert.equal(film.find(r=>r.id==='key').day,2);
  assert.equal(film.find(r=>r.topic==='desk'&&r.title==='Page 2').minute,s.minute-1);
  assert.ok(words(film).includes(w.memory));
  const before=cut(g,s,'a');
  assert.ok(!words(before).includes(w.memory));
  assert.ok(!before.some(r=>r.topic==='desk'));
  assert.ok(before.some(r=>r.topic==='stays'));
});

test('complete postcard collection, nine Yard 17 accounts, scene art, all earned endings and no duplicate calls',async t=>{
  const g=await launch(t);
  const s=camp();
  for(const row of g.window.VacancyCalls)s.colony.line.album[row.id]={ends:[1,1],stamps:5};
  s.north.ending='wary';s.north.yard=true;s.north.deadline=s.minute-20;
  const files=Object.fromEntries(Array.from({length:9},(_,i)=>[i,i%2]));
  s.colony.town.yard={won:true,files,filedAt:Object.fromEntries(Object.keys(files).map(k=>[k,s.minute-10+Number(k)]))};
  const film=cut(g,s);
  assert.equal(film.filter(r=>r.id.startsWith('postcard-')).length,48);
  assert.equal(film.filter(r=>r.id.startsWith('line-close-')).length,8);
  assert.equal(film.filter(r=>/^yard-\d/.test(r.id)).length,9);
  assert.ok(film.findIndex(r=>r.id==='umbrella')>film.findIndex(r=>r.id==='yard-8'));
  delete s.colony.town.yard.files[7];
  assert.ok(!cut(g,s).some(r=>r.id==='umbrella'));
});

test('a paused screening keeps the underlying game menu and sound setting intact',async t=>{
  const g=await launch(t,{save:JSON.stringify(camp())});
  await g.click('[data-arrival=enter]');
  await g.click('[data-action=game-menu]');
  const before=g.saved();
  const mode=g.window.VacancyAudio.mode();
  await g.click('.ticket-menu');
  Object.defineProperty(g.window.document,'hidden',{value:true,configurable:true});
  g.window.document.dispatchEvent(new g.window.Event('visibilitychange'));
  assert.equal(g.find('[data-film=toggle]').getAttribute('aria-label'),'Play');
  key(g,'Escape');
  assert.equal(g.window.document.activeElement,g.find('.ticket-menu'));
  assert.equal(g.window.VacancyAudio.mode(),mode);
  assert.equal(g.saved(),before);
});
