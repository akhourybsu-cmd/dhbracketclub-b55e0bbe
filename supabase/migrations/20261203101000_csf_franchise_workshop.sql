-- A new human franchise is authored by its coach. Existing franchises and all
-- previously frozen games retain the original meaning of empty legacy data.
begin;
alter table public.csf_franchises add column manual_setup boolean not null default false;

create or replace function public.csf_initial_roster() returns trigger
language plpgsql set search_path=public,pg_temp as $$
begin
 if new.owner_id is null then
  new.roster:=csf_founding_roster(new.id);
 else
  new.manual_setup:=true;
  new.roster:='[]';
  new.book:='{"version":1,"plays":[]}';
 end if;
 return new;
end $$;

create or replace function public.csf_check_roster(j jsonb,team uuid,previous jsonb,founding boolean,draft boolean) returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
declare p jsonb;b jsonb;idx int;offst int;pos text;cap int;mins int;profile int[];v int;k int;
cost int;budget int;baseline int;present int;active_count int:=0;matched int:=0;
begin
 if jsonb_typeof(j) is distinct from 'array' then return false;end if;
 if jsonb_array_length(j)>53 or (not draft and jsonb_array_length(j)<>53) then return false;end if;
 -- A published season's signed slots cannot be cut and re-signed to reset
 -- ratings. Waiver identities also carry over to the next enrollment.
 if draft and exists(select 1 from jsonb_array_elements(previous) old_player
   where (not founding or old_player->>'athleteId' is not null) and not exists(select 1 from jsonb_array_elements(j) player where player->>'id'=old_player->>'id')) then return false;end if;
 for pos,offst,cap,mins,profile in select * from (values
 ('QB',0,3,2,array[70,64,83,82]),('RB',3,4,2,array[77,85,71,76]),('WR',7,6,4,array[63,86,84,69]),
 ('TE',13,3,2,array[81,69,77,72]),('OL',16,9,6,array[86,57,83,74]),('DL',25,9,5,array[85,69,78,69]),
 ('LB',34,6,3,array[78,77,70,82]),('DB',40,10,6,array[61,86,77,80]),('K',50,1,1,array[83,59,86,72]),
 ('P',51,1,1,array[85,59,82,72]),('LS',52,1,1,array[73,61,85,76])) x loop
  present:=0;
  for idx in offst..offst+cap-1 loop
   select value into p from jsonb_array_elements(j) where value->>'id'=team::text||'-'||idx;
   if p is null then
    if draft then continue;else return false;end if;
   end if;
   matched:=matched+1;
   if (p->>'position') is distinct from pos or not csf_integer(p->'number',0,99) or not csf_integer(p->'depth',1,cap)
    or jsonb_typeof(p->'active') is distinct from 'boolean' or jsonb_typeof(p->'name') is distinct from 'string'
    or length(trim(p->>'name')) not between 1 and 48 or jsonb_typeof(p->'role') is distinct from 'string'
    or length(p->>'role')>40 or jsonb_typeof(p->'archetype') is distinct from 'string' or length(p->>'archetype')>40 then return false;end if;
   if p ? 'bio' and not coalesce(jsonb_typeof(p->'bio')='object' and csf_integer(p->'bio'->'heightIn',62,84)
    and csf_integer(p->'bio'->'weightLb',145,390) and p->'bio'->>'skin' in ('umber','bronze','sand','clay','olive')
    and p->'bio'->>'gear' in ('standard','visor','sleeves'),false) then return false;end if;
   select value into b from jsonb_array_elements(previous) where value->>'id'=p->>'id';
   cost:=0;budget:=0;
   for k in 1..4 loop
    if not csf_integer(p->'ratings'->((array['power','speed','technique','vision'])[k]),45,95) then return false;end if;
    v:=(p->'ratings'->>((array['power','speed','technique','vision'])[k]))::int;
    baseline:=profile[k]-least(8,((idx-offst)/2)*2);
    if not founding and (b is not null or not draft) and v<>coalesce((b->'ratings'->>((array['power','speed','technique','vision'])[k]))::int,baseline) then return false;end if;
    budget:=budget+baseline+greatest(0,baseline-70)+2*greatest(0,baseline-80);
    cost:=cost+v+greatest(0,v-70)+2*greatest(0,v-80);
   end loop;
   if cost>budget then return false;end if;
   if (p->>'active')::boolean then present:=present+1;end if;
  end loop;
  if not draft and present<mins then return false;end if;active_count:=active_count+present;
 end loop;
 -- A duplicated/foreign slot cannot stand in for a missing one.
 return matched=jsonb_array_length(j) and (draft or active_count=48)
  and (select count(distinct value->>'number')=matched and count(distinct (value->>'position',value->>'depth'))=matched from jsonb_array_elements(j));
