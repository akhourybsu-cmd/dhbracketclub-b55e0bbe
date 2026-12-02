-- Read-only season ledger. The final fixture owns the result, and its scorebook
-- owns the statistical credits. Earlier games can recover credits from film.
begin;

-- Internal evidence reader shared by team and player records. Callers enforce
-- publication and club access before asking for a missing fixture's scorebook.
create function public.csf_complete_film_credits(p_fixture uuid)
returns table(side text,player text,stat text,value numeric)
language sql stable set search_path=public,pg_temp as $$
  with chunks as materialized (
    select c.chunk,c.first_seq,c.last_seq,c.events,lag(c.last_seq,1,0) over(order by c.chunk) as previous_end,
      row_number() over(order by c.chunk)-1 as expected_chunk
    from csf_film_chunks c where c.fixture_id=p_fixture
  ), contiguous as (
    select 1 from chunks having count(*)>0
      and bool_and(chunk=expected_chunk and first_seq=previous_end+1
        and jsonb_array_length(events)=last_seq-first_seq+1)
      and max(last_seq) filter(where events->-1->'after'->>'phase'='final')=max(last_seq)
  ), plays as materialized (
    select play->'credits' as items,
      play->'seq' is not distinct from to_jsonb(c.first_seq+idx-1) as sequence_ok
    from contiguous cross join chunks c
    cross join lateral jsonb_array_elements(c.events) with ordinality e(play,idx)
  ), credits as materialized (
    select item->>'side' as side,item->>'player' as player,item->>'stat' as stat,
      case when jsonb_typeof(item->'value')='number' then (item->>'value')::numeric end as value,
      (item->>'side' in ('home','away') and jsonb_typeof(item->'player') in ('string','null')
        and jsonb_typeof(item->'stat')='string' and jsonb_typeof(item->'value')='number') as valid
    from plays cross join lateral jsonb_array_elements(case when jsonb_typeof(items)='array' then items else '[]' end) k(item)
  )
  select c.side,c.player,c.stat,sum(c.value) from credits c
  where not exists(select from plays where not sequence_ok or jsonb_typeof(items) is distinct from 'array')
    and not exists(select from credits where valid is not true)
  group by c.side,c.player,c.stat
$$;
revoke all on function public.csf_complete_film_credits(uuid) from public,anon,authenticated;

create function public.csf_team_statistics(p_club uuid, p_season uuid, p_team uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  season public.csf_seasons;
  report jsonb;
begin
  if not public.csf_can_access(p_club) then raise exception 'League unavailable'; end if;
  select s.* into season from public.csf_seasons s
    join public.csf_entries e on e.season_id=s.id and e.team_id=p_team
    where s.club_id=p_club and s.id=p_season;
  if not found then raise exception 'Team unavailable in this season'; end if;

  with fixtures as materialized (
    select f.id, f.week, f.stage, f.home_id=p_team as home,
      case when f.home_id=p_team then f.away_id else f.home_id end as opponent,
      case when f.winner_id=p_team then 'W' when f.winner_id is null then 'T' else 'L' end as result,
      f.forfeit, coalesce(f.summary->>'kind'='doubleAbsence',false) as double_absence,
      case when not f.forfeit then case when f.home_id=p_team then f.home_score else f.away_score end end as pf,
      case when not f.forfeit then case when f.home_id=p_team then f.away_score else f.home_score end end as pa,
      case when not f.forfeit and jsonb_typeof(f.summary#>'{teams,home}')='object' then nullif(f.summary#>'{teams,home}','{}') end as home_book,
      case when not f.forfeit and jsonb_typeof(f.summary#>'{teams,away}')='object' then nullif(f.summary#>'{teams,away}','{}') end as away_book
    from public.csf_fixtures f
    where f.season_id=p_season and p_team in (f.home_id,f.away_id) and f.status='final'
      and (f.week<season.week or season.status='archived')
  ), missing as materialized (
    select id from fixtures where not forfeit and (home_book is null or away_book is null)
  ), recovered as (
    select m.id,k.side,k.stat,sum(k.value) as value from missing m
    cross join lateral public.csf_complete_film_credits(m.id) k group by m.id,k.side,k.stat
  ), recovered_books as (
    select id,
      jsonb_object_agg(stat,value) filter(where side='home') as home_book,
      jsonb_object_agg(stat,value) filter(where side='away') as away_book
    from recovered group by id
  ), games as materialized (
    select f.*, case when f.stage='regular' then 'regular' else 'postseason' end as split,
      (f.home_book is not null and f.away_book is not null) or r.id is not null as has_box,
      case when f.home then coalesce(f.home_book,r.home_book) else coalesce(f.away_book,r.away_book) end as own,
      case when f.home then coalesce(f.away_book,r.away_book) else coalesce(f.home_book,r.home_book) end as opposing
    from fixtures f left join recovered_books r using (id)
  ), credits as materialized (
    select g.id,g.split,unit.side,k.key,(k.value::text)::numeric as value from games g
    cross join lateral (values ('team',g.own),('opponent',g.opposing)) unit(side,book)
    cross join lateral jsonb_each(unit.book) k where jsonb_typeof(k.value)='number' and g.has_box
  ), game_lines as (
    select id, jsonb_object_agg(key,value) filter(where side='team') as own,
      jsonb_object_agg(key,value) filter(where side='opponent') as opposing from credits group by id
  ), totals as (
    select split,side,key,sum(value) as value from credits group by split,side,key
  ), season_lines as (
    select split, jsonb_object_agg(key,value) filter(where side='team') as own,
      jsonb_object_agg(key,value) filter(where side='opponent') as opposing from totals group by split
  ), splits as (
    select part.split, jsonb_build_object(
      'wins',count(*) filter(where result='W'), 'losses',count(*) filter(where result='L'), 'ties',count(*) filter(where result='T'),
      'played',count(*) filter(where not forfeit), 'forfeits',count(*) filter(where forfeit),
      'boxScoreGames',count(*) filter(where has_box), 'pointsFor',coalesce(sum(pf),0), 'pointsAgainst',coalesce(sum(pa),0),
      'stats',coalesce(l.own,'{}'::jsonb), 'opponentStats',coalesce(l.opposing,'{}'::jsonb)
    ) as data
    from (values ('regular'),('postseason')) part(split)
    left join games g on g.split=part.split left join season_lines l on l.split=part.split
    group by part.split,l.own,l.opposing
  )
  select jsonb_build_object('seasonId',p_season,'teamId',p_team,
    'regular',(select data from splits where split='regular'),
    'postseason',(select data from splits where split='postseason'),
    'games',coalesce((select jsonb_agg(jsonb_build_object(
      'fixtureId',g.id,'week',g.week,'stage',g.stage,'home',g.home,'opponentId',g.opponent,
      'result',g.result,'forfeit',g.forfeit,'doubleAbsence',g.double_absence,
      'pointsFor',g.pf,'pointsAgainst',g.pa,'hasBoxScore',g.has_box,
      'stats',coalesce(l.own,'{}'::jsonb),'opponentStats',coalesce(l.opposing,'{}'::jsonb)
    ) order by g.week desc,g.id) from games g left join game_lines l using(id)),'[]'::jsonb),
    'byeWeeks',coalesce((select jsonb_agg(b.week order by b.week) from public.csf_bye_reports b
      where b.season_id=p_season and b.team_id=p_team and (b.week<season.week or season.status='archived')),'[]'::jsonb)
  ) into report;
  return report;
end $$;

revoke all on function public.csf_team_statistics(uuid,uuid,uuid) from public,anon;
grant execute on function public.csf_team_statistics(uuid,uuid,uuid) to authenticated;
commit;
