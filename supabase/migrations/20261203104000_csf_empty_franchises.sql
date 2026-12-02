-- Reopen each existing coached franchise's editable desk exactly once. The
-- generation timestamp also separates the careers of athletes in reused slots.
begin;
-- League writes (including final settlement) take the season lock first.
lock table public.csf_seasons in exclusive mode;
alter table public.csf_franchises
  add column if not exists roster_reset_at timestamptz,
  add column if not exists legacy_desk_before_reset boolean not null default false;

create or replace function public.csf_initial_roster() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if new.owner_id is null then
  new.roster:=csf_founding_roster(new.id);
 else
  new.manual_setup:=true;
  new.roster_reset_at:=clock_timestamp();
  new.roster:='[]';
  new.book:='{"version":1,"plays":[]}';
 end if;
 return new;
end $$;

-- A waiver signing still owns its current slot. Older waiver receipts stay
-- attached to their real season and cannot reassign an athlete to a new desk.
create or replace function public.csf_preserve_athlete() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if new.roster=old.roster then return new;end if;
 if exists (
  select 1 from jsonb_array_elements(new.roster) p left join lateral (
   select c.candidate_id::text as athlete from csf_claims c join csf_seasons s on s.id=c.season_id
   where c.team_id=new.id and c.slot_id=p->>'id' and c.status='signed'
     and (new.roster_reset_at is null or c.created_at>=new.roster_reset_at)
   order by s.number desc,c.week desc limit 1
  ) signed on true where p->>'athleteId' is distinct from signed.athlete
 ) then raise exception 'A player identity may only change through an official waiver award.';end if;
 return new;
end $$;

create temporary table csf_desks_to_reset on commit drop as
 select f.id from public.csf_franchises f
 where f.roster_reset_at is null and (f.owner_id is not null or
    exists (select 1 from public.csf_entries e where e.team_id=f.id and not e.cpu));

-- Only unpublished sheets can be reopened. Freeze and final report data for
-- games already handed to the worker remain the sole source of their results.
update public.csf_plans p set data='{}',locked=false,frozen=null,revision=p.revision+1
from public.csf_fixtures f join public.csf_seasons s on s.id=f.season_id
where p.fixture_id=f.id and p.team_id in (select id from pg_temp.csf_desks_to_reset)
 and s.status='active' and f.status='scheduled'
 and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id);

delete from public.csf_claims c using public.csf_seasons s
where s.id=c.season_id and s.status<>'archived' and c.status='pending'
 and c.team_id in (select id from pg_temp.csf_desks_to_reset);

update public.csf_entries e set last_plan='{}',condition='{}',public_depth='[]'
from public.csf_seasons s
where s.id=e.season_id and s.status<>'archived' and e.team_id in (select id from pg_temp.csf_desks_to_reset);

-- Give a coach whose open lineup was withdrawn its full normal rebuilding
-- window, including when the old deadline already elapsed. Untimed leagues
-- and weeks with no remaining editable matchup keep their existing clocks.
update public.csf_seasons s set due_at=greatest(s.due_at,now()+make_interval(hours=>s.deadline_hours))
where s.status='active' and s.deadline_hours>0 and exists (
 select 1 from public.csf_fixtures f join public.csf_plans p on p.fixture_id=f.id
 join pg_temp.csf_desks_to_reset r on r.id=p.team_id
 where f.season_id=s.id and f.week=s.week and f.status='scheduled'
 and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id)
);

update public.csf_franchises f
set roster_reset_at=clock_timestamp(),legacy_desk_before_reset=not manual_setup,manual_setup=true,
 roster='[]',book='{"version":1,"plays":[]}',roster_revision=roster_revision+1,book_revision=book_revision+1
where f.id in (select id from pg_temp.csf_desks_to_reset);

