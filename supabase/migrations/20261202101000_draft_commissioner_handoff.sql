begin;

-- Serialize first-season creation and rollover per club. Historical fixture imports and
-- service reconciliations do not use the member-facing insert path.
create or replace function public.draft_commissioner_can_create(p_club_id uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select auth.uid() is not null and p_club_id=public.current_user_club_id()
    and public.dh_visible_club(p_club_id) and public.dh_visible_member(auth.uid())
    and exists(select 1 from public.club_members where club_id=p_club_id and user_id=auth.uid())
    and not exists(select 1 from public.draft_seasons where club_id=p_club_id and status in ('regular_season','playoffs'))
    and (public.is_app_admin(auth.uid()) or public.is_club_admin(auth.uid(),p_club_id)
      or auth.uid()=(select s.commissioner_user_id from public.draft_seasons s where s.club_id=p_club_id
        and public.dh_visible_member(s.commissioner_user_id) order by s.starts_at desc nulls last,s.id desc limit 1))
$$;

create function public.draft_serialize_season_start()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if new.club_id is distinct from public.current_user_club_id() then
    raise exception 'Season access required' using errcode='42501';
  end if;
  perform pg_advisory_xact_lock(hashtextextended('draft-season-start:'||new.club_id::text,0));
  if exists(select 1 from public.draft_seasons where club_id=new.club_id and status in ('regular_season','playoffs')) then
    raise exception 'A season is already running for this club';
  end if;
  if new.status<>'regular_season' then raise exception 'A new season must start in regular play'; end if;
  return new;
end $$;
revoke all on function public.draft_serialize_season_start() from public,anon,authenticated;
create trigger draft_serialize_season_start before insert on public.draft_seasons for each row when (current_user='authenticated') execute function public.draft_serialize_season_start();

-- Deliver the appointment in the same transaction that changes authority. No backfill.
create or replace function public.draft_notify_commissioner_assignment()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare actor uuid := auth.uid();
begin
  if new.commissioner_user_id is null or new.commissioner_user_id is not distinct from actor
    or (tg_op='UPDATE' and new.commissioner_user_id is not distinct from old.commissioner_user_id) then
    return new;
  end if;
  if public.dh_visible_club(new.club_id) and public.dh_visible_member(new.commissioner_user_id)
    and exists (select 1 from public.club_members m where m.club_id=new.club_id and m.user_id=new.commissioner_user_id)
    and coalesce((select p.drafts from public.notification_preferences p where p.user_id=new.commissioner_user_id),true) then
    insert into public.notifications(user_id,club_id,type,title,body,url,actor_user_id)
      values(new.commissioner_user_id,new.club_id,'draft','You’re the Draft Arena commissioner',
        'Open the commissioner office for ' || new.name || '.', '/drafts?tab=commissioner&season=' || new.id::text,actor);
  end if;
  return new;
end $$;
revoke all on function public.draft_notify_commissioner_assignment() from public, anon, authenticated;
create trigger draft_notify_commissioner_assignment after insert or update of commissioner_user_id
  on public.draft_seasons for each row execute function public.draft_notify_commissioner_assignment();

-- All reads, including Realtime, retain the season's normal club and identity RLS.
do $$ begin
  if exists(select 1 from pg_publication where pubname='supabase_realtime' and not puballtables)
    and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='draft_seasons') then
    alter publication supabase_realtime add table public.draft_seasons;
  end if;
end $$;

-- A room may pause between opening a review and confirming delivery. Reject the
-- receipt in the original transaction so its corresponding notification also rolls back.
create function public.draft_guard_paused_reminder()
returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  perform 1 from public.drafts where id=new.draft_id and club_id=new.club_id and clock_paused_at is not null;
  if found then raise exception 'The draft is paused. Resume before sending a pick reminder'; end if;
  return new;
end $$;
revoke all on function public.draft_guard_paused_reminder() from public,anon,authenticated;
create trigger draft_guard_paused_reminder before insert on public.draft_commissioner_reminders
  for each row when (new.kind='pick') execute function public.draft_guard_paused_reminder();

-- Picks and passes contend for the same slot, even on older clients that insert picks directly.
create function public.draft_live_guard_slot()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform 1 from public.drafts d where d.id=new.draft_id and d.is_live for update;
  if found and (exists(select 1 from public.draft_picks where draft_id=new.draft_id and pick_number=new.pick_number)
    or exists(select 1 from public.draft_skips where draft_id=new.draft_id and pick_number=new.pick_number)) then
    raise exception 'This turn has already been taken. Refresh the board.' using errcode='40001';
  end if;
  return new;
