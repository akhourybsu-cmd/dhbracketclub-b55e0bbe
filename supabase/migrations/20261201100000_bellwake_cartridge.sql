-- One opt-in cartridge; each club's owner controls installation through the asset catalog.
begin;

insert into public.platform_assets(name,slug,category,short_description,full_description,icon_name,
  placement_area,requires_configuration,is_premium,default_configuration_json,sort_order)
values('Bellwake','bellwake','games','Survive until dawn in a flooded parish with a one-thumb analog stick.',
  'A ten-minute DH Pocket survival cartridge. Steer around spirits, collect bellglass, evolve four original weapons and compete on the club’s daily watch. Practice is available on the same stage.',
  'BellRing','games',false,false,'{}'::jsonb,51)
on conflict(slug) do update set name=excluded.name,short_description=excluded.short_description,
  full_description=excluded.full_description,icon_name=excluded.icon_name,updated_at=now();

insert into public.arcade_rulesets(game_key,ruleset_version,asset_slug,is_current,tick_rate,max_ticks)
values('bellwake','bellwake-1.0.0','bellwake',true,60,36000) on conflict(game_key,ruleset_version) do nothing;

create function public.bellwake_daily_seed() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
  new.seed := (('x'||left(md5(new.club_id::text||':'||new.ruleset_version||':'||
    to_char(new.started_at at time zone 'America/New_York','YYYY-MM-DD')),8))::bit(32)::bigint)::text;
  return new;
end $$;
create trigger bellwake_pin_day before insert on public.arcade_run_sessions
for each row when (new.game_key='bellwake') execute function public.bellwake_daily_seed();

create table public.bellwake_checkpoints(
  run_id uuid primary key references public.arcade_run_sessions(id) on delete cascade,
  next_seq integer not null default 0, state jsonb not null
);
create table public.bellwake_batches(
  run_id uuid not null references public.arcade_run_sessions(id) on delete cascade,
  seq integer not null, digest text not null, primary key(run_id,seq)
);
alter table public.bellwake_checkpoints enable row level security;
alter table public.bellwake_batches enable row level security;
revoke all on public.bellwake_checkpoints,public.bellwake_batches from public,anon,authenticated,service_role;

