-- Publish a competitive schedule only when every franchise can field a team.
-- Cure double absences in existing leagues through the normal season lock,
-- settlement and audit, without manufacturing a player, snap or final score.
begin;

alter table public.csf_audit add column fixture_id uuid references public.csf_fixtures(id);
create unique index csf_one_double_absence on public.csf_audit(fixture_id) where action='resolveDoubleAbsence';

create function public.csf_franchise_readiness(p_team uuid) returns jsonb
language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('rosterReady',r,'bookReady',b,'ready',r and b)
 from (select case when roster='[]' then not manual_setup else csf_valid_roster(roster,id,roster,true) end r,
              case when book='{}' then not manual_setup else csf_valid_book(book) end b
       from csf_franchises where id=p_team) parts
$$;

create or replace function public.csf_ready_for_kickoff(team uuid) returns boolean
language sql stable set search_path=public,pg_temp as $$
 select coalesce((csf_franchise_readiness(team)->>'ready')::boolean,false)
$$;

create function public.csf_double_absence_eligible(p_fixture uuid) returns boolean
language sql stable set search_path=public,pg_temp as $$
 select exists(select 1 from csf_fixtures f join csf_seasons s on s.id=f.season_id
  where f.id=p_fixture and s.status='active' and s.week=f.week and f.status='scheduled'
    and csf_absent(s.id,f.home_id) and csf_absent(s.id,f.away_id)
    and not exists(select 1 from csf_plans p where p.fixture_id=f.id and p.locked)
    and not exists(select 1 from csf_jobs j where j.fixture_id=f.id)
    and not csf_ready_for_kickoff(f.home_id) and not csf_ready_for_kickoff(f.away_id))
$$;

-- Only the existing public starter/backup projection leaves the private desk.
-- Legacy empty rosters represented a full founding roster.
create function public.csf_opening_depth(p_team uuid,p_roster jsonb,p_manual boolean,p_condition jsonb)
returns jsonb language sql stable set search_path=public,pg_temp as $$
 select case when p_roster='[]' and not p_manual then csf_public_depth_chart(csf_founding_roster(p_team),p_condition)
             when csf_valid_roster(p_roster,p_team,p_roster,true) then csf_public_depth_chart(p_roster,p_condition)
             else '[]'::jsonb end
$$;
create or replace function public.csf_publish_opening_rosters() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if new.status='active' and old.status='enrollment' then
  update csf_entries e set public_depth=csf_opening_depth(fr.id,fr.roster,fr.manual_setup,e.condition)
  from csf_franchises fr where e.season_id=new.id and fr.id=e.team_id;
 end if;
 return new;
end $$;

create function public.csf_refresh_first_week_roster() returns trigger language plpgsql set search_path=public,pg_temp as $$
begin
 update csf_entries e set public_depth=csf_opening_depth(new.id,new.roster,new.manual_setup,e.condition)
 from csf_seasons s where e.team_id=new.id and e.season_id=s.id and s.status='active' and s.week=1
 and not exists(select 1 from csf_fixtures f join csf_plans p on p.fixture_id=f.id
                 where f.season_id=s.id and f.week=1 and p.team_id=e.team_id and p.locked);
 return new;
end $$;
create trigger csf_refresh_first_week_roster after update of roster on public.csf_franchises
 for each row when(old.roster is distinct from new.roster) execute function public.csf_refresh_first_week_roster();

-- Existing Week 1 leagues may already have locked a full roster behind an
-- empty or partial guide. Their announced starters belong to that frozen team.
with opening as (
 select e.season_id,e.team_id,csf_opening_depth(fr.id,coalesce(sheet.frozen->'roster',fr.roster),
   coalesce((sheet.frozen->>'manualSetup')::boolean,fr.manual_setup),
   coalesce(sheet.frozen->'condition',e.condition)) as depth
 from csf_entries e join csf_seasons s on s.id=e.season_id join csf_franchises fr on fr.id=e.team_id
 left join lateral (select p.frozen from csf_plans p join csf_fixtures f on f.id=p.fixture_id
                     where f.season_id=s.id and f.week=1 and p.team_id=e.team_id and p.locked) sheet on true
 where s.status='active' and s.week=1
)
update csf_entries e set public_depth=o.depth from opening o
 where e.season_id=o.season_id and e.team_id=o.team_id and e.public_depth is distinct from o.depth;

