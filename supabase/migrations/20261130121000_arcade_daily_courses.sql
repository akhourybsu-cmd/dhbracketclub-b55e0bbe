-- Daily courses use the existing club installation gate, admission limit and two-hour run tickets.
begin;
insert into public.arcade_rulesets(game_key,ruleset_version,asset_slug,is_current,tick_rate,max_ticks)
values ('chain-rattle','chain-rattle-1.0.0','chain-rattle',true,60,432000);

create table public.arcade_daily_courses (
  id uuid primary key default gen_random_uuid(),
  club_id uuid not null references public.clubs(id) on delete cascade,
  game_key text not null,
  ruleset_version text not null,
  course_date date not null,
  seed text not null default ((('x'||left(gen_random_uuid()::text,8))::bit(32)::bigint)::text),
  unique(club_id,game_key,ruleset_version,course_date),
  unique(id,club_id,game_key,ruleset_version),
  foreign key(game_key,ruleset_version) references public.arcade_rulesets(game_key,ruleset_version)
);
alter table public.arcade_run_sessions
  add column challenge_id uuid,
  add column shot_count integer not null default 0 check(shot_count>=0),
  add column shot_checkpoint jsonb,
  add foreign key(challenge_id,club_id,game_key,ruleset_version)
    references public.arcade_daily_courses(id,club_id,game_key,ruleset_version),
  add check ((game_key='chain-rattle') = (challenge_id is not null));
alter table public.arcade_scores
  add column challenge_id uuid,
  add column aces integer,
  alter column wave drop not null,
  alter column kills drop not null,
  alter column simulation_ticks drop not null,
  add foreign key(challenge_id,club_id,game_key,ruleset_version)
    references public.arcade_daily_courses(id,club_id,game_key,ruleset_version),
  add check (case when game_key='chain-rattle' then
    challenge_id is not null and aces is not null and aces between 0 and score
    and wave is null and kills is null and simulation_ticks is null
    else challenge_id is null and aces is null and wave is not null and kills is not null and simulation_ticks is not null end);
create index arcade_scores_daily_best on public.arcade_scores
  (challenge_id,user_id,score desc,aces desc,achieved_at,id) where challenge_id is not null;

-- Only verified shot commands go in this log. Tee shots are indexed for a leader replay.
create table public.arcade_chain_shots (
  run_id uuid not null references public.arcade_run_sessions(id) on delete cascade,
  shot_index integer not null check(shot_index>=0),
  command jsonb not null check(jsonb_typeof(command)='array' and jsonb_array_length(command)=3),
  tee_hole integer check(tee_hole>=0),
  primary key(run_id,shot_index)
);
create unique index arcade_chain_opening_shots on public.arcade_chain_shots(run_id,tee_hole) where tee_hole is not null;
alter table public.arcade_daily_courses enable row level security;
alter table public.arcade_chain_shots enable row level security;
revoke all on public.arcade_daily_courses,public.arcade_chain_shots from public,anon,authenticated,service_role;

-- A retry of an existing request goes through arcade_start_run's idempotent path and never issues another course.
create function public.arcade_pin_daily_course() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
declare course public.arcade_daily_courses;
begin
  insert into public.arcade_daily_courses(club_id,game_key,ruleset_version,course_date)
    values(new.club_id,new.game_key,new.ruleset_version,(new.started_at at time zone 'America/New_York')::date)
    on conflict (club_id,game_key,ruleset_version,course_date) do nothing;
  select * into strict course from public.arcade_daily_courses
    where club_id=new.club_id and game_key=new.game_key and ruleset_version=new.ruleset_version
      and course_date=(new.started_at at time zone 'America/New_York')::date;
  new.challenge_id:=course.id;
  new.seed:=course.seed;
  return new;
end $$;
create trigger arcade_pin_course before insert on public.arcade_run_sessions
  for each row when (new.game_key='chain-rattle') execute function public.arcade_pin_daily_course();