end $$;

create or replace function public.csf_valid_roster(j jsonb,team uuid,previous jsonb,founding boolean) returns boolean
language sql immutable set search_path=public,pg_temp as $$
 select csf_check_roster(j,team,previous,founding,false)
$$;

create or replace function public.csf_concepts() returns table(id text,unit text,kind text,family text) language sql immutable as $$
 values ('inside-zone','offense','run','inside zone'),('outside-zone','offense','run','outside zone'),('pull-power','offense','run','power'),('counter','offense','run','counter'),
 ('duo','offense','run','duo'),('draw','offense','run','draw'),('stretch','offense','run','pin pull'),('trap','offense','run','trap'),
 ('quick-outs','offense','pass','quick'),('stick','offense','pass','quick'),('mesh','offense','pass','crossing'),('flood','offense','pass','boot'),
 ('verticals','offense','pass','vertical'),('screen','offense','pass','screen'),('levels','offense','pass','intermediate'),('post-wheel','offense','pass','play action'),
 ('one-robber','defense','coverage','robber'),('press-one','defense','coverage','press'),('spy-one','defense','coverage','spy'),('two-cloud','defense','coverage','cloud'),
 ('tampa','defense','coverage','tampa'),('two-trap','defense','coverage','trap'),('three-sky','defense','coverage','sky'),('three-buzz','defense','coverage','buzz'),
 ('sim-pressure','defense','coverage','simulated pressure'),('quarters','defense','coverage','quarters'),('palms','defense','coverage','palms'),('bear','defense','coverage','bear'),
 ('custom-run','offense','run','custom run'),('custom-pass','offense','pass','custom pass'),('custom-defense','defense','coverage','custom coverage')
$$;

create or replace function public.csf_available_calls(book jsonb) returns table(id text,unit text) language sql immutable set search_path=public,pg_temp as $$
 select c.id,c.unit from csf_concepts() c where book='{}' and c.id not in ('custom-run','custom-pass','custom-defense') union all select value->>'id',value->>'unit' from jsonb_array_elements(book->'plays')
$$;

create function public.csf_valid_book_draft(j jsonb) returns boolean
language plpgsql immutable set search_path=public,pg_temp as $$
begin
 if j->'version' is distinct from '1'::jsonb or jsonb_typeof(j->'plays') is distinct from 'array' then return false;end if;
 return jsonb_array_length(j->'plays')<=64
  and (select count(distinct p->>'id')=count(*) and coalesce(bool_and(csf_valid_play(p)),true) from jsonb_array_elements(j->'plays') p);
end $$;

-- Writes validate every slot, rating and assignment. Readiness uses those
-- persisted drafts and the league's full active-roster/three-call requirements.
create function public.csf_ready_for_kickoff(team uuid) returns boolean
language sql stable set search_path=public,pg_temp as $$
 select coalesce((select
   (case when book='{}' then not manual_setup else csf_valid_book(book) end) and
   (case when roster='[]' then not manual_setup else csf_valid_roster(roster,id,roster,true) end)
 from csf_franchises where id=team),false)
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