-- Freeze the career identity together with the rules, calls and conditions.
create or replace function public.csf_freeze(p_fixture uuid,p_team uuid) returns void language plpgsql set search_path=public,pg_temp as $$
declare fx csf_fixtures%rowtype;snapshot_json jsonb;vseed text;
begin
 select * into strict fx from csf_fixtures where id=p_fixture;
 if fx.status<>'scheduled' then return;end if;
 if not csf_ready_for_kickoff(p_team) then
  raise exception 'Before kickoff, sign 53 players, dress 48 and install a run, pass and coverage call.';
 end if;
 update csf_plans p set frozen=e.identity||jsonb_build_object('id',e.team_id,'rosterSeed',e.team_id,'manualSetup',f.manual_setup,
 'franchiseResetAt',f.roster_reset_at,'roster',case when f.roster_reset_at is null then f.roster else
   (select coalesce(jsonb_agg(case when slot->>'athleteId' is not null then slot else
     slot||jsonb_build_object('athleteId',md5((slot->>'id')||':'||extract(epoch from f.roster_reset_at)::text)::uuid)
     end order by ord),'[]'::jsonb) from jsonb_array_elements(f.roster) with ordinality as r(slot,ord))
 end,
 'book',f.book,'plan',case when f.manual_setup and p.data='{}' then
 '{"version":1,"openingScript":[],"runRate":46,"pressureRate":28,"tempo":50,"aggression":50,"practice":{"offense":2,"defense":2,"special":1,"recovery":1},"rules":[],"fieldGoalRange":51,"puntDirection":"middle","returnRisk":32}'::jsonb
 else p.data end,'condition',e.condition,'bookRevision',f.book_revision,'rosterRevision',f.roster_revision,'planRevision',p.revision)
 from csf_entries e join csf_franchises f on f.id=e.team_id where p.fixture_id=fx.id and p.team_id=p_team and p.locked
 and p.frozen is null and e.season_id=fx.season_id and e.team_id=p.team_id;
 if (select count(*) from csf_plans where fixture_id=fx.id and locked and frozen is not null)<>2 then return;end if;
 vseed:=gen_random_uuid()::text;
 select jsonb_build_object('id',fx.id,'seed',vseed,'home',h.frozen,'away',a.frozen,'postseason',fx.stage<>'regular','wind',fx.wind,'rulesVersion',fx.rules_version)
 into snapshot_json from csf_plans h join csf_plans a on a.fixture_id=h.fixture_id where h.fixture_id=fx.id and h.team_id=fx.home_id and a.team_id=fx.away_id;
 insert into csf_jobs(fixture_id,seed,snapshot) values(fx.id,vseed,snapshot_json) on conflict do nothing;
 update csf_fixtures set status='queued' where id=fx.id and status='scheduled';
end $$;

create or replace function public.csf_train_week() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare e record;p jsonb;old_card jsonb;slot_id text;athlete text;side text;src text;periods jsonb;unit_key text;
exposures int;recover int;xp int;stamina int;tired boolean;states jsonb;card jsonb;prior_condition jsonb;old_crew boolean;lineup jsonb;injured boolean;
begin
 for e in select en.team_id,en.condition,fr.roster,fr.manual_setup,fr.roster_reset_at,f.id fixture_id,f.stage,f.summary,f.forfeit,
 f.home_id,j.snapshot,j.checkpoint from csf_entries en join csf_franchises fr on fr.id=en.team_id
 left join csf_fixtures f on f.season_id=en.season_id and f.week=new.week and en.team_id in (f.home_id,f.away_id)
 left join csf_jobs j on j.fixture_id=f.id where en.season_id=new.season_id loop
  -- Eliminated playoff teams have no competitive workload, practice update or bye credit.
  if e.fixture_id is null and not exists(select 1 from csf_fixtures where season_id=new.season_id and week=new.week and stage='regular') then continue;end if;
  src:=case when e.fixture_id is null then 'bye' when e.forfeit then 'forfeit' else 'game' end;
  side:=case when e.team_id=e.home_id then 'home' else 'away' end;
  periods:=case when src='game' then coalesce(e.snapshot->side->'plan'->'practice','{"offense":2,"defense":2,"special":1,"recovery":1}'::jsonb)
   else '{"offense":0,"defense":0,"special":0,"recovery":6}'::jsonb end;
  recover:=(periods->>'recovery')::int;states:='{}';
  lineup:=case when src='game' then coalesce(e.snapshot->side->'roster',e.roster) else e.roster end;
  old_crew:=src='game' and e.roster_reset_at is not null
    and (e.snapshot->side->>'franchiseResetAt')::timestamptz is distinct from e.roster_reset_at;
  prior_condition:=case when old_crew then coalesce(e.snapshot->side->'condition','{}'::jsonb) else e.condition end;
  if jsonb_array_length(lineup)=0 and
    (case when src='game' then not coalesce((e.snapshot->side->>'manualSetup')::boolean,false)
          else not e.manual_setup end) then lineup:=csf_founding_roster(e.team_id);end if;
  for p in select value from jsonb_array_elements(lineup) loop
   slot_id:=p->>'id';athlete:=coalesce(p->>'athleteId',slot_id);
   old_card:=coalesce(prior_condition->slot_id,'{}');card:=coalesce(e.summary->'players'->athlete,'{}');
   -- Workload counts official scrimmage and kicking-unit snaps, with one actor per snap.
   exposures:=greatest(0,coalesce((card->>'snaps')::int,0));
   injured:=src='game' and coalesce((e.checkpoint->'injuries'->>athlete)::int,0)>0;
   unit_key:=case when p->>'position' in('DL','LB','DB') then 'defense' when p->>'position' in('K','P','LS') then 'special' else 'offense' end;
   xp:=coalesce((old_card->>'practiceXP')::int,0)+case when src='game' and (p->>'active')::boolean then coalesce((periods->>unit_key)::int,0) else 0 end;
   stamina:=greatest(55,least(100,coalesce((old_card->>'stamina')::int,100) + 6+4*recover-ceil(exposures/3.0)::int));
   states:=states||jsonb_build_object(slot_id,jsonb_build_object('week',new.week,'stamina',stamina,'workload',exposures,'development',least(3,xp/12),
     'practiceXP',xp,'unavailable',injured,'source',src));
  end loop;
  insert into csf_training_ledger values(new.season_id,new.week,e.team_id,src,periods,states);
  -- An already queued game still produces its official training receipt. Its
  -- linemen and backs have no condition to transfer to a newly created squad.
  if not old_crew then
   update csf_entries set condition=states,public_depth=csf_public_depth_chart(lineup,states)
    where season_id=new.season_id and team_id=e.team_id;
  end if;
 end loop;return new;
