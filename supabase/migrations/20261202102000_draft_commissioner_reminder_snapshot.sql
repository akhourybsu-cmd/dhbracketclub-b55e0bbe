-- One read-only MVCC snapshot.  The scalar JSON result includes every open room
-- without PostgREST's row limit or a race between separate roster/pick reads.
begin;

create or replace function public.draft_commissioner_reminder_snapshot(p_club_id uuid, p_season_id uuid)
returns jsonb
language plpgsql stable security invoker
set search_path = pg_catalog, public
as $$
declare
  current_season uuid;
  snapshot jsonb;
begin
  select season.id into current_season
  from public.draft_seasons season
  where season.club_id = p_club_id
  order by (season.status in ('regular_season', 'playoffs')) desc,
    season.starts_at desc nulls last, season.id desc
  limit 1;

  if current_season is null or p_season_id is distinct from current_season
    or p_club_id is distinct from public.current_user_club_id()
    or not public.draft_commissioner_can_manage(current_season) then
    raise exception 'Current commissioner access required' using errcode = '42501';
  end if;

  with rooms as (
    select d.id, coalesce(nullif(btrim(d.topic), ''), 'Untitled draft') as topic,
      case when d.is_live then 'live' when d.draft_format = 'lineup' then 'lineup' else 'classic' end as format,
      d.status, d.num_rounds, d.clock_paused_at, d.current_pick_user_id
    from public.drafts d
    where d.club_id = p_club_id and d.status in ('setup', 'in_progress')
      and public.dh_visible_member(d.created_by)
  ), turns as materialized (
    select r.*, roster.seats,
      (select count(*) from public.draft_picks p where p.club_id = p_club_id and p.draft_id = r.id and r.status = 'in_progress')
      + case when r.format = 'live' and r.status = 'in_progress' then
          (select count(*) from public.draft_skips s where s.club_id = p_club_id and s.draft_id = r.id)
        else 0 end as consumed
    from rooms r
    left join lateral (
      select array_agg(p.user_id order by p.pick_order, p.id) as seats
      from public.draft_participants p
      where p.club_id = p_club_id and p.draft_id = r.id and r.status = 'in_progress'
    ) roster on true
  ), rounds as (
    select t.*, cardinality(seats) as seat_count,
      consumed / nullif(cardinality(seats), 0) as round_index,
      consumed % nullif(cardinality(seats), 0) as position
    from turns t
  ), clock as (
    select r.*,
      case when r.status = 'in_progress' and r.round_index < r.num_rounds then
        seats[case when round_index % 2 = 0 then position + 1 else seat_count - position end]
      end as next_player
    from rounds r
  ), labeled as (
    select c.*, nullif(btrim(p.display_name), '') as member_name,
      case
        when c.status = 'setup' then 'lobby'
        when c.seat_count > 0 and c.round_index >= c.num_rounds then 'finishing'
        when nullif(btrim(p.display_name), '') is null then 'unassigned'
        when c.format = 'live' and c.clock_paused_at is not null then 'paused'
        else 'on_clock'
      end as turn_status
    from clock c
    -- Preserve the seat of a departed player, but do not name a non-member or
    -- silently move the turn to a different person. Lineup enforces its saved
    -- pointer as well as roster order when accepting a pick.
    left join public.club_members m on m.club_id = p_club_id and m.user_id = c.next_player
      and (c.format <> 'lineup' or c.current_pick_user_id = c.next_player)
    left join public.profiles p on p.id = m.user_id and public.dh_visible_member(p.id)
  )
  select jsonb_build_object(
    'generatedAt', statement_timestamp(),
    'rows', coalesce(jsonb_agg(jsonb_build_object(
      'draftId', id, 'topic', topic, 'format', format, 'status', turn_status,
      'pickerName', member_name,
      'round', case when turn_status in ('on_clock', 'paused') then round_index + 1 end,
      'pickNumber', case when turn_status in ('on_clock', 'paused') then consumed + 1 end
    ) order by case turn_status when 'on_clock' then 0 when 'paused' then 1 when 'unassigned' then 2 when 'lobby' then 3 else 4 end,
      lower(topic), id), '[]'::jsonb)
  ) into snapshot from labeled;
  return snapshot;
end;
$$;

revoke all on function public.draft_commissioner_reminder_snapshot(uuid, uuid) from public, anon;
grant execute on function public.draft_commissioner_reminder_snapshot(uuid, uuid) to authenticated;
commit;