create or replace function public.csf_freeze(p_fixture uuid,p_team uuid) returns void language plpgsql set search_path=public,pg_temp as $$
declare fx csf_fixtures%rowtype;snapshot_json jsonb;vseed text;
begin
 select * into strict fx from csf_fixtures where id=p_fixture;
 if fx.status<>'scheduled' then return;end if;
 if not csf_ready_for_kickoff(p_team) then
  raise exception 'Before kickoff, sign 53 players, dress 48 and install a run, pass and coverage call.';
 end if;
 update csf_plans p set frozen=e.identity||jsonb_build_object('id',e.team_id,'rosterSeed',e.team_id,'manualSetup',f.manual_setup,'roster',f.roster,
 'book',f.book,'plan',case when f.manual_setup and p.data='{}' then
 '{"version":1,"openingScript":[],"runRate":46,"pressureRate":28,"tempo":50,"aggression":50,"practice":{"offense":2,"defense":2,"special":1,"recovery":1},"rules":[],"fieldGoalRange":51,"puntDirection":"middle","returnRisk":32}'::jsonb
 else p.data end,'condition',e.condition,'bookRevision',f.book_revision,'rosterRevision',f.roster_revision,'planRevision',p.revision)
 from csf_entries e join csf_franchises f on f.id=e.team_id where p.fixture_id=fx.id and p.team_id=p_team and p.locked
 and p.frozen is null and e.season_id=fx.season_id and e.team_id=p.team_id;
 if (select count(*) from csf_plans where fixture_id=fx.id and locked and frozen is not null)<>2 then return;end if;
 vseed:=gen_random_uuid()::text;
 select jsonb_build_object('id',fx.id,'seed',vseed,'home',h.frozen,'away',a.frozen,'postseason',fx.stage<>'regular','wind',fx.wind,'rulesVersion',1)
 into snapshot_json from csf_plans h join csf_plans a on a.fixture_id=h.fixture_id where h.fixture_id=fx.id and h.team_id=fx.home_id and a.team_id=fx.away_id;
 insert into csf_jobs(fixture_id,seed,snapshot) values(fx.id,vseed,snapshot_json) on conflict do nothing;
 update csf_fixtures set status='queued' where id=fx.id and status='scheduled';
end $$;

create or replace function public.csf_open_week(p_season uuid,p_week int) returns void language plpgsql set search_path=public,pg_temp as $$
declare item record;
begin
 update csf_seasons set week=p_week,due_at=case when deadline_hours>0 then now()+make_interval(hours=>deadline_hours) end
 where id=p_season;
 for item in select f.id,e.team_id,(e.cpu or e.caretaker) and csf_ready_for_kickoff(e.team_id) as auto_lock,e.last_plan from csf_fixtures f join csf_entries e on e.season_id=f.season_id
 and e.team_id in(f.home_id,f.away_id) where f.season_id=p_season and f.week=p_week order by f.id,e.team_id loop
  insert into csf_plans(fixture_id,team_id,data,locked) values(item.id,item.team_id,item.last_plan,item.auto_lock)
  on conflict do nothing;
  if item.auto_lock then perform csf_freeze(item.id,item.team_id);end if;
 end loop;
end $$;