-- The Edge function passes only states it has computed from the previous database checkpoint.
create function public.bellwake_batch(p_user uuid,p_club uuid,p_run uuid,p_seq integer,p_digest text,p_state jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  r public.arcade_run_sessions; ck public.bellwake_checkpoints;
  n integer; ticks integer; alive boolean; slain boolean; kills integer; lvl integer; points bigint;
  prior text; s_mode text; earned timestamptz;
begin
  if p_digest is null or p_digest !~ '^[0-9a-f]{64}$' or p_seq is null or p_seq not between 0 and 8192 then
    raise exception 'invalid_batch' using errcode='22023'; end if;
  select * into r from public.arcade_run_sessions where id=p_run and user_id=p_user and club_id=p_club
    and game_key='bellwake' and ruleset_version='bellwake-1.0.0' for update;
  if not found then raise exception 'unavailable' using errcode='42501'; end if;
  perform public.arcade_lock_access(p_user,p_club,r.game_key,r.ruleset_version);
  select * into ck from public.bellwake_checkpoints where run_id=r.id;
  n:=coalesce(ck.next_seq,0);
  if r.status='started' and clock_timestamp()>=r.expires_at then
    update public.arcade_run_sessions set status='expired' where id=r.id; r.status:='expired'; end if;
  if p_seq<n then
    select digest into prior from public.bellwake_batches where run_id=r.id and seq=p_seq;
    if prior is distinct from p_digest then raise exception 'different_batch' using errcode='23505'; end if;
    return jsonb_build_object('next',n,'status',r.status);
  end if;
  if r.status='expired' then return jsonb_build_object('next',n,'status',r.status); end if;
  if r.status<>'started' or p_seq<>n then raise exception 'out_of_sequence' using errcode='22023'; end if;
  if p_state is null then return jsonb_build_object('next',n,'status',r.status,'verify',true,
    'seed',r.seed,'checkpoint',ck.state); end if;
  ticks:=(p_state->>'tick')::int; s_mode:=p_state->>'mode';
  if ticks is null or ticks not between coalesce((ck.state->>'tick')::int,0) and least(36000,coalesce((ck.state->>'tick')::int,0)+360)
    or s_mode is null or s_mode not in ('play','choice','won','lost')
    or ticks > floor(60*(extract(epoch from clock_timestamp()-r.started_at)+2)) then
    raise exception 'invalid_progress' using errcode='22023'; end if;

  insert into public.bellwake_batches values(r.id,p_seq,p_digest);
  insert into public.bellwake_checkpoints values(r.id,n+1,p_state)
    on conflict(run_id) do update set next_seq=excluded.next_seq,state=excluded.state;
  if s_mode in ('won','lost') then
    earned:=clock_timestamp(); alive:=s_mode='won'; slain:=(p_state->>'bossDead')::boolean;
    kills:=(p_state->>'kills')::int; lvl:=(p_state->>'level')::int;
    points:=(case when alive then 1000000000 else 0 end)::bigint+ticks*12000::bigint+
      (case when slain then 6000 else 0 end)+least(kills,5999);
    insert into public.arcade_scores(run_id,user_id,club_id,game_key,ruleset_version,score,wave,kills,simulation_ticks,summary,achieved_at)
      values(r.id,p_user,p_club,r.game_key,r.ruleset_version,points,lvl,kills,ticks,
        jsonb_build_object('clear',alive,'boss',slain,'kills',kills,'ticks',ticks,'level',lvl),earned);
    update public.arcade_run_sessions set status='verified',submitted_at=earned,verified_at=earned,
      receipt=jsonb_build_object('score',points,'wave',lvl,'kills',kills,'simulationTicks',ticks) where id=r.id;
    r.status:='verified';
    update public.bellwake_checkpoints set state=jsonb_build_object('tick',ticks) where run_id=r.id;
  end if;
  return jsonb_build_object('next',n+1,'status',r.status);
end $$;

create function public.bellwake_daily_board(p_club_id uuid) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid(); d date:=(statement_timestamp() at time zone 'America/New_York')::date; board jsonb;
begin
  if not public.arcade_member_eligible(u,p_club_id,'bellwake','bellwake-1.0.0') then
    raise exception 'unavailable' using errcode='42501'; end if;
  with best as (
    select distinct on(sc.user_id) sc.user_id,sc.score,sc.summary,sc.achieved_at,sc.id from public.arcade_scores sc
      join public.arcade_run_sessions r on r.id=sc.run_id
      where sc.club_id=p_club_id and sc.game_key='bellwake' and sc.ruleset_version='bellwake-1.0.0'
      and (r.started_at at time zone 'America/New_York')::date=d
      and public.arcade_member_eligible(sc.user_id,p_club_id,sc.game_key,sc.ruleset_version)
      order by sc.user_id,sc.score desc,sc.achieved_at,sc.id
  ), ranked as (select b.*,row_number() over(order by score desc,achieved_at,id) as pos from best b),
  rows as (select pos,r.user_id=u as mine,r.summary||jsonb_build_object('rank',r.pos,'isMe',r.user_id=u,
    'displayName',case when nullif(trim(p.display_name),'') is null or p.display_name ~ '@'
      or position(r.user_id::text in lower(p.display_name))>0 then 'Club member' else left(trim(p.display_name),80) end) as item
    from ranked r left join public.profiles p on p.id=r.user_id)
  select jsonb_build_object('day',d,'total',(select count(*) from rows),
    'entries',coalesce((select jsonb_agg(item order by pos) from rows where pos<=25 or mine),'[]'::jsonb)) into board;
  return board;
end $$;

revoke all on function public.bellwake_daily_seed(),public.bellwake_batch(uuid,uuid,uuid,integer,text,jsonb),
  public.bellwake_daily_board(uuid) from public,anon,authenticated,service_role;
grant execute on function public.bellwake_batch(uuid,uuid,uuid,integer,text,jsonb) to service_role;
grant execute on function public.bellwake_daily_board(uuid) to authenticated;
commit;
