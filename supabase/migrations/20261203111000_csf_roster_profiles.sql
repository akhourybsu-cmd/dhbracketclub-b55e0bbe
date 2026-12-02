-- A snap belongs to an athlete, even after a waiver replacement, a new season
-- or a franchise reset reuses their old roster slot.
begin;
lock table public.csf_seasons in exclusive mode;

create table public.csf_player_appearances (
  team_id uuid not null references public.csf_franchises(id),
  athlete_id text not null,
  first_fixture_id uuid not null references public.csf_fixtures(id),
  primary key (team_id,athlete_id)
);
alter table public.csf_player_appearances enable row level security;
revoke all on public.csf_player_appearances from public,anon,authenticated;

create function public.csf_roster_credited_ids(p_team uuid,p_side jsonb,p_players jsonb)
returns setof text language sql immutable set search_path=public,pg_temp as $$
  select identity.athlete_id from jsonb_array_elements(
    case when coalesce(p_side->'roster','[]')='[]' and not coalesce((p_side->>'manualSetup')::boolean,false)
         then csf_founding_roster(p_team) else p_side->'roster' end
  ) slot
  cross join lateral (select coalesce(slot->>'athleteId',slot->>'id') as athlete_id) identity
  where (p_players->identity.athlete_id->>'snaps')::integer > 0
$$;

-- Read the original frozen identities and official credits. Never derive a
-- participation record from the current desk, a forfeit, or a dressed reserve.
insert into public.csf_player_appearances(team_id,athlete_id,first_fixture_id)
select distinct on (t.team,athlete.id) t.team,athlete.id,f.id
from public.csf_fixtures f join public.csf_jobs j on j.fixture_id=f.id
cross join lateral (values(f.home_id,'home'),(f.away_id,'away')) t(team,side)
cross join lateral public.csf_roster_credited_ids(t.team,j.snapshot->t.side,f.summary->'players') athlete(id)
where f.status='final' and not f.forfeit order by t.team,athlete.id,f.final_at,f.id;

create function public.csf_record_player_appearances()
returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
  insert into csf_player_appearances(team_id,athlete_id,first_fixture_id)
    select t.team,athlete.id,new.id from csf_jobs j
    cross join lateral (values(new.home_id,'home'),(new.away_id,'away')) t(team,side)
    cross join lateral csf_roster_credited_ids(t.team,j.snapshot->t.side,new.summary->'players') athlete(id)
    where j.fixture_id=new.id
    on conflict (team_id,athlete_id) do nothing;
  return new;
end $$;
create trigger csf_record_player_appearances after update of status,summary on public.csf_fixtures
  for each row when (new.status='final' and not new.forfeit and
    (old.status is distinct from new.status or old.summary is distinct from new.summary))
  execute function public.csf_record_player_appearances();

create index csf_locked_plans_by_team on public.csf_plans(team_id,fixture_id) where locked;
create function public.csf_roster_profile_locks(p_team uuid) returns jsonb
language sql stable set search_path=public,pg_temp as $$
  with live_lineup as materialized (
    select coalesce(player->>'athleteId',player->>'id') as athlete_id
    from csf_plans p join csf_fixtures f on f.id=p.fixture_id
    cross join lateral jsonb_array_elements(case
      when p.frozen->'roster'='[]' and not coalesce((p.frozen->>'manualSetup')::boolean,false)
      then csf_founding_roster(p_team) else p.frozen->'roster' end) player
    where p.team_id=p_team and p.locked and f.status in ('scheduled','queued')
      and (player->>'active')::boolean
      and not coalesce((p.frozen->'condition'->(player->>'id')->>'unavailable')::boolean,false)
  ), current_players as (
    select p->>'id' as slot_id,coalesce(p->>'athleteId',case when fr.roster_reset_at is null then p->>'id'
      else (md5((p->>'id')||':'||extract(epoch from fr.roster_reset_at)::text)::uuid)::text end) as athlete_id
    from csf_franchises fr cross join lateral jsonb_array_elements(
      case when fr.roster='[]' and not fr.manual_setup then csf_founding_roster(fr.id) else fr.roster end) p
    where fr.id=p_team
  ), locks as (
    select p.slot_id,case when a.athlete_id is not null then 'played'
      when exists(select from live_lineup l where l.athlete_id=p.athlete_id) then 'frozen' end as reason
    from current_players p left join csf_player_appearances a on a.team_id=p_team and a.athlete_id=p.athlete_id
  )
  select coalesce(jsonb_object_agg(slot_id,reason) filter(where reason is not null),'{}') from locks
