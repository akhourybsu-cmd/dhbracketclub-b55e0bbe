-- Restore the two dependencies from 20260821090000 on managed installs
-- where fp_npc_context predates the AI settings and usage tables.
-- Preserve every existing switch. The app's is_club_admin takes user first.
create table if not exists public.ai_usage_log (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  function_name     text not null,
  model             text not null,
  user_id           uuid,
  club_id           uuid,
  feature           text,
  prompt_tokens     integer not null default 0,
  completion_tokens integer not null default 0,
  total_tokens      integer not null default 0,
  success           boolean not null default true,
  error_status      integer
);

create index if not exists idx_ai_usage_log_created  on public.ai_usage_log (created_at desc);
create index if not exists idx_ai_usage_log_club      on public.ai_usage_log (club_id, created_at desc);
create index if not exists idx_ai_usage_log_function  on public.ai_usage_log (function_name);

alter table public.ai_usage_log enable row level security;

-- Rows are written exclusively by edge functions via the service role (which
-- bypasses RLS). Clients get read-only, and only admins:
--   * platform owner / app admin  → every row (incl. rows with null club_id)
--   * club admin                  → their own club's rows
drop policy if exists "admins read ai usage" on public.ai_usage_log;
create policy "admins read ai usage" on public.ai_usage_log
  for select to authenticated
  using (
    public.is_app_admin(auth.uid())
    or public.is_platform_owner(auth.uid())
    or (club_id is not null and public.is_club_admin(auth.uid(), club_id))
  );

-- No client insert/update/delete policy → default deny for clients.

-- ── 2. Per-club AI master switch (opt-out; absence of a row = enabled) ──
create table if not exists public.club_ai_settings (
  club_id     uuid primary key,
  ai_enabled  boolean not null default true,
  updated_at  timestamptz not null default now()
);

alter table public.club_ai_settings enable row level security;

-- Any member of the club may read the flag (client gates AI UI on it).
drop policy if exists "members read club ai settings" on public.club_ai_settings;
create policy "members read club ai settings" on public.club_ai_settings
  for select to authenticated
  using (
    exists (
      select 1 from public.club_members cm
      where cm.club_id = club_ai_settings.club_id
        and cm.user_id = auth.uid()
    )
  );

-- Only club admins may flip it.
drop policy if exists "admins write club ai settings" on public.club_ai_settings;
create policy "admins write club ai settings" on public.club_ai_settings
  for all to authenticated
  using (public.is_club_admin(auth.uid(), club_id))
  with check (public.is_club_admin(auth.uid(), club_id));

drop trigger if exists trg_club_ai_settings_updated_at on public.club_ai_settings;
create trigger trg_club_ai_settings_updated_at
  before update on public.club_ai_settings
  for each row execute function public.set_updated_at();


revoke all on public.ai_usage_log,public.club_ai_settings from public,anon,authenticated;
grant select on public.ai_usage_log to authenticated;
grant insert on public.ai_usage_log to service_role;
grant select,insert,update on public.club_ai_settings to authenticated;

-- Only a counter is stored. Neither writing nor dictating creates a turn.
create table if not exists public.fp_edit_limits (
  campaign_id uuid not null references public.fp_tables(campaign_id) on delete cascade,
  membership uuid not null references public.club_members(id) on delete cascade,
  window_start timestamptz not null,
  calls integer not null check(calls between 1 and 12),
  primary key(campaign_id,membership)
);
create index if not exists fp_edit_member on public.fp_edit_limits(membership);
alter table public.fp_edit_limits enable row level security;
revoke all on public.fp_edit_limits from public,anon,authenticated;

create or replace function public.fp_authorize_edit(p_club uuid,p_campaign uuid,p_revision int,p_mode text)
returns boolean language plpgsql security definer set search_path='' as $$
declare member_id uuid:=public.fp_member(p_club); t public.fp_tables%rowtype; mine text;
begin
  select * into t from public.fp_tables where club_id=p_club and campaign_id=p_campaign;
  select part into mine from public.fp_seats where membership=member_id and campaign_id=p_campaign;
  if t.campaign_id is null or mine is null or p_mode is null or not (
    (mine='gm' and p_mode in ('narrate','scene','chapter','npc')) or
    (mine<>'gm' and p_mode in ('say','act') and t.scene->'cast' ? mine)
  ) or exists(select from public.club_ai_settings where club_id=p_club and not ai_enabled)
    then raise exception 'Editing unavailable for this seat.' using errcode='42501'; end if;
  if t.revision is distinct from p_revision then raise exception 'Scene changed.' using errcode='40001'; end if;
  insert into public.fp_edit_limits as l(campaign_id,membership,window_start,calls) values(p_campaign,member_id,now(),1)
    on conflict (campaign_id,membership) do update set
      window_start=case when l.window_start<=now()-interval '1 minute' then now() else l.window_start end,
      calls=case when l.window_start<=now()-interval '1 minute' then 1 else l.calls+1 end
    where l.calls<12 or l.window_start<=now()-interval '1 minute';
  if not found then raise exception 'Wait a minute.' using errcode='P0429'; end if;
  return true;
end $$;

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
    'question',t.scene->>'question','recent',recent,
    'onStage',(select jsonb_agg(k->>'name') from public.fp_editions e, jsonb_array_elements(e.manuscript->'parts') k
      where e.version=t.edition and t.scene->'cast' ? (k->>'id')),
    'chapter',(select jsonb_build_object('number',position,'title',title)
      from public.narrative_chapters where campaign_id=p_campaign and status='completed' order by position desc limit 1),
    -- Carry public evidence and a few handoff lines across scene cuts. Never send
    -- a private card, director note, table chat, full chapter or member identity.
    'history',coalesce((select jsonb_agg(line order by seq) from (
      select (m.metadata->>'seq')::int seq,
        jsonb_build_object('speaker',m.metadata->>'speaker','place',s.location,'kind',m.message_type,
          'body',left(m.body,500)) line
      from public.narrative_messages m left join public.narrative_scenes s on s.id=m.scene_id and s.campaign_id=p_campaign
      where m.campaign_id=p_campaign and m.visibility='public' and m.metadata ? 'fp'
        and (m.metadata->>'seq')::int < coalesce((t.scene->>'seq')::int,0)
        and m.message_type in ('player','character_action','npc_dialogue','gm_narration','clue_discovered')
      order by (m.metadata ? 'card') desc,(m.metadata->>'seq')::int desc limit 9
    ) earlier),'[]'::jsonb));
end $$;
revoke all on function public.fp_authorize_edit(uuid,uuid,int,text),public.fp_npc_context(uuid,uuid,int,text) from public,anon;
grant execute on function public.fp_authorize_edit(uuid,uuid,int,text),public.fp_npc_context(uuid,uuid,int,text) to authenticated;