revoke all on function public.csf_franchise_readiness(uuid),public.csf_double_absence_eligible(uuid),
 public.csf_opening_depth(uuid,jsonb,boolean,jsonb),public.csf_refresh_first_week_roster() from public,anon,authenticated;

create or replace function public.csf_digest(p_season uuid,p_week integer) returns jsonb language sql stable set search_path=public,pg_temp as $$
 select jsonb_build_object('stage',min(stage),'standings',(select jsonb_agg(jsonb_build_object('teamId',r.team_id,'rank',r.rank,'wins',r.wins,'losses',r.losses,'ties',r.ties,
 'pf',r.pf,'pa',r.pa,'cappedDifferential',r.diff,'opponentsWinPct',r.sos,'preseasonDraw',r.draw,'seedReason',r.seed_reason) order by r.rank) from csf_rankings(p_season,p_week) r),
 'games',jsonb_agg(jsonb_build_object('fixtureId',id,'homeId',home_id,'awayId',away_id,'homeScore',home_score,
 'awayScore',away_score,'winnerId',winner_id,'forfeit',forfeit,
 'doubleAbsence',coalesce(summary->>'kind'='doubleAbsence',false)) order by id)) from csf_fixtures where season_id=p_season and week=p_week and status='final'
$$;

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
  if exists(select 1 from csf_entries en where en.season_id=s.id and not csf_ready_for_kickoff(en.team_id)) then
   raise exception 'Every franchise needs a kickoff-ready roster and playbook before the schedule can be published.';
  end if;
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
   if not csf_check_roster(desired,e.team_id,fr.roster,s.status='enrollment',fr.manual_setup) then raise exception 'Check the active list, unique numbers, depth chart and founding talent budget.';end if;
   update csf_franchises set roster=desired,roster_revision=rev+1 where id=e.team_id;
  else
   if desired=fr.book then return jsonb_build_object('revision',fr.book_revision);end if;
   if rev<>fr.book_revision then raise exception 'Playbook changed on another device. Reload the book.';end if;
   if not csf_valid_book_draft(desired) then raise exception 'One or more calls has an illegal formation, assignment or progression.';end if;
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
   if found and f.week=1 then
    -- The editable desk may have changed while its original lineup was frozen.
    update csf_entries set public_depth=csf_opening_depth(fr.id,fr.roster,fr.manual_setup,e.condition)
     where season_id=s.id and team_id=e.team_id;
   end if;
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
 elsif p_action='resolveDoubleAbsence' then
  if not manager then raise exception 'League commissioner required.' using errcode='42501'; end if;
  if f.id is null or (p_data ? 'seasonId' and (p_data->>'seasonId')::uuid is distinct from s.id) then
   raise exception 'Fixture unavailable.';
  end if;
  if coalesce(length(reason),0) not between 3 and 240 then raise exception 'Enter a reason (3–240 characters).'; end if;
  -- A committed decision may be retried after the week advances or the season archives.
  if f.status='final' and f.summary->>'kind'='doubleAbsence' then
   return jsonb_build_object('seasonId',s.id,'fixtureId',f.id);
  end if;
  if not csf_double_absence_eligible(f.id) then
   raise exception 'Both sides must be absent, unlocked and unable to field a team.';
  end if;
  target:=null;
  if f.stage<>'regular' then
   -- The league seeds playoff hosts before creating the bracket. A lower seed
   -- number has priority, including the regular-season tiebreak for a decider.
   select en.team_id into strict target from csf_entries en
   where en.season_id=s.id and en.team_id in(f.home_id,f.away_id) and en.seed_rank is not null
   order by en.seed_rank,en.draw_no,en.team_id limit 1;
  end if;
  desired:=jsonb_build_object('kind','doubleAbsence','forfeit',true,'reason',reason,
    'ruling',case when target is null then 'administrativeTie' else 'higherSeedAdvances' end);
  update csf_fixtures set status='final',forfeit=true,winner_id=target,final_at=now(),summary=desired where id=f.id;
  insert into csf_audit(season_id,fixture_id,actor,action,reason) values(s.id,f.id,u,p_action,reason);
  insert into csf_reports(fixture_id,team_id,data) values(f.id,f.home_id,desired),(f.id,f.away_id,desired);
  perform csf_settle(s.id);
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