create or replace function public.csf_tick() returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare s record;side record;n int:=0;
begin
 for s in select se.* from csf_seasons se where status='active' and due_at<=now() and csf_installed(club_id) and exists (
  select 1 from csf_fixtures f join csf_plans p on p.fixture_id=f.id where f.season_id=se.id and f.week=se.week and f.status='scheduled' and not p.locked and csf_ready_for_kickoff(p.team_id))
 order by due_at limit 32 for update skip locked loop
  for side in select p.fixture_id,p.team_id from csf_plans p join csf_fixtures f on f.id=p.fixture_id where f.season_id=s.id and f.week=s.week
   and f.status='scheduled' and not p.locked and csf_ready_for_kickoff(p.team_id) loop
   update csf_plans p set locked=true,revision=revision+1,data=e.last_plan from csf_entries e where e.season_id=s.id and e.team_id=side.team_id
    and p.fixture_id=side.fixture_id and p.team_id=side.team_id;
   perform csf_freeze(side.fixture_id,side.team_id);
   insert into csf_audit(season_id,team_id,action,reason) values(s.id,side.team_id,'deadline','Published deadline reached. Last approved plan or balanced defaults submitted.');
   n:=n+1;
  end loop;
 end loop;return n;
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
 'publicDepth',en.public_depth,'departed',not cpu and not exists(select 1 from club_members where club_id=p_club and user_id=en.coach_id)) order by draw_no),'[]')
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
 return jsonb_build_object('manualSetup',coalesce(fr.manual_setup,false),'manager',manager,'season',season_json,'seasons',seasons_json,'teams',team_json,'fixtures',fixture_json,'myTeamId',mine.team_id,
 'returningTeam',returning_team,'condition',coalesce(mine.condition,'{}'),'standings',rank_json,'plan',plan_json,
 'book',case when s.status='archived' then mine.archived_desk->'book' when mine.team_id is not null then jsonb_build_object('revision',fr.book_revision,'data',fr.book) end,
 'roster',case when s.status='archived' then mine.archived_desk->'roster' when mine.team_id is not null then jsonb_build_object('revision',fr.roster_revision,'data',fr.roster) end,
 'reports',coalesce((select jsonb_agg(d order by wk desc) from (
 select f.week wk,jsonb_build_object('fixtureId',r.fixture_id,'teamId',r.team_id,'week',f.week,'data',r.data) d from csf_reports r
 join csf_fixtures f on f.id=r.fixture_id where f.season_id=s.id and r.team_id=mine.team_id union all
 select week,jsonb_build_object('fixtureId',null,'teamId',team_id,'week',week,'data',data) from csf_bye_reports where season_id=s.id and team_id=mine.team_id) rr),'[]'),
 'digests',coalesce((select jsonb_agg(jsonb_build_object('week',week,'data',digest) order by week desc) from csf_weeks where season_id=s.id),'[]'),
 'audit',coalesce((select jsonb_agg(jsonb_build_object('at',at,'action',action,'teamId',team_id,'reason',reason) order by id desc) from
 (select * from csf_audit where season_id=s.id order by id desc limit 100) recent),'[]'),
 'bookmarks',coalesce((select jsonb_agg(jsonb_build_object('fixtureId',fixture_id,'sequence',sequence,'spoilerSafe',spoiler_safe)) from
 csf_bookmarks b join csf_fixtures f on f.id=b.fixture_id where viewer=u and f.season_id=s.id),'[]'),
 'eligibleCoaches',case when manager then coalesce((select jsonb_agg(jsonb_build_object('id',m.user_id,'name',p.display_name) order by p.display_name)
 from club_members m join profiles p on p.id=m.user_id where m.club_id=p_club and dh_visible_member(m.user_id)
 and not exists(select 1 from csf_entries en where en.season_id=s.id and en.coach_id=m.user_id)),'[]') else '[]'::jsonb end);
end $$;

