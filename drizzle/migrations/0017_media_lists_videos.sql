-- Only the verified catalog admits new media. Ratings already reference its
-- (category, external_id) key, so all existing ownership and club rules apply.
alter table public.media_lists_catalog
  drop constraint media_lists_catalog_category_check,
  add constraint media_lists_catalog_category_check check (
    category in ('movies','tv','games','books','songs','albums','podcasts')
    or (category = 'videos' and external_id ~ '^(youtube:[A-Za-z0-9_-]{11}|vimeo:[1-9][0-9]{0,13})$')
  );

-- Leave customized descriptions and all club installation settings untouched.
update public.platform_assets
  set full_description = 'Build personal lists of movies, TV shows, videos, games, books, songs, albums and podcasts. Score each pick out of ten, write a review and compare lists with club members.'
  where slug = 'media-lists'
    and full_description = 'Build personal lists of movies, TV shows, games, books, songs, albums and podcasts. Score each pick out of ten, write a review and compare lists with club members.';

-- Cached versions of the web app only know the original seven categories.
-- Filter inside the cursor query so a video cannot truncate a legacy page.
create or replace function public.media_lists_entries_v2(
  p_club_id uuid, p_after uuid default null, p_include_videos boolean default true
)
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
    and (p_include_videos or r.category <> 'videos')
    and public.dh_visible_member(r.user_id)
  order by r.entry_id limit 250;
end $$;

create or replace function public.media_lists_entries(p_club_id uuid, p_after uuid default null)
returns table (
  entry_id uuid, user_id uuid, display_name text, avatar_url text, category text,
  external_id text, title text, subtitle text, artwork text, url text,
  score integer, review text, updated_at timestamptz
) language sql volatile security invoker set search_path = '' as $$
  select * from public.media_lists_entries_v2(p_club_id, p_after, false)
$$;

revoke all on function public.media_lists_entries_v2(uuid, uuid, boolean),
  public.media_lists_entries(uuid, uuid) from public, anon, service_role;
grant execute on function public.media_lists_entries_v2(uuid, uuid, boolean),
  public.media_lists_entries(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