create or replace function public.csf_state(p_club uuid,p_season uuid default null) returns jsonb language plpgsql stable security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;mine csf_entries%rowtype;fr csf_franchises%rowtype;u uuid:=auth.uid();manager boolean;
seasons_json jsonb;team_json jsonb;fixture_json jsonb;plan_json jsonb;rank_json jsonb;returning_team jsonb;season_json jsonb;open_weeks int;
begin
 if not csf_can_access(p_club) then raise exception 'Call Sheet Football is unavailable in this club.' using errcode='42501';end if;
 manager:=is_club_manager(u,p_club);
 select * into s from csf_seasons where club_id=p_club and (p_season is null or id=p_season) order by number desc limit 1;
 if p_season is not null and s.id is null then raise exception 'Season unavailable.';end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'number',number,'status',status,'championId',champion_id) order by number desc),'[]')
 into seasons_json from csf_seasons where club_id=p_club;
 select identity||jsonb_build_object('id',id,'ownerId',owner_id,'cpu',false) into returning_team from csf_franchises where club_id=p_club and owner_id=u;
 select * into mine from csf_entries where season_id=s.id and coach_id=u;
 select * into fr from csf_franchises where id=mine.team_id;
 select coalesce(jsonb_agg(en.identity||jsonb_build_object('id',team_id,'cpu',cpu,'ownerId',coach_id,'caretaker',caretaker,'seed',seed_rank,
 'publicDepth',en.public_depth,'readiness',case when s.status='enrollment' then csf_franchise_readiness(en.team_id) end,'departed',not cpu and not exists(select 1 from club_members where club_id=p_club and user_id=en.coach_id)) order by draw_no),'[]')
 into team_json from csf_entries en where season_id=s.id;
 if s.status='enrollment' then
  select coalesce(jsonb_agg(jsonb_build_object('id',null,'week',w,'stage','regular','status','preview','homeId',h,'awayId',a,
  'homeReady',false,'awayReady',false,'homeScore',null,'awayScore',null,'forfeit',false) order by w,h),'[]'),coalesce(max(w),0)
  into fixture_json,open_weeks from csf_schedule(s.id);
 else
  select coalesce(jsonb_agg(jsonb_build_object('id',f.id,'week',f.week,'stage',stage,'status',f.status,'homeId',home_id,'awayId',away_id,
  'homeReady',coalesce(hp.locked,false),'awayReady',coalesce(ap.locked,false),'wind',f.wind,
  'homeScore',case when v.reveal then home_score end,'awayScore',case when v.reveal then away_score end,
  'winnerId',case when v.reveal then winner_id end,'forfeit',forfeit and coalesce(v.reveal,false),'summary',case when v.reveal then f.summary - 'players' end,
  'progress',case when f.status='queued' and mine.team_id in(f.home_id,f.away_id) and j.next_chunk>0 then jsonb_build_object('quarter',(j.checkpoint->>'period')::int,'drives',j.next_chunk) end,
  'job',case when manager and j.fixture_id is not null and f.status='queued' then jsonb_build_object('quarter',j.checkpoint->'period','chunks',j.next_chunk,'failures',coalesce((to_jsonb(j)->>'failures')::int,0),'retryAt',to_jsonb(j)->>'ready_at','leaseUntil',j.leased_until) end,
  'canResolveDoubleAbsence',case when c.can_home and c.can_away then csf_double_absence_eligible(f.id) else false end,
  'doubleAbsence',case when v.reveal then coalesce(f.summary->>'kind'='doubleAbsence',false) else false end,
  'canCaretakeHome',case when c.can_home then csf_ready_for_kickoff(f.home_id) else false end,
  'canCaretakeAway',case when c.can_away then csf_ready_for_kickoff(f.away_id) else false end,'canForfeitHome',c.can_home and coalesce(ap.locked,false),'canForfeitAway',c.can_away and coalesce(hp.locked,false)) order by f.week,home_id),'[]') into fixture_json
  from csf_fixtures f left join csf_jobs j on j.fixture_id=f.id left join csf_plans hp on hp.fixture_id=f.id and hp.team_id=f.home_id left join csf_plans ap on ap.fixture_id=f.id and ap.team_id=f.away_id
  cross join lateral(select f.status='final' and (mine.team_id in(f.home_id,f.away_id) or exists(select 1 from csf_weeks w where w.season_id=s.id and w.week=f.week)) reveal)v
  cross join lateral(select manager and f.status='scheduled' and f.week=s.week and not coalesce(hp.locked,false) and csf_absent(s.id,f.home_id) can_home,
  manager and f.status='scheduled' and f.week=s.week and not coalesce(ap.locked,false) and csf_absent(s.id,f.away_id) can_away)c
  where f.season_id=s.id;
 end if;
 if s.id is not null then season_json:=jsonb_build_object('id',s.id,'name',s.name,'number',s.number,'status',s.status,'week',s.week,
 'regularWeeks',coalesce(open_weeks,s.regular_weeks),'championId',s.champion_id,'deadlineHours',s.deadline_hours,'dueAt',s.due_at,'drawSeed',s.draw_seed);end if;
 select jsonb_build_object('fixtureId',p.fixture_id,'revision',p.revision,'data',p.data,'locked',p.locked)
 into plan_json from csf_plans p join csf_fixtures f on f.id=p.fixture_id where p.team_id=mine.team_id and f.season_id=s.id and f.week=s.week;
 select coalesce(jsonb_agg(jsonb_build_object('teamId',team_id,'rank',r.rank,'wins',wins,'losses',losses,'ties',ties,'pf',pf,'pa',pa,
 'cappedDifferential',diff,'opponentsWinPct',sos,'preseasonDraw',draw,'seedReason',seed_reason) order by r.rank),'[]') into rank_json from
 csf_rankings(s.id,coalesce((select max(week) from csf_weeks where season_id=s.id),0)) r;
 return jsonb_build_object('manualSetup',coalesce(fr.manual_setup,false) and not
  (s.status='archived' and coalesce(s.archived_at,'-infinity'::timestamptz)<fr.roster_reset_at and fr.legacy_desk_before_reset),
 'franchiseResetAt',case when s.status='archived' and coalesce(s.archived_at,'-infinity'::timestamptz)<fr.roster_reset_at then null else fr.roster_reset_at end,'manager',manager,'season',season_json,'seasons',seasons_json,'teams',team_json,'fixtures',fixture_json,'myTeamId',mine.team_id,
 'returningTeam',returning_team,'condition',coalesce(mine.condition,'{}'),'standings',rank_json,'plan',plan_json,
 'book',case when s.status='archived' then mine.archived_desk->'book' when mine.team_id is not null then jsonb_build_object('revision',fr.book_revision,'data',fr.book) end,
 'roster',case when s.status='archived' then mine.archived_desk->'roster' when mine.team_id is not null then jsonb_build_object('revision',fr.roster_revision,'data',fr.roster) end,
 'reports',coalesce((select jsonb_agg(d order by wk desc) from (
 select f.week wk,jsonb_build_object('fixtureId',r.fixture_id,'teamId',r.team_id,'week',f.week,'data',r.data) d from csf_reports r
 join csf_fixtures f on f.id=r.fixture_id where f.season_id=s.id and r.team_id=mine.team_id union all
 select week,jsonb_build_object('fixtureId',null,'teamId',team_id,'week',week,'data',data) from csf_bye_reports where season_id=s.id and team_id=mine.team_id) rr),'[]'),
 'digests',coalesce((select jsonb_agg(jsonb_build_object('week',week,'data',digest) order by week desc) from csf_weeks where season_id=s.id),'[]'),
 'audit',coalesce((select jsonb_agg(jsonb_build_object('at',at,'action',action,'teamId',team_id,'fixtureId',fixture_id,'reason',reason) order by id desc) from
 (select * from csf_audit where season_id=s.id order by id desc limit 100) recent),'[]'),
 'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',fixture_id,'sequence',sequence,'spoilerSafe',spoiler_safe)) from
 csf_bookmarks b join csf_fixtures f on f.id=b.fixture_id where viewer=u and f.season_id=s.id),'[]'),
 'eligibleCoaches',case when manager then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name) order by p.display_name)
 from club_members m join profiles p on p.id=m.user_id where m.club_id=p_club and dh_visible_member(m.user_id)
 and not exists(select 1 from csf_entries en where en.season_id=s.id and en.coach_id=m.user_id)),'[]') else '[]'::jsonb end);
end $$;

commit;