$$;

-- Normalize the whitespace accepted by JavaScript string trim and \\s. Preserve
-- the coach's original spelling, accents and punctuation in every display.
create function public.csf_roster_name_key(p_name text) returns text
language sql immutable strict set search_path=public,pg_temp as $$
  select lower(btrim(regexp_replace(translate(p_name,
    U&'\00A0\1680\2000\2001\2002\2003\2004\2005\2006\2007\2008\2009\200A\2028\2029\202F\205F\3000\FEFF',
    repeat(' ',19)), '[[:space:]]+', ' ', 'g')))
$$;

create function public.csf_guard_player_profiles() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare
  locks jsonb;
  conflict_name text;
  previous_roster jsonb := old.roster;
  editable_fields constant text[] := array['active','depth','role'];
begin
  if not old.manual_setup and previous_roster='[]' then previous_roster:=csf_founding_roster(old.id); end if;
  -- A preexisting pair may keep its name. A new slot/athlete cannot join it.
  with proposed as materialized (
    select p,csf_roster_name_key(p->>'name') as key,count(*) over(partition by csf_roster_name_key(p->>'name')) as n
    from jsonb_array_elements(new.roster) p
  )
  select p->>'name' into conflict_name from proposed
  left join lateral (select old_p->>'name' as name from jsonb_array_elements(previous_roster) old_p
    where old_p->>'id'=p->>'id' and old_p->>'athleteId' is not distinct from p->>'athleteId') prior on true
  where (key='' and prior.name is distinct from p->>'name') or
    (n>1 and csf_roster_name_key(prior.name) is distinct from key) limit 1;
  if found then
    if csf_roster_name_key(conflict_name)='' then raise exception 'Enter a player name.'; end if;
    raise exception '% is already on this roster. Choose a different name.',conflict_name;
  end if;

  locks:=csf_roster_profile_locks(old.id);
  if exists(select from jsonb_array_elements(previous_roster) prior
    left join lateral (select p from jsonb_array_elements(new.roster) p where p->>'id'=prior->>'id') proposed on true
    where locks ? (prior->>'id') and
      (proposed.p is null or (prior->>'athleteId' is not distinct from proposed.p->>'athleteId'
        and prior-editable_fields <> proposed.p-editable_fields))) then
    raise exception 'This player has an official game record or a locked game-day lineup. Only lineup assignments can change.';
  end if;
  -- A replacement athlete ID is independently verified against a signed
  -- waiver receipt by the existing csf_roster_identity trigger.
  return new;
end $$;
create trigger csf_guard_player_profiles before update of roster on public.csf_franchises
  for each row when(old.roster is distinct from new.roster) execute function public.csf_guard_player_profiles();

create function public.csf_waiver_name_conflict(p_roster jsonb,p_slot text,p_name text) returns boolean
language sql immutable set search_path=public,pg_temp as $$
  select exists(select from jsonb_array_elements(p_roster) p where p->>'id'<>p_slot
    and csf_roster_name_key(p->>'name')=csf_roster_name_key(p_name))
$$;
create function public.csf_guard_waiver_name() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  if exists(select from csf_franchises fr join csf_free_agents agent on agent.id=new.candidate_id
    where fr.id=new.team_id and csf_waiver_name_conflict(
      case when fr.roster='[]' and not fr.manual_setup then csf_founding_roster(fr.id) else fr.roster end,
      new.slot_id,agent.name)) then
    raise exception 'An athlete with this name is already on the roster.';
  end if;
  return new;
end $$;
create trigger csf_guard_waiver_name before insert or update of candidate_id,slot_id on public.csf_claims
  for each row when(new.status='pending') execute function public.csf_guard_waiver_name();

alter table public.csf_claims drop constraint csf_claims_status_check,
  add constraint csf_claims_status_check check(status in ('pending','signed','outbid','ineligible'));
