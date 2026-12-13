-- Called with the member's JWT, including from Realtime's signal policy.
create function public.landfall_access_v1(p_club uuid) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.club_members m
    join public.clubs c on c.id = m.club_id
    join public.club_installed_assets i on i.club_id = c.id
    join public.platform_assets a on a.id = i.asset_id
    where m.club_id = p_club and public.current_user_club_id() = p_club
      and m.user_id = auth.uid() and c.status = 'active'
      and public.dh_visible_club(c.id) and public.dh_visible_member(m.user_id)
      and not exists (select 1 from public.dh_private_accounts d where d.workspace_id = c.id or d.user_id = m.user_id)
      and a.slug = 'landfall' and a.is_active and i.enabled and i.visible_to_members
  )
$$;
revoke all on function public.landfall_access_v1(uuid) from public, anon;
grant execute on function public.landfall_access_v1(uuid) to authenticated;

create table public.landfall_receipts (
  club_id uuid not null references public.landfall_worlds(club_id) on delete cascade,
  member_id uuid not null,
  request_id uuid not null,
  action jsonb not null check (jsonb_typeof(action) = 'object'),
  created_at timestamptz not null default now(),
  primary key (club_id, member_id, request_id)
);
alter table public.landfall_receipts enable row level security;
revoke all on public.landfall_receipts from public, anon, authenticated;
grant select, insert on public.landfall_receipts to service_role;

-- A null next state is a read. The service client cannot use auth.uid(), so
-- recheck the verified member against the current installation on every call.
create function public.landfall_sync_v1(
  p_club uuid, p_member uuid, p_request uuid, p_order jsonb,
  p_expected bigint default null, p_next jsonb default null
) returns jsonb language plpgsql security invoker set search_path = public, pg_temp as $$
declare
  current_rev bigint;
  current_world jsonb;
  prior jsonb;
begin
  if (p_request is null) <> (p_order is null) then raise exception 'Incomplete order'; end if;

  -- Membership changes, disabling the asset and commits cannot cross mid-write.
  perform 1 from public.club_members m
    join public.clubs c on c.id = m.club_id
    join public.club_installed_assets i on i.club_id = c.id
    join public.platform_assets a on a.id = i.asset_id
    where m.club_id = p_club and m.user_id = p_member and c.status = 'active'
      and not exists (select 1 from public.dh_private_accounts d where d.workspace_id = c.id or d.user_id = p_member)
      and a.slug = 'landfall' and a.is_active and i.enabled and i.visible_to_members
    for share of m, c, i, a;
  if not found then return jsonb_build_object('denied', true); end if;

  if p_next is not null then
    -- Includes the first write, before a club has a world row to lock.
    perform pg_advisory_xact_lock(hashtextextended('landfall/' || p_club::text, 0));
  end if;
  -- Read both at a single snapshot. Otherwise a concurrent delivery could
  -- supply a new receipt paired with an older world on a read-only retry.
  select w.rev, w.state, r.action into current_rev, current_world, prior
    from public.landfall_worlds w
    left join public.landfall_receipts r on r.club_id = w.club_id
      and r.member_id = p_member and r.request_id = p_request
    where w.club_id = p_club;
  current_rev := coalesce(current_rev, 0);
  if prior is not null then
    if prior <> p_order then raise exception 'Receipt mismatch' using errcode = '22023'; end if;
    return jsonb_build_object('rev', current_rev, 'state', current_world, 'replay', true);
  end if;
  if p_next is null then
    return jsonb_build_object('rev', current_rev, 'state', current_world);
  end if;
  if p_expected is distinct from current_rev then return jsonb_build_object('conflict', true); end if;

  insert into public.landfall_worlds(club_id, rev, state) values (p_club, current_rev + 1, p_next)
    on conflict (club_id) do update set rev = excluded.rev, state = excluded.state;
  if p_request is not null then
    insert into public.landfall_receipts(club_id, member_id, request_id, action)
      values (p_club, p_member, p_request, p_order);
  end if;
  return jsonb_build_object('rev', current_rev + 1);
end $$;
revoke all on function public.landfall_sync_v1(uuid, uuid, uuid, jsonb, bigint, jsonb) from public, anon, authenticated;
grant execute on function public.landfall_sync_v1(uuid, uuid, uuid, jsonb, bigint, jsonb) to service_role;
