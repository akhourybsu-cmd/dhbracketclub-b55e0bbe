-- Everlist is an optional Club life app. Existing group Rankings, club installs
-- and their visibility settings are independent of the personal lists here.
insert into public.platform_assets (
  name, slug, category, short_description, full_description, icon_name,
  placement_area, requires_configuration, is_premium, default_configuration_json, sort_order
) values (
  'Everlist', 'media-lists', 'social',
  'Rank your favorites and read your club’s reviews.',
  'Build personal lists of movies, TV shows, games, books, songs, albums and podcasts. Score each pick out of ten, write a review and compare lists with club members.',
  'BookOpen', 'community', false, false, '{}'::jsonb, 125
)
on conflict (slug) do update set
  name = excluded.name, category = excluded.category,
  short_description = excluded.short_description, full_description = excluded.full_description,
  icon_name = excluded.icon_name, placement_area = excluded.placement_area, sort_order = excluded.sort_order;

-- Shared, source-verified metadata. Only the server may populate this cache.
create table if not exists public.media_lists_catalog (
  category text not null check (category in ('movies','tv','games','books','songs','albums','podcasts')),
  external_id text not null check (char_length(external_id) between 1 and 180 and external_id !~ '[[:space:]]'),
  title text not null check (char_length(title) between 1 and 1000 and title ~ '[^[:space:]]'),
  subtitle text not null default '' check (char_length(subtitle) <= 1000),
  artwork text not null check (char_length(artwork) <= 4096 and
    (artwork ~ '^https://[^[:space:]]+$' or
      (artwork ~ '^/everlist/[-_./a-zA-Z0-9]+$' and strpos(artwork, '..') = 0))),
  url text not null check (char_length(url) <= 4096 and url ~ '^https://[^[:space:]]+$'),
  verified_at timestamptz not null default now(),
  primary key (category, external_id)
);

-- Keep ownership scoped to the original club. A member who leaves cannot see
-- the old club's picks or take reviews into a new club by changing membership.
create table if not exists public.media_lists_ratings (
  entry_id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  category text not null,
  external_id text not null,
  score integer not null check (score between 0 and 100),
  review text not null default '' check (char_length(review) <= 3000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (category, external_id) references public.media_lists_catalog(category, external_id),
  unique (club_id, user_id, category, external_id)
);
comment on column public.media_lists_ratings.score is 'Integer tenths, 0 = 0.0 and 100 = 10.0.';
create index if not exists media_lists_by_club on public.media_lists_ratings(club_id, entry_id);
create index if not exists media_lists_by_user on public.media_lists_ratings(user_id);
create index if not exists media_lists_by_title on public.media_lists_ratings(category, external_id);
drop trigger if exists media_lists_updated_at on public.media_lists_ratings;
create trigger media_lists_updated_at before update on public.media_lists_ratings
  for each row execute function public.set_updated_at();

-- No direct client table access, even if a future default grant is added.
alter table public.media_lists_catalog enable row level security;
alter table public.media_lists_ratings enable row level security;
drop policy if exists media_lists_server_only on public.media_lists_catalog;
create policy media_lists_server_only on public.media_lists_catalog as restrictive
  for all to anon, authenticated using (false) with check (false);
drop policy if exists media_lists_rpc_only on public.media_lists_ratings;
create policy media_lists_rpc_only on public.media_lists_ratings as restrictive
  for all to anon, authenticated using (false) with check (false);
revoke all on public.media_lists_catalog, public.media_lists_ratings from public, anon, authenticated, service_role;
grant select, insert, update on public.media_lists_catalog to service_role;

-- These RPCs are POSTed using the member JWT. A share lock holds the checked
-- installation and membership through each operation, including upserts.
create or replace function public.media_lists_access(p_club_id uuid)
returns boolean language sql volatile security definer set search_path = '' as $$
  select exists (
    select 1 from public.club_members m
    join public.clubs c on c.id = m.club_id
    join public.club_installed_assets i on i.club_id = c.id
    join public.platform_assets a on a.id = i.asset_id
    where m.user_id = auth.uid() and m.club_id = p_club_id and public.current_user_club_id() = p_club_id
      and c.status = 'active' and a.slug = 'media-lists' and a.is_active and i.enabled and i.visible_to_members
      and not exists (select 1 from public.dh_private_accounts d where d.workspace_id = c.id or d.user_id = m.user_id)
    for share of m, c, i, a
  )
$$;

-- A stable key keeps later pages independent of score edits and deletions.
create or replace function public.media_lists_entries(p_club_id uuid, p_after uuid default null)
returns table (
  entry_id uuid, user_id uuid, display_name text, avatar_url text, category text,
  external_id text, title text, subtitle text, artwork text, url text,
  score integer, review text, updated_at timestamptz
) language plpgsql volatile security definer set search_path = '' as $$
begin
  if not public.media_lists_access(p_club_id) then
    raise exception 'Everlist is unavailable in this club' using errcode = '42501';
  end if;
  return query
  select r.entry_id, r.user_id, coalesce(nullif(trim(p.display_name), ''), 'Member'), p.avatar_url,
    r.category, r.external_id, t.title, t.subtitle, t.artwork, t.url, r.score, r.review, r.updated_at
  from public.media_lists_ratings r
  join public.media_lists_catalog t using (category, external_id)
  join public.club_members m on m.club_id = r.club_id and m.user_id = r.user_id
  left join public.profiles p on p.id = r.user_id
  where r.club_id = p_club_id and (p_after is null or r.entry_id > p_after)
    and public.dh_visible_member(r.user_id)
  order by r.entry_id limit 250;
end $$;

create or replace function public.media_lists_rate(
  p_club_id uuid, p_category text, p_external_id text, p_score integer, p_review text default ''
) returns void language plpgsql security definer set search_path = '' as $$
declare
  body text := coalesce(p_review, '');
begin
  if not public.media_lists_access(p_club_id) then
    raise exception 'Everlist is unavailable in this club' using errcode = '42501';
  end if;
  if p_score is null or p_score not between 0 and 100 or char_length(body) > 3000 then
    raise exception 'Invalid score or review length' using errcode = '22023';
  end if;
  if not exists (select 1 from public.media_lists_catalog
                 where category = p_category and external_id = p_external_id) then
    raise exception 'Select a verified release' using errcode = '22023';
  end if;
  insert into public.media_lists_ratings as r (club_id, user_id, category, external_id, score, review)
    values (p_club_id, auth.uid(), p_category, p_external_id, p_score, body)
    on conflict (club_id, user_id, category, external_id) do update
      set score = excluded.score, review = excluded.review
      where (r.score, r.review) is distinct from (excluded.score, excluded.review);
end $$;

create or replace function public.media_lists_remove(p_club_id uuid, p_category text, p_external_id text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.media_lists_access(p_club_id) then
    raise exception 'Everlist is unavailable in this club' using errcode = '42501';
  end if;
  delete from public.media_lists_ratings where club_id = p_club_id and user_id = auth.uid()
    and category = p_category and external_id = p_external_id;
end $$;

revoke all on function public.media_lists_access(uuid), public.media_lists_entries(uuid, uuid),
  public.media_lists_rate(uuid, text, text, integer, text), public.media_lists_remove(uuid, text, text)
  from public, anon, service_role;
grant execute on function public.media_lists_access(uuid), public.media_lists_entries(uuid, uuid),
  public.media_lists_rate(uuid, text, text, integer, text), public.media_lists_remove(uuid, text, text)
  to authenticated;
notify pgrst, 'reload schema';