create or replace function public.csf_waiver_cutoff() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare c record;lineup jsonb;updated jsonb;awarded uuid;
begin
  -- A name can change between filing a claim and settling the week. Visit
  -- each bidder in waiver order so a stale claim does not strand the league.
  for c in select a.*,q.team_id,q.slot_id from csf_free_agents a join csf_claims q on q.candidate_id=a.id
    join csf_rankings(new.season_id,new.week) r on r.team_id=q.team_id
    where a.season_id=new.season_id and q.week=new.week and q.status='pending' and a.claimed_by is null
    order by a.id,r.rank desc,q.team_id loop
    if c.id=awarded then continue; end if;
    select case when roster='[]' and not manual_setup then csf_founding_roster(id) else roster end into strict lineup
      from csf_franchises where id=c.team_id for update;
    if csf_waiver_name_conflict(lineup,c.slot_id,c.name) then
      update csf_claims set status='ineligible' where season_id=new.season_id and week=new.week and team_id=c.team_id;
      continue;
    end if;
    update csf_claims set status=case when team_id=c.team_id then 'signed' else 'outbid' end
      where candidate_id=c.id and week=new.week and status='pending';
    awarded:=c.id;
    update csf_free_agents set claimed_by=c.team_id where id=c.id;
    update csf_entries set condition=condition-c.slot_id where season_id=new.season_id and team_id=c.team_id;
    select jsonb_agg(case when p->>'id'=c.slot_id then p||jsonb_build_object(
      'athleteId',c.id,'name',c.name,'ratings',c.ratings,'archetype','Waiver signing') else p end order by n)
      into updated from jsonb_array_elements(lineup) with ordinality as x(p,n);
    update csf_franchises set roster=updated,roster_revision=roster_revision+1 where id=c.team_id;
    insert into csf_audit(season_id,team_id,action,reason)
      values(new.season_id,c.team_id,'signed',c.name||' signed from waivers at the Week '||new.week||' cutoff.');
  end loop;
  return new;
end $$;

revoke all on function public.csf_roster_credited_ids(uuid,jsonb,jsonb),public.csf_record_player_appearances(),
  public.csf_roster_profile_locks(uuid),public.csf_roster_name_key(text),public.csf_guard_player_profiles(),
  public.csf_waiver_name_conflict(jsonb,text,text),public.csf_guard_waiver_name() from public,anon,authenticated;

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
 'publicDepth',en.public_depth,'readiness',case when s.status='enrollment' then csf_franchise_readiness(en.team_id) end,'departed',not cpu and not exists(select 1 from club_members where club_id=p_club and user_id=en.coach_id)) order by draw_no),'[]')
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
  'canResolveDoubleAbsence',case when c.can_home and c.can_away then csf_double_absence_eligible(f.id) else false end,
  'doubleAbsence',case when v.reveal then coalesce(f.summary->>'kind'='doubleAbsence',false) else false end,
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
 'roster',case when s.status='archived' then mine.archived_desk->'roster' when mine.team_id is not null then jsonb_build_object('revision',fr.roster_revision,'data',fr.roster,'profileLocks',csf_roster_profile_locks(fr.id)) end,
 'reports',coalesce((select jsonb_agg(d order by wk desc) from (
 select f.week wk,jsonb_build_object('fixtureId',r.fixture_id,'teamId',r.team_id,'week',f.week,'data',r.data) d from csf_reports r
 join csf_fixtures f on f.id=r.fixture_id where f.season_id=s.id and r.team_id=mine.team_id union all
 select week,jsonb_build_object('fixtureId',null,'teamId',team_id,'week',week,'data',data) from csf_bye_reports where season_id=s.id and team_id=mine.team_id) rr),'[]'),
 'digests',coalesce((select jsonb_agg(jsonb_build_object('week',week,'data',digest) order by week desc) from csf_weeks where season_id=s.id),'[]'),
 'audit',coalesce((select jsonb_agg(jsonb_build_object('at',at,'action',action,'teamId',team_id,'fixtureId',fixture_id,'reason',reason) order by id desc) from
 (select * from csf_audit where season_id=s.id order by id desc limit 100) recent),'[]'),
 'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',fixture_id,'sequence',sequence,'spoilerSafe',spoiler_safe)) from
 csf_bookmarks b join csf_fixtures f on f.id=b.fixture_id where viewer=u and f.season_id=s.id),'[]'),
 'eligibleCoaches',case when manager then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name) order by p.display_name)
 from club_members m join profiles p on p.id=m.user_id where m.club_id=p_club and dh_visible_member(m.user_id)
 and not exists(select 1 from csf_entries en where en.season_id=s.id and en.coach_id=m.user_id)),'[]') else '[]'::jsonb end);
end $$;

commit;