create or replace function public.csf_personnel_action(p_club uuid,p_season uuid,p_action text,p_data jsonb) returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare s csf_seasons%rowtype;team csf_franchises%rowtype;agent csf_free_agents%rowtype;lineup jsonb;play jsonb;title text;tpl uuid;
begin
 if not csf_can_access(p_club) then raise exception 'League unavailable.';end if;
 select * into strict s from csf_seasons where id=p_season and club_id=p_club for update;
 select f.* into strict team from csf_franchises f join csf_entries e on e.team_id=f.id where e.season_id=s.id and e.coach_id=auth.uid();
 if s.status='archived' then raise exception 'This season has been archived.';end if;
 if p_action='publish' then
  title:=trim(p_data->>'name');
  select p into play from jsonb_array_elements(team.book->'plays') p where p->>'id'=p_data->>'playId';
  if play is null or coalesce(length(title),0) not between 1 and 48 then raise exception 'Save the play and give its public copy a name first.';end if;
  if (select count(*) from csf_templates where team_id=team.id)>=10 and not exists(select 1 from csf_templates where club_id=p_club and team_id=team.id and name=title) then raise exception 'This franchise already has ten shared templates.';end if;
  -- Explicit projection prevents unpublished annotations and private metadata from riding along in a template.
  play:= (select jsonb_object_agg(key,value) from jsonb_each(play) where key in ('unit','kind','family','formation','protection','pressure','shell','direction','templateId','motion'))
  || jsonb_build_object('assignments',(select jsonb_agg((select jsonb_object_agg(key,value) from jsonb_each(a) where key in
  ('slot','task','x','y','depth','breakX','read')) order by ord) from jsonb_array_elements(play->'assignments') with ordinality as x(a,ord))) || jsonb_build_object('id','shared-'||replace(gen_random_uuid()::text,'-',''),'name',title,'favorite',false,'revision',1);
  insert into csf_templates(club_id,team_id,name,play) values(p_club,team.id,title,play)
  on conflict(club_id,team_id,name) do update set play=excluded.play,created_at=now() returning id into tpl;
  return jsonb_build_object('templateId',tpl);
 end if;
 if s.status<>'active' or s.week>=s.regular_weeks then raise exception 'Waivers close before the final regular-season week.';end if;
 select * into strict agent from csf_free_agents where season_id=s.id and id=(p_data->>'candidateId')::uuid;
 if p_action='withdraw' then delete from csf_claims where season_id=s.id and week=s.week and team_id=team.id and candidate_id=agent.id and status='pending';
 elsif p_action='claim' then
  if agent.claimed_by is not null or exists(select 1 from csf_claims where season_id=s.id and team_id=team.id and status='signed') then raise exception 'This player or your season signing allowance is unavailable.';end if;
  lineup:=team.roster;if not team.manual_setup and jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(team.id);end if;
  if not exists(select 1 from jsonb_array_elements(lineup) p where p->>'id'=p_data->>'slotId' and p->>'position'=agent.position) then raise exception 'Choose a player at the same position to release.';end if;
  insert into csf_claims(season_id,week,team_id,candidate_id,slot_id,status) values(s.id,s.week,team.id,agent.id,p_data->>'slotId','pending')
  on conflict(season_id,week,team_id) do update set candidate_id=excluded.candidate_id,slot_id=excluded.slot_id where csf_claims.status='pending';
 else raise exception 'Unknown personnel action.';end if;
 return jsonb_build_object('seasonId',s.id);
end $$;

create or replace function public.csf_waiver_cutoff() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare c record;lineup jsonb;updated jsonb;manual boolean;
begin
 for c in select distinct on (a.id) a.*,q.team_id,q.slot_id from csf_free_agents a join csf_claims q on q.candidate_id=a.id
 join csf_rankings(new.season_id,new.week) r on r.team_id=q.team_id where a.season_id=new.season_id and q.week=new.week
 and q.status='pending' and a.claimed_by is null order by a.id,r.rank desc,q.team_id loop
  update csf_claims set status=case when team_id=c.team_id then 'signed' else 'outbid' end where candidate_id=c.id and week=new.week and status='pending';
  update csf_free_agents set claimed_by=c.team_id where id=c.id;
  update csf_entries set condition=condition-c.slot_id where season_id=new.season_id and team_id=c.team_id;
  select roster,manual_setup into strict lineup,manual from csf_franchises where id=c.team_id for update;
  if not manual and jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(c.team_id);end if;
  select jsonb_agg(case when p->>'id'=c.slot_id then p||jsonb_build_object('athleteId',c.id,'name',c.name,'ratings',c.ratings,'archetype','Waiver signing') else p end order by n)
   into updated from jsonb_array_elements(lineup) with ordinality as x(p,n);
  update csf_franchises set roster=updated,roster_revision=roster_revision+1 where id=c.team_id;
  insert into csf_audit(season_id,team_id,action,reason) values(new.season_id,c.team_id,'signed',c.name||' signed from waivers at the Week '||new.week||' cutoff.');
 end loop;
 return new;
