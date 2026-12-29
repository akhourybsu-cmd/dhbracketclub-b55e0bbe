// node scripts/test-dh-world-feats-db.mjs — isolated PostgreSQL with the
// actual receipt functions and the league's plan freeze. No live data.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createLeagueTestDb } from './lib/call-sheet-test-db.mjs';

const { db, club, users, asUser } = await createLeagueTestDb();
const [alice, bob, delegate, hidden] = users;
const [workspace, sandbox, season, home, away] = Array.from({length:5}, () => randomUUID());
const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const install = async name => db.exec(await read('supabase/migrations/'+name+'.sql'));
const scalar = async (sql, args=[]) => Object.values((await db.query(sql,args)).rows[0])[0];
const metrics = (u=alice) => scalar('select dh_feat_world_metrics($1)',[u]);
const days = (u=alice) => scalar('select coalesce(array_agg(d::text order by d),array[]::text[]) from dh_feat_world_days($1) d',[u]);
const dirty = u => scalar('select exists(select from dh_feat_accounts where user_id=$1 and dirty)',[u]);
const clean = () => db.exec('update dh_feat_accounts set dirty=false');

async function game(week, stage='regular') {
  const id = await scalar('insert into csf_fixtures(season_id,week,stage,home_id,away_id) values ($1,$2,$3,$4,$5) returning id',[season,week,stage,home,away]);
  await db.query('insert into csf_plans(fixture_id,team_id) values ($1,$2),($1,$3)',[id,home,away]);
  return id;
}
async function lock(id, team, coach) {
  await asUser(coach);
  await db.query('update csf_plans set locked=true where fixture_id=$1 and team_id=$2',[id,team]);
  await db.query('select csf_freeze($1,$2)',[id,team]);
}
const final = (id,forfeit=false) => db.query(
  "update csf_fixtures set status='final',home_score=28,away_score=14,winner_id=home_id,forfeit=$2,final_at=now() where id=$1",[id,forfeit]);