-- This private ranking is shared by PB, podium, result movement, and selection of the actual leader's run.
create function public.arcade_daily_ranks(p_course uuid)
returns table(pos bigint,run_id uuid,user_id uuid,baskets bigint,aces integer,achieved_at timestamptz,display_name text,avatar_url text)
language sql stable security definer set search_path=public,pg_temp as $$
  with best as (
    select distinct on (s.user_id) s.* from public.arcade_scores s
    where s.challenge_id=p_course
    order by s.user_id,s.score desc,s.aces desc,s.achieved_at,s.id
  )
  select row_number() over(order by b.score desc,b.aces desc,b.achieved_at,b.id),b.run_id,b.user_id,b.score,b.aces,b.achieved_at,
    case when nullif(trim(p.display_name),'') is null or p.display_name ~ '@'
      or position(b.user_id::text in lower(p.display_name))>0 then 'Club member' else left(trim(p.display_name),80) end,
    case when p.avatar_url ~ '^https://' and p.avatar_url !~ '@' and position(b.user_id::text in lower(p.avatar_url))=0
      then p.avatar_url end
  from best b left join public.profiles p on p.id=b.user_id
  where public.arcade_member_eligible(b.user_id,b.club_id,b.game_key,b.ruleset_version)
$$;

create function public.arcade_daily_board_data(p_user uuid,p_course uuid,p_date date)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  with ranked as materialized (select * from public.arcade_daily_ranks(p_course)),
  mine as (select pos from ranked where user_id=p_user),
  visible as (
    select r.pos,r.user_id=p_user as is_me,jsonb_build_object(
      'rank',r.pos,'displayName',r.display_name,'avatarUrl',r.avatar_url,'isMe',r.user_id=p_user,
      'baskets',r.baskets,'aces',r.aces,'achievedAt',r.achieved_at) as entry
    from ranked r where r.pos<=25 or abs(r.pos-(select pos from mine))<=2
  )
  select jsonb_build_object('period','today','challengeId',p_course,'courseDate',p_date,
    'totalMembers',(select count(*) from ranked),'personalBest',(select entry from visible where is_me),
    'entries',coalesce((select jsonb_agg(entry order by pos) from visible),'[]'::jsonb))
$$;
create function public.arcade_daily_board(p_club_id uuid,p_game_key text,p_ruleset_version text,p_challenge_id uuid)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare
  course public.arcade_daily_courses;
  today date:=(statement_timestamp() at time zone 'America/New_York')::date;
begin
  if p_game_key<>'chain-rattle' or not public.arcade_member_eligible(auth.uid(),p_club_id,p_game_key,p_ruleset_version) then
    raise exception 'arcade_unavailable' using errcode='42501'; end if;
  select * into course from public.arcade_daily_courses
    where club_id=p_club_id and game_key=p_game_key and ruleset_version=p_ruleset_version
      and (case when p_challenge_id is null then course_date=today else id=p_challenge_id end);
  if not found and p_challenge_id is not null then raise exception 'arcade_unavailable' using errcode='42501'; end if;
  return public.arcade_daily_board_data(auth.uid(),course.id,coalesce(course.course_date,today));
end $$;

-- Protect direct RPC callers of the original board from mixing different courses.
alter function public.arcade_leaderboard(uuid,text,text,text) rename to arcade_period_leaderboard;
revoke execute on function public.arcade_period_leaderboard(uuid,text,text,text) from authenticated;
create function public.arcade_leaderboard(p_club_id uuid,p_game_key text,p_ruleset_version text,p_period text)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
begin
  if p_game_key='chain-rattle' then
    if p_period is distinct from 'today' then raise exception 'invalid_board' using errcode='22023'; end if;
    return public.arcade_daily_board(p_club_id,p_game_key,p_ruleset_version,null);
  end if;
  return public.arcade_period_leaderboard(p_club_id,p_game_key,p_ruleset_version,p_period);
end $$;