end $$;

create or replace function public.csf_train_week() returns trigger language plpgsql set search_path=public,pg_temp as $$
declare e record;p jsonb;old_card jsonb;slot_id text;athlete text;side text;src text;periods jsonb;unit_key text;
exposures int;recover int;xp int;stamina int;tired boolean;states jsonb;card jsonb;lineup jsonb;injured boolean;
begin
 for e in select en.team_id,en.condition,fr.roster,fr.manual_setup,f.id fixture_id,f.stage,f.summary,f.forfeit,
 f.home_id,j.snapshot,j.checkpoint from csf_entries en join csf_franchises fr on fr.id=en.team_id
 left join csf_fixtures f on f.season_id=en.season_id and f.week=new.week and en.team_id in (f.home_id,f.away_id)
 left join csf_jobs j on j.fixture_id=f.id where en.season_id=new.season_id loop
  -- Eliminated playoff teams have no competitive workload, practice update or bye credit.
  if e.fixture_id is null and not exists(select 1 from csf_fixtures where season_id=new.season_id and week=new.week and stage='regular') then continue;end if;
  src:=case when e.fixture_id is null then 'bye' when e.forfeit then 'forfeit' else 'game' end;
  side:=case when e.team_id=e.home_id then 'home' else 'away' end;
  periods:=case when src='game' then coalesce(e.snapshot->side->'plan'->'practice','{"offense":2,"defense":2,"special":1,"recovery":1}'::jsonb)
   else '{"offense":0,"defense":0,"special":0,"recovery":6}'::jsonb end;
  recover:=(periods->>'recovery')::int;states:='{}';
  lineup:=case when src='game' then coalesce(e.snapshot->side->'roster',e.roster) else e.roster end;
  if not e.manual_setup and jsonb_array_length(lineup)=0 then lineup:=csf_founding_roster(e.team_id);end if;
  for p in select value from jsonb_array_elements(lineup) loop
   slot_id:=p->>'id';athlete:=coalesce(p->>'athleteId',slot_id);
   old_card:=coalesce(e.condition->slot_id,'{}');card:=coalesce(e.summary->'players'->athlete,'{}');
   -- Workload counts official scrimmage and kicking-unit snaps, with one actor per snap.
   exposures:=greatest(0,coalesce((card->>'snaps')::int,0));
   injured:=src='game' and coalesce((e.checkpoint->'injuries'->>athlete)::int,0)>0;
   unit_key:=case when p->>'position' in('DL','LB','DB') then 'defense' when p->>'position' in('K','P','LS') then 'special' else 'offense' end;
   xp:=coalesce((old_card->>'practiceXP')::int,0)+case when src='game' and (p->>'active')::boolean then coalesce((periods->>unit_key)::int,0) else 0 end;
   stamina:=greatest(55,least(100,coalesce((old_card->>'stamina')::int,100) + 6+4*recover-ceil(exposures/3.0)::int));
   states:=states||jsonb_build_object(slot_id,jsonb_build_object('week',new.week,'stamina',stamina,'workload',exposures,'development',least(3,xp/12),
     'practiceXP',xp,'unavailable',injured,'source',src));
  end loop;
  insert into csf_training_ledger values(new.season_id,new.week,e.team_id,src,periods,states);
  update csf_entries set condition=states,public_depth=csf_public_depth_chart(lineup,states) where season_id=new.season_id and team_id=e.team_id;
 end loop;return new;
end $$;

-- The existing public RPCs retain their original grants. The new helpers
-- run inside those RPCs, and clients cannot query another team's readiness.
revoke all on function public.csf_check_roster(jsonb,uuid,jsonb,boolean,boolean),
 public.csf_valid_book_draft(jsonb),public.csf_ready_for_kickoff(uuid) from public,anon,authenticated;
commit;
