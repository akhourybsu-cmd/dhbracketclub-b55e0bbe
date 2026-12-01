-- Official film is append-only. Stored procedures separate public evidence,
-- each coach's actual calls, and the versioned simulator checkpoint.
begin;

create table public.csf_film_chunks (
  fixture_id uuid not null references public.csf_fixtures on delete cascade,
  chunk integer not null check (chunk >= 0),
  first_seq integer not null check (first_seq > 0),
  last_seq integer not null check (last_seq >= first_seq),
  events jsonb not null check (jsonb_typeof(events) = 'array'),
  home_trace jsonb not null check (jsonb_typeof(home_trace) = 'array'),
  away_trace jsonb not null check (jsonb_typeof(away_trace) = 'array'),
  primary key (fixture_id, chunk),
  unique (fixture_id, first_seq)
);
alter table public.csf_film_chunks enable row level security;
revoke all on public.csf_film_chunks from public, anon, authenticated;
grant select on public.csf_film_chunks to service_role;

alter table public.csf_jobs
  add column film_names jsonb,
  add column last_error text,
  add column ready_at timestamptz not null default now(),
  add column failures integer not null default 0 check (failures >= 0);
create index csf_ready_jobs on public.csf_jobs(ready_at, fixture_id);

create function public.csf_claim_job(p_fixture_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare j public.csf_jobs;
begin
  select q.* into j from public.csf_jobs q
  join public.csf_fixtures f on f.id=q.fixture_id
  join public.csf_seasons s on s.id=f.season_id
  where f.status='queued' and s.status='active' and public.csf_installed(s.club_id)
    and (p_fixture_id is null or q.fixture_id=p_fixture_id)
    and (q.lease is null or q.leased_until <= clock_timestamp())
    and q.ready_at <= statement_timestamp()
  order by q.ready_at, q.fixture_id limit 1 for update of q skip locked;
  if not found then return null; end if;
  update public.csf_jobs set lease=gen_random_uuid(), leased_until=clock_timestamp()+interval '90 seconds'
   where fixture_id=j.fixture_id returning * into j;
  return jsonb_build_object('fixtureId',j.fixture_id,'token',j.lease,'seed',j.seed,
     'input',j.snapshot,'state',j.checkpoint,'chunk',j.next_chunk);
end $$;

create function public.csf_retry_job(p_fixture_id uuid, p_token uuid, p_code text default 'simulation')
returns void language sql security definer set search_path = public, pg_temp as $$
  update public.csf_jobs set failures=least(failures+1,16),lease=null,leased_until=null,
    last_error=case when p_code in ('snapshot','simulation','credits','storage') then p_code else 'simulation' end,
    ready_at=clock_timestamp()+make_interval(secs=>least(900, 15 * (1 << least(failures,6))))
  where fixture_id=p_fixture_id and lease=p_token;
$$;

create function public.csf_recover(p_club uuid,p_fixture uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare s public.csf_seasons;
begin
  if not public.csf_can_access(p_club) or not public.is_club_manager(auth.uid(),p_club) then
    raise exception 'League commissioner required' using errcode='42501'; end if;
  select se.* into s from public.csf_seasons se join public.csf_fixtures f on f.season_id=se.id
    where f.id=p_fixture and f.status='queued' and se.status='active' and se.club_id=p_club for update of se;
  if not found then raise exception 'Fixture unavailable'; end if;
  update public.csf_jobs set lease=null, leased_until=null, ready_at=clock_timestamp(), failures=0,last_error=null
    where fixture_id=p_fixture and ((lease is not null and leased_until<=clock_timestamp())
      or (lease is null and failures>0 and ready_at>clock_timestamp()));
  if not found then return false; end if;
  insert into public.csf_audit(season_id,actor,action,reason)
    values(s.id,auth.uid(),'recover','Resumed fixture '||p_fixture||' from its last committed drive.');
  return true;
end $$;
revoke all on function public.csf_recover(uuid,uuid) from public,anon,authenticated;
grant execute on function public.csf_recover(uuid,uuid) to authenticated;

-- Only previously committed snaps are included. Omit bulky animation paths.
-- The worker rebuilds the official book from credits, without rerunning plays.
create function public.csf_evidence(p_fixture_id uuid)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce((select jsonb_agg((e.play - 'actors' - 'ball') ||
      jsonb_build_object('privateTrace',jsonb_build_object('home',c.home_trace->((e.idx-1)::int)->'trace',
        'away',c.away_trace->((e.idx-1)::int)->'trace')) order by c.chunk,e.idx)
    from public.csf_film_chunks c cross join lateral jsonb_array_elements(c.events)
        with ordinality as e(play,idx) where c.fixture_id=p_fixture_id),'[]'::jsonb);
$$;
revoke all on function public.csf_evidence(uuid) from public,anon,authenticated;

create function public.csf_report_source(p_fixture_id uuid,p_token uuid)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
begin
  -- The last drive includes a scorebook rebuild. Heartbeat before returning
  -- its evidence, and never renew an expired or superseded claim.
  update public.csf_jobs set leased_until=clock_timestamp()+interval '90 seconds'
    where fixture_id=p_fixture_id and lease=p_token and leased_until>clock_timestamp();
  if not found then raise exception 'Lease expired'; end if;
  return public.csf_evidence(p_fixture_id);
end $$;

create function public.csf_rebuild_source(p_fixture uuid)
returns jsonb language sql stable security definer set search_path=public,pg_temp as $$
  select jsonb_build_object('input',j.snapshot,'state',j.checkpoint,'events',public.csf_evidence(f.id))
   from public.csf_fixtures f join public.csf_jobs j on j.fixture_id=f.id
   where f.id=p_fixture and f.status='final' and not f.forfeit and j.checkpoint->>'phase'='final';
$$;
create function public.csf_restore_reports(p_fixture uuid,p_count int,p_packet jsonb)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
declare f public.csf_fixtures;
begin
  select * into f from public.csf_fixtures where id=p_fixture and status='final' and not forfeit for update;
  if not found or (select max(last_seq) from public.csf_film_chunks where fixture_id=f.id) is distinct from p_count
    or f.home_score is distinct from (p_packet#>>'{summary,score,home}')::integer
    or f.away_score is distinct from (p_packet#>>'{summary,score,away}')::integer then raise exception 'Archived evidence mismatch'; end if;
  insert into public.csf_reports(fixture_id,team_id,data)
    values (f.id,f.home_id,p_packet->'home'),(f.id,f.away_id,p_packet->'away')
    on conflict(fixture_id,team_id) do update set data=excluded.data;
  update public.csf_fixtures set summary=p_packet->'summary' where id=f.id;
  return true;
end $$;
revoke all on function public.csf_rebuild_source(uuid), public.csf_restore_reports(uuid,int,jsonb) from public,anon,authenticated;
grant execute on function public.csf_rebuild_source(uuid), public.csf_restore_reports(uuid,int,jsonb) to service_role;

create function public.csf_store_chunk(p_fixture_id uuid,p_token uuid,p_before integer,
   p_state jsonb,p_events jsonb,p_final jsonb default null,p_names jsonb default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare
  j public.csf_jobs;
  s public.csf_seasons;
  f public.csf_fixtures;
  n integer; first_seq integer; last_seq integer;
  visible jsonb; home_private jsonb; away_private jsonb;
begin
  -- The league finalizer and the commissioner both acquire season first.
  select se.* into s from public.csf_seasons se join public.csf_fixtures fi on fi.season_id=se.id
    where fi.id=p_fixture_id for update of se;
  select * into f from public.csf_fixtures where id=p_fixture_id for update;
  select * into j from public.csf_jobs where fixture_id=p_fixture_id for update;
  if not found or f.status<>'queued' or s.status<>'active' or not public.csf_installed(s.club_id)
    or j.lease is distinct from p_token or p_token is null or j.next_chunk<>p_before
    or j.leased_until<=clock_timestamp() then return false; end if;
  perform 1 from public.club_installed_assets i join public.platform_assets a on a.id=i.asset_id
    where i.club_id=s.club_id and a.slug='call-sheet-football' and a.is_active and i.enabled and i.visible_to_members for share of i,a;
  if not found then return false; end if;
  n:=jsonb_array_length(p_events);
  if n is null or n not between 1 and 32 then raise exception 'Invalid play packet'; end if;
  first_seq:=coalesce((j.checkpoint->>'seq')::int,0)+1;
  last_seq:=first_seq+n-1;
  if (p_state->>'seq')::int is distinct from last_seq or exists (
    select 1 from jsonb_array_elements(p_events) with ordinality e(play,idx)
    where (play->>'seq')::int is distinct from first_seq+idx-1
      or play->>'gameId' is distinct from p_fixture_id::text
      or play->>'id' is distinct from (p_fixture_id::text||':'||(first_seq+idx-1)::text)
      or play->'version' is distinct from '1'::jsonb
      or jsonb_typeof(play->'credits') is distinct from 'array'
      or jsonb_typeof(play->'before') is distinct from 'object'
      or jsonb_typeof(play->'after') is distinct from 'object'
      or jsonb_typeof(play->'privateTrace') is distinct from 'object'
      or (idx>1 and play->'before' is distinct from p_events->((idx-2)::int)->'after'))
    then raise exception 'Noncontiguous play packet'; end if;
  if (j.checkpoint is not null and not j.checkpoint @> (p_events->0->'before'))
    or not p_state @> (p_events->(n-1)->'after') then raise exception 'Checkpoint and film disagree'; end if;
  if (p_state->>'phase'='final') is distinct from (p_final is not null) then raise exception 'Invalid final checkpoint'; end if;
  select jsonb_agg(play-'privateTrace' order by idx),
    jsonb_agg(jsonb_build_object('seq',play->'seq','trace',play#>'{privateTrace,home}') order by idx),
    jsonb_agg(jsonb_build_object('seq',play->'seq','trace',play#>'{privateTrace,away}') order by idx)
    into visible,home_private,away_private
    from jsonb_array_elements(p_events) with ordinality e(play,idx);
  insert into public.csf_film_chunks values (p_fixture_id,p_before,first_seq,last_seq,visible,home_private,away_private);
  update public.csf_jobs set lease=null,leased_until=null,next_chunk=p_before+1,checkpoint=p_state,
      failures=0,last_error=null,ready_at=case when p_final is not null then 'infinity'::timestamptz else clock_timestamp() end,film_names=coalesce(film_names,p_names) where fixture_id=p_fixture_id;
  if p_final is not null then
    if p_final#>>'{summary,score,home}' is distinct from p_state#>>'{score,home}'
      or p_final#>>'{summary,score,away}' is distinct from p_state#>>'{score,away}' then raise exception 'Scorebook mismatch'; end if;
    perform public.csf_finalize(p_fixture_id,(p_state#>>'{score,home}')::int,(p_state#>>'{score,away}')::int,
       p_final->'summary',p_final->'home',p_final->'away');
  end if;
  return true;
end $$;

create function public.csf_film_team(p_team uuid,p_identity jsonb,p_names jsonb)
returns jsonb language sql immutable set search_path=public,pg_temp as $$
  select jsonb_build_object('id',p_team,'name',concat_ws(' ',nullif(p_identity->>'city',''),p_identity->>'name'),'abbreviation',p_identity->>'abbr',
    'color',p_identity->>'color','venue',p_identity->>'stadium','players',coalesce(p_names, '{}'::jsonb),
    'awayColor',p_identity->>'awayColor','fieldMark',p_identity->>'fieldMark','numberStyle',p_identity->>'numberStyle',
    'helmetStripe',p_identity->>'helmetStripe','crest',p_identity->>'crest','crestFrame',p_identity->>'crestFrame',
    'crestPattern',p_identity->>'crestPattern','crestPath',p_identity->>'crestPath');
$$;
revoke all on function public.csf_film_team(uuid,jsonb,jsonb) from public,anon,authenticated;

create function public.csf_film(p_club uuid,p_fixture uuid,p_chunk int default 0)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare
  f public.csf_fixtures;
  s public.csf_seasons;
  own_team uuid;
  n integer; total integer; batch public.csf_film_chunks;
  published boolean; home jsonb; away jsonb; side text; book jsonb; designs jsonb;
begin
  if not public.csf_can_access(p_club) then raise exception 'Football unavailable'; end if;
  select * into f from public.csf_fixtures where id=p_fixture;
  select * into s from public.csf_seasons where id=f.season_id and club_id=p_club;
  if not found or p_chunk is null or p_chunk<0 then raise exception 'Film unavailable'; end if;
  select team_id into own_team from public.csf_entries where season_id=s.id and coach_id=auth.uid()
      and team_id in(f.home_id,f.away_id);
  published:=f.status='final' and (s.week>f.week or s.status='archived');
  if not published and own_team is null then raise exception 'Film is available after week settlement'; end if;
  select count(*),coalesce(max(last_seq),0) into n,total from public.csf_film_chunks where fixture_id=f.id;
  if p_chunk>0 and p_chunk>=n then raise exception 'Film packet is unavailable'; end if;
  select * into batch from public.csf_film_chunks where fixture_id=f.id and chunk=p_chunk;
  select public.csf_film_team(f.home_id,coalesce(j.snapshot->'home',h.identity),j.film_names->'home'),
         public.csf_film_team(f.away_id,coalesce(j.snapshot->'away',a.identity),j.film_names->'away') into home,away
    from public.csf_entries h join public.csf_entries a on a.season_id=h.season_id and a.team_id=f.away_id
    left join public.csf_jobs j on j.fixture_id=f.id where h.season_id=s.id and h.team_id=f.home_id;
  if p_chunk=0 and own_team is not null then
    side:=case when own_team=f.home_id then 'home' else 'away' end;
    select snapshot->side->'book' into book from public.csf_jobs where fixture_id=f.id;
    select jsonb_object_agg(p->>'id',p)
      into designs from jsonb_array_elements(book->'plays') p where p->>'id' in(
        select t#>>'{trace,callId}' from public.csf_film_chunks c cross join lateral
          jsonb_array_elements(case when side='home' then c.home_trace else c.away_trace end) t where c.fixture_id=f.id);
  end if;
  return jsonb_build_object('fixtureId',f.id,'home',home,'away',away,'designs',coalesce(designs,'{}'::jsonb),
    'starterVersion',case when book='{}'::jsonb then 1 end,'chunk',p_chunk,'chunks',n,'totalEvents',total,
    'events',coalesce(batch.events,'[]'::jsonb),'nextChunk',case when p_chunk+1<n then p_chunk+1 end,
    'overlay',coalesce(case when own_team=f.home_id then batch.home_trace when own_team=f.away_id then batch.away_trace end,'[]'::jsonb),
    'report',(select data from public.csf_reports where fixture_id=f.id and team_id=own_team),
    'summary',case when f.status='final' then f.summary end,'published',published);
end $$;

alter table public.notification_preferences add column call_sheet boolean not null default true;

-- Week settlement and a member-visible notification are separate durable
-- transitions. Fanout, retries and a dismissed inbox item cannot redeliver it.
create table public.csf_notice_outbox (
  season_id uuid not null references public.csf_seasons,
  week int not null, team_id uuid not null, kind text not null check(kind in('report','playoff','reminder')),
  recipient uuid not null references public.profiles,
  fixture_id uuid references public.csf_fixtures,
  created_at timestamptz not null default now(), consumed_at timestamptz,
  primary key(season_id,week,team_id,kind),
  foreign key (season_id,team_id) references public.csf_entries
);
create index csf_pending_notices on public.csf_notice_outbox(created_at) where consumed_at is null;
alter table public.csf_notice_outbox enable row level security;
revoke all on public.csf_notice_outbox from public,anon,authenticated;

create function public.csf_queue_week_receipts()
returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into public.csf_notice_outbox(season_id,week,team_id,kind,recipient,fixture_id)
    select new.season_id,new.week,e.team_id,'report',e.coach_id,f.id
    from public.csf_entries e left join public.csf_fixtures f on f.season_id=e.season_id and f.week=new.week
      and e.team_id in(f.home_id,f.away_id)
    where e.season_id=new.season_id and e.coach_id is not null on conflict do nothing;
  return new;
end $$;
create trigger csf_publish_week_receipts after insert on public.csf_weeks
  for each row execute function public.csf_queue_week_receipts();

create function public.csf_deliver_notices()
returns integer language plpgsql security definer set search_path=public,pg_temp as $$
declare delivery record; count_sent int:=0; link text; label text; detail text;
begin
  insert into public.csf_notice_outbox(season_id,week,team_id,kind,recipient,fixture_id)
  select s.id,s.week,e.team_id,options.kind,e.coach_id,f.id
  from public.csf_seasons s join public.csf_fixtures f on f.season_id=s.id and f.week=s.week
  join public.csf_entries e on e.season_id=s.id and e.team_id in(f.home_id,f.away_id)
  left join public.csf_plans p on p.fixture_id=f.id and p.team_id=e.team_id
  cross join (values('playoff'),('reminder')) options(kind)
  where s.status='active' and f.status='scheduled' and e.coach_id is not null and not coalesce(p.locked,false)
    and public.csf_installed(s.club_id)
    and ((options.kind='playoff' and f.stage<>'regular') or (options.kind='reminder'
      and s.due_at>clock_timestamp() and s.due_at<=clock_timestamp()+interval '12 hours'))
  on conflict do nothing;

  for delivery in
    select o.*,s.club_id from public.csf_notice_outbox o join public.csf_seasons s on s.id=o.season_id
    where o.consumed_at is null order by o.created_at limit 100 for update of o skip locked
  loop
    update public.csf_notice_outbox set consumed_at=clock_timestamp()
      where season_id=delivery.season_id and week=delivery.week and team_id=delivery.team_id and kind=delivery.kind;
    if not public.csf_installed(delivery.club_id) or not public.dh_public_member(delivery.recipient)
      or not exists(select 1 from public.csf_entries e join public.club_members m on m.user_id=e.coach_id
        where e.season_id=delivery.season_id and e.team_id=delivery.team_id and e.coach_id=delivery.recipient and m.club_id=delivery.club_id)
      or not coalesce((select call_sheet from public.notification_preferences where user_id=delivery.recipient),true)
      then continue; end if;
    if delivery.kind<>'report' and not exists(select 1 from public.csf_fixtures f join public.csf_seasons s on s.id=f.season_id
        left join public.csf_plans p on p.fixture_id=f.id and p.team_id=delivery.team_id where f.id=delivery.fixture_id
        and f.status='scheduled' and not coalesce(p.locked,false) and s.status='active' and s.week=f.week) then continue; end if;
    link:='/call-sheet?club='||delivery.club_id||'&season='||delivery.season_id||'&week='||delivery.week
      ||coalesce('&fixture='||delivery.fixture_id,'');
    if delivery.kind='report' then
      label:='Week '||delivery.week||' report'; link:=link||'&view=report';
      detail:=case when delivery.fixture_id is null then 'Your bye-week review and league digest are ready.'
        else 'Open your coaching packet and the league digest.' end;
    else
      label:=case when delivery.kind='playoff' then 'Your playoff matchup is ready' else 'Your game plan is due soon' end;
      link:=link||'&view=plan';detail:='Review your call sheet for Week '||delivery.week||'.';
    end if;
    insert into public.notifications(user_id,club_id,type,title,body,url)
       values(delivery.recipient,delivery.club_id,'call_sheet',label,detail,link);
    count_sent:=count_sent+1;
  end loop;
  return count_sent;
end $$;
revoke all on function public.csf_queue_week_receipts(),public.csf_deliver_notices() from public,anon,authenticated;
grant execute on function public.csf_deliver_notices() to service_role;

-- pg_net queues only a short-lived, single-use wake ticket. The database
-- service key never enters the HTTP request queue or a stored cron command.
create table public.csf_worker_wake (
  singleton boolean primary key default true check(singleton),
  ticket uuid not null,
  expires_at timestamptz not null
);
alter table public.csf_worker_wake enable row level security;
revoke all on public.csf_worker_wake from public,anon,authenticated;
create function public.csf_redeem_wake(p_ticket uuid)
returns boolean language plpgsql security definer set search_path=public,pg_temp as $$
begin
  delete from public.csf_worker_wake where ticket=p_ticket and expires_at>clock_timestamp();
  return found;
end $$;
revoke all on function public.csf_redeem_wake(uuid) from public,anon,authenticated;
grant execute on function public.csf_redeem_wake(uuid) to service_role;

create function public.csf_wake_worker()
returns void language plpgsql security definer set search_path = public, pg_temp as $$
declare origin text; wake_ticket uuid;
begin
  perform public.csf_tick();
  perform public.csf_deliver_notices();
  if not exists(select 1 from public.csf_jobs q join public.csf_fixtures f on f.id=q.fixture_id
     join public.csf_seasons s on s.id=f.season_id where f.status='queued' and s.status='active'
     and public.csf_installed(s.club_id) and q.ready_at<=statement_timestamp()
     and (q.lease is null or q.leased_until<=clock_timestamp())) then return; end if;
  if to_regclass('vault.decrypted_secrets') is null then
    raise warning 'Call Sheet project URL unavailable in Vault'; return;
  end if;
  select decrypted_secret into origin from vault.decrypted_secrets where name='SUPABASE_URL' limit 1;
  if nullif(origin,'') is null then
    raise warning 'Call Sheet project URL unavailable in Vault'; return;
  end if;
  wake_ticket:=gen_random_uuid();
  insert into public.csf_worker_wake(singleton,ticket,expires_at) values(true,wake_ticket,clock_timestamp()+interval '1 minute')
     on conflict(singleton) do update set ticket=excluded.ticket,expires_at=excluded.expires_at;
  begin
    perform net.http_post(url:=rtrim(origin,'/')||'/functions/v1/call-sheet-worker',
      headers:=jsonb_build_object('Content-Type','application/json','x-csf-wake',wake_ticket),
      body:='{}'::jsonb,timeout_milliseconds:=30000);
  exception when others then
    -- Keep deadline locks and the durable inbox delivery from this tick.
    raise warning 'Call Sheet wake dispatch deferred (%)',SQLSTATE;
  end;
end $$;

revoke all on function public.csf_claim_job(uuid),public.csf_retry_job(uuid,uuid,text),public.csf_report_source(uuid,uuid),
 public.csf_store_chunk(uuid,uuid,integer,jsonb,jsonb,jsonb,jsonb),public.csf_wake_worker(),public.csf_film(uuid,uuid,integer)
 from public,anon,authenticated;
grant execute on function public.csf_claim_job(uuid),public.csf_retry_job(uuid,uuid,text),public.csf_report_source(uuid,uuid),
 public.csf_store_chunk(uuid,uuid,integer,jsonb,jsonb,jsonb,jsonb),public.csf_wake_worker() to service_role;
grant execute on function public.csf_film(uuid,uuid,integer) to authenticated;

select cron.schedule('call-sheet-worker','* * * * *','select public.csf_wake_worker()');
commit;