alter function public.arcade_envelope(public.arcade_run_sessions) rename to arcade_period_envelope;
create function public.arcade_envelope(s public.arcade_run_sessions)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare course_day date;
begin
  if s.challenge_id is null then return public.arcade_period_envelope(s); end if;
  select course_date into strict course_day from public.arcade_daily_courses where id=s.challenge_id;
  return jsonb_build_object('runId',s.id,'clubId',s.club_id,'gameKey',s.game_key,
    'rulesetVersion',s.ruleset_version,'seed',s.seed,'startedAt',s.started_at,'expiresAt',s.expires_at,
    'challengeId',s.challenge_id,'courseDate',course_day,'status',s.status,'acceptedShots',s.shot_count,
    'checkpoint',s.shot_checkpoint,'result',case when s.status='verified' then s.receipt || jsonb_build_object(
      'leaderboard',public.arcade_daily_board_data(s.user_id,s.challenge_id,course_day)) end);
end $$;

-- Preparation and commit use identical access/retry checks. Verification occurs
-- between the two short transactions; the original shot offset is a compare-and-swap.
create function public.arcade_chain_batch(p_user_id uuid,p_club_id uuid,p_run_id uuid,p_ruleset_version text,
  p_offset integer,p_shots jsonb,p_state jsonb,p_tee_holes jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  run public.arcade_run_sessions;
  count_in integer;
  prior jsonb;
  course_day date;
  before_best jsonb;
  after_best jsonb;
  saved jsonb;
  earned timestamptz;
  baskets integer;
  aces integer;
begin
  select * into run from public.arcade_run_sessions
    where id=p_run_id and user_id=p_user_id and club_id=p_club_id and game_key='chain-rattle'
      and ruleset_version=p_ruleset_version and challenge_id is not null for update;
  if not found then raise exception 'arcade_unavailable' using errcode='42501'; end if;
  perform public.arcade_lock_access(p_user_id,p_club_id,run.game_key,run.ruleset_version);
  if p_offset is null or p_offset<0 or jsonb_typeof(p_shots) is distinct from 'array' then
    raise exception 'invalid_batch' using errcode='22023'; end if;
  count_in:=jsonb_array_length(p_shots);
  if count_in not between 1 and 32 then raise exception 'invalid_batch' using errcode='22023'; end if;
  if run.status='started' and run.expires_at<=clock_timestamp() then
    update public.arcade_run_sessions set status='expired' where id=run.id returning * into run;
  end if;
  if run.status in ('expired','rejected') then return public.arcade_envelope(run); end if;
  if p_offset<run.shot_count then
    select jsonb_agg(command order by shot_index) into prior from public.arcade_chain_shots
      where run_id=run.id and shot_index>=p_offset and shot_index<p_offset::bigint+count_in;
    if prior is distinct from p_shots then raise exception 'different_submission' using errcode='23505'; end if;
    return public.arcade_envelope(run);
  end if;
  if run.status<>'started' or p_offset<>run.shot_count then raise exception 'different_submission' using errcode='23505'; end if;
  -- Beyond the first batch allow eight throws per real second, far above human play.
  -- The small burst permits offline batching without using speed as a score.
  if p_offset::bigint+count_in>32+8*greatest(0,extract(epoch from clock_timestamp()-run.started_at)) then
    raise exception 'batch_rate_limited' using errcode='P0001'; end if;
  if p_state is null then return public.arcade_envelope(run)||jsonb_build_object('verifyNow',true); end if;
  if jsonb_typeof(p_state) is distinct from 'object' or p_state->>'seed' is distinct from run.seed
    or (p_state->>'shots')::integer is distinct from p_offset+count_in
    or jsonb_typeof(p_state->'terminal') is distinct from 'boolean'
    or jsonb_typeof(p_tee_holes) is distinct from 'array' or jsonb_array_length(p_tee_holes)<>count_in then
    raise exception 'invalid_checkpoint' using errcode='22023'; end if;
  insert into public.arcade_chain_shots(run_id,shot_index,command,tee_hole)
    select run.id,p_offset+ord::int-1,command,(p_tee_holes->>(ord::int-1))::int
    from jsonb_array_elements(p_shots) with ordinality a(command,ord);
  update public.arcade_run_sessions set shot_count=p_offset+count_in,shot_checkpoint=p_state,
    replay_encoding_version=1 where id=run.id returning * into run;
  if (p_state->>'terminal')::boolean then
    perform pg_advisory_xact_lock(hashtextextended('arcade:course:'||run.challenge_id,0));
    select course_date into strict course_day from public.arcade_daily_courses where id=run.challenge_id;
    before_best:=public.arcade_daily_board_data(p_user_id,run.challenge_id,course_day)->'personalBest';
    baskets:=(p_state->>'baskets')::integer;
    aces:=(p_state->>'aces')::integer;
    earned:=clock_timestamp();
    insert into public.arcade_scores(run_id,user_id,club_id,game_key,ruleset_version,
      challenge_id,score,aces,summary,achieved_at)
    values(run.id,p_user_id,p_club_id,run.game_key,run.ruleset_version,run.challenge_id,baskets,aces,
      jsonb_build_object('baskets',baskets,'aces',aces,'shots',run.shot_count,'holeIndex',(p_state->>'holeIndex')::integer),earned);
    after_best:=public.arcade_daily_board_data(p_user_id,run.challenge_id,course_day)->'personalBest';
    saved:=jsonb_build_object('status','verified','baskets',baskets,'aces',aces,'shots',run.shot_count,
      'holeIndex',(p_state->>'holeIndex')::integer,'rank',(after_best->>'rank')::integer,
      'previousRank',(before_best->>'rank')::integer,'rankChange',(before_best->>'rank')::integer-(after_best->>'rank')::integer,
      'personalBest',jsonb_build_object('baskets',(after_best->>'baskets')::integer,'aces',(after_best->>'aces')::integer),
      'isPersonalBest',before_best='null'::jsonb or (baskets,aces)>((before_best->>'baskets')::int,(before_best->>'aces')::int));
    update public.arcade_run_sessions set status='verified',submitted_at=earned,verified_at=earned,receipt=saved
      where id=run.id returning * into run;
  end if;
  return public.arcade_envelope(run);
end $$;

create function public.arcade_daily_leader_shot(p_club_id uuid,p_game_key text,p_ruleset_version text,p_challenge_id uuid,p_hole_index integer)
returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare course public.arcade_daily_courses; replay jsonb;
begin
  if p_game_key<>'chain-rattle' or not public.arcade_member_eligible(auth.uid(),p_club_id,p_game_key,p_ruleset_version)
    then raise exception 'arcade_unavailable' using errcode='42501'; end if;
  if p_hole_index is null or p_hole_index<0 then raise exception 'invalid_hole' using errcode='22023'; end if;
  select * into course from public.arcade_daily_courses where id=p_challenge_id and club_id=p_club_id
    and game_key=p_game_key and ruleset_version=p_ruleset_version;
  if not found then raise exception 'arcade_unavailable' using errcode='42501'; end if;
  select jsonb_build_object('challengeId',course.id,'courseDate',course.course_date,'seed',course.seed,
    'rulesetVersion',course.ruleset_version,'holeIndex',s.tee_hole,'shot',s.command,'displayName',r.display_name,'isMe',r.user_id=auth.uid())
    into replay from public.arcade_daily_ranks(course.id) r
    cross join lateral (select tee_hole,command from public.arcade_chain_shots where run_id=r.run_id and tee_hole<=p_hole_index
      order by tee_hole desc limit 1) s where r.pos=1;
  return replay;
end $$;

revoke all on function public.arcade_pin_daily_course(),public.arcade_daily_ranks(uuid),
  public.arcade_daily_board_data(uuid,uuid,date),public.arcade_daily_board(uuid,text,text,uuid),
  public.arcade_daily_leader_shot(uuid,text,text,uuid,integer),public.arcade_envelope(public.arcade_run_sessions),
  public.arcade_leaderboard(uuid,text,text,text),public.arcade_chain_batch(uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb)
  from public,anon,authenticated,service_role;
grant execute on function public.arcade_daily_board(uuid,text,text,uuid),public.arcade_daily_leader_shot(uuid,text,text,uuid,integer),
  public.arcade_leaderboard(uuid,text,text,text) to authenticated;
grant execute on function public.arcade_chain_batch(uuid,uuid,uuid,text,integer,jsonb,jsonb,jsonb) to service_role;
commit;
