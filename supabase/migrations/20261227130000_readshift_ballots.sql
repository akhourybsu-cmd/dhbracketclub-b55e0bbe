-- Same test for the progress meter and the early-reveal scheduler.
create or replace function public.readshift_ballot_complete(_round_id uuid,_reader uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select count(*)>0 and count(*)=count(v.guessed_user_id)
  from public.readshift_answers a
  left join public.readshift_guesses v on v.round_id=a.round_id and v.answer_id=a.id
    and v.reader_user_id=_reader and v.club_id=a.club_id
  where a.round_id=_round_id and a.locked and a.user_id<>_reader
$$;
revoke all on function public.readshift_ballot_complete(uuid,uuid) from public,anon,authenticated;

-- Shared write guard for both phases. Clients never supply the actor.
create or replace function public.readshift_can_play(_game uuid,_club uuid,actor uuid)
returns boolean language sql stable security definer set search_path=public,pg_temp as $$
  select exists (
    select 1 from public.readshift_participants p
    join public.club_members m on m.club_id=p.club_id and m.user_id=p.user_id
    join public.clubs c on c.id=m.club_id and c.status='active'
    join public.club_installed_assets i on i.club_id=c.id and i.enabled
    join public.platform_assets a on a.id=i.asset_id and a.slug='readshift' and a.is_active
    where p.active and p.user_id=actor and p.game_id=_game and p.club_id=_club
      and public.dh_visible_member(actor) and public.dh_visible_club(_club)
      and (i.visible_to_members or m.role='admin' or public.is_app_admin(actor))
  )
$$;
revoke all on function public.readshift_can_play(uuid,uuid,uuid) from public,anon,authenticated;

-- Serialize writing and locking on the same game row. A delayed request
-- cannot change an answer once the reading phase starts.
create or replace function public.readshift_write_answer(
  _round_id uuid, _club uuid, _writer uuid, _body text, _previous text
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid := auth.uid();
  g public.readshift_games%rowtype;
  prior public.readshift_answers%rowtype;
  cleaned text := btrim(regexp_replace(_body,'[[:space:]]+',' ','g'));
begin
  if actor is null or actor is distinct from _writer or cleaned is null or length(cleaned) not between 1 and 240
    then raise exception 'Check your answer'; end if;
  select * into g from public.readshift_games
    where id=(select game_id from public.readshift_rounds where id=_round_id)
      and club_id=public.current_user_club_id() and club_id=_club for update;
  if not found or not public.readshift_can_play(g.id,g.club_id,actor) or g.phase<>'shift'
    or g.phase_deadline is null or g.phase_deadline<=clock_timestamp()
    or not exists(select from public.readshift_rounds r where r.id=_round_id and r.game_id=g.id
      and r.club_id=g.club_id and r.round_number=g.current_round and r.phase='shift' and not r.voided)
    then raise exception 'Writing has closed'; end if;
  select * into prior from public.readshift_answers where round_id=_round_id and user_id=actor;
  if prior.locked then raise exception 'Answer locked'; end if;
  if prior.body=cleaned then return true; end if;
  if prior.body is distinct from _previous then raise exception 'Answer changed on another device'; end if;
  if prior.id is null then
    insert into public.readshift_answers(round_id,club_id,user_id,body,locked)
      values (_round_id,g.club_id,actor,cleaned,false);
  else
    update public.readshift_answers set body=cleaned where id=prior.id;
  end if;
  return true;
end $$;
revoke all on function public.readshift_write_answer(uuid,uuid,uuid,text,text) from public,anon;
grant execute on function public.readshift_write_answer(uuid,uuid,uuid,text,text) to authenticated;
revoke insert,update,delete on public.readshift_answers from public,anon,authenticated;

-- Readers own their choices. A single transaction guards an edit, including
-- moving a Strong Read, against another device and the phase engine.
create or replace function public.readshift_edit_pick(
  _round_id uuid, _reader uuid, _answer uuid, _guess uuid, _starred boolean,
  _expected_guess uuid, _expected_star uuid
) returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare
  actor uuid := auth.uid();
  g public.readshift_games%rowtype;
  r public.readshift_rounds%rowtype;
  picked uuid;
  starred uuid;
  was_complete boolean;
  is_complete boolean;
begin
  if actor is null or actor is distinct from _reader then raise exception 'Sign in again'; end if;
  select * into g from public.readshift_games
  where id=(select game_id from public.readshift_rounds where id=_round_id)
    and club_id=public.current_user_club_id() for update;
  if not found or not public.readshift_can_play(g.id,g.club_id,actor) then raise exception 'Join this game to play'; end if;

  select * into r from public.readshift_rounds where id=_round_id and game_id=g.id
    and club_id=g.club_id and round_number=g.current_round;
  if not found or r.voided or g.phase<>'read' or r.phase<>'read'
    or g.phase_deadline is null or g.phase_deadline<=clock_timestamp()
    then raise exception 'Voting has closed'; end if;
  if _starred is null or (_starred and _guess is null)
    or not exists(select from public.readshift_answers a where a.id=_answer
      and a.round_id=r.id and a.club_id=g.club_id and a.locked and a.user_id<>actor
      and public.dh_visible_member(a.user_id))
    or (_guess is not null and (_guess=actor or not exists(
      select from public.readshift_answers a where a.round_id=r.id and a.club_id=g.club_id
        and a.locked and a.user_id=_guess and public.dh_visible_member(a.user_id))))
  then raise exception 'Invalid ballot choice'; end if;

  select guessed_user_id into picked from public.readshift_guesses
    where round_id=r.id and reader_user_id=actor and answer_id=_answer;
  select answer_id into starred from public.readshift_guesses
    where round_id=r.id and reader_user_id=actor and is_strong_read
    order by answer_id limit 1;
  -- Repeating the identical save after a lost response is safe.
  if picked is not distinct from _guess and coalesce(starred=_answer,false)=_starred
    then return true; end if;
  if picked is distinct from _expected_guess or starred is distinct from _expected_star
    then raise exception 'Ballot changed on another device'; end if;

  select public.readshift_ballot_complete(r.id,actor) into was_complete;
  if _starred then
    update public.readshift_guesses set is_strong_read=false,explanation=null
      where round_id=r.id and reader_user_id=actor and is_strong_read and answer_id<>_answer;
  end if;
  if _guess is null then
    delete from public.readshift_guesses where round_id=r.id and reader_user_id=actor and answer_id=_answer;
  else
    insert into public.readshift_guesses
      (club_id,round_id,reader_user_id,answer_id,guessed_user_id,is_strong_read)
    values(g.club_id,r.id,actor,_answer,_guess,_starred)
    on conflict (round_id,reader_user_id,answer_id) do update set
      guessed_user_id=excluded.guessed_user_id, is_strong_read=excluded.is_strong_read,
      explanation=case when excluded.is_strong_read and picked=_guess then readshift_guesses.explanation end;
  end if;
  select public.readshift_ballot_complete(r.id,actor) into is_complete;
  -- Invalidate an in-flight early reveal if the last pick was withdrawn.
  -- Don't broadcast private edits or individual choices over realtime.
  if was_complete<>is_complete then
    update public.readshift_games set version=version+1 where id=g.id;
  end if;
  return true;
end $$;
revoke all on function public.readshift_edit_pick(uuid,uuid,uuid,uuid,boolean,uuid,uuid) from public,anon;
grant execute on function public.readshift_edit_pick(uuid,uuid,uuid,uuid,boolean,uuid,uuid) to authenticated;
revoke insert,update,delete on public.readshift_guesses from public,anon,authenticated;

create or replace function public.readshift_read_progress(_round_id uuid)
returns table(submitted integer,total integer)
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare g public.readshift_games%rowtype;
begin
  select * into g from public.readshift_games
    where id=(select game_id from public.readshift_rounds where id=_round_id);
  if not found or (coalesce(auth.role(),'')<>'service_role' and
    (g.club_id is distinct from public.current_user_club_id() or not exists (
      select from public.readshift_participants p join public.club_members m
      on m.club_id=p.club_id and m.user_id=p.user_id where p.game_id=g.id and p.active
      and p.user_id=auth.uid() and p.club_id=g.club_id))) then return; end if;
  return query select count(*) filter(where g.phase in ('read','reveal')
    and public.readshift_ballot_complete(_round_id,p.user_id))::integer,count(*)::integer
    from public.readshift_participants p where p.game_id=g.id and p.active;
end $$;
revoke all on function public.readshift_read_progress(uuid) from public,anon;
grant execute on function public.readshift_read_progress(uuid) to authenticated,service_role;
