// Apply the shipped DH1 migration against disposable source fixtures and real membership helpers.
import assert from 'node:assert/strict';
import { PGlite } from '@electric-sql/pglite';
import { initializeArcadeDb, readMigration, arcadeRpc } from './fixtures/arcade-db.mjs';

const db = new PGlite();
const id = n => '00000000-0000-4000-8000-' + String(n).padStart(12, '0');
const [a,b,c,privateMember,club,elsewhere] = [1,2,3,4,5,6].map(id);
const slugs = ['call-sheet-football','nexus-defense','rune-delve','deep-claim','vacancy','landfall',
  'dh-showdown','lockbox','readshift','narrative-rpg','splendid-journey'];
const standings = (slug,member=a,group=club,role='authenticated') =>
  arcadeRpc(db,role,member,'dh_game_standings',{p_club:group,p_game:slug});
const denied = task => assert.rejects(task, e => e.code === '42501');
async function helper(file,name) {
  const text=await readMigration(file);
  const offset=text.indexOf('function public.'+name+'(');
  assert.ok(offset>0);
  await db.exec('create or replace '+text.slice(offset,text.indexOf('$$;',offset)+3));
}
try {
  await initializeArcadeDb(db);
  await db.exec(`
    alter function public.is_club_admin(uuid,uuid) set search_path=public;
    alter table clubs add column settings jsonb default '{}';
    alter table club_members add column id uuid primary key default gen_random_uuid(), add column joined_at timestamptz default now();
    alter table club_installed_assets add column installed_at timestamptz default now();
    create table rune_puzzle_receipts(user_id uuid, room_id text, created_at timestamptz default now());
    create table journey_campaign_runs(user_id uuid, campaign_id uuid, ending_key text, status text, started_at timestamptz default now(), completed_at timestamptz, is_test_run boolean);
    create table dc_companies(id uuid, user_id uuid, club_id uuid);
    create table dc_social_preferences(company_id uuid, standings_enabled bool);
    create table dc_expeditions(company_id uuid, mode text, status text, target_y int);
    create table csf_seasons(id uuid, club_id uuid);
    create table csf_fixtures(id uuid,season_id uuid,home_id uuid,away_id uuid,winner_id uuid,status text,home_score int,away_score int,forfeit bool,final_at timestamptz);
    create table dh_feat_coaching(user_id uuid,fixture_id uuid,team_id uuid);
    create table nexus_core_runs(user_id uuid,club_id uuid,waves int,mode text,balance_version int,difficulty int);
    create table vacancy_action_receipts(member_id uuid,club_id uuid,action jsonb);
    create table landfall_receipts(member_id uuid,club_id uuid,action jsonb);
    create table showdown_challenges(challenger_id uuid,recipient_id uuid,club_id uuid,winner_id uuid,status text,completed_at timestamptz);
    create table lockbox_adventure_books(member_id uuid,club_id uuid,best int[]);
    create table readshift_stats(user_id uuid,club_id uuid,games_played int,games_won int);
    create table narrative_messages(sender_id uuid,campaign_id uuid,character_id uuid,message_type text,visibility text,body text,created_at timestamptz);
    create table narrative_campaigns(id uuid,club_id uuid,visibility text,status text);
    insert into clubs(id) values ('${club}'),('${elsewhere}');
    insert into club_members(user_id,club_id) values ('${a}','${club}'),('${b}','${club}'),('${c}','${elsewhere}'),('${privateMember}','${club}');
    insert into dh_private_accounts values ('${privateMember}','${id(70)}');
  `);
  for(const [user,name] of [[a,'Ada'],[b,'Bert'],[c,'Caz'],[privateMember,'Masked']]){
    await db.query('insert into auth.users values ($1)',[user]);
    await db.query('insert into profiles(id,display_name) values($1,$2)',[user,name]);
  }
  await db.query("insert into platform_assets(slug) select unnest($1::text[])",[slugs]);
  await db.exec(`insert into club_installed_assets(club_id,asset_id) select c.id,a.id from clubs c cross join platform_assets a`);
  await helper('20261228085000_dh_feat_member_flag.sql','dh_feat_public_source');
  await helper('20261228090000_dh_feat_world_sources.sql','dh_feat_world_action');
  await helper('20261102060000_deep_claim_club_operations.sql','dc_public_company_v5');
  const migration = await readMigration('20261229093000_game_standings.sql');
  await db.exec(migration);
  await db.exec(migration);
  await denied(standings('vacancy',a,club,'anon'));
  await denied(standings('vacancy',c));
  await denied(standings('vacancy',privateMember));
  await denied(standings('vacancy',a,elsewhere));
  await denied(arcadeRpc(db,'authenticated',a,'dh_disc_totals',{p_club:club,p_game:'vacancy'}));
  await db.exec('set role authenticated');
  await denied(db.query('select * from dh_disc_milestones'));
  await denied(db.query("insert into dh_disc_milestones default values"));
  await db.exec('reset role');
  for (const slug of slugs) assert.deepEqual(await standings(slug), {totalMembers:0,entries:[]});
  console.log('PASS public grants, membership, private accounts, protected milestones, empty boards, migration retry');
  await db.exec(`
    select set_config('test.uid','${a}',false);
    insert into rune_puzzle_receipts(user_id,room_id) values ('${a}','A'),('${a}','A'),('${a}','B'),('${b}','C');
    insert into journey_campaign_runs(user_id,campaign_id,ending_key,status,is_test_run)
      values ('${a}','${id(11)}','left','active',false),('${a}','${id(11)}','left','active',false),
             ('${a}','${id(11)}','right','active',true),('${a}','${id(11)}',null,'active',false);
    update journey_campaign_runs set status='completed', completed_at=now();
    insert into dc_companies values ('${id(88)}','${a}','${club}'),('${id(89)}','${b}','${club}');
    insert into dc_social_preferences values ('${id(88)}',true),('${id(89)}',false);
    insert into dc_expeditions values ('${id(88)}','explore','collected',50),('${id(88)}','explore','active',200),('${id(89)}','extract','ready',99);
    insert into csf_seasons values ('${id(9)}','${club}');
    insert into csf_fixtures values ('${id(10)}','${id(9)}','${id(12)}','${id(13)}','${id(12)}','final',31,7,false,now()),
      ('${id(11)}','${id(9)}','${id(12)}','${id(13)}','${id(12)}','final',31,0,true,now());
    insert into dh_feat_coaching values ('${a}','${id(10)}','${id(12)}'),('${a}','${id(11)}','${id(12)}');
    insert into nexus_core_runs values ('${a}','${club}',14,'endless',7,1),('${a}','${club}',70,'endless',6,2),
      ('${a}','${club}',12,'endless',6,1),('${a}','${club}',70,'endless',5,1);
    insert into vacancy_action_receipts values ('${a}','${club}','{"type":"desk"}'),('${a}','${club}','{"type":"patch"}'),
      ('${a}','${club}','{"type":"signup"}'),('${a}','${elsewhere}','{"type":"desk"}'),('${privateMember}','${club}','{"type":"desk"}');
    insert into landfall_receipts values ('${a}','${club}','{"k":"build","n":4}'),('${a}','${club}','{"k":"project","n":3}'),
      ('${a}','${club}','{"k":"office","i":3}');
    insert into showdown_challenges values ('${a}','${b}','${club}','${a}','completed',now()),
      ('${a}','${b}','${club}','${a}','expired',now()),('${a}','${privateMember}','${club}','${a}','completed',now());
    insert into lockbox_adventure_books values ('${a}','${club}','{1,2,3}');
    insert into readshift_stats values ('${a}','${club}',11,3),('${b}','${club}',5,3),('${c}','${club}',6,5);
    insert into narrative_campaigns values ('${id(81)}','${club}','club_public','active'),('${id(82)}','${club}','invite_only','active');
    insert into narrative_messages values ('${a}','${id(81)}','${id(83)}','player','public','hello',now()),
      ('${a}','${id(81)}','${id(83)}','player','private','hidden',now()-interval '1 day'),
      ('${a}','${id(82)}','${id(83)}','player','public','invite',now()-interval '2 days');
  `);
  for(const [i,slug] of slugs.entries()) {
    const board = await standings(slug);
    assert.deepEqual(board.entries[0],{score:[1,14,2,50,2,2,1,6,3,1,1][i],rank:1,displayName:'Ada',isMe:true},slug);
    assert.equal(board.totalMembers,['dh-showdown','readshift'].includes(slug)?2:1,slug);
  }
  assert.deepEqual((await standings('readshift')).entries.map(row=>row.rank),[1,1]);
  console.log('PASS eleven scoped disc queries, tie ranks, current membership, Deep Claim opt-in, protected stories, duplicate stamps');
  await db.exec(`update club_installed_assets set visible_to_members=false;`);
  await denied(standings('rune-delve'));
  await db.exec(`insert into rune_puzzle_receipts(user_id,room_id) values ('${a}','C');update club_installed_assets set visible_to_members=true,enabled=false;`);
  await denied(standings('readshift'));
  await db.exec(`update club_installed_assets set enabled=true;`);
  assert.equal((await standings('rune-delve')).entries[0].score,2);
  await db.exec(`delete from club_members where user_id='${a}'`);
  assert.deepEqual(await standings('rune-delve',b),{entries:[],totalMembers:0});
  console.log('PASS hidden games, disabled assets and removal cleanup');
} finally {await db.close()}
