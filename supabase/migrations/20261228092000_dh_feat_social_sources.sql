begin;

-- Everlist is written through authenticated RPCs. Chat's legacy messages are
-- client-dated and do not prove the sender. Capture only a verified future
-- message's identity and server day. Never copy its text, links or reactors.
create table public.dh_feat_chat_messages (
  message_id uuid primary key references public.messages(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  club_id uuid not null references public.clubs(id) on delete cascade,
  sent_on date not null,
  appreciated boolean not null default false
);
alter table public.dh_feat_chat_messages enable row level security;
revoke all on public.dh_feat_chat_messages from public, anon, authenticated;
create index dh_feat_chat_member_days on public.dh_feat_chat_messages(user_id,club_id,sent_on) include (appreciated);

create function public.dh_feat_social_changed() returns trigger
language plpgsql security definer set search_path='' as $$
declare
  author uuid;
  channel uuid;
  source_id uuid;
  source_day date;
begin
  if tg_table_name='media_lists_ratings' then
    perform public.dh_feat_flag_member(new.user_id);
    return new;
  end if;

  if auth.uid() is distinct from new.user_id or not public.dh_feat_public_source(new.user_id,new.club_id)
  then return new; end if;
  if tg_table_name='messages' then
    if coalesce(new.content,'') !~ '[^[:space:]]' then return new; end if;
    author:=new.user_id;
    channel:=new.channel_id;
  else
    select r.user_id,m.channel_id into author,channel
    from public.dh_feat_chat_messages r
    join public.messages m on m.id=r.message_id and m.user_id=r.user_id and m.club_id=r.club_id
    where r.message_id=new.message_id and r.club_id=new.club_id
      and r.user_id<>new.user_id and not r.appreciated;
    if not found or not public.dh_public_member(author) then return new; end if;
  end if;

  -- Check the actual channel and both members without relying on the caller's
  -- channel visibility or inheriting any administrative bypass.
  if not exists(
    select 1 from public.channels ch
    join public.clubs c on c.id=ch.club_id
    join public.club_installed_assets i on i.club_id=c.id
    join public.platform_assets a on a.id=i.asset_id
    where ch.id=channel and ch.club_id=new.club_id and ch.channel_type in ('general','event')
      and ch.archived_at is null and c.status='active'
      and a.slug='chat' and a.is_active and i.enabled and i.visible_to_members
      and exists(select 1 from public.club_members cm where cm.club_id=c.id and cm.user_id=new.user_id)
      and exists(select 1 from public.club_members cm where cm.club_id=c.id and cm.user_id=author)
  ) then return new; end if;

  if tg_table_name='messages' then
    insert into public.dh_feat_chat_messages(message_id,user_id,club_id,sent_on)
    values(new.id,author,new.club_id,(statement_timestamp() at time zone 'UTC')::date)
    returning message_id,sent_on into source_id,source_day;
  else
    -- Record first recognition once. Emoji toggles and later reactions do
    -- not add progress. A deleted message takes its receipt with it.
    update public.dh_feat_chat_messages set appreciated=true
      where message_id=new.message_id and not appreciated
      returning message_id,sent_on into source_id,source_day;
  end if;
  -- A busy conversation earns one day. Keep the score cache warm when
  -- later messages or likes in the same club cannot advance either metric.
  if found and not exists (
    select 1 from public.dh_feat_chat_messages r
    where r.user_id=author and r.club_id=new.club_id and r.sent_on=source_day
      and r.message_id<>source_id and (tg_table_name='messages' or r.appreciated)
  ) then
    perform public.dh_feat_flag_member(author);
  end if;
  return new;
end
$$;
revoke all on function public.dh_feat_social_changed() from public, anon, authenticated;
create trigger dh_feat_chat_sent after insert on public.messages
for each row execute function public.dh_feat_social_changed();
create trigger dh_feat_chat_received after insert on public.message_reactions
for each row execute function public.dh_feat_social_changed();
create trigger dh_feat_everlist_changed after insert or update of review on public.media_lists_ratings
for each row execute function public.dh_feat_social_changed();

-- These are lifetime sources. Losing installation or membership does not
-- disqualify earlier public activity. Recheck private accounts and workspaces.
-- Evaluate eligibility once per distinct club, not once per message.
create function public.dh_feat_social_clubs(p_user uuid) returns setof uuid
language sql stable security definer set search_path='' as $$
  with sources as materialized (
    select club_id from public.media_lists_ratings where user_id=p_user
    union
    select club_id from public.dh_feat_chat_messages where user_id=p_user
  )
  select club_id from sources where public.dh_feat_public_source(p_user,club_id)
$$;
revoke all on function public.dh_feat_social_clubs(uuid) from public, anon, authenticated;

create function public.dh_feat_social_metrics(p_user uuid) returns jsonb
language sql stable security definer set search_path='' as $$
  with eligible as (
    select public.dh_feat_social_clubs(p_user) as club_id
  ), titles as (
    select r.category,r.external_id,
      min(lower(regexp_replace(r.review,'[[:space:]]+','','g'))) filter (
        where char_length(regexp_replace(r.review,'[[:space:]]+','','g'))>=40
      ) as review_text
    from public.media_lists_ratings r join eligible using (club_id)
    where r.user_id=p_user
    group by r.category,r.external_id
  ), chat as (
    select r.sent_on,r.appreciated from public.dh_feat_chat_messages r join eligible using (club_id)
    where r.user_id=p_user
  )
  select jsonb_build_object(
    'everlist_titles',(select count(*) from titles),
    'everlist_reviews',(select count(distinct review_text) from titles),
    'everlist_shelves',(select count(*) from (select category from titles group by category having count(*)>=5) shelves),
    'chat_days',count(distinct sent_on),
    'chat_appreciated_days',count(distinct sent_on) filter (where appreciated)
  ) from chat
$$;

-- Only creation dates represent participation. Edits and other members'
-- reactions must never generate additional active days.
create function public.dh_feat_social_days(p_user uuid) returns setof date
language sql stable security definer set search_path='' as $$
  select distinct activity.day from (
    select r.club_id,(r.created_at at time zone 'UTC')::date as day
    from public.media_lists_ratings r where r.user_id=p_user
    union all
    select r.club_id,r.sent_on from public.dh_feat_chat_messages r where r.user_id=p_user
  ) activity where activity.club_id in (select public.dh_feat_social_clubs(p_user))
$$;
revoke all on function public.dh_feat_social_metrics(uuid), public.dh_feat_social_days(uuid)
  from public, anon, authenticated;

commit;
