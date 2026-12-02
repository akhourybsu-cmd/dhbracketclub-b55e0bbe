-- Preserve the identity of every signed athlete, even if their first game never
-- happens. The official fixture remains the only source of game and snap counts.
begin;
lock table public.csf_seasons in exclusive mode;

create table public.csf_season_players (
  season_id uuid not null,
  team_id uuid not null,
  athlete_id text not null,
  name text not null,
  position text not null,
  number integer not null,
  primary key (team_id,season_id,athlete_id),
  foreign key (season_id,team_id) references public.csf_entries(season_id,team_id) on delete cascade
);
alter table public.csf_season_players enable row level security;
revoke all on public.csf_season_players from public,anon,authenticated;

-- Derive exactly the same athlete key as csf_freeze. A rebuilt franchise can
-- reuse a roster slot, and a waiver award brings its own permanent athlete ID.
create function public.csf_register_season_roster(
  p_season uuid, p_team uuid, p_roster jsonb, p_generation timestamptz
) returns void language sql set search_path=public,pg_temp as $$
  insert into csf_season_players as existing(season_id,team_id,athlete_id,name,position,number)
  select p_season,p_team,coalesce(p->>'athleteId',case when p_generation is null then p->>'id'
    else (md5((p->>'id')||':'||extract(epoch from p_generation)::text)::uuid)::text end),
    p->>'name',p->>'position',(p->>'number')::integer
  from jsonb_array_elements(p_roster) p
  on conflict(team_id,season_id,athlete_id) do update
    set name=excluded.name,position=excluded.position,number=excluded.number
    where (existing.name,existing.position,existing.number)
      is distinct from (excluded.name,excluded.position,excluded.number)
$$;

create function public.csf_register_roster_edit() returns trigger
language plpgsql set search_path=public,pg_temp as $$
declare season uuid;
begin
  select s.id into season from csf_seasons s join csf_entries e on e.season_id=s.id
    where s.club_id=new.club_id and s.status<>'archived' and e.team_id=new.id;
  if found then perform csf_register_season_roster(season,new.id,new.roster,new.roster_reset_at); end if;
  return new;
end $$;
create trigger csf_register_roster_edit after update of roster on public.csf_franchises
  for each row when (old.roster is distinct from new.roster) execute function public.csf_register_roster_edit();

create function public.csf_register_returning_roster() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  perform csf_register_season_roster(new.season_id,fr.id,case when fr.roster='[]' and not fr.manual_setup
    then csf_founding_roster(fr.id) else fr.roster end,fr.roster_reset_at)
  from csf_franchises fr where fr.id=new.team_id;
  return new;
end $$;
create trigger csf_register_returning_roster after insert on public.csf_entries
  for each row execute function public.csf_register_returning_roster();

revoke all on function public.csf_register_season_roster(uuid,uuid,jsonb,timestamptz),
  public.csf_register_roster_edit(),public.csf_register_returning_roster() from public,anon,authenticated;

-- Historical desks were frozen when their season closed. Apply a generation
-- suffix only if that generation was already in effect at the time of archival.
-- A missing archive is not evidence that today's players belonged to that team.
select public.csf_register_season_roster(e.season_id,e.team_id,
  case when e.archived_desk#>'{roster,data}'='[]' and
    (not fr.manual_setup or (fr.legacy_desk_before_reset and s.archived_at<fr.roster_reset_at))
    then public.csf_founding_roster(fr.id) else e.archived_desk#>'{roster,data}' end,
  case when fr.roster_reset_at<=s.archived_at then fr.roster_reset_at end)
