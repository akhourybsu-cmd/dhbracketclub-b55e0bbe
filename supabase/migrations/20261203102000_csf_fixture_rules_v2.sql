-- The matchup rules belong to the fixture. Keep prior coaching commitments,
-- checkpoints and archived film on the simulation that originally produced them.
begin;
alter table public.csf_fixtures add column rules_version smallint not null default 1
  check (rules_version in (1, 2));
alter table public.csf_fixtures alter column rules_version set default 2;
alter table public.csf_seasons alter column rules_version set default 2;

update public.csf_fixtures f set rules_version = 2
where f.status = 'scheduled'
  and not exists (select 1 from public.csf_plans p where p.fixture_id=f.id and (p.locked or p.frozen is not null))
  and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id);

-- Nothing on the live league action path can revise a fixture's rules after
-- publication. Both sides and every subsequent lease see the same version.
create or replace function public.csf_freeze(p_fixture uuid,p_team uuid) returns void language plpgsql set search_path=public,pg_temp as $$
declare fx csf_fixtures%rowtype;snapshot_json jsonb;vseed text;
begin
 select * into strict fx from csf_fixtures where id=p_fixture;
 if fx.status<>'scheduled' then return;end if;
 if not csf_ready_for_kickoff(p_team) then
  raise exception 'Before kickoff, sign 53 players, dress 48 and install a run, pass and coverage call.';
 end if;
 update csf_plans p set frozen=e.identity||jsonb_build_object('id',e.team_id,'rosterSeed',e.team_id,'manualSetup',f.manual_setup,'roster',f.roster,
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

create or replace function public.csf_film(p_club uuid,p_fixture uuid,p_chunk int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  f public.csf_fixtures;
  s public.csf_seasons;
  own_team uuid;
  n integer; total integer; batch public.csf_film_chunks;
  published boolean; home jsonb; away jsonb; side text; book jsonb; designs jsonb;
begin
  if not public.csf_can_access(p_club) then raise exception 'Football unavailable'; end if;
  select * into f from public.csf_fixtures where id=p_fixture;
  select * into s from public.csf_seasons where id=f.season_id and club_id=p_club;
  if not found or p_chunk is null or p_chunk<0 then raise exception 'Film unavailable'; end if;
  select team_id into own_team from public.csf_entries where season_id=s.id and coach_id=auth.uid()
      and team_id in(f.home_id,f.away_id);
  published:=f.status='final' and (s.week>f.week or s.status='archived');
  if not published and own_team is null then raise exception 'Film is available after week settlement'; end if;
  select count(*),coalesce(max(last_seq),0) into n,total from public.csf_film_chunks where fixture_id=f.id;
  if p_chunk>0 and p_chunk>=n then raise exception 'Film packet is unavailable'; end if;
  select * into batch from public.csf_film_chunks where fixture_id=f.id and chunk=p_chunk;
  select public.csf_film_team(f.home_id,coalesce(j.snapshot->'home',h.identity),j.film_names->'home'),
         public.csf_film_team(f.away_id,coalesce(j.snapshot->'away',a.identity),j.film_names->'away') into home,away
    from public.csf_entries h join public.csf_entries a on a.season_id=h.season_id and a.team_id=f.away_id
    left join public.csf_jobs j on j.fixture_id=f.id where h.season_id=s.id and h.team_id=f.home_id;
  if p_chunk=0 and own_team is not null then
    side:=case when own_team=f.home_id then 'home' else 'away' end;
    select snapshot->side->'book' into book from public.csf_jobs where fixture_id=f.id;
    select jsonb_object_agg(p->>'id',p)
      into designs from jsonb_array_elements(book->'plays') p where p->>'id' in(
        select t#>>'{trace,callId}' from public.csf_film_chunks c cross join lateral
          jsonb_array_elements(case when side='home' then c.home_trace else c.away_trace end) t where c.fixture_id=f.id);
  end if;
  return jsonb_build_object('fixtureId',f.id,'rulesVersion',f.rules_version,'home',home,'away',away,'designs',coalesce(designs,'{}'::jsonb),
    'starterVersion',case when book='{}'::jsonb then 1 end,'chunk',p_chunk,'chunks',n,'totalEvents',total,
    'events',coalesce(batch.events,'[]'::jsonb),'nextChunk',case when p_chunk+1<n then p_chunk+1 end,
    'overlay',coalesce(case when own_team=f.home_id then batch.home_trace when own_team=f.away_id then batch.away_trace end,'[]'::jsonb),
    'report',(select data from public.csf_reports where fixture_id=f.id and team_id=own_team),
    'summary',case when f.status='final' then f.summary end,'published',published);
end $$;

create or replace function public.csf_scout_week(p_club uuid, p_season uuid, p_week integer)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s public.csf_seasons; result jsonb;
begin
  if auth.uid() is null or not public.csf_can_access(p_club) then raise exception 'Football unavailable'; end if;
  select * into s from public.csf_seasons where club_id=p_club and id=p_season;
  if not found or p_week < 1 or p_week > s.week or (p_week=s.week and s.status<>'archived') then raise exception 'Week not published'; end if;
  select coalesce(jsonb_agg(g order by g->>'id'),'[]'::jsonb) into result from (
    select jsonb_build_object('id',f.id,'rulesVersion',f.rules_version,'week',f.week,'homeId',f.home_id,'awayId',f.away_id,'postseason',f.stage<>'regular',
      'home',public.csf_film_team(f.home_id,coalesce(j.snapshot->'home',h.identity),j.film_names->'home'),
      'away',public.csf_film_team(f.away_id,coalesce(j.snapshot->'away',a.identity),j.film_names->'away'),
      'events',coalesce((select jsonb_agg((e.play-'actors'-'ball') order by c.chunk,e.ord)
      from public.csf_film_chunks c cross join lateral jsonb_array_elements(c.events) with ordinality as e(play,ord)
      where c.fixture_id=f.id),'[]'::jsonb)) as g
    from public.csf_fixtures f
    join public.csf_entries h on h.season_id=f.season_id and h.team_id=f.home_id
    join public.csf_entries a on a.season_id=f.season_id and a.team_id=f.away_id
    left join public.csf_jobs j on j.fixture_id=f.id
    where f.season_id=s.id and f.week=p_week and f.status='final'
  ) games;
  return result;
end $$;

commit;
