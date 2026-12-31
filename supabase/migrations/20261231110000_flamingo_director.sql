-- One private room per existing campaign. No public Realtime payloads or
-- legacy chat writes. Only the authenticated Edge handler can read the raw
-- director's copy. Browser clients receive a role-specific projection.
create table public.flamingo_rooms (
  campaign_id uuid primary key references public.narrative_campaigns(id) on delete cascade,
  revision bigint not null check (revision > 0),
  story jsonb not null check (jsonb_typeof(story) = 'object'),
  updated_at timestamptz not null default now()
);
alter table public.flamingo_rooms enable row level security;
revoke all on public.flamingo_rooms from public, anon, authenticated;
grant select, insert, update on public.flamingo_rooms to service_role;

-- Existing RSVP allows a member to edit their own row. For Flamingo,
-- limit member self-service to answering their own pending invitation.
-- Campaign creation and approval already run through definer RPCs.
create function public.flamingo_rsvp_guard() returns trigger language plpgsql
security invoker set search_path = public, pg_temp as $$
declare
  source uuid := case when tg_op = 'UPDATE' then old.campaign_id else new.campaign_id end;
begin
  if current_user not in ('authenticated', 'anon') then return new; end if;
  if source is distinct from new.campaign_id then
    raise exception 'A campaign invitation cannot move between campaigns';
  end if;
  if exists (select 1 from public.narrative_campaigns c where c.id=source and c.template_key <> 'flamingo_protocol') then
    return new;
  end if;
  if exists (select 1 from public.narrative_campaigns c where c.id=source and
      (auth.uid() in (c.gm_id,c.created_by) or public.narrative_is_club_admin(source,auth.uid()))) then
    return new;
  end if;
  if tg_op='UPDATE' and old.user_id=auth.uid() and new.user_id=old.user_id
     and old.status='invited' and new.status in ('active','removed')
     and new.role=old.role and old.id=new.id and new.invited_by is not distinct from old.invited_by then
    return new;
  end if;
  raise exception 'Only the host can change the cast';
end $$;
create trigger flamingo_guard before insert or update on public.narrative_campaign_members
  for each row execute function public.flamingo_rsvp_guard();

-- A creator may delegate play to a different GM. Let that creator use the
-- same invitation drawer for player and reader seats only.
create policy flamingo_creator_invites on public.narrative_campaign_members for insert to authenticated
  with check (role in ('player','spectator') and status='invited' and invited_by=auth.uid()
    and exists (select 1 from public.narrative_campaigns c where c.id=campaign_id
      and c.created_by=auth.uid() and c.template_key='flamingo_protocol'));
create policy flamingo_creator_roster on public.narrative_campaign_members for update to authenticated
  using (role in ('player','spectator') and exists (select 1 from public.narrative_campaigns c
    where c.id=campaign_id and c.created_by=auth.uid() and c.template_key='flamingo_protocol'))
  with check (role in ('player','spectator') and exists (select 1 from public.narrative_campaigns c
    where c.id=campaign_id and c.created_by=auth.uid() and c.template_key='flamingo_protocol'));

create function public.flamingo_access(p_campaign uuid, p_user uuid) returns jsonb
language sql stable security invoker set search_path=public,pg_temp as $$
  select jsonb_build_object(
    'club', c.club_id, 'user', p_user, 'active', c.status='active',
    'role', case when p_user in (c.gm_id,c.created_by) then 'gm'
             when m.role='player' then 'player' else 'reader' end,
    'names', coalesce((select jsonb_object_agg(a.user_id,p.display_name)
      from public.narrative_campaign_members a
      join public.club_members cm on cm.user_id=a.user_id and cm.club_id=c.club_id
      join public.profiles p on p.id=a.user_id
      where a.campaign_id=c.id and a.role='player' and a.status='active'
        and a.user_id<>c.created_by and a.user_id is distinct from c.gm_id), '{}'::jsonb),
    'players', coalesce((select jsonb_agg(a.user_id order by a.user_id)
      from public.narrative_campaign_members a
      join public.club_members cm on cm.user_id=a.user_id and cm.club_id=c.club_id
      where a.campaign_id=c.id and a.role='player' and a.status='active'
        and a.user_id<>c.created_by and a.user_id is distinct from c.gm_id), '[]'::jsonb)
  )
  from public.narrative_campaigns c
  join public.club_members u on u.club_id=c.club_id and u.user_id=p_user
  left join public.narrative_campaign_members m on m.campaign_id=c.id and m.user_id=p_user and m.status='active'
  where c.id=p_campaign and c.template_key='flamingo_protocol'
    and c.status in ('active','paused','completed','archived')
    and (p_user in (c.gm_id,c.created_by) or m.role in ('player','spectator'))
  limit 1
$$;

-- A stale tab, simultaneous turn or late model completion cannot replace
-- intervening work. Recheck the live role and roster on every commit.
create function public.flamingo_save(p_campaign uuid,p_actor jsonb,p_revision bigint,p_story jsonb)
returns bigint language plpgsql security invoker set search_path=public,pg_temp as $$
declare
  actor jsonb;
  written bigint;
begin
  perform 1 from public.narrative_campaigns where id=p_campaign for share;
  actor := public.flamingo_access(p_campaign, (p_actor->>'user')::uuid);
  if actor is null or actor is distinct from p_actor or actor->>'active' <> 'true'
     or actor->>'role' not in ('gm','player') then raise exception 'Campaign access changed'; end if;
  if p_revision=0 then
    if actor->>'role' <> 'gm' then raise exception 'Host required'; end if;
    insert into public.flamingo_rooms(campaign_id,revision,story)
    values(p_campaign,1,p_story) on conflict do nothing returning revision into written;
  else
    update public.flamingo_rooms set story=p_story, revision=revision+1, updated_at=clock_timestamp()
      where campaign_id=p_campaign and revision=p_revision returning revision into written;
  end if;
  return written;
end $$;
revoke all on function public.flamingo_access(uuid,uuid), public.flamingo_save(uuid,jsonb,bigint,jsonb) from public, anon, authenticated;
grant execute on function public.flamingo_access(uuid,uuid), public.flamingo_save(uuid,jsonb,bigint,jsonb) to service_role;
