// Aggregate release check. Apply the real Showdown collector extensions and
// the new migrations to the account, progress and unlock protocol.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createFeatsFixture } from './dh-feats-fixture.mjs';

const fixture = await createFeatsFixture();
const { id, ownerExec: exec, ownerQuery: query } = fixture;
const foundation = await readFile('supabase/migrations/20261101010000_showdown_foundation.sql', 'utf8');
const discovery = await readFile('supabase/migrations/20261101030000_showdown_discovery_feats.sql', 'utf8');
const afterimage = await readFile('supabase/migrations/20261101040000_afterimage_foundation.sql', 'utf8');
const path = 'supabase/migrations/20261101070000_cipher_duel_feats.sql';
const source = await readFile(path, 'utf8');
const fn = name => {
  const value = foundation.match(new RegExp(`create or replace function public\\.${name}\\([\\s\\S]*?\\$\\$[\\s\\S]*?\\$\\$;`, 'i'))?.[0];
  assert.ok(value, `Production ${name} is present`); return value;
};
const afterimageExtension = ['metrics', 'catalog', 'discovery'].map(tag => {
  const value = afterimage.match(new RegExp(`do \\$${tag}\\$[\\s\\S]*?end \\$${tag}\\$;`))?.[0];
  assert.ok(value, `Production Afterimage ${tag} is present`); return value;
}).join('\n');
try {
  await exec(`
    create role service_role;
    alter table public.clubs add column status text not null default 'active';
    create table public.platform_assets(id uuid primary key default gen_random_uuid(),name text not null,slug text not null unique,category text default 'games',short_description text default '',full_description text default '',icon_name text default 'Swords',placement_area text default 'games',requires_configuration boolean default false,is_premium boolean default false,is_active boolean default true,default_configuration_json jsonb default '{}',sort_order integer default 0,updated_at timestamptz default now());
    create table public.showdown_challenges(id uuid primary key,club_id uuid,game_key text,challenger_id uuid,recipient_id uuid,status text,winner_id uuid,outcome text,completed_at timestamptz);
    create table public.showdown_attempts(challenge_id uuid,user_id uuid,total_score integer,solved_count integer,rotations integer,finished_at timestamptz,primary key(challenge_id,user_id));
    create table public.showdown_round_states(challenge_id uuid,user_id uuid,round_number integer,submitted boolean,solved boolean,skipped boolean,score integer,rotations integer,correct_count integer,perfect boolean,primary key(challenge_id,user_id,round_number));
    create table public.showdown_challenge_rounds(challenge_id uuid,round_number integer,minimum_rotations integer,primary key(challenge_id,round_number));
    create table public.showdown_cipher_states(challenge_id uuid,user_id uuid,status text,guess_count integer,primary key(challenge_id,user_id));
    alter table public.drafts add column draft_format text;
    alter table public.draft_picks add column lineup_slot_id text;
    insert into public.clubs(id,name,slug) values('${id(11)}','Second','second-club'),('${id(12)}','Private','tester');
    insert into public.profiles(id,display_name) values('${id(4)}','Dana'),('${id(7)}','Hidden');
    insert into public.club_members(user_id,club_id) values('${id(4)}','${id(10)}'),('${id(1)}','${id(11)}'),('${id(2)}','${id(11)}'),('${id(7)}','${id(12)}');
    insert into public.dh_private_accounts(user_id,workspace_id,profile_snapshot,membership_snapshot) values('${id(7)}','${id(12)}','{}','{}');
  `);
  await exec(fn('showdown_member_valid'));
  await exec(fn('showdown_member_metrics'));
  await exec(discovery);
  await exec(afterimageExtension);
  await exec(source);
  await exec(await readFile('scripts/fixtures/dh-feat-extensions.sql','utf8'));
  const load = async file => exec(await readFile('supabase/migrations/20261228'+file+'.sql','utf8'));
  await load('085000_dh_feat_member_flag');
  await load('090000_dh_feat_world_sources');
  await load('091000_dh_feat_arcade_sources');
  await load('092000_dh_feat_social_sources');
  await load('093000_dh_feat_competition_sources');
  const member=id(1), club=id(10);
  const readBoard=async()=>{
    const result=await fixture.rpc('dh_feats_board',{p_club_id:club});
    assert.equal(result.error,null);
    return result.data;
  };
  await readBoard();
  await exec(`
    update dh_feat_accounts set pinned='{drop_posts}' where user_id='${member}';
    insert into dh_feat_unlocks(user_id,feat_key,tier,points,target,historical) values('${member}','drop_posts',1,7,1,false);
    insert into public.nexus_core_profiles(user_id,unlocks) values('${member}','{orbit,arc,rail,mortar,laser,venom,flak,repulsor,finisher,repair,arc}');
    insert into public.vacancy_action_receipts values
      ('${club}','${member}',gen_random_uuid(),'{"type":"hub","verb":"give"}','2026-01-01'),
      ('${club}','${member}',gen_random_uuid(),'{"type":"desk"}',null),
      ('${id(12)}','${member}',gen_random_uuid(),'{"type":"desk"}','2026-01-15');
    insert into public.landfall_receipts values ('${club}','${member}',gen_random_uuid(),'{"k":"build","n":1}','2026-01-01');
    insert into media_lists_ratings(club_id,user_id,category,external_id,created_at) values ('${club}','${member}','movies','one','2026-01-01');
  `);
  for (const [n,format,live,status,size] of [
    [30,'lineup',false,'complete',3],[31,'classic',true,'complete',4],
    [32,'classic',true,'complete',2],[33,'classic',false,'in_progress',4],
  ]) {
    await query('insert into drafts(id,club_id,draft_format,is_live,num_rounds,status) values($1,$2,$3,$4,4,$5)',[id(n),club,format,live,status]);
    for(let i=1;i<=size;i++)await query(`insert into draft_results(draft_id,user_id,rank,pick_ratings,created_at)
      values($1,$2,$3,'[{"score":8},{"score":8},{"score":8},{"score":9}]','2026-01-02')`,[id(n),id(i),i]);
    await query('insert into draft_picks(draft_id,user_id,lineup_slot_id) select $1,$2,n::text from generate_series(1,4)n',[id(n),member]);
  }
  for (const [n,c,game,score,status] of [
    [50,10,'prism_break',1500,'completed'],[51,11,'afterimage',375,'completed'],
    [52,11,'afterimage',375,'active'],[53,11,'cipher_duel',0,'completed'],
    [54,10,'cipher_duel',0,'completed'],[55,11,'afterimage',0,'expired'],
  ]) {
    const args=[id(n),member,id(2)];
    await query(`insert into showdown_challenges values($1,$4,$5,$2,$3,$6,$2,'win','2026-01-03')`,[...args,id(c),game,status]);
    await query(`insert into showdown_attempts values ($1,$2,$3,3,3,'2026-01-03')`,[id(n),member,score]);
    if(game==='cipher_duel'){
      await query("insert into showdown_cipher_states values($1,$2,'solved',3),($1,$3,'exhausted',10)",args);
    }else{
      await query('insert into showdown_challenge_rounds select $1,n,1 from generate_series(1,3)n',[id(n)]);
      await query('insert into showdown_round_states select $1,$2,n,true,true,false,125,1,n+2,true from generate_series(1,3)n',[id(n),member]);
    }
  }
  const install=()=>load('094000_dh_score_coverage');
  const snapshot=async()=>(await query('select * from dh_feat_unlocks order by user_id,feat_key,tier')).rows;
  const before=await snapshot();
  await install();
  const migrated=await snapshot();
  for(const old of before)assert.ok(migrated.some(row=>JSON.stringify(row)===JSON.stringify(old)));
  assert.ok(migrated.filter(u=>u.feat_key!=='drop_posts').every(u=>u.historical));
  assert.ok(!migrated.some(u=>u.user_id===id(7)));
  await install();
  await exec('alter table public.arcade_rulesets add column asset_slug text, add column is_current boolean, add column max_ticks integer');
  const tilt = await readFile('supabase/migrations/20261229090000_tiltworks_club_scores.sql','utf8');
  await exec(tilt);
  await exec(tilt);
  const yard = await readFile('supabase/migrations/20261230090000_vacancy_fronts_dh_score.sql','utf8');
  await exec(yard);
  await exec(yard);
  const board=await readBoard();
  // A navigation entry and some JSON are insufficient. Each new family
  // must also be on the actual RPC board and have an evaluated metric.
  // These older extensions use separate fixtures with their own schemas.
  const separate = new Set(['deepClaimCatalog.json', 'runeExpeditionCatalog.json', 'runePuzzleCatalog.json']);
  const root = 'src/lib/feats/';
  const metrics = (await query('select public.dh_feat_metrics($1) as values', [member])).rows[0].values;
  for (const file of await readdir(root)) {
    if (!file.endsWith('.json') || separate.has(file)) continue;
    for (const feat of JSON.parse(await readFile(root + file, 'utf8'))) {
      const actual = board.catalog.find(row => row.key === feat.key);
      assert.equal(actual?.category, feat.category, feat.key + ' missing from deployed category');
      assert.ok(Object.hasOwn(metrics, feat.key), feat.key + ' missing from server collector');
      const extended = feat.key === 'nexus_weapons';
      assert.deepEqual(actual.thresholds, extended ? [...feat.thresholds, 9] : feat.thresholds, feat.key);
      assert.deepEqual(actual.points, extended ? [...feat.points, 150] : feat.points, feat.key);
    }
  }
  for(const [key,n] of Object.entries({
    drafts_completed:2,draft_wins:2,draft_live_podiums:1,draft_podiums:1,draft_lineups:1,draft_rated_picks:8,draft_perfect_boards:2,
    showdown_rivals:1,showdown_wins:4,showdown_matches:4,showdown_prism_best:1500,showdown_prism_optimal:3,
    showdown_afterimage_perfect:3,showdown_afterimage_best:375,showdown_afterimage_placed:12,
    showdown_cipher_master_decoder:2,showdown_cipher_rivalry:2,showdown_cipher_unbreakable:2,
    vacancy_puzzles:1,vacancy_crates:1,nexus_weapons:9,landfall_builds:1,everlist_titles:1,
    active_days:3,feature_explorer:5,
  }))assert.equal(board.progress[key],n,key);
  assert.deepEqual(board.pinned,['drop_posts']);
  assert.equal(board.monthly_me.score,7);
  assert.equal(board.score,board.unlocks.reduce((total,u)=>total+u.points,0));
  assert.deepEqual(await snapshot(),migrated);
  assert.equal(board.unlocks.filter(u=>u.feat_key==='nexus_weapons').length,5);
  const deps=await query(`select proname from pg_proc where pronamespace='public'::regnamespace
    and proname like 'dh_feat_%' and proname not like 'dh_feats_%'
    and (proname like '%metrics%' or proname like '%days%' or proname in ('dh_feat_flag_member','dh_feat_public_source','dh_feat_draft_finishes'))
    and (has_function_privilege('authenticated',oid,'execute') or has_function_privilege('anon',oid,'execute'))`);
  assert.deepEqual(deps.rows,[]);
  await assert.rejects(fixture.actorQuery(id(2),"insert into dh_feat_unlocks default values"),/permission denied|row-level/);
  await query(`insert into vacancy_action_receipts values($1,$2,gen_random_uuid(),'{"type":"upgrade"}',now())`,[club,member]);
  const next=await readBoard();
  assert.equal(next.progress.vacancy_growth,1);
  assert.equal(next.monthly_me.score,12);
  assert.equal((await readBoard()).score,next.score);
  for (const [rpc,key] of [['dh_feats_summary','score'],['dh_home_progress','score']]) {
    const result=await fixture.rpc(rpc,{p_club_id:club});
    assert.equal(result.error,null);
    assert.equal(result.data[key],next.score,rpc);
  }
  // A past local best is never imported. The verified session transition
  // joins its own receipt, flags the member and grants each tier just once.
  const pinball = async (group, points, superFlag, status) => {
    const run=(await query(`insert into arcade_run_sessions(user_id,club_id,game_key,ruleset_version)
      values($1,$2,'tiltworks-switchyard-13','switchyard-13-v2') returning id`, [member,group])).rows[0].id;
    await query(`insert into arcade_scores(run_id,user_id,club_id,game_key,ruleset_version,score,wave,kills,simulation_ticks,achieved_at)
      select id,user_id,club_id,game_key,ruleset_version,$2,0,$3,12000,now() from arcade_run_sessions where id=$1`,[run,points,superFlag]);
    await query("update arcade_run_sessions set status=$2,verified_at=now() where id=$1",[run,status]);
  };
  await pinball(id(12),990000,1,'verified');
  await pinball(club,980000,1,'rejected');
  assert.equal((await readBoard()).progress.tiltworks_best,0);
  await pinball(club,24999,0,'verified');
  assert.equal((await readBoard()).progress.tiltworks_best,24999);
  assert.equal((await readBoard()).unlocks.filter(u=>u.feat_key.startsWith('tiltworks_')).length,0);
  await pinball(club,25000,0,'verified');
  assert.equal((await readBoard()).unlocks.filter(u=>u.feat_key==='tiltworks_best').length,1);
  await pinball(club,600000,1,'verified');
  const achieved=await readBoard();
  assert.equal(achieved.progress.tiltworks_super,1);
  assert.equal(achieved.unlocks.filter(u=>u.feat_key.startsWith('tiltworks_') && !u.historical).length,6);
  assert.equal((await readBoard()).score,achieved.score);
  // One Town donation is already in the imported player history. Only
  // accepted pack transfers in a scoring club can complete the next tier.
  const yardOrder=(op,arg,c=club,u=member)=>query(
    'insert into vacancy_action_receipts values($1,$2,gen_random_uuid(),$3,now())',
    [c,u,{type:'fronts',op,target:'1/9/2/0/'+arg}]);
  for(const op of ['start','work','move','scout','force','station','leave','boost'])await yardOrder(op,'food');
  await yardOrder('give','timber');
  await yardOrder('give','food',club,id(7));
  assert.equal((await readBoard()).progress.vacancy_crates,1);
  for(const key of ['food','materials','water'])await yardOrder('give',key);
  const partial=await readBoard();
  assert.equal(partial.progress.vacancy_crates,4);
  assert.equal(partial.unlocks.filter(u=>u.feat_key==='vacancy_crates').length,1);
  await yardOrder('give','parts');
  const stocked=await readBoard();
  assert.equal(stocked.progress.vacancy_crates,5);
  assert.equal(stocked.score-partial.score,10);
  assert.equal((await readBoard()).score,stocked.score);
  assert.equal(stocked.unlocks.filter(u=>u.feat_key==='vacancy_crates'&&!u.historical).length,1);
  console.log('PASS Six Fronts uses the existing crate thresholds. Travel and station orders have no DH Score.');
  console.log('PASS DH Score source integration, multi-club totals, Draft repair, historical import, retries, member permissions and monthly awards');
} catch (error) {
  console.error(error.message,error.detail||'',error.where||'',error.stack.split('\n').slice(0,3));
  process.exitCode=1;
} finally { await fixture.close(); }
