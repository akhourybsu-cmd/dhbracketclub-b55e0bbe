import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { tableDb, club } from './fixtures/flamingo-db.mjs';
import { arcadeRpc } from './fixtures/arcade-db.mjs';

const {db, rpc} = await tableDb(process.argv[2]);
const home = n => rpc(n, 'fp_home_turn');
const denied = promise => assert.rejects(promise, e => e.code === '42501');
let revision = 0;
const act = async (n, op, options) => {
  const result = await rpc(n, 'fp_act', {p_revision: revision, p_action:{op,...options}, p_request:randomUUID()});
  revision = result.revision;
  return result;
};

try {
  await denied(arcadeRpc(db,'anon',null,'fp_home_turn',{p_club:club}));
  await denied(home(7));
  assert.equal(await home(1), null);
  await act(4,'claim',{part:'gm'});
  assert.deepEqual((await home(2)).seats, {gm:'Leo'});
  await act(1,'claim',{part:'klassic'});
  await act(2,'claim',{part:'taco'});
  const scene = {place:'The dock',cast:['taco'],part:'all',body:'The last boat pulls in.',question:'Who takes the line?'};
  await act(4,'scene',scene);
  const open = await home(2);
  assert.deepEqual(open.scene, {place:scene.place, cast:scene.cast, focus:'all', question:scene.question});
  assert.equal(open.last,null);
  assert.equal(open.mine,'taco');
  assert.equal((await home(1)).mine,'klassic');
  assert.equal((await home(5)).mine,null);
  const playerLine = 'I grab the line.';
  await act(2,'say',{body:playerLine});
  assert.equal((await home(4)).scene.focus,'gm');
  assert.equal((await home(4)).last.body,playerLine);
  const line = 'A stranger reaches down to help. Do you take his hand?';
  await act(4,'narrate',{body:line,part:'taco'});
  await act(1,'ooc',{body:'Off topic'});
  for (const n of [1,2,4,5]) {
    const prompt = await home(n);
    assert.equal(prompt.scene.focus,'taco');
    assert.equal(prompt.seats.taco,'Jo');
    assert.deepEqual(prompt.last,{speaker:'Game master', body:line});
    assert.deepEqual(Object.keys(prompt).sort(), ['last','mine','parts','reserved','scene','seats']);
    assert.ok(prompt.parts.every(p=>Object.keys(p).sort().join(',')==='id,name'));
  }
  await act(4,'focus',{part:'all'});
  assert.equal((await home(1)).scene.focus,'all');
  await act(2,'release',{part:'taco'});
  assert.equal((await home(2)).reserved,'taco');
  assert.equal((await home(4)).seats.taco,undefined);
  await act(4,'scene',{...scene,cast:['klassic'],part:'klassic'});
  assert.equal((await home(2)).last,null);
  await db.query('update club_installed_assets set visible_to_members=false where club_id=$1',[club]);
  await denied(home(1));
  await db.query('update club_installed_assets set visible_to_members=true,enabled=false where club_id=$1',[club]);
  await denied(home(2));
  console.log('Flamingo Home • named, open, GM, offstage, vacancy, access and public cue checks passed');
} finally {
  await db.close();
}
