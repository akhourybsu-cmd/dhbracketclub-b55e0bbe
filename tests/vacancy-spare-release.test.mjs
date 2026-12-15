import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { E } from './vacancy-spare.mjs';
import { launch, now, read } from './vacancy-host.mjs';

test('the authenticated function and the client load the same rules in the same order', () => {
  const entry=readFileSync(new URL('../supabase/functions/vacancy-state/index.ts',import.meta.url),'utf8');
  const server=[...entry.matchAll(/import '\.\.\/_shared\/vacancy-([a-z-]+\.js)'/g)].map(m=>m[1]);
  const client=[...read('index.html').matchAll(/<script defer src="([a-z-]+\.js)"><\/script>/g)].map(m=>m[1]);
  assert.ok(client.includes('engine.js'));
  assert.deepEqual(server,client.slice(0,client.indexOf('engine.js')+1));
  for(const file of server){
    const shared=readFileSync(new URL('../supabase/functions/_shared/vacancy-'+file,import.meta.url),'utf8');
    assert.ok(read(file)===shared,'Rules drift in '+file);
  }
});

test('the illustrated register retains the supplied artwork, map and captions', () => {
  const {art,map,sound}=globalThis.VacancySpareData;
  assert.equal(Object.keys(art).length,20);
  for(const [name,meta] of Object.entries(art)){
    const data=readFileSync(new URL('../public/vacancy/'+meta.url,import.meta.url));
    assert.ok(meta.alt?.trim());
    assert.equal(data.toString('ascii',8,12),'WEBP');
    if(['motel','ferry'].includes(name))continue;
    assert.equal(data.byteLength,meta.bytes,name);
    assert.equal(createHash('sha256').update(data).digest('hex'),meta.sha256,name);
  }
  assert.match(read(map.map),/viewBox="0 0 640 365"/);
  assert.equal(Object.keys(sound.cues).length,5);
  for(const cue of Object.values(sound.cues))assert.ok(cue.caption && cue.notes.length);
});

test('an existing colony gains empty shared books without changing a survivor, pack, or trip', () => {
  const playerId='pat';
  let s=E.apply(E.create({now,seed:128}),{type:'createSurvivor',playerId,name:'Pat',
    background:'guide',strength:'Strength'},now);
  s=E.apply(s,{type:'join',playerId,missionId:'cistern',role:E.MISSIONS.find(m=>m.id==='cistern').roles[0].id},now);
  for(const field of ['spareKeys','north','market','staff','stays'])delete s[field];
  const updated=E.sync(JSON.parse(JSON.stringify(s)),now);
  assert.equal(updated.spareKeys,1);
  for(const field of ['colony','survivors','runs','rng','reports'])assert.deepEqual(updated[field],s[field]);
  assert.deepEqual(E.sync(updated,now),updated);
});

test('the reveal bell is deliberate, scoped to the member and captioned even with no audio',async t=>{
  const sounds=[];
  const { window:w }=await launch(t,{sounds});
  const s=E.create({now,seed:712});
  const p={condition:'Ready'};
  const ui=w.VacancySpareUI;
  assert.equal(ui.enabled({...s,spareKeys:undefined},p),false);
  Object.assign(s.north,{ending:'allied',deadline:1400});
  const play=room=>ui.turn('north','bus',room,s,p).cue;
  assert.equal(play('lodge.pat'),'skBell');
  assert.equal(play('lodge.pat'),null);
  assert.equal(play('lodge.joe'),'skBell');
  assert.equal(play('annex.pat'),'skBell');
  assert.equal(sounds.filter(c=>c==='skBell').length,3);
  assert.equal(ui.turn('north','signal','lodge.pat',s,p).cue,'skAir');
});
