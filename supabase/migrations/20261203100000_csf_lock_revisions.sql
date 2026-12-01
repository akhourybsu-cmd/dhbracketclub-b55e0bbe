-- Require a human coach to freeze the complete lineup they actually reviewed.
-- Replaces the existing RPC in place, retaining its grants and callers. The
-- revised block is confined to 'lock'. Scheduled CPU/deadline snapshots keep
-- using their trusted csf_freeze path. Existing frozen fixtures are untouched.
create or replace function public.csf_action(p_club uuid,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare u uuid:=auth.uid();manager boolean;s csf_seasons%rowtype;f csf_fixtures%rowtype;e csf_entries%rowtype;
fr csf_franchises%rowtype;p csf_plans%rowtype;target uuid;new_coach uuid;desired jsonb:=p_data->'data';identity_json jsonb;
reason text:=trim(p_data->>'reason');sid uuid;num int;rev int;is_cpu boolean:=p_action='cpu';seqno int;
reviewed_book integer;reviewed_roster integer;
begin
 if not csf_can_access(p_club) then raise exception 'Call Sheet Football is unavailable in this club.' using errcode='42501';end if;
 perform 1 from club_members where club_id=p_club and user_id=u for share;
 if not found then raise exception 'Club membership required.' using errcode='42501';end if;
 perform 1 from club_installed_assets i join platform_assets a on i.asset_id=a.id where i.club_id=p_club and a.slug='call-sheet-football' and i.enabled and i.visible_to_members and a.is_active for share of i,a;
 if not found then raise exception 'Call Sheet Football is paused.';end if;
 if jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>320000 then raise exception 'Invalid or oversized request.';end if;
 manager:=is_club_manager(u,p_club);
 if p_action='createSeason' then
  if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  perform 1 from clubs where id=p_club for update;
  if exists(select 1 from csf_seasons where club_id=p_club and status<>'archived') then raise exception 'A season is already open.';end if;
  select coalesce(max(number),0)+1 into num from csf_seasons where club_id=p_club;
  insert into csf_seasons(club_id,number,name,deadline_hours) values(p_club,num,coalesce(nullif(trim(p_data->>'name'),''),'Season '||num),coalesce((p_data->>'deadlineHours')::int,0)) returning id into sid;
  return jsonb_build_object('seasonId',sid);
 end if;
 if p_data ? 'fixtureId' then
  select se.* into s from csf_seasons se join csf_fixtures fx on fx.season_id=se.id where fx.id=(p_data->>'fixtureId')::uuid and se.club_id=p_club for update of se;
  if not found then raise exception 'Fixture unavailable.';end if;
  select * into strict f from csf_fixtures where id=(p_data->>'fixtureId')::uuid for update;
 else select * into s from csf_seasons where id=(p_data->>'seasonId')::uuid and club_id=p_club for update;
  if not found then raise exception 'Season unavailable.';end if;
 end if;
 select * into e from csf_entries where season_id=s.id and coach_id=u;
 if e.team_id is not null then select * into strict fr from csf_franchises where id=e.team_id;end if;
 if p_action='saveDesk' then
  if e.team_id is null or s.status='archived' or (p_data ? 'seasonId' and (p_data->>'seasonId')::uuid<>s.id) then raise exception 'Current coach required.';end if;
  if p_data ? 'book' then perform csf_action(p_club,'saveBook',jsonb_build_object('seasonId',s.id,'revision',p_data->'bookRevision','data',p_data->'book'));end if;
  if p_data ? 'roster' then perform csf_action(p_club,'saveRoster',jsonb_build_object('seasonId',s.id,'revision',p_data->'rosterRevision','data',p_data->'roster'));end if;
  if p_data ? 'plan' then perform csf_action(p_club,'savePlan',jsonb_build_object('fixtureId',f.id,'revision',p_data->'planRevision','data',p_data->'plan'));end if;
 elsif p_action in ('join','cpu') then
  if s.status<>'enrollment' then raise exception 'Enrollment has closed.';end if;
  if is_cpu and not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  if (select count(*) from csf_entries where season_id=s.id)>=32 then raise exception 'All 32 seats are filled.';end if;
  if not is_cpu then select * into fr from csf_franchises where club_id=p_club and owner_id=u;end if;
  if not is_cpu and e.team_id is not null then return jsonb_build_object('teamId',e.team_id);end if;
  if not is_cpu and fr.id is not null and not(p_data ? 'name') then identity_json:=fr.identity;else identity_json:=csf_identity(p_data);end if;
  if is_cpu or fr.id is null then
   insert into csf_franchises(club_id,owner_id,identity) values(p_club,case when not is_cpu then u end,identity_json) returning id into target;
  else target:=fr.id;update csf_franchises set identity=identity_json where id=target;end if;
  insert into csf_entries(season_id,team_id,coach_id,cpu,identity,draw_no) values(s.id,target,case when not is_cpu then u end,is_cpu,identity_json,md5(s.draw_seed::text||target::text));
  return jsonb_build_object('teamId',target);
 elsif p_action in ('leaveEnrollment','removeCpu') then
  if s.status<>'enrollment' then raise exception 'Published team seats are fixed for the season.';end if;
  if p_action='leaveEnrollment' then
   delete from csf_entries where season_id=s.id and coach_id=u;
  else
   if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
   delete from csf_entries where season_id=s.id and cpu returning team_id into target;
   delete from csf_franchises where id=target and owner_id is null and not exists(select 1 from csf_entries where team_id=target);
  end if;
 elsif p_action='start' then
  if not manager then raise exception 'League commissioner required.' using errcode='42501';end if;
  if s.status='active' then return jsonb_build_object('seasonId',s.id);end if;
  if s.status<>'enrollment' or (select count(*) from csf_entries where season_id=s.id)<2 or
    not exists(select 1 from csf_entries en join club_members cm on cm.club_id=s.club_id and cm.user_id=en.coach_id where en.season_id=s.id and not en.cpu)
   then raise exception 'Enroll two teams, including at least one club coach.';end if;
  if exists(select 1 from csf_entries en where en.season_id=s.id and not en.cpu and not exists(select 1 from club_members cm where cm.club_id=s.club_id and cm.user_id=en.coach_id))
   then raise exception 'Assign a replacement to each departed coach before kickoff.';end if;
  insert into csf_fixtures(season_id,week,stage,home_id,away_id) select s.id,w,'regular',h,a from csf_schedule(s.id);
  update csf_seasons set status='active',regular_weeks=(select max(week) from csf_fixtures where season_id=s.id) where id=s.id;
  perform csf_open_week(s.id,1);
 elsif p_action in ('saveRoster','saveBook') then
  if e.team_id is null or s.status='archived' then raise exception 'Current coach required.' using errcode='42501';end if;
  if not csf_integer(p_data->'revision',0,9999999) then raise exception 'Refresh the revision before saving.';end if;
  rev:=(p_data->>'revision')::int;
  if p_action='saveRoster' then
   if desired=fr.roster then return jsonb_build_object('revision',fr.roster_revision);end if;
   if rev<>fr.roster_revision then raise exception 'Roster changed on another device. Reload the roster.';end if;
   if not csf_valid_roster(desired,e.team_id,fr.roster,s.status='enrollment') then raise exception 'Check the active list, unique numbers, depth chart and founding talent budget.';end if;
   update csf_franchises set roster=desired,roster_revision=rev+1 where id=e.team_id;
  else
   if desired=fr.book then return jsonb_build_object('revision',fr.book_revision);end if;
   if rev<>fr.book_revision then raise exception 'Playbook changed on another device. Reload the book.';end if;
   if not csf_valid_book(desired) then raise exception 'One or more calls has an illegal formation, assignment or progression.';end if;
   update csf_franchises set book=desired,book_revision=rev+1 where id=e.team_id;
   update csf_entries set last_plan='{}' where season_id=s.id and team_id=e.team_id and not csf_valid_plan(last_plan,desired);
  end if;
  return jsonb_build_object('revision',rev+1);
 elsif p_action in ('savePlan','lock','reopen') then
  if e.team_id is null or f.id is null or e.team_id not in(f.home_id,f.away_id) then raise exception 'Only a participating coach can change this plan.' using errcode='42501';end if;
  select * into p from csf_plans where fixture_id=f.id and team_id=e.team_id;
  if p_action='lock' then
   -- A pre-upgrade client can only identify the initial, untouched franchise.
   -- Supplying part of the revision tuple must never opt into that fallback.
   if p_data ? 'bookRevision' or p_data ? 'rosterRevision' then
    if not csf_integer(p_data->'bookRevision',0,9999999) or not csf_integer(p_data->'rosterRevision',0,9999999) then
     raise exception 'Reload the desk to confirm both the playbook and roster revisions.';
    end if;
    reviewed_book:=(p_data->>'bookRevision')::integer;
    reviewed_roster:=(p_data->>'rosterRevision')::integer;
   else
    reviewed_book:=0;
    reviewed_roster:=0;
   end if;
   if not csf_integer(p_data->'revision',0,9999999) then raise exception 'Reload the call sheet before locking.';end if;

   if p.locked then
    -- A lost acknowledgement or an identical double submission can arrive
    -- after kickoff or after edits for the next fixture. Compare frozen inputs.
    if p.data=coalesce(desired,p.data)
       and (p.frozen->>'planRevision')::integer=(p_data->>'revision')::integer+1
       and (p.frozen->>'bookRevision')::integer=reviewed_book
       and (p.frozen->>'rosterRevision')::integer=reviewed_roster then
     return jsonb_build_object('seasonId',s.id,'fixtureId',f.id,'revision',p.revision,'locked',true);
    end if;
    raise exception 'This fixture is already locked with different revisions. Reload the desk.';
   end if;
   -- csf_action already holds the season and fixture locks. Hold the franchise
   -- through csf_freeze as well, including against a concurrent roster update.
   select * into strict fr from csf_franchises where id=e.team_id for update;
   if reviewed_book<>fr.book_revision or reviewed_roster<>fr.roster_revision then
    raise exception 'The playbook or roster changed. Reload the desk and confirm the current lineup.';
   end if;
  end if;
  if s.status<>'active' or f.week<>s.week or f.status<>'scheduled' or p.fixture_id is null or s.due_at<=now() then raise exception 'The planning window has closed.';end if;
  if p_action='reopen' then
   update csf_plans set locked=false,frozen=null,revision=revision+1 where fixture_id=f.id and team_id=e.team_id and locked;
  else
   if p.locked then raise exception 'Reopen this sheet before editing.';end if;
   if p_action='savePlan' and p.data=desired then return jsonb_build_object('revision',p.revision);end if;
   if not csf_integer(p_data->'revision',0,9999999) or (p_data->>'revision')::int<>p.revision then raise exception 'The call sheet changed on another device. Reload before saving.';end if;
   desired:=coalesce(desired,p.data);
   if not csf_valid_plan(desired,fr.book) then raise exception 'Check your calls, situations, tendencies and six practice periods.';end if;
   update csf_plans set data=desired,revision=revision+1,locked=p_action='lock' where fixture_id=f.id and team_id=e.team_id;
   if p_action='lock' then
    update csf_entries set last_plan=desired where team_id=e.team_id and season_id=s.id;
    perform csf_freeze(f.id,e.team_id);
    return jsonb_build_object('seasonId',s.id,'fixtureId',f.id,'revision',p.revision+1,'locked',true);
   end if;
  end if;
 elsif p_action='delegate' then
  target:=(p_data->>'teamId')::uuid;new_coach:=(p_data->>'userId')::uuid;
  if not manager or s.status='archived' or not exists(select 1 from csf_entries en where en.season_id=s.id and en.team_id=target and not en.cpu and
   not exists(select 1 from club_members cm where cm.club_id=p_club and cm.user_id=en.coach_id)) then raise exception 'Only a departed coach can be replaced.';end if;
  if not exists(select 1 from club_members cm where club_id=p_club and user_id=new_coach and dh_visible_member(new_coach)) or exists(select 1 from csf_entries where season_id=s.id and coach_id=new_coach)
   then raise exception 'Replacement must be an available club member.';end if;
  if coalesce(length(reason),0) not between 3 and 240 then raise exception 'Enter a reason (3–240 characters).';end if;
  update csf_entries set coach_id=new_coach,caretaker=false where season_id=s.id and team_id=target;
  insert into csf_audit(season_id,actor,team_id,action,reason) values(s.id,u,target,p_action,reason);
 elsif p_action in('caretaker','forfeit') then
  target:=(p_data->>'teamId')::uuid;
  if not manager or coalesce(length(reason),0) not between 3 and 240 or f.id is null or target is null or target not in (f.home_id,f.away_id)
   or s.status<>'active' or s.week<>f.week or f.status<>'scheduled' or not csf_absent(s.id,target)
   or exists(select 1 from csf_plans where fixture_id=f.id and team_id=target and locked)
   or (p_action='forfeit' and not exists(select 1 from csf_plans where fixture_id=f.id and team_id<>target and locked)) then raise exception 'This side is ineligible under the published absence policy.';end if;
  insert into csf_audit(season_id,actor,team_id,action,reason) values(s.id,u,target,p_action,reason);
  if p_action='caretaker' then
   update csf_plans sheet set data=en.last_plan,locked=true,revision=revision+1 from csf_entries en where en.season_id=s.id and en.team_id=target and sheet.fixture_id=f.id and sheet.team_id=target;
   if not exists(select 1 from csf_entries en join club_members cm on cm.club_id=p_club and cm.user_id=en.coach_id where en.season_id=s.id and en.team_id=target)
    then update csf_entries set caretaker=true where season_id=s.id and team_id=target;end if;
   perform csf_freeze(f.id,target);
  else
   update csf_fixtures set status='final',forfeit=true,winner_id=case when home_id=target then away_id else home_id end,final_at=now(),
    summary=jsonb_build_object('forfeit',true,'reason',reason) where id=f.id;
   insert into csf_reports values(f.id,f.home_id,jsonb_build_object('kind','forfeit','reason',reason)),(f.id,f.away_id,jsonb_build_object('kind','forfeit','reason',reason));
   perform csf_settle(s.id);
  end if;
 elsif p_action='bookmark' then
  if f.id is null or f.status not in('final','queued') or ((f.status<>'final' or not exists(select 1 from csf_weeks where season_id=s.id and week=f.week)) and (e.team_id is null or e.team_id not in(f.home_id,f.away_id)))
  then raise exception 'Film is unavailable.';end if;
  if not csf_integer(p_data->'sequence',0,25000) or jsonb_typeof(p_data->'spoilerSafe') is distinct from 'boolean' then raise exception 'Invalid bookmark.';end if;
  seqno:=(p_data->>'sequence')::int;
  insert into csf_bookmarks values(u,f.id,seqno,(p_data->>'spoilerSafe')::boolean)
   on conflict(viewer,fixture_id) do update set sequence=excluded.sequence,spoiler_safe=excluded.spoiler_safe;
 else raise exception 'Unknown league action.';
 end if;
 return jsonb_build_object('seasonId',s.id,'fixtureId',f.id);
end $$;
