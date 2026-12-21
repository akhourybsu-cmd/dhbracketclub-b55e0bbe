-- Historical receipts carry no wall-clock evidence. Set the default separately
-- so PostgreSQL never assigns installation time to those existing rows.
alter table public.vacancy_action_receipts add column accepted_at timestamptz;
alter table public.vacancy_action_receipts alter column accepted_at set default clock_timestamp();
create index vacancy_accepted_window on public.vacancy_action_receipts (club_id,accepted_at)
  where accepted_at is not null;

-- A private, typed summary of simulated outcomes. No names, player IDs, free text,
-- puzzles, inventory, ballots or seeds. Catch-up is attributed to the event minute.
create table public.vacancy_observations (
  club_id uuid not null references public.vacancy_colonies(club_id) on delete cascade,
  revision bigint not null,
  event_no integer not null,
  occurred_at timestamptz not null,
  recorded_at timestamptz not null default clock_timestamp(),
  kind text not null check (kind in ('dispatch','night','project','expired')),
  supplies integer not null,
  mission_id text,
  dispatch_id text,
  outcome text,
  tier integer,
  min_crew integer,
  max_crew integer,
  crew integer,
  assistants integer,
  paired_after integer,
  desk_minutes integer,
  return_failed boolean,
  base_cost integer,
  due integer,
  paid integer,
  production integer,
  shortage integer,
  levels integer[],
  spent integer,
  primary key (club_id,revision,event_no),
  check (kind <> 'dispatch' or (dispatch_id is not null and mission_id is not null and outcome is not null))
);
create unique index vacancy_result_once on public.vacancy_observations(club_id,mission_id,dispatch_id)
  where kind='dispatch';
create index vacancy_observation_window on public.vacancy_observations(club_id,occurred_at);
alter table public.vacancy_observations enable row level security;
revoke all on public.vacancy_observations from public,anon,authenticated,service_role;
grant select,insert on public.vacancy_observations to service_role;

-- Keep the existing access, request replay, club lock and revision checks intact.
-- On a stale CAS the caller discards the entire attempted observation batch.
create function public.vacancy_commit_v2(
  p_club uuid,p_member uuid,p_expected bigint,p_state jsonb,
  p_request uuid,p_action jsonb,p_observations jsonb
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  result text;
  origin_minute bigint := (p_state#>>'{calendar,origin}')::bigint;
begin
  result := public.vacancy_commit_v1(p_club,p_member,p_expected,p_state,p_request,p_action);
  if result <> 'saved' then return result; end if;
  insert into public.vacancy_observations (
    club_id,revision,event_no,occurred_at,kind,supplies,
    mission_id,dispatch_id,outcome,tier,min_crew,max_crew,crew,assistants,
    paired_after,desk_minutes,return_failed,base_cost,due,paid,production,shortage,levels,spent
  )
  select p_club,p_expected+1,e.ord,
    to_timestamp((origin_minute+x.minute)*60), x.kind,x.supplies,
    x.mission_id,x.dispatch_id,x.outcome,x.tier,x.min_crew,x.max_crew,x.crew,x.assistants,
    x.paired_after,x.desk_minutes,x.return_failed,x.base_cost,x.due,x.paid,x.production,x.shortage,x.levels,x.spent
  from jsonb_array_elements(p_observations) with ordinality as e(payload,ord)
  cross join lateral jsonb_to_record(e.payload) as x(
    minute bigint,kind text,supplies integer,mission_id text,dispatch_id text,outcome text,
    tier integer,min_crew integer,max_crew integer,crew integer,assistants integer,
    paired_after integer,desk_minutes integer,return_failed boolean,base_cost integer,
    due integer,paid integer,production integer,shortage integer,levels integer[],spent integer
  );
  return result;
end
$$;
revoke all on function public.vacancy_commit_v2(uuid,uuid,bigint,jsonb,uuid,jsonb,jsonb) from public,anon,authenticated;
grant execute on function public.vacancy_commit_v2(uuid,uuid,bigint,jsonb,uuid,jsonb,jsonb) to service_role;
notify pgrst,'reload schema';
