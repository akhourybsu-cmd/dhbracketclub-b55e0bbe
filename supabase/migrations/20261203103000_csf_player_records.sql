-- One contribution per athlete per published fixture. Rebuilding an official
-- scorebook replaces its source totals and cannot increment a separate tally.
begin;
create function public.csf_player_records(
  p_club uuid, p_season uuid, p_team uuid, p_career boolean default false
) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  season_number integer;
  records jsonb;
  empty_line constant jsonb := '{"gamesOnRoster":0,"gamesDressed":0,"gamesPlayed":0,"detailedGames":0,"stats":{}}';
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
      coalesce(nullif(j.snapshot->side.key->'roster','[]'::jsonb),
               (select public.csf_founding_roster(p_team))) as lineup,
      j.film_names->side.key as names, j.snapshot->side.key->'condition' as condition,
      f.summary->'players' as credits
    from public.csf_seasons s
    join public.csf_fixtures f on f.season_id=s.id
    join public.csf_jobs j on j.fixture_id=f.id
    cross join lateral (select case when f.home_id=p_team then 'home' else 'away' end as key) side
    where s.club_id=p_club and (s.id=p_season or (p_career and s.number<season_number))
      and p_team in (f.home_id,f.away_id) and f.status='final' and not f.forfeit
      and (f.week<s.week or s.status='archived')
  ), appearances as materialized (
    select f.id as fixture, f.season_no, f.week, f.postseason, f.detailed, athlete.id,
      coalesce(f.names->>athlete.id, slot->>'name') as name,
      slot->>'position' as position, (slot->>'number')::int as number,
      ((slot->>'active')::boolean and not coalesce((f.condition->(slot->>'id')->>'unavailable')::boolean,false)) as dressed,
      coalesce(f.credits->athlete.id,'{}'::jsonb) as stats
    from eligible f cross join lateral jsonb_array_elements(f.lineup) slot
    cross join lateral (select coalesce(slot->>'athleteId',slot->>'id') as id) athlete
  ), identity as (
    select distinct on (id) id,name,position,number
    from appearances order by id,season_no desc,week desc,fixture desc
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
      count(*) filter (where detailed) as detailed
    from appearances a group by a.id,a.postseason
  ), lines as (
    select g.id,g.postseason,jsonb_build_object('gamesOnRoster',g.rostered,'gamesDressed',g.dressed,
      'gamesPlayed',g.played,'detailedGames',g.detailed,'stats',coalesce(l.stats,'{}'::jsonb)) as line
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
