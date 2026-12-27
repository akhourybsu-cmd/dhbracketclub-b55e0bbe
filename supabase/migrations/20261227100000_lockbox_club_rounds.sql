-- Existing Lockbox club rounds retain their IDs, solves and DH feat sources.
-- A "week" is the legacy name for a calendar day. Days belong to each club.
alter table public.lockbox_weeks drop constraint if exists lockbox_weeks_week_number_year_key;
create unique index if not exists lockbox_club_day on public.lockbox_weeks(club_id,year,week_number);
create index if not exists lockbox_due on public.lockbox_weeks(ends_at) where status='active';
-- Only still-open rounds move to the new calendar. Never reopen a finalized day.
with days as (
  select id, make_date(year,1,1)+(week_number-1) as d
  from public.lockbox_weeks where status='active' and year between 1 and 9999 and week_number between 1 and 366
)
update public.lockbox_weeks w set starts_at=d::timestamp at time zone 'America/New_York',
  ends_at=(d+1)::timestamp at time zone 'America/New_York'
from days where days.id=w.id and d >= (now() at time zone 'America/New_York')::date;

-- Prior guesses keep their order and identity. Only new guesses need retry receipts.
alter table public.lockbox_guesses add column if not exists turn_no integer check (turn_no > 0);
alter table public.lockbox_guesses add column if not exists mine_index integer check (mine_index between 0 and 24);
create unique index if not exists lockbox_guess_turn on public.lockbox_guesses(attempt_id,turn_no);

create or replace function public.lockbox_enabled_v1(p_club uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.club_members m
    join public.clubs c on c.id=m.club_id and c.status='active'
    join public.club_installed_assets i on i.club_id=c.id and i.enabled
    join public.platform_assets a on a.id=i.asset_id and a.slug='lockbox' and a.is_active
    where m.club_id=p_club and m.user_id=auth.uid() and p_club=public.current_user_club_id()
      and public.dh_visible_club(p_club)
      and (i.visible_to_members or m.role='admin' or public.is_app_admin(auth.uid()))
  );
$$;
revoke all on function public.lockbox_enabled_v1(uuid) from public, anon;
grant execute on function public.lockbox_enabled_v1(uuid) to authenticated;

-- Replace old broad club-write policies. Guesses (which include successful codes)
-- and answers are private even from other club members. Safe columns support
-- the existing leaderboard, history and discovery surfaces.
do $$
declare t text; p record;
begin
  foreach t in array array['lockbox_weeks','lockbox_locks','lockbox_attempts','lockbox_guesses','lockbox_scores'] loop
    for p in select policyname from pg_policies where schemaname='public' and tablename=t loop
      execute format('drop policy %I on public.%I',p.policyname,t);
    end loop;
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from public, anon, authenticated',t);
  end loop;
end $$;
grant select on public.lockbox_weeks,public.lockbox_attempts,public.lockbox_scores to authenticated;
grant select(id,club_id,user_id,week_id,is_cracked,created_at) on public.lockbox_locks to authenticated;
create policy lockbox_days_visible on public.lockbox_weeks for select to authenticated using (public.lockbox_enabled_v1(club_id));
create policy lockbox_metadata_visible on public.lockbox_locks for select to authenticated
  using (public.lockbox_enabled_v1(club_id) and public.dh_visible_member(user_id));
create policy lockbox_attempts_visible on public.lockbox_attempts for select to authenticated
  using (public.lockbox_enabled_v1(club_id) and public.dh_visible_member(attacker_id));
create policy lockbox_scores_visible on public.lockbox_scores for select to authenticated
  using (public.lockbox_enabled_v1(club_id) and public.dh_visible_member(user_id));

