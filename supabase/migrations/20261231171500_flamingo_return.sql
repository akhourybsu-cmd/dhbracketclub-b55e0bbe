-- Reading, replaying and requesting an NPC line never alter the shared story.
create table if not exists public.fp_read_marks (
  campaign_id uuid not null references public.fp_tables(campaign_id) on delete cascade,
  membership uuid not null references public.club_members(id) on delete cascade,
  revision integer not null check (revision >= 0),
  primary key(campaign_id,membership)
);
create index if not exists fp_read_member on public.fp_read_marks(membership);
create table if not exists public.fp_npc_limits (
  campaign_id uuid primary key references public.fp_tables(campaign_id) on delete cascade,
  window_start timestamptz not null,
  calls integer not null check(calls between 1 and 6)
);
alter table public.fp_read_marks enable row level security;
alter table public.fp_npc_limits enable row level security;
revoke all on public.fp_read_marks,public.fp_npc_limits from public,anon,authenticated;

-- Only the caller's high water mark. A delayed phone cannot move it backwards
-- or acknowledge a turn that hadn't happened when the phone last read the scene.
create or replace function public.fp_mark_read(p_club uuid,p_campaign uuid,p_revision int)
returns int language plpgsql security definer set search_path='' as $$
declare member_id uuid:=public.fp_member(p_club); result int;
begin
  if member_id is null or p_revision is null or p_revision<0 or not exists (
    select from public.fp_tables where club_id=p_club and campaign_id=p_campaign and revision>=p_revision
  ) then raise exception 'Reading position unavailable.' using errcode='42501'; end if;
  insert into public.fp_read_marks as r(campaign_id,membership,revision)
    values(p_campaign,member_id,p_revision)
    on conflict (campaign_id,membership) do update set revision=greatest(r.revision,excluded.revision)
    returning revision into result;
  return result;
end $$;

-- All historical pages are bounded by the same captured revision. Return only
-- actual story events. A pass of the spotlight is not a missing line of dialogue.
create or replace function public.fp_reel(p_club uuid,p_campaign uuid,p_revision int,
                                         p_before int default null,p_after int default null)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare member_id uuid:=public.fp_member(p_club); seen int; result jsonb;
begin
  if member_id is null or p_revision is null or p_revision<0 or not exists (
    select from public.fp_tables where club_id=p_club and campaign_id=p_campaign and revision>=p_revision
  ) then raise exception 'Story unavailable.' using errcode='42501'; end if;
  if p_before is not null and p_after is not null then raise exception 'Choose a direction.'; end if;
  select revision into seen from public.fp_read_marks where campaign_id=p_campaign and membership=member_id;

  with events as materialized (
    select (metadata->>'seq')::int seq, message_type kind, id
    from public.narrative_messages where campaign_id=p_campaign and visibility='public'
      and metadata ? 'fp' and (metadata->>'seq')::int<=p_revision
  ), slice as (
    select * from events where kind<>'ooc' and (p_before is null or seq<p_before)
      and (p_after is null or seq>p_after)
    order by case when p_after is null then -seq else seq end limit 12
  )
  select jsonb_build_object(
    'seen',seen,
    'unread',count(*) filter (where kind<>'ooc' and seq>seen),
    'talk',count(*) filter (where kind='ooc' and seq>seen),
    'earlier',coalesce(min(seq) filter(where kind<>'ooc') < (select min(seq) from slice),false),
    'later',coalesce(max(seq) filter(where kind<>'ooc') > (select max(seq) from slice),false),
    'turns',coalesce((
      select jsonb_agg(m.metadata || jsonb_build_object('body',m.body,'at',m.created_at,
        'place',s.location,'question',s.objective) order by x.seq)
      from slice x join public.narrative_messages m on m.id=x.id
      left join public.narrative_scenes s on s.id=m.scene_id and s.campaign_id=p_campaign
    ),'[]'::jsonb)
  ) into result from events;
  return result;
end $$;

-- The authenticated caller must hold the actual GM seat. A creator, former
-- GM or club admin cannot direct it. All context is server selected and public.
create or replace function public.fp_npc_context(p_club uuid,p_campaign uuid,p_revision int,p_card text)
returns jsonb language plpgsql security definer set search_path='' as $$
declare member_id uuid:=public.fp_member(p_club); t public.fp_tables%rowtype; person jsonb; recent jsonb;
begin
  select * into t from public.fp_tables where club_id=p_club and campaign_id=p_campaign;
  if member_id is null or t.campaign_id is null or not exists (
    select from public.fp_seats where campaign_id=p_campaign and membership=member_id and part='gm'
  ) or exists(select from public.club_ai_settings where club_id=p_club and not ai_enabled)
    then raise exception 'NPC assistance is unavailable.' using errcode='42501'; end if;
  if t.revision is distinct from p_revision then raise exception 'Scene changed.' using errcode='40001'; end if;
  select jsonb_build_object('name',k->>'name','description',k->>'text') into person
    from public.fp_editions e, jsonb_array_elements(e.manuscript->'cards') k
    where e.version=t.edition and k->>'kind'='Person' and k->>'id'=p_card
      and (k->>'stage'='seen' or p_card=any(t.reveals));
  if person is null then raise exception 'Choose a public speaker.'; end if;
  insert into public.fp_npc_limits as l(campaign_id,window_start,calls) values(p_campaign,now(),1)
    on conflict (campaign_id) do update set
      window_start=case when l.window_start<=now()-interval '1 minute' then now() else l.window_start end,
      calls=case when l.window_start<=now()-interval '1 minute' then 1 else l.calls+1 end
    where l.calls<6 or l.window_start<=now()-interval '1 minute';
  if not found then raise exception 'Wait a minute before asking again.' using errcode='P0429'; end if;
  select coalesce(jsonb_agg(line order by seq),'[]'::jsonb) into recent from (
    select (m.metadata->>'seq')::int seq,
      jsonb_build_object('speaker',m.metadata->>'speaker','kind',m.message_type,'body',left(m.body,900)) line
    from public.narrative_messages m where m.campaign_id=p_campaign and m.visibility='public'
      and m.metadata ? 'fp' and (m.metadata->>'seq')::int>coalesce((t.scene->>'seq')::int,0)
      and m.message_type in ('player','character_action','npc_dialogue','gm_narration','clue_discovered')
    order by (m.metadata->>'seq')::int desc limit 10
  ) recent_turns;
  return jsonb_build_object('person',person,'place',t.scene->>'place','opening',t.scene->>'opening',
    'question',t.scene->>'question','recent',recent);
end $$;
revoke all on function public.fp_mark_read(uuid,uuid,int),public.fp_reel(uuid,uuid,int,int,int),
  public.fp_npc_context(uuid,uuid,int,text) from public,anon;
grant execute on function public.fp_mark_read(uuid,uuid,int),public.fp_reel(uuid,uuid,int,int,int),
  public.fp_npc_context(uuid,uuid,int,text) to authenticated;