end $$;

create or replace function public.csf_state(p_club uuid,p_season uuid default null) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;mine csf_entries%rowtype;fr csf_franchises%rowtype;u uuid:=auth.uid();manager boolean;
seasons_json jsonb;team_json jsonb;fixture_json jsonb;plan_json jsonb;rank_json jsonb;returning_team jsonb;season_json jsonb;open_weeks int;
begin
 if not csf_can_access(p_club) then raise exception 'Call Sheet Football is unavailable in this club.' using errcode='42501';end if;
 manager:=is_club_manager(u,p_club);
 select * into s from csf_seasons where club_id=p_club and (p_season is null or id=p_season) order by number desc limit 1;
 if p_season is not null and s.id is null then raise exception 'Season unavailable.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'number',number,'status',status,'championId',champion_id) order by number desc),'[]')
 into seasons_json from csf_seasons where club_id=p_club;
 select identity||jsonb_build_object('id',id,'ownerId',owner_id,'cpu',false) into returning_team from csf_franchises where club_id=p_club and owner_id=u;
 select * into mine from csf_entries where season_id=s.id and coach_id=u;
 select * into fr from csf_franchises where id=mine.team_id;
 select coalesce(jsonb_agg(en.identity||jsonb_build_object('id',team_id,'cpu',cpu,'ownerId',coach_id,'caretaker',caretaker,'seed',seed_rank,
 'publicDepth',en.public_depth,'departed',not cpu and not exists(select 1 from club_members where club_id=p_club and user_id=en.coach_id)) order by draw_no),'[]')
 into team_json from csf_entries en where season_id=s.id;
 if s.status='enrollment' then
  select coalesce(jsonb_agg(jsonb_build_object('id',null,'week',w,'stage','regular','status','preview','homeId',h,'awayId',a,
  'homeReady',false,'awayReady',false,'homeScore',null,'awayScore',null,'forfeit',false) order by w,h),'[]'),coalesce(max(w),0)
  into fixture_json,open_weeks from csf_schedule(s.id);
 else
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'week',f.week,'stage',stage,'status',f.status,'homeId',home_id,'awayId',away_id,
  'homeReady',coalesce(hp.locked,false),'awayReady',coalesce(ap.locked,false),'wind',f.wind,
  'homeScore',case when v.reveal then home_score end,'awayScore',case when v.reveal then away_score end,
  'winnerId',case when v.reveal then winner_id end,'forfeit',forfeit and coalesce(v.reveal,false),'summary',case when v.reveal then f.summary - 'players' end,
  'progress',case when f.status='queued' and mine.team_id in(f.home_id,f.away_id) and j.next_chunk>0 then jsonb_build_object('quarter',(j.checkpoint->>'period')::int,'drives',j.next_chunk) end,
  'job',case when manager and j.fixture_id is not null and f.status='queued' then jsonb_build_object('quarter',j.checkpoint->'period','chunks',j.next_chunk,'failures',coalesce((to_jsonb(j)->>'failures')::int,0),'retryAt',to_jsonb(j)->>'ready_at','leaseUntil',j.leased_until) end,
  'canCaretakeHome',case when c.can_home then csf_ready_for_kickoff(f.home_id) else false end,
  'canCaretakeAway',case when c.can_away then csf_ready_for_kickoff(f.away_id) else false end,'canForfeitHome',c.can_home and coalesce(ap.locked,false),'canForfeitAway',c.can_away and coalesce(hp.locked,false)) order by f.week,home_id),'[]') into fixture_json
  from csf_fixtures f left join csf_jobs j on j.fixture_id=f.id left join csf_plans hp on hp.fixture_id=f.id and hp.team_id=f.home_id left join csf_plans ap on ap.fixture_id=f.id and ap.team_id=f.away_id
  cross join lateral(select f.status='final' and (mine.team_id in(f.home_id,f.away_id) or exists(select 1 from csf_weeks w where w.season_id=s.id and w.week=f.week)) reveal)v
  cross join lateral(select manager and f.status='scheduled' and f.week=s.week and not coalesce(hp.locked,false) and csf_absent(s.id,f.home_id) can_home,
  manager and f.status='scheduled' and f.week=s.week and not coalesce(ap.locked,false) and csf_absent(s.id,f.away_id) can_away)c
  where f.season_id=s.id;
 end if;
 if s.id is not null then season_json:=jsonb_build_object('id',s.id,'name',s.name,'number',s.number,'status',s.status,'week',s.week,
 'regularWeeks',coalesce(open_weeks,s.regular_weeks),'championId',s.champion_id,'deadlineHours',s.deadline_hours,'dueAt',s.due_at,'drawSeed',s.draw_seed);end if;
 select jsonb_build_object('fixtureId',p.fixture_id,'revision',p.revision,'data',p.data,'locked',p.locked)
 into plan_json from csf_plans p join csf_fixtures f on f.id=p.fixture_id where p.team_id=mine.team_id and f.season_id=s.id and f.week=s.week;
 select coalesce(jsonb_agg(jsonb_build_object('teamId',team_id,'rank',r.rank,'wins',wins,'losses',losses,'ties',ties,'pf',pf,'pa',pa,
 'cappedDifferential',diff,'opponentsWinPct',sos,'preseasonDraw',draw,'seedReason',seed_reason) order by r.rank),'[]') into rank_json from
 csf_rankings(s.id,coalesce((select max(week) from csf_weeks where season_id=s.id),0)) r;
 return jsonb_build_object('manualSetup',coalesce(fr.manual_setup,false) and not
  (s.status='archived' and coalesce(s.archived_at,'-infinity'::timestamptz)<fr.roster_reset_at and fr.legacy_desk_before_reset),
 'franchiseResetAt',case when s.status='archived' and coalesce(s.archived_at,'-infinity'::timestamptz)<fr.roster_reset_at then null else fr.roster_reset_at end,'manager',manager,'season',season_json,'seasons',seasons_json,'teams',team_json,'fixtures',fixture_json,'myTeamId',mine.team_id,
 'returningTeam',returning_team,'condition',coalesce(mine.condition,'{}'),'standings',rank_json,'plan',plan_json,
 'book',case when s.status='archived' then mine.archived_desk->'book' when mine.team_id is not null then jsonb_build_object('revision',fr.book_revision,'data',fr.book) end,
 'roster',case when s.status='archived' then mine.archived_desk->'roster' when mine.team_id is not null then jsonb_build_object('revision',fr.roster_revision,'data',fr.roster) end,
 'reports',coalesce((select jsonb_agg(d order by wk desc) from (
 select f.week wk,jsonb_build_object('fixtureId',r.fixture_id,'teamId',r.team_id,'week',f.week,'data',r.data) d from csf_reports r
 join csf_fixtures f on f.id=r.fixture_id where f.season_id=s.id and r.team_id=mine.team_id union all
 select week,jsonb_build_object('fixtureId',null,'teamId',team_id,'week',week,'data',data) from csf_bye_reports where season_id=s.id and team_id=mine.team_id) rr),'[]'),
 'digests',coalesce((select jsonb_agg(jsonb_build_object('week',week,'data',digest) order by week desc) from csf_weeks where season_id=s.id),'[]'),
 'audit',coalesce((select jsonb_agg(jsonb_build_object('at',at,'action',action,'teamId',team_id,'reason',reason) order by id desc) from
 (select * from csf_audit where season_id=s.id order by id desc limit 100) recent),'[]'),
 'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',fixture_id,'sequence',sequence,'spoilerSafe',spoiler_safe)) from
 csf_bookmarks b join csf_fixtures f on f.id=b.fixture_id where viewer=u and f.season_id=s.id),'[]'),
 'eligibleCoaches',case when manager then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name) order by p.display_name)
 from club_members m join profiles p on p.id=m.user_id where m.club_id=p_club and dh_visible_member(m.user_id)
 and not exists(select 1 from csf_entries en where en.season_id=s.id and en.coach_id=m.user_id)),'[]') else '[]'::jsonb end);
end $$;

commit;
