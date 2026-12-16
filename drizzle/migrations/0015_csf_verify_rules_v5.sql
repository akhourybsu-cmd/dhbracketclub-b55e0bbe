-- Confirm that the v5 handoff and saved-route validation were applied together.
do $verify$
begin
  if (select count(*) from information_schema.columns where table_schema='public'
      and table_name in ('csf_seasons','csf_fixtures') and column_name='rules_version'
      and column_default='5') <> 2
    or strpos(pg_get_functiondef('public.csf_valid_play(jsonb)'::regprocedure), 'savedRoute')=0
    or strpos(pg_get_functiondef('public.csf_personnel_action(uuid,uuid,text,jsonb)'::regprocedure), 'savedRoute')=0
  then raise exception 'Incomplete DH Pro 5 activation'; end if;
  if exists (select 1 from public.csf_fixtures f join public.csf_jobs j on j.fixture_id=f.id
    where j.snapshot ? 'rulesVersion' and (j.snapshot->>'rulesVersion')::integer is distinct from f.rules_version)
  then raise exception 'Call Sheet job rules differ from the scheduled fixture'; end if;
end $verify$;
