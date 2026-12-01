-- A compact, public-film projection for the scout desk. Keep actor paths and
-- private decision traces out of the packet. Each request is bounded to one club week.
create or replace function public.csf_scout_week(p_club uuid, p_season uuid, p_week integer)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s public.csf_seasons; result jsonb;
begin
  if auth.uid() is null or not public.csf_can_access(p_club) then raise exception 'Football unavailable'; end if;
  select * into s from public.csf_seasons where club_id=p_club and id=p_season;
  if not found or p_week < 1 or p_week > s.week or (p_week=s.week and s.status<>'archived') then raise exception 'Week not published'; end if;
  select coalesce(jsonb_agg(g order by g->>'id'),'[]'::jsonb) into result from (
    select jsonb_build_object('id',f.id,'week',f.week,'homeId',f.home_id,'awayId',f.away_id,'postseason',f.stage<>'regular',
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
revoke all on function public.csf_scout_week(uuid,uuid,integer) from public,anon;
grant execute on function public.csf_scout_week(uuid,uuid,integer) to authenticated;

-- One personal cut per viewer and snap. Publishing a caption explicitly opens
-- that cut to club members after the week closes.
create table public.csf_saved_clips (
 viewer uuid not null references public.profiles(id), fixture_id uuid not null references public.csf_fixtures(id),
 sequence integer not null check(sequence between 1 and 25000), caption text check(length(caption) between 1 and 160),
 created_at timestamptz not null default now(), primary key(viewer,fixture_id,sequence)
);
create index csf_shared_cuts on public.csf_saved_clips(fixture_id,created_at desc) where caption is not null;
alter table public.csf_saved_clips enable row level security;
revoke all on public.csf_saved_clips from public,anon,authenticated;

create function public.csf_cuts(p_club uuid,p_season uuid,p_fixture uuid default null,p_seq integer default null,p_caption text default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); s public.csf_seasons; f public.csf_fixtures; result jsonb; visible boolean;
begin
 if u is null or not public.csf_can_access(p_club) then raise exception 'Football unavailable'; end if;
 select * into strict s from public.csf_seasons where id=p_season and club_id=p_club;
 if p_seq is not null then
   select * into strict f from public.csf_fixtures where id=p_fixture and season_id=s.id;
   visible:=f.status='final' and (s.week>f.week or s.status='archived');
   if not visible and (p_caption is not null or not exists(select 1 from public.csf_entries e where e.season_id=s.id and e.coach_id=u and e.team_id in(f.home_id,f.away_id))) then raise exception 'This film is still private'; end if;
   if not exists(select 1 from public.csf_film_chunks where fixture_id=f.id and p_seq between first_seq and last_seq) then raise exception 'Snap is unavailable'; end if;
   insert into public.csf_saved_clips as c(viewer,fixture_id,sequence,caption) values(u,f.id,p_seq,case when p_caption is null then null else trim(p_caption) end)
    on conflict (viewer,fixture_id,sequence) do update set caption=coalesce(excluded.caption,c.caption);
 end if;
 select coalesce(jsonb_agg(to_jsonb(row) order by row.at desc),'[]'::jsonb) into result from (
   select c.fixture_id as "fixtureId",c.sequence,c.caption,c.viewer=u as own,c.created_at as at from public.csf_saved_clips c join public.csf_fixtures g on g.id=c.fixture_id
   where g.season_id=s.id and (p_fixture is null or g.id=p_fixture) and
     (c.viewer=u or (c.caption is not null and g.status='final' and (g.week<s.week or s.status='archived')))
   order by c.created_at desc limit 100
 ) row;
 return result;
end $$;
revoke all on function public.csf_cuts(uuid,uuid,uuid,integer,text) from public,anon;
grant execute on function public.csf_cuts(uuid,uuid,uuid,integer,text) to authenticated;
