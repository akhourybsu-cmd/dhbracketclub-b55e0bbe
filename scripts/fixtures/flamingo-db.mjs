import { PGlite } from '@electric-sql/pglite';
import { initializeArcadeDb, readMigration, arcadeRpc } from './arcade-db.mjs';
import { readEdition, validateEdition } from '../flamingo-edition.mjs';

export const identifier = n => '00000000-0000-4000-8222-'+String(n).padStart(12,'0');
export const club = identifier(100);

// CI has no access to the original book. Pass the source path locally to run
// the identical database and assembled browser suite against the licensed text.
export function fixtureEdition() {
  const ids = ['klassic','taco','boilon'];
  const opening = 'A knock at the door.';
  return validateEdition({
    version:1, common:'Director instructions', scene:{place:'The Gilded Horn',focus:'klassic',cast:ids,opening,question:'Who answers?'},
    parts:ids.map((id,i)=>({id,name:['StayKlassic','Taco','Boilón'][i],about:'Public '+id,aside:'Private '+id})),
    chapters:Array.from({length:8},(_,i)=>({title:'Title '+(i+1),body:'Story '+(i+1)+'\n\n'+opening,through:0})),
    cards:['tony','catalina','darla','slick','donnie','napkin','ring','tank','tape','insurance','later1','later2'].map((id,i)=>({
      id,kind:i<5?'Person':i<10?'Item':'Event',name:id,text:'Detail '+id,note:'Direction '+id,stage:i<10?'seen':'hold',when:i<10?'':'Condition '+id,target:'',witnesses:[],
    })),
  });
}

export async function tableDb(path) {
  const edition = path ? await readEdition(path) : fixtureEdition();
  const db = new PGlite();
  await initializeArcadeDb(db);
  await db.exec(`
    alter table club_members add column id uuid primary key default gen_random_uuid();
    create function public.is_app_admin(uuid) returns boolean language sql as $$select false$$;
    create function public.current_user_club_id() returns uuid language sql as $$select '${club}'::uuid$$;
    create table public.dh_feat_catalog (key text,category text,description text);
    create table public.notification_preferences(user_id uuid,club_id uuid,narrative boolean);
    create table public.notifications(user_id uuid,club_id uuid,type text,title text,body text,url text,actor_user_id uuid);
    create function public.is_platform_owner(uuid) returns boolean language sql as $$select false$$;
    create publication supabase_realtime;
  `);
  await db.exec(await readMigration('20260518100000_narrative-rpg-chronicle-engine.sql'));
  await db.exec('grant select,insert,update,delete on all tables in schema public to authenticated');
  const migration = await readMigration('20261231150000_flamingo_protocol.sql');
  await db.exec(migration);
  await db.exec(migration);
  const returnMigration=await readMigration('20261231171500_flamingo_return.sql');
  await db.exec(returnMigration);
  await db.exec(returnMigration);
  const voices=await readMigration('20261231180000_flamingo_voices.sql');
  await db.exec(voices);
  await db.exec(voices);
  const frames=await readMigration('20261231224500_flamingo_frames.sql');
  await db.exec(frames);
  await db.exec(frames);
  const stillIndex=await readMigration("20261231224643_flamingo_chapter_still_index.sql");
  await db.exec(stillIndex);
  await db.exec(stillIndex);
  const portraits=await readMigration('20261231225630_flamingo_portraits.sql');
  await db.exec(portraits);
  await db.exec(portraits);
  const continuity=await readMigration('20270101002000_flamingo_continuity.sql');
  await db.exec(continuity);
  await db.exec(continuity);
  const references=await readMigration('20270101003300_fp_beat_reference.sql');
  await db.exec(references);
  await db.exec(references);
  const home = await readMigration('20270101021100_flamingo_home_turn.sql');
  await db.exec(home);
  await db.exec(home);
  const homeLookup = await readMigration('20270101022330_fp_home_scene_latest.sql');
  await db.exec(homeLookup);
  await db.exec(homeLookup);
  await db.query('insert into fp_editions values(1,$1::jsonb)',[JSON.stringify(edition)]);
  for (const cid of [club,identifier(101)]) {
    await db.query('insert into clubs(id) values($1)',[cid]);
    await db.query("insert into club_installed_assets(club_id,asset_id) select $1,id from platform_assets where slug='narrative-rpg'",[cid]);
  }
  for (let n=1;n<=7;n++) {
    await db.query('insert into auth.users values($1)',[identifier(n)]);
    await db.query('insert into profiles(id,display_name) values($1,$2)',[identifier(n),['','Mira','Jo','Rae','Leo','Eve','Vic','Art'][n]]);
    await db.query('insert into club_members(club_id,user_id,role) values($1,$2,$3)',[n===7?identifier(101):club,identifier(n),n===1?'admin':'member']);
  }
  const rpc=(n,name,args={})=>arcadeRpc(db,'authenticated',identifier(n),name,{p_club:club,...args});
  return {db,edition,rpc};
}