end $$;
revoke all on function public.draft_live_guard_slot() from public, anon, authenticated;
create trigger draft_live_claim_pick before insert on public.draft_picks for each row execute function public.draft_live_guard_slot();
create trigger draft_live_claim_pass before insert on public.draft_skips for each row execute function public.draft_live_guard_slot();

-- A commissioner may pass the displayed turn. The server owns the recipient, clock and next turn.
create function public.draft_live_pass_pick(p_draft_id uuid, p_pick_number integer, p_picker_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  d public.drafts%rowtype;
  actor uuid := auth.uid();
  season_id uuid;
  roster uuid[];
  players integer;
  consumed integer;
  next_index integer;
  seconds numeric;
  clock_on boolean;
  started timestamptz;
begin
  select * into d from public.drafts where id=p_draft_id and is_live and club_id=public.current_user_club_id()
    and public.dh_visible_club(club_id) and public.dh_visible_member(created_by) for update;
  if not found or actor is null or not public.dh_visible_member(actor)
    or not exists(select 1 from public.club_members where user_id=actor and club_id=d.club_id) then
    raise exception 'Room host or commissioner required' using errcode='42501';
  end if;
  if actor<>d.created_by and not public.is_app_admin(actor) then
    select e.season_id into season_id from public.draft_season_entries e where e.draft_id=d.id and e.club_id=d.club_id;
    if not found then
      select s.id into season_id from public.draft_seasons s where s.club_id=d.club_id and public.dh_visible_member(s.commissioner_user_id)
      order by (s.status in ('regular_season','playoffs')) desc, s.starts_at desc nulls last, s.id desc limit 1;
    end if;
    perform 1 from public.draft_seasons s where s.id=season_id and s.club_id=d.club_id and s.commissioner_user_id=actor for share;
    if not found then raise exception 'Room host or commissioner required' using errcode='42501'; end if;
  end if;
  if exists(select 1 from public.draft_skips where draft_id=d.id and pick_number=p_pick_number and user_id=p_picker_id) then
    return jsonb_build_object('ok',true);
  end if;
  if d.status<>'in_progress' then raise exception 'This room is not taking picks.'; end if;
  select array_agg(p.user_id order by p.pick_order,p.id) into roster
    from public.draft_participants p where p.draft_id=d.id and p.club_id=d.club_id;
  players:=coalesce(cardinality(roster),0);
  select (select count(*) from public.draft_picks where draft_id=d.id)+(select count(*) from public.draft_skips where draft_id=d.id) into consumed;
  if players<1 or consumed>=players*d.num_rounds or p_pick_number is distinct from consumed+1 then
    raise exception 'The turn changed. Refresh the board.' using errcode='40001';
  end if;
  next_index:=case when (consumed/players)%2=0 then consumed%players+1 else players-consumed%players end;
  if p_picker_id is distinct from roster[next_index] or not public.dh_visible_member(p_picker_id) then
    raise exception 'The turn changed. Refresh the board.' using errcode='40001';
  end if;
  insert into public.draft_skips(club_id,draft_id,pick_number,round,user_id) values(d.club_id,d.id,p_pick_number,consumed/players+1,p_picker_id);
  consumed:=consumed+1;
  if consumed=players*d.num_rounds then
    update public.drafts set status='complete', current_pick_number=consumed+1, current_pick_user_id=null,
      clock_started_at=null, pick_deadline_at=null, clock_paused_at=null where id=d.id;
  else
    next_index:=case when (consumed/players)%2=0 then consumed%players+1 else players-consumed%players end;
    clock_on:=coalesce(d.live_settings->'autoStartClock','true'::jsonb)<>'false'::jsonb;
    seconds:=case when d.live_settings->>'pickSeconds' ~ '^[0-9]{1,8}([.][0-9]+)?$' then round((d.live_settings->>'pickSeconds')::numeric) else 90 end;
    if seconds<10 then seconds:=90; end if;
    started:=case when clock_on then clock_timestamp() end;
    update public.drafts set current_pick_number=consumed+1, current_round=consumed/players+1, current_pick_user_id=roster[next_index],
      clock_started_at=started, pick_deadline_at=started+make_interval(secs=>seconds::double precision), clock_paused_at=null where id=d.id;
  end if;
  return jsonb_build_object('ok',true);
end $$;
revoke all on function public.draft_live_pass_pick(uuid,integer,uuid) from public, anon, authenticated;
grant execute on function public.draft_live_pass_pick(uuid,integer,uuid) to authenticated;

commit;
