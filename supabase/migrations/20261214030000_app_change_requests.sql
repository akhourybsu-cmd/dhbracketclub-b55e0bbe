-- Requests are private correspondence. Only the three authenticated RPCs can
-- access this table. Preserve the app label even after a club uninstalls it.
create table public.app_change_requests (
  id uuid primary key,
  club_id uuid not null references public.clubs(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade,
  app_slug text not null,
  app_name text not null,
  category text not null check (category in ('feature','improvement','bug')),
  details text not null check (char_length(details) between 1 and 3000 and details ~ '[^[:space:]]'),
  status text not null default 'new' check (status in ('new','reviewing','planned','done','closed')),
  created_at timestamptz not null default clock_timestamp(),
  reviewed_at timestamptz,
  reviewed_by uuid references auth.users(id) on delete set null
);
create index app_requests_member on public.app_change_requests(author_id,club_id,created_at desc,id desc);
create index app_requests_club on public.app_change_requests(club_id,created_at desc,id desc);
create index app_requests_app on public.app_change_requests(app_slug,created_at desc,id desc);
create index app_requests_queue on public.app_change_requests(status,created_at desc,id desc);
create index app_requests_recent on public.app_change_requests(created_at desc,id desc);
alter table public.app_change_requests enable row level security;
revoke all on public.app_change_requests from public, anon, authenticated;

create function public.submit_app_request_v1(
  p_club_id uuid, p_request_id uuid, p_app_slug text, p_category text, p_details text
) returns uuid language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor uuid := auth.uid();
  body text := regexp_replace(p_details, '^[[:space:]]+|[[:space:]]+$', '', 'g');
  label text;
  prior public.app_change_requests%rowtype;
begin
  if actor is null or p_club_id is null or public.current_user_club_id() is distinct from p_club_id
    or not public.dh_visible_club(p_club_id) then
    raise exception 'Membership required' using errcode='42501';
  end if;
  if p_request_id is null or p_category is null or p_category not in ('feature','improvement','bug')
     or body is null or char_length(body) not between 1 and 3000 then
    raise exception 'Invalid request' using errcode='22023';
  end if;
  -- Match useClubAssets + canDiscoverAsset, including the shared-world exceptions.
  select a.name into label from public.club_members m
    join public.clubs c on c.id=m.club_id
    join public.club_installed_assets i on i.club_id=c.id
    join public.platform_assets a on a.id=i.asset_id
    where m.user_id=actor and c.id=p_club_id and c.status='active'
      and a.slug=p_app_slug and a.is_active and i.enabled
      and (i.visible_to_members or (a.slug not in ('landfall','vacancy')
          and (m.role='admin' or public.is_app_admin(actor))))
    for share of c, m, i, a;
  if not found then raise exception 'App unavailable' using errcode='42501'; end if;

  -- A lost response can be retried without submitting twice or consuming quota.
  perform pg_advisory_xact_lock(hashtextextended('app-request/' || actor::text, 0));
  select * into prior from public.app_change_requests where id=p_request_id;
  if found then
    if prior.author_id=actor and prior.club_id=p_club_id and prior.app_slug=p_app_slug
      and prior.category=p_category and prior.details=body then return prior.id; end if;
    raise exception 'Request ID unavailable' using errcode='22023';
  end if;
  if (select count(*) from public.app_change_requests where author_id=actor
      and created_at > now() - interval '1 minute') >= 6 then
    raise exception 'Please wait a minute before sending more requests' using errcode='P0001';
  end if;
  insert into public.app_change_requests(id,club_id,author_id,app_slug,app_name,category,details)
    values(p_request_id,p_club_id,actor,p_app_slug,label,p_category,body);
  return p_request_id;
end $$;

create function public.list_app_requests_v1(
  p_club_id uuid, p_scope text, p_app_slug text default null, p_category text default null,
  p_status text default null, p_before uuid default null
) returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  actor uuid := auth.uid();
  global_admin boolean := public.is_app_admin(actor) or public.is_platform_owner(actor);
  result jsonb;
begin
  if actor is null or p_scope is null or p_scope not in ('mine','club','platform') then
    raise exception 'Access denied' using errcode='42501';
  end if;
  if p_scope='platform' then
    if p_club_id is not null or global_admin is not true then
      raise exception 'Admin access required' using errcode='42501';
    end if;
  elsif p_club_id is null or public.current_user_club_id() is distinct from p_club_id
      or not exists (select 1 from public.club_members m join public.clubs c on c.id=m.club_id
        where c.id=p_club_id and c.status='active' and m.user_id=actor
          and (p_scope='mine' or m.role='admin' or global_admin)) then
    raise exception 'Club access required' using errcode='42501';
  end if;
  -- Filters, cursor and app choices all derive from the same authorized set.
  with permitted as not materialized (
    select r.* from public.app_change_requests r
    where (p_scope='platform' or r.club_id=p_club_id)
      and (p_scope<>'mine' or r.author_id=actor)
      and public.dh_visible_club(r.club_id) and public.dh_visible_member(r.author_id)
  ), batch as (
    select r.* from permitted r
    where (p_app_slug is null or r.app_slug=p_app_slug)
      and (p_category is null or r.category=p_category)
      and (p_status is null or r.status=p_status)
      and (p_before is null or (r.created_at,r.id)<((select created_at from permitted where id=p_before),p_before))
    order by r.created_at desc,r.id desc limit 21
  ), entries as (
    select b.id,b.app_slug,b.app_name,b.category,b.details,b.status,b.created_at,b.reviewed_at,
      coalesce(nullif(trim(p.display_name),''),'Member') as author_name,c.name as club_name
    from batch b join public.clubs c on c.id=b.club_id left join public.profiles p on p.id=b.author_id
    order by b.created_at desc,b.id desc limit 20
  ), choices as (
    select distinct on (app_slug) app_slug as slug,app_name as name from permitted
    order by app_slug,created_at desc,id desc
  )
  select jsonb_build_object(
    'items',coalesce((select jsonb_agg(e order by e.created_at desc,e.id desc) from entries e),'[]'::jsonb),
    'apps',coalesce((select jsonb_agg(a order by a.name,a.slug) from choices a),'[]'::jsonb),
    'has_more',(select count(*)>20 from batch)
  ) into result;
  return result;
end $$;

create function public.review_app_request_v1(p_request_id uuid,p_expected text,p_status text)
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare
  actor uuid := auth.uid();
  old_status text;
begin
  if actor is null then raise exception 'Access denied' using errcode='42501'; end if;
  if p_status is null or p_status not in ('new','reviewing','planned','done','closed') then
    raise exception 'Invalid status' using errcode='22023';
  end if;
  select r.status into old_status from public.app_change_requests r
    where r.id=p_request_id and public.dh_visible_club(r.club_id) and public.dh_visible_member(r.author_id)
      and (public.is_app_admin(actor) or public.is_platform_owner(actor) or
        (r.club_id=public.current_user_club_id() and exists (
          select 1 from public.club_members m join public.clubs c on c.id=m.club_id
          where c.id=r.club_id and c.status='active' and m.user_id=actor and m.role='admin')))
    for update;
  if not found then raise exception 'Admin access required' using errcode='42501'; end if;
  if old_status=p_status then return; end if;
  if old_status is distinct from p_expected then
    raise exception 'Request status changed' using errcode='40001';
  end if;
  update public.app_change_requests set status=p_status,reviewed_by=actor,reviewed_at=clock_timestamp()
    where id=p_request_id;
end $$;

revoke all on function public.submit_app_request_v1(uuid,uuid,text,text,text),
  public.list_app_requests_v1(uuid,text,text,text,text,uuid), public.review_app_request_v1(uuid,text,text)
  from public, anon;
grant execute on function public.submit_app_request_v1(uuid,uuid,text,text,text),
  public.list_app_requests_v1(uuid,text,text,text,text,uuid), public.review_app_request_v1(uuid,text,text)
  to authenticated;
notify pgrst, 'reload schema';