from public.csf_entries e join public.csf_seasons s on s.id=e.season_id
join public.csf_franchises fr on fr.id=e.team_id
where s.status='archived' and jsonb_typeof(e.archived_desk#>'{roster,data}')='array';

select public.csf_register_season_roster(e.season_id,e.team_id,case when fr.roster='[]' and not fr.manual_setup
  then public.csf_founding_roster(fr.id) else fr.roster end,fr.roster_reset_at)
from public.csf_entries e join public.csf_seasons s on s.id=e.season_id
join public.csf_franchises fr on fr.id=e.team_id where s.status<>'archived';

create or replace function public.csf_player_records(
  p_club uuid, p_season uuid, p_team uuid, p_career boolean default false
) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  season_number integer;
  records jsonb;
  empty_line constant jsonb := '{"gamesOnRoster":0,"creditedGames":0,"gamesDressed":0,"gamesPlayed":0,"detailedGames":0,"stats":{}}';
begin
  if auth.uid() is null or not public.csf_can_access(p_club) then
    raise exception 'League unavailable' using errcode='42501';
  end if;

  select s.number into season_number from public.csf_seasons s
  join public.csf_entries e on e.season_id=s.id and e.team_id=p_team
  where s.id=p_season and s.club_id=p_club;
  if not found then raise exception 'Franchise unavailable' using errcode='42501'; end if;

  with eligible as materialized (
    select f.id, s.number as season_no, f.week, f.stage<>'regular' as postseason,
      coalesce((j.snapshot->>'rulesVersion')::int,1)>=2 as detailed,
      case when coalesce(j.snapshot->side.key->'roster','[]')='[]'
            and not coalesce((j.snapshot->side.key->>'manualSetup')::boolean,false)
        then (select public.csf_founding_roster(p_team)) else j.snapshot->side.key->'roster' end as lineup,
      j.film_names->side.key as names, j.snapshot->side.key->'condition' as condition,
      case when jsonb_typeof(f.summary->'players')='object'
        then nullif(f.summary->'players','{}') end as player_box,side.key as side
    from public.csf_seasons s
    join public.csf_fixtures f on f.season_id=s.id
    join public.csf_jobs j on j.fixture_id=f.id
    cross join lateral (select case when f.home_id=p_team then 'home' else 'away' end as key) side
    where s.club_id=p_club and (s.id=p_season or (p_career and s.number<season_number))
      and p_team in (f.home_id,f.away_id) and f.status='final' and not f.forfeit
      and (f.week<s.week or s.status='archived')
  ), missing as materialized (
    select id,side from eligible where player_box is null
  ), recovered_players as (
    select f.id,k.player,jsonb_object_agg(k.stat,k.value) as stats
    from missing f cross join lateral public.csf_complete_film_credits(f.id) k
    where k.side=f.side and k.player is not null group by f.id,k.player
  ), recovered_boxes as (
    select id,jsonb_object_agg(player,stats) as credits from recovered_players group by id
  ), evidence as (
    select f.*,coalesce(f.player_box,r.credits) as credits
    from eligible f left join recovered_boxes r using(id)
  ), appearances as materialized (
    select f.id as fixture, f.season_no, f.week, f.postseason, f.detailed, f.credits is not null as credited, athlete.id,
      coalesce(f.names->>athlete.id, slot->>'name') as name,
      slot->>'position' as position, (slot->>'number')::int as number,
      ((slot->>'active')::boolean and not coalesce((f.condition->(slot->>'id')->>'unavailable')::boolean,false)) as dressed,
      coalesce(f.credits->athlete.id,'{}'::jsonb) as stats
    from evidence f cross join lateral jsonb_array_elements(f.lineup) slot
    cross join lateral (select coalesce(slot->>'athleteId',slot->>'id') as id) athlete
  ), known_players as (
    select id,name,position,number,season_no,false as coach_register,week,fixture from appearances
    union all
    -- Protect private drafting decisions until an official box score publishes.
    select r.athlete_id,r.name,r.position,r.number,s.number,true,0,null::uuid
    from csf_season_players r join csf_entries e on e.season_id=r.season_id and e.team_id=r.team_id
    join csf_seasons s on s.id=e.season_id
    where r.team_id=p_team and e.coach_id=auth.uid() and s.club_id=p_club
      and (s.id=p_season or (p_career and s.number<season_number))
  ), identity as (
    select distinct on (id) id,name,position,number
    from known_players order by id,season_no desc,coach_register desc,week desc,fixture desc
  ), totals as (
    select a.id, a.postseason, k.key, sum((k.value::text)::numeric) as total
    from appearances a cross join lateral jsonb_each(a.stats) k
    where jsonb_typeof(k.value)='number'
    group by a.id,a.postseason,k.key
  ), stat_lines as (
    select id,postseason,jsonb_object_agg(key,total) as stats from totals group by id,postseason
  ), games as (
    select a.id,a.postseason,count(*) as rostered,count(*) filter (where dressed) as dressed,
      count(*) filter (where (a.stats->>'snaps')::numeric>0) as played,
      count(*) filter (where credited) as credited,count(*) filter (where credited and detailed) as detailed
    from appearances a group by a.id,a.postseason
  ), lines as (
    select g.id,g.postseason,jsonb_build_object('gamesOnRoster',g.rostered,'gamesDressed',g.dressed,
      'gamesPlayed',g.played,'creditedGames',g.credited,'detailedGames',g.detailed,'stats',coalesce(l.stats,'{}'::jsonb)) as line
    from games g left join stat_lines l using(id,postseason)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id',i.id,'name',i.name,'position',i.position,'number',i.number,
    'regular',coalesce(r.line,empty_line),'postseason',coalesce(p.line,empty_line)
  ) order by i.position,i.number,i.name,i.id),'[]'::jsonb) into records
  from identity i left join lines r on r.id=i.id and not r.postseason
  left join lines p on p.id=i.id and p.postseason;
  return records;
end $$;
revoke all on function public.csf_player_records(uuid,uuid,uuid,boolean) from public,anon;
grant execute on function public.csf_player_records(uuid,uuid,uuid,boolean) to authenticated;
commit;
