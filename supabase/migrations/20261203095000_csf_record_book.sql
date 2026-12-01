-- Season totals from settled scorebooks; link a single-game record to the snap
-- on which its player last received positive credit for the record statistic.
create function public.csf_record_book(p_club uuid,p_season uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s public.csf_seasons; awards jsonb; rivalries jsonb;
begin
 if auth.uid() is null or not public.csf_can_access(p_club) then raise exception 'League unavailable'; end if;
 select * into strict s from public.csf_seasons where id=p_season and club_id=p_club;
 with eligible as materialized (
  select f.* from csf_fixtures f where f.season_id=s.id and f.status='final' and not f.forfeit and f.stage='regular' and (f.week<s.week or s.status='archived')
 ), performances as (
  select f.id,f.week,player.key as player,metric.key as stat,(metric.value::text)::numeric as amount,
         coalesce(j.film_names->'home'->>player.key,j.film_names->'away'->>player.key,player.key) as name,
         case when (j.film_names->'home') ? player.key then f.home_id else f.away_id end as team_id
  from eligible f join csf_jobs j on j.fixture_id=f.id
  cross join lateral jsonb_each(f.summary->'players') player
  cross join lateral jsonb_each(player.value) metric
  where metric.key in('passYards','rushYards','receivingYards','sacks','interceptions') and jsonb_typeof(metric.value)='number'
 ), totals as (
  select stat,team_id,player,(array_agg(name order by week desc,id))[1] as name,sum(amount) as total,max(amount) as best,
    (array_agg(id order by amount desc,week,id))[1] as fixture_id
  from performances group by stat,team_id,player having sum(amount)>0
 ), ranked as (
  select t.*,dense_rank() over(partition by stat order by total desc) as place from totals t
 )
 select coalesce(jsonb_agg(jsonb_build_object('stat',r.stat,'name',r.name,'teamId',r.team_id,'total',r.total,'best',r.best,'fixtureId',r.fixture_id,'sequence',clip.seq)
 order by r.stat,r.name,r.player),'[]'::jsonb) into awards from ranked r
 left join lateral (
  select (e->>'seq')::int as seq from csf_film_chunks c cross join lateral jsonb_array_elements(c.events) e
  where c.fixture_id=r.fixture_id and exists(select 1 from jsonb_array_elements(e->'credits') k
        where k->>'player'=r.player and k->>'stat'=r.stat and (k->>'value')::numeric>0)
  order by (e->>'seq')::int desc limit 1
 ) clip on true where r.place=1;
 with settled as (
  select least(f.home_id,f.away_id) as team_a,greatest(f.home_id,f.away_id) as team_b,f.winner_id
  from csf_fixtures f join csf_seasons hist on hist.id=f.season_id
  where hist.club_id=s.club_id and hist.number<=s.number and f.status='final'
   and (hist.status='archived' or hist.week>f.week)
 ), series as (
  select team_a,team_b,count(*) filter(where team_a=winner_id) a_wins,count(*) filter(where team_b=winner_id) b_wins,
    count(*) filter(where winner_id is null) ties
  from settled group by team_a,team_b
 )select coalesce(jsonb_agg(jsonb_build_object('home',team_a,'away',team_b,'homeWins',a_wins,'awayWins',b_wins,'ties',ties)),'[]'::jsonb)
 into rivalries from series where exists(select 1 from csf_entries where season_id=s.id and team_id=series.team_a)
 and exists(select 1 from csf_entries where season_id=s.id and team_id=series.team_b);
 return jsonb_build_object('awards',awards,'rivalries',rivalries);
end $$;
revoke all on function public.csf_record_book(uuid,uuid) from public,anon;
grant execute on function public.csf_record_book(uuid,uuid) to authenticated;
