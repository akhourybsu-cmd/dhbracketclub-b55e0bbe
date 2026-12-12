begin;

-- Vacancy holds one cooperative playthrough per installed club.
create table public.vacancy_colonies (
  club_id uuid primary key references public.clubs(id) on delete cascade,
  revision bigint not null check (revision > 0),
  state jsonb not null check (jsonb_typeof(state) = 'object')
);

create table public.vacancy_action_receipts (
  club_id uuid not null references public.vacancy_colonies(club_id) on delete cascade,
  member_id uuid not null,
  request_id uuid not null,
  action jsonb not null,
  primary key (club_id, member_id, request_id)
);

alter table public.vacancy_colonies enable row level security;
alter table public.vacancy_action_receipts enable row level security;
revoke all on public.vacancy_colonies, public.vacancy_action_receipts from public, anon, authenticated;
grant select, insert, update on public.vacancy_colonies to service_role;
grant select, insert on public.vacancy_action_receipts to service_role;

-- Run using the member's JWT. Match the existing DH club, visibility and installation gates.
create function public.vacancy_access_v1(p_club uuid)
returns text
language sql stable security definer set search_path = public, pg_temp
as $$
  select coalesce(
      (select name from pg_catalog.pg_timezone_names where name = c.settings->>'timezone' limit 1),
      'America/New_York'
    )
    from public.club_members m
    join public.clubs c on c.id = m.club_id
    join public.club_installed_assets i on i.club_id = c.id
    join public.platform_assets a on a.id = i.asset_id
    where p_club = public.current_user_club_id() and m.club_id = p_club
      and m.user_id = auth.uid() and c.status = 'active'
      and public.dh_visible_club(c.id) and public.dh_visible_member(m.user_id)
      and not exists(select from public.dh_private_accounts d where d.workspace_id = c.id or d.user_id=m.user_id)
      and a.slug = 'vacancy' and a.is_active and i.enabled and i.visible_to_members
    limit 1
$$;
revoke all on function public.vacancy_access_v1(uuid) from public, anon;
grant execute on function public.vacancy_access_v1(uuid) to authenticated;

-- Read the state and per-member receipt at a single MVCC snapshot.
create function public.vacancy_snapshot_v1(p_club uuid, p_member uuid, p_request uuid)
returns jsonb
language sql stable security invoker set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'revision', coalesce(c.revision, 0), 'state', c.state, 'priorAction', r.action
  )
  from (values (p_club)) as selected(id)
  left join public.vacancy_colonies c on c.club_id = selected.id
  left join public.vacancy_action_receipts r on r.club_id = selected.id
    and r.member_id = p_member and r.request_id = p_request
  where exists (
    select from public.clubs club
    join public.club_members m on m.club_id = club.id
    join public.club_installed_assets i on i.club_id = club.id
    join public.platform_assets a on a.id = i.asset_id
    where club.id = p_club and m.user_id = p_member and club.status = 'active'
      and a.slug = 'vacancy' and a.is_active and i.enabled and i.visible_to_members
      and not exists (select from public.dh_private_accounts d where d.workspace_id=club.id or d.user_id=p_member)
  )
$$;
revoke all on function public.vacancy_snapshot_v1(uuid, uuid, uuid) from public, anon, authenticated;
grant execute on function public.vacancy_snapshot_v1(uuid, uuid, uuid) to service_role;

-- Each mutation is calculated by the Edge Function against a specific revision.
-- The state and its replay receipt commit together, including the first club write.
create function public.vacancy_commit_v1(
  p_club uuid, p_member uuid, p_expected bigint, p_state jsonb,
  p_request uuid default null, p_action jsonb default null
)
returns text
language plpgsql security invoker set search_path = public, pg_temp
as $$
declare
  current_revision bigint;
  prior_action jsonb;
begin
  if (p_request is null) <> (p_action is null) or p_expected is null or p_expected < 0 then
    raise exception 'Invalid Vacancy revision or receipt';
  end if;

  -- A concurrent removal of membership or uninstall must finish before or after this commit.
  perform 1 from public.club_members m
    join public.clubs c on c.id = m.club_id
    join public.club_installed_assets i on i.club_id = m.club_id
    join public.platform_assets a on a.id = i.asset_id
    where m.club_id = p_club and m.user_id = p_member and c.status = 'active'
      and a.slug = 'vacancy' and a.is_active and i.enabled and i.visible_to_members
      and not exists (select from public.dh_private_accounts d where d.workspace_id=c.id or d.user_id=p_member)
    for share of m, c, i, a;
  if not found then
    raise exception 'Vacancy is unavailable for this member' using errcode = '42501';
  end if;

  -- Serialize the initial insert as well as ordinary writes for this club.
  perform pg_advisory_xact_lock(hashtextextended('vacancy/' || p_club::text, 0));
  if p_request is not null then
    select action into prior_action from public.vacancy_action_receipts
      where club_id = p_club and member_id = p_member and request_id = p_request;
    if found then
      if prior_action <> p_action then
        raise exception 'Request ID already used for a different action' using errcode = '22023';
      end if;
      return 'replayed';
    end if;
  end if;

  select revision into current_revision from public.vacancy_colonies where club_id = p_club;
  if coalesce(current_revision, 0) <> p_expected then return 'conflict'; end if;

  if current_revision is null then
    insert into public.vacancy_colonies(club_id, revision, state) values (p_club, 1, p_state);
  else
    update public.vacancy_colonies set revision = current_revision + 1, state = p_state
      where club_id = p_club;
  end if;

  if p_request is not null then
    insert into public.vacancy_action_receipts(club_id, member_id, request_id, action)
      values (p_club, p_member, p_request, p_action);
  end if;
  return 'saved';
end
$$;
revoke all on function public.vacancy_commit_v1(uuid, uuid, bigint, jsonb, uuid, jsonb)
  from public, anon, authenticated;
grant execute on function public.vacancy_commit_v1(uuid, uuid, bigint, jsonb, uuid, jsonb)
  to service_role;

commit;