try {
  await db.exec(`
    alter table clubs add column settings jsonb default '{}';
    create table dh_private_accounts(user_id uuid primary key,workspace_id uuid unique);
    create or replace function dh_public_member(uuid) returns boolean language sql stable as $$
      select not exists(select from public.dh_private_accounts where user_id=$1)
    $$;
    create table dh_feat_accounts(user_id uuid primary key,dirty boolean default true);
    insert into clubs values ('${workspace}','active','{}'),('${sandbox}','active','{"private_session":true}');
    insert into dh_private_accounts values ('${hidden}','${workspace}');
    insert into csf_seasons(id,club_id,number,name,status) values ('${season}','${club}',1,'Season 1','active');
    insert into csf_franchises(id,club_id,owner_id,identity) values
      ('${home}','${club}','${alice}','{}'),('${away}','${club}','${bob}','{}');
    insert into csf_entries(season_id,team_id,coach_id,identity,draw_no) values
      ('${season}','${home}','${alice}','{}','a'),('${season}','${away}','${bob}','{}','b');
    insert into csf_audit(season_id,team_id,action,reason) values ('${season}','${away}','delegate','Replaced a coach');
  `);
  for (const name of ['20261212090000_vacancy_colony','20261212090100_vacancy_asset',
    '20261221170000_vacancy_observations','20261213183000_landfall','20261213183100_landfall_access',
    '20261228085000_dh_feat_member_flag']) await install(name);
  await db.exec(`
    update platform_assets set is_active=true where slug='landfall';
    insert into club_installed_assets select '${club}',id,true,true from platform_assets where slug in ('landfall','vacancy');
    insert into vacancy_colonies values ('${workspace}',1,'{}'),('${sandbox}',1,'{}'),('${club}',1,'{}');
    insert into vacancy_action_receipts values ('${club}','${alice}',gen_random_uuid(),'{"type":"upgrade"}',null);
  `);
  const old = await game(1);
  await lock(old,home,alice);
  await lock(old,away,bob);
  await final(old);
  await install('20261228090000_dh_feat_world_sources');
  await db.exec('create table dh_feat_catalog(key text primary key,description text)');
  await install('20261230090000_vacancy_fronts_dh_score');
  const catalog = JSON.parse(await read('src/lib/feats/worldCatalog.json'));
  const empty = Object.fromEntries(catalog.map(f=>[f.key,0]));
  assert.deepEqual(await metrics(),{...empty,vacancy_growth:1,call_sheet_games:1,call_sheet_wins:1,call_sheet_score:28});
  assert.deepEqual(await metrics(bob),empty);
  assert.deepEqual(await days(),[]);
  console.log('PASS undated history contributes no invented days and ambiguous old coach credit is skipped');

  const vacancy = [club,alice,randomUUID(),{type:'desk',kind:'route'}];
  const submit = () => scalar("select vacancy_commit_v2($1,$2,1,'{}',$3,$4,'[]')",vacancy);
  assert.equal(await submit(),'saved');
  assert.equal(await dirty(alice),true);
  await clean();
  assert.equal(await submit(),'replayed');
  assert.equal(await dirty(alice),false);
  const add = (action, c=club, u=alice, at='2025-01-01 23:30-05') =>
    db.query('insert into vacancy_action_receipts values($1,$2,gen_random_uuid(),$3,$4)',[c,u,action,at]);
  for (const c of [workspace,sandbox]) await add({type:'patch'},c);
  await add({type:'patch'},club,hidden);
  for (const action of [{type:'join'},{type:'raid',verb:'pledge'},{type:'home',op:'star'},{type:'staff',op:'hire'}]) {
    await add(action,club,alice,'2025-01-05 16:00+00');
  }
  assert.equal(await dirty(hidden),false);
  assert.equal(await dirty(alice),false);
  assert.deepEqual(await metrics(hidden),empty);
  const donation={type:'fronts',op:'give',target:'1/15/4/3/materials'};
  for(const c of [workspace,sandbox])await add(donation,c);
  await add(donation,club,hidden);
  assert.equal(await dirty(alice),false);
  assert.equal(await dirty(hidden),false);
  const transfer=[club,alice,randomUUID(),donation];
  const deliver=()=>scalar("select vacancy_commit_v2($1,$2,2,'{}',$3,$4,'[]')",transfer);
  assert.equal(await deliver(),'saved');
  assert.equal(await deliver(),'replayed');
  for (const action of [{type:'patch'},{type:'hub',verb:'give'},{type:'raid',verb:'solve'},
    {type:'home',op:'build'},{type:'home',op:'build'},{type:'home',op:'hearth'},{type:'staff',op:'train'}]) await add(action);
  const expected = {...empty,call_sheet_games:1,call_sheet_wins:1,call_sheet_score:28,
    vacancy_growth:1,vacancy_puzzles:2,vacancy_crates:2,vacancy_routes:1,vacancy_lamp_row:2,vacancy_apprentices:1};
  assert.deepEqual(await metrics(),expected);
  const today=await scalar("select (now() at time zone 'UTC')::date::text");
  assert.deepEqual(await days(),['2025-01-02',today].sort());
  console.log('PASS Vacancy committed actions, replay, UTC days, distinct home upgrades and private exclusions');

  await clean();
  const order = [club,alice,randomUUID(),{k:'project',i:19250,n:1}];
  const build = () => scalar("select landfall_sync_v1($1,$2,$3,$4,0,'{}')",order);
  assert.equal((await build()).rev,1);
  assert.equal(await dirty(alice),true);
  await clean();
  assert.equal((await build()).replay,true);
  assert.equal(await dirty(alice),false);
  for (const action of [{k:'queue',n:4},{k:'buy'},{k:'reserve',n:11},{k:'join'},{k:'vote'}]) {
    await db.query('insert into landfall_receipts values ($1,$2,gen_random_uuid(),$3,now())',[club,alice,action]);
  }
  assert.equal(await dirty(alice),false);
  for (const action of [{k:'build',n:1},{k:'project',n:2},{k:'reserve',n:3},{k:'office',i:19251},
    {k:'office',i:19255},{k:'office',i:19298}]) {
    await db.query('insert into landfall_receipts values ($1,$2,gen_random_uuid(),$3,now())',[club,alice,action]);
  }
  Object.assign(expected,{landfall_builds:3,landfall_industries:2,landfall_reserves:3,landfall_offices:2});
  assert.deepEqual(await metrics(),expected);
  console.log('PASS Landfall replay, order types, industry mix, actual tiers and unique map regions');

  await clean();
  const practice = await game(2);
  await lock(practice,home,alice);
  await lock(practice,away,bob);
  await final(practice,true);
  assert.equal(await dirty(alice),false);
  assert.deepEqual(await metrics(),expected);
  const automated = await game(3);
  await lock(automated,home,'');
  await lock(automated,away,alice);
  await final(automated);
  assert.equal(await dirty(alice),false);
  assert.equal(await dirty(bob),false);
  const playoff = await game(4,'semifinal');
  await lock(playoff,home,alice);
  await db.query('update csf_plans set locked=false,frozen=null where fixture_id=$1 and team_id=$2',[playoff,home]);
  assert.equal(await scalar('select count(*)::int from dh_feat_coaching where fixture_id=$1',[playoff]),0);
  await lock(playoff,home,alice);
  await lock(playoff,away,bob);
  assert.deepEqual(await metrics(),expected);
  await db.query('update csf_entries set coach_id=$1 where season_id=$2 and team_id=$3',[delegate,season,home]);
  await final(playoff);
  assert.equal(await dirty(bob),true);
  assert.equal(await dirty(alice),true);
  assert.equal(await dirty(delegate),false);
  assert.deepEqual(await metrics(delegate),empty);
  assert.deepEqual(await metrics(bob),{...empty,call_sheet_games:1,call_sheet_score:14});
  Object.assign(expected,{call_sheet_games:2,call_sheet_wins:2,call_sheet_playoffs:1});
  assert.deepEqual(await metrics(),expected);
  assert.deepEqual(await days(bob),[today]);
  console.log('PASS actual plan freeze, reopen, delegation, automatic locks, forfeit exclusion and final scoring');

  await db.query('delete from club_members where user_id=$1',[alice]);
  assert.deepEqual(await metrics(),expected);
  for (const role of ['anon','authenticated']) {
    for (const sql of ['select * from dh_feat_coaching','select dh_feat_world_metrics($1)',
      'select dh_feat_world_days($1)','select * from dh_feat_world_activity($1)']) {
      await assert.rejects(db.transaction(async tx=>{
        await tx.exec('set local role '+role);
        await tx.query(sql,sql.includes('$1')?[alice]:[]);
      }),/permission denied/i);
    }
  }
  console.log('PASS lifetime attribution survives leaving a club, raw data and helper RPCs are private');
} finally {
  await db.close();
}
