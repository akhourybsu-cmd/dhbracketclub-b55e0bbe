-- A single athlete's game log across one franchise. Read the same evidence and
-- settled-week cutoff as csf_player_records, without persisting a second ledger.
begin;

create function public.csf_player_history(
  p_club uuid, p_season uuid, p_team uuid, p_athlete text default null, p_roster_slot text default null
)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  through_season integer;
  season_coach uuid;
  resolved_id text := p_athlete;
  history jsonb;
begin
  if auth.uid() is null or public.csf_can_access(p_club) is not true then
    raise exception 'League unavailable' using errcode='42501';
  end if;
  if (p_athlete is null) = (p_roster_slot is null) then
    raise exception 'Choose one athlete or roster slot' using errcode='22023';
  end if;
  select s.number,e.coach_id into through_season,season_coach from public.csf_seasons s
    join public.csf_entries e on e.season_id=s.id and e.team_id=p_team
    where s.id=p_season and s.club_id=p_club;
  if not found then raise exception 'Franchise unavailable' using errcode='42501'; end if;

  -- The locker room uses a roster slot, which can be reused after waivers or
  -- a franchise reset. Resolve it from that season's desk, never by matching
  -- a name or assuming that the last registration still holds the slot.
  if p_roster_slot is not null then
    if season_coach is distinct from auth.uid() then
      raise exception 'Only the coach can look up a roster slot' using errcode='42501';
    end if;
    with desk as (
      select case when s.status='archived' then e.archived_desk#>'{roster,data}' else fr.roster end as roster,
        not fr.manual_setup or (fr.legacy_desk_before_reset and s.archived_at<fr.roster_reset_at) as founding,
        case when s.status<>'archived' or fr.roster_reset_at<=s.archived_at then fr.roster_reset_at end as generation
      from public.csf_seasons s join public.csf_entries e on e.season_id=s.id and e.team_id=p_team
      join public.csf_franchises fr on fr.id=e.team_id and fr.club_id=s.club_id
      where s.id=p_season and s.club_id=p_club
    )
    select coalesce(p->>'athleteId',case when generation is null then p->>'id'
      else (md5((p->>'id')||':'||extract(epoch from generation)::text)::uuid)::text end)
      into resolved_id
    from desk cross join lateral jsonb_array_elements(case
      when roster='[]' and founding then public.csf_founding_roster(p_team)
      when jsonb_typeof(roster)='array' then roster else '[]' end) p
    where p->>'id'=p_roster_slot;
    if resolved_id is null then return '{"athleteId":null,"seasons":[]}'::jsonb; end if;
  end if;

  with seasons as materialized (
    select s.id,s.name,s.number,s.week,s.status,e.coach_id
    from public.csf_seasons s join public.csf_entries e on e.season_id=s.id and e.team_id=p_team
    where s.club_id=p_club and s.number<=through_season
  ), fixtures as (
    select f.id,f.season_id,f.week,f.stage,f.home_id=p_team as home,
      opponent.team_id as opponent_id,opponent.identity->>'abbr' as opponent,
      case when f.home_id=p_team then f.home_score else f.away_score end as pf,
      case when f.home_id=p_team then f.away_score else f.home_score end as pa,
      side.key as side,j.snapshot->side.key as desk,
      coalesce((j.snapshot->>'rulesVersion')::integer,1)>=2 as detailed,
      case when jsonb_typeof(f.summary->'players')='object' then nullif(f.summary->'players','{}') end as box
    from seasons s join public.csf_fixtures f on f.season_id=s.id
    join public.csf_jobs j on j.fixture_id=f.id
    join public.csf_entries opponent on opponent.season_id=f.season_id
      and opponent.team_id=case when f.home_id=p_team then f.away_id else f.home_id end
    cross join lateral (select case when f.home_id=p_team then 'home' else 'away' end as key) side
    where p_team in (f.home_id,f.away_id) and f.status='final' and not f.forfeit
      and (f.week<s.week or s.status='archived')
  ), appearances as materialized (
    -- Slot IDs can be reused on replacement. Match only the athlete frozen on
    -- the game roster. Condition is keyed by the slot, not the athlete.
    select f.id,f.season_id,f.week,f.stage,f.home,f.opponent_id,f.opponent,f.pf,f.pa,f.side,f.detailed,
      f.box is not null as has_box,f.box->resolved_id as stats,
      coalesce((slot->>'active')::boolean,false)
        and not coalesce((f.desk->'condition'->(slot->>'id')->>'unavailable')::boolean,false) as dressed
    from fixtures f cross join lateral jsonb_array_elements(
      case when coalesce(f.desk->'roster','[]')='[]' and not coalesce((f.desk->>'manualSetup')::boolean,false)
        then (select public.csf_founding_roster(p_team)) else f.desk->'roster' end
    ) slot
    where coalesce(slot->>'athleteId',slot->>'id')=resolved_id
  ), missing as materialized (
    select id,side from appearances where not has_box
  ), recovered as (
    -- A complete tape crediting a teammate can establish a known zero.
    -- A partial tape or team-only credits cannot.
    select m.id,jsonb_object_agg(k.stat,k.value) filter(where k.player=resolved_id) as stats
    from missing m cross join lateral public.csf_complete_film_credits(m.id) k
    where k.side=m.side and k.player is not null group by m.id
  ), evidence as (
    select a.*,a.has_box or r.id is not null as credited,coalesce(a.stats,r.stats) as credits
    from appearances a left join recovered r using (id)
  ), by_season as (
    select g.season_id,jsonb_agg(jsonb_build_object(
      'fixtureId',g.id,'week',g.week,'stage',g.stage,'home',g.home,
      'opponentId',g.opponent_id,'opponent',g.opponent,'pointsFor',g.pf,'pointsAgainst',g.pa,
      'dressed',g.dressed,'credited',g.credited,'detailed',g.credited and g.detailed,
      'stats',coalesce((select jsonb_object_agg(k.key,k.value)
        from jsonb_each(case when jsonb_typeof(g.credits)='object' then g.credits else '{}' end) k
        where jsonb_typeof(k.value)='number'),'{}')
    ) order by g.week,g.id) as games from evidence g group by g.season_id
  )
  select jsonb_build_object('athleteId',case when count(*)>0 then resolved_id end,
    'seasons',coalesce(jsonb_agg(jsonb_build_object(
    'id',s.id,'name',s.name,'number',s.number,'games',coalesce(b.games,'[]')
  ) order by s.number desc),'[]')) into history
  from seasons s left join by_season b on b.season_id=s.id
  -- Private signings with no published appearance are only visible to their
  -- own coach. Unknown and undisclosed IDs both return an empty history.
  where b.season_id is not null or (s.coach_id=auth.uid() and exists (
    select 1 from public.csf_season_players r
    where r.season_id=s.id and r.team_id=p_team and r.athlete_id=resolved_id
  ));
  return history;
end $$;
revoke all on function public.csf_player_history(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.csf_player_history(uuid,uuid,uuid,text,text) to authenticated;

commit;