-- Scheduled and lazy settlement share one transaction. No delete/reinsert gap.
create or replace function public.lockbox_finalize_v1(p_club uuid default null)
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare w public.lockbox_weeks%rowtype; finalized integer:=0;
begin
  for w in select * from public.lockbox_weeks where status='active' and ends_at<=clock_timestamp()
      and (p_club is null or club_id=p_club) order by ends_at,id limit 64 for update skip locked loop
    with locks as (
      select * from public.lockbox_locks where week_id=w.id and club_id=w.club_id
    ), solves as (
      select a.*, row_number() over (partition by a.lock_id order by a.total_attempts,
        a.solved_at-a.started_at,a.solved_at,a.attacker_id) as place
      from public.lockbox_attempts a join locks l on a.lock_id=l.id
      where a.is_solved and a.club_id=w.club_id and l.user_id<>a.attacker_id
    ), defense as (
      select l.user_id, case when count(s.id)=0 then 8 when min(s.total_attempts)>=10 then 3
        when min(s.total_attempts)>=8 then 2 when min(s.total_attempts)>=6 then 1 else 0 end as points
      from locks l left join solves s on s.lock_id=l.id group by l.user_id
    ), attack as (
      select attacker_id as user_id, count(*) as solved, avg(total_attempts) as mean_tries,
        sum(6+case when place=1 then 2 else 0 end+case when total_attempts<=5 then 4
          when total_attempts<=7 then 3 when total_attempts<=9 then 2 when total_attempts<=11 then 1 else 0 end) as points
      from solves group by attacker_id
    ), players as (
      select user_id, coalesce(a.points,0)::integer as offense, coalesce(d.points,0) as defense,
        coalesce(a.solved,0) as solved,a.mean_tries from defense d full join attack a using(user_id)
    )
    insert into public.lockbox_scores(week_id,club_id,user_id,crack_points,defense_points,total_points,rank)
      select w.id,w.club_id,user_id,offense,defense,offense+defense,
        row_number() over(order by offense+defense desc,solved desc,mean_tries,user_id)
      from players
      on conflict (week_id,user_id) do update set crack_points=excluded.crack_points,
        defense_points=excluded.defense_points,total_points=excluded.total_points,rank=excluded.rank;
    update public.lockbox_weeks set status='complete' where id=w.id;
    finalized:=finalized+1;
  end loop;
  return finalized;
end $$;
revoke all on function public.lockbox_finalize_v1(uuid) from public, anon, authenticated;
grant execute on function public.lockbox_finalize_v1(uuid) to service_role;

create or replace function public.lockbox_day_v1(p_club uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare d date; w public.lockbox_weeks%rowtype;
begin
  if not public.lockbox_enabled_v1(p_club) then raise exception 'Lockbox unavailable' using errcode='42501'; end if;
  perform public.lockbox_finalize_v1(p_club);
  d:=(clock_timestamp() at time zone 'America/New_York')::date;
  insert into public.lockbox_weeks(club_id,year,week_number,starts_at,ends_at)
    values (p_club,extract(year from d),extract(doy from d),d::timestamp at time zone 'America/New_York',
      (d+1)::timestamp at time zone 'America/New_York') on conflict(club_id,year,week_number) do nothing;
  select * into strict w from public.lockbox_weeks where club_id=p_club
    and year=extract(year from d) and week_number=extract(doy from d);
  if w.status<>'active' then raise exception 'The next round opens at midnight Eastern.'; end if;
  return to_jsonb(w)||jsonb_build_object('round_date',d,'server_now',clock_timestamp());
end $$;

-- Private helper. Only the creator may read the codes and unmasked maze.
create or replace function public.lockbox_own_v1(p_club uuid,p_day uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if not public.lockbox_enabled_v1(p_club) then raise exception 'Lockbox unavailable' using errcode='42501'; end if;
  return (select to_jsonb(l) from public.lockbox_locks l
    where l.club_id=p_club and l.week_id=p_day and l.user_id=auth.uid());
end $$;

create or replace function public.lockbox_seal_v1(p_club uuid,p_day uuid,p_digits text,p_colors text,p_grid jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare actor uuid:=auth.uid(); prior public.lockbox_locks%rowtype; w public.lockbox_weeks%rowtype;
  tiles int[]; routes int;
begin
  if not public.lockbox_enabled_v1(p_club) then raise exception 'Lockbox unavailable' using errcode='42501'; end if;
  select * into w from public.lockbox_weeks where id=p_day and club_id=p_club for update;
  if not found then raise exception 'Round unavailable' using errcode='42501'; end if;
  select * into prior from public.lockbox_locks where week_id=w.id and user_id=actor and club_id=p_club;
  if found then
    if prior.number_code=p_digits and prior.color_code=p_colors and prior.maze_grid=p_grid then return false; end if;
    raise exception 'You already sealed a lock today.';
  end if;
  if w.status<>'active' or w.starts_at>clock_timestamp() or w.ends_at<=clock_timestamp() then
    raise exception 'The round closed. Open today’s new round.';
  end if;
  if p_digits is null or p_digits !~ '^[0-5],[0-5],[0-5]$'
     or (select count(distinct d) from unnest(string_to_array(p_digits,',')) d)<>3
     or p_colors is null or length(p_colors)>21 or cardinality(string_to_array(p_colors,','))<>3
     or (select count(distinct c) from unnest(string_to_array(p_colors,',')) c
         where c in ('Red','Blue','Green','Yellow','Purple'))<>3 then
    raise exception 'Choose three different digits and three different colors.';
  end if;
  if p_grid is null or jsonb_typeof(p_grid)<>'array' or jsonb_array_length(p_grid)<>5
     or exists(select from jsonb_array_elements(p_grid) r where jsonb_typeof(r)<>'array' or jsonb_array_length(r)<>5) then
    raise exception 'Use a five by five maze.';
  end if;
  select array_agg(v::int order by i,j) into tiles from jsonb_array_elements(p_grid) with ordinality r(row_data,i),
    jsonb_array_elements(row_data) with ordinality t(v,j) where v::text ~ '^[0-4]$';
  if cardinality(tiles) is distinct from 25 or cardinality(array_positions(tiles,3))<>1
    or cardinality(array_positions(tiles,4))<>1 or cardinality(array_positions(tiles,2))>3 then
    raise exception 'Use one start, one goal and up to three mines.';
  end if;
  -- At most 25 tiles. Stop on the second safe route, matching the builder.
  with recursive paths(pos,seen) as (
    select array_position(tiles,3)-1,array[array_position(tiles,3)-1]
    union all
    select nxt,seen||nxt from paths cross join lateral unnest(array[pos-5,pos-1,pos+1,pos+5]) nxt
      where tiles[pos+1]<>4 and tiles[nxt+1] in (0,4) and abs(pos%5-nxt%5)+abs(pos/5-nxt/5)=1
        and not nxt=any(seen)
  )
  select count(*) into routes from (select 1 from paths where tiles[pos+1]=4 limit 2) x;
  if routes<>1 then raise exception 'Leave exactly one safe route.'; end if;
  insert into public.lockbox_locks(club_id,week_id,user_id,number_code,color_code,maze_grid)
    values(p_club,p_day,actor,p_digits,p_colors,p_grid);
  return true;
end $$;

-- Redacted board. Only the solver's own feedback is visible. Even the maze
-- outline stays sealed until the first two mechanisms have been solved.
create or replace function public.lockbox_rival_v1(p_club uuid,p_lock uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare l public.lockbox_locks%rowtype; a public.lockbox_attempts%rowtype; mask jsonb; w public.lockbox_weeks%rowtype;
begin
  if not public.lockbox_enabled_v1(p_club) then raise exception 'Lockbox unavailable' using errcode='42501'; end if;
  select * into l from public.lockbox_locks where id=p_lock and club_id=p_club and public.dh_visible_member(user_id);
  if not found or not exists(select from public.club_members where club_id=p_club and user_id=l.user_id)
     then raise exception 'Lock unavailable' using errcode='42501'; end if;
  select * into strict w from public.lockbox_weeks where id=l.week_id and club_id=p_club;
  select * into a from public.lockbox_attempts where lock_id=l.id and club_id=p_club and attacker_id=auth.uid();
  if a.phase='maze' and not a.is_solved and l.maze_grid is not null then
    select jsonb_agg((select jsonb_agg(case when cell='2'::jsonb then '0'::jsonb else cell end order by j)
      from jsonb_array_elements(line) with ordinality t(cell,j)) order by i) into mask
      from jsonb_array_elements(l.maze_grid) with ordinality t(line,i);
  end if;
  return jsonb_build_object('id',l.id,'user_id',l.user_id,
    'profiles',(select jsonb_build_object('display_name',display_name) from public.profiles where id=l.user_id),
    'closed',w.status<>'active' or w.ends_at<=clock_timestamp() or w.starts_at>clock_timestamp(),
    'ends_at',w.ends_at,'server_now',clock_timestamp(),'maze_grid',mask,
    'attempt',case when a.id is null then null else to_jsonb(a) end,
    'guesses',coalesce((select jsonb_agg(to_jsonb(g) order by created_at,id)
      from (select * from public.lockbox_guesses where attempt_id=a.id and club_id=p_club
        order by created_at desc,id desc limit 200) g),'[]'::jsonb));
end $$;

-- An attempt's next turn is both the optimistic concurrency check and the
-- receipt key. Two tabs cannot consume two guesses with the same turn.
create or replace function public.lockbox_guess_v1(p_club uuid,p_lock uuid,p_turn int,p_phase text,p_guess text)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid:=auth.uid(); w public.lockbox_weeks%rowtype; l public.lockbox_locks%rowtype;
  a public.lockbox_attempts%rowtype; receipt public.lockbox_guesses%rowtype;
  exact int:=0; misplaced int:=0; correct boolean; code text[]; guesses text[];
  tile int; cell int; previous int; seen int[]:='{}'; mine int;
begin
  if not public.lockbox_enabled_v1(p_club) then raise exception 'Lockbox unavailable' using errcode='42501'; end if;
  if p_turn is null or p_turn<1 or p_phase is null or p_phase not in ('number','color','maze')
      or p_guess is null or length(p_guess)>74 then raise exception 'Invalid guess.'; end if;
  select d.* into w from public.lockbox_weeks d join public.lockbox_locks k on k.week_id=d.id
    where d.club_id=p_club and k.club_id=d.club_id and k.id=p_lock and k.user_id<>actor
      and public.dh_visible_member(k.user_id)
      and exists(select from public.club_members m where m.user_id=k.user_id and m.club_id=p_club)
    for share of d;
  if not found then raise exception 'Lock unavailable' using errcode='42501'; end if;
  select * into strict l from public.lockbox_locks where id=p_lock and club_id=p_club for update;
  select * into a from public.lockbox_attempts where lock_id=l.id and attacker_id=actor and club_id=p_club for update;
  if a.id is not null and p_turn<=a.total_attempts then
    select * into receipt from public.lockbox_guesses where attempt_id=a.id and turn_no=p_turn
     and phase=p_phase and guess_value=p_guess and club_id=p_club;
    if found then return jsonb_build_object('correct',receipt.is_correct,'replayed',true,'mine',receipt.mine_index); end if;
    raise exception 'Another device has already used that turn. Your board will refresh.';
  end if;
  if w.status<>'active' or w.starts_at>clock_timestamp() or w.ends_at<=clock_timestamp() then
    raise exception 'The round closed. Open today’s new round.';
  end if;
  if a.is_solved or p_turn<>coalesce(a.total_attempts,0)+1 or p_phase<>coalesce(a.phase,'number') then
    raise exception 'This lock has changed. Refresh your board.';
  end if;
  if p_phase='maze' then
    -- A maze try is a full simple path, never a client-reported outcome or a
    -- probe of one cell. Verify the entire route before revealing the first mine.
    if l.maze_grid is null or p_guess !~ '^([0-9]|1[0-9]|2[0-4])(,([0-9]|1[0-9]|2[0-4])){1,24}$' then
      raise exception 'Trace a route to the exit.';
    end if;
    foreach cell in array string_to_array(p_guess,',')::int[] loop
      if cell=any(seen) or tile=4 or (previous is not null and abs(previous%5-cell%5)+abs(previous/5-cell/5)<>1)
        then raise exception 'Follow adjacent tiles to the exit.'; end if;
      tile:=(l.maze_grid->(cell/5)->>(cell%5))::int;
      if tile is null or tile=1 or (previous is null and tile<>3) then raise exception 'Invalid maze route.'; end if;
      if tile=2 and mine is null then mine:=cell; end if;
      previous:=cell; seen:=array_append(seen,cell);
    end loop;
    if tile is distinct from 4 then raise exception 'Reach the exit first.'; end if;
    correct:=mine is null; exact:=correct::int;
  else
    guesses:=string_to_array(p_guess,',');
    if cardinality(guesses)<>3 or (select count(distinct v) from unnest(guesses) v where
      case when p_phase='number' then v ~ '^[0-5]$' else v in ('Red','Blue','Green','Yellow','Purple') end)<>3
      then raise exception 'Choose three different values.'; end if;
    code:=string_to_array(case when p_phase='number' then l.number_code else l.color_code end,',');
    for i in 1..3 loop
      if guesses[i]=code[i] then exact:=exact+1;
      elsif guesses[i]=any(code) then misplaced:=misplaced+1; end if;
    end loop;
    correct:=exact=3;
  end if;
  if a.id is null then
    insert into public.lockbox_attempts(club_id,lock_id,attacker_id) values(p_club,p_lock,actor) returning * into a;
  end if;
  insert into public.lockbox_guesses(club_id,attempt_id,turn_no,phase,guess_value,correct_position,correct_value,is_correct,mine_index)
    values(p_club,a.id,p_turn,p_phase,p_guess,exact,misplaced,correct,mine);
  update public.lockbox_attempts set total_attempts=p_turn,updated_at=clock_timestamp(),
    phase=case when not correct then phase when phase='number' then 'color' else 'maze' end,
    is_solved=correct and p_phase='maze',solved_at=case when correct and p_phase='maze' then clock_timestamp() end
    where id=a.id;
  if correct and p_phase='maze' then update public.lockbox_locks set is_cracked=true where id=l.id; end if;
  return jsonb_build_object('correct',correct,'replayed',false,'mine',mine);
end $$;

revoke all on function public.lockbox_day_v1(uuid),public.lockbox_own_v1(uuid,uuid),
  public.lockbox_seal_v1(uuid,uuid,text,text,jsonb),public.lockbox_rival_v1(uuid,uuid),
  public.lockbox_guess_v1(uuid,uuid,int,text,text) from public,anon;
grant execute on function public.lockbox_day_v1(uuid),public.lockbox_own_v1(uuid,uuid),
  public.lockbox_seal_v1(uuid,uuid,text,text,jsonb),public.lockbox_rival_v1(uuid,uuid),
  public.lockbox_guess_v1(uuid,uuid,int,text,text) to authenticated;

-- Existing cron uses a UTC close and a multi-request Edge Function. Check at
-- both possible Eastern midnight offsets, including DST, via the same RPC.
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.schedule('finalize-lockbox-day','1 4,5 * * *','select public.lockbox_finalize_v1();');
  end if;
end $$;

-- The reminder cron may only reach members of active, visible installations
-- with an open round. Scope each notification batch to one club.
create or replace function public.lockbox_reminders_v1()
returns table(club_id uuid, members uuid[]) language sql security definer stable set search_path=public,pg_temp as $$
  select m.club_id,array_agg(distinct m.user_id)
  from public.lockbox_weeks w
  join public.clubs c on c.id=w.club_id and c.status='active'
  join public.club_members m on m.club_id=w.club_id
  join public.club_installed_assets i on i.club_id=c.id and i.enabled and i.visible_to_members
  join public.platform_assets a on a.id=i.asset_id and a.is_active and a.slug='lockbox'
  where w.status='active' and now()>=w.starts_at and now()<w.ends_at
    and public.dh_visible_club(c.id) and public.dh_visible_member(m.user_id)
    and not exists(select from public.lockbox_locks l where l.week_id=w.id and l.user_id=m.user_id)
  group by m.club_id
$$;
revoke all on function public.lockbox_reminders_v1() from public,anon,authenticated;
grant execute on function public.lockbox_reminders_v1() to service_role;
