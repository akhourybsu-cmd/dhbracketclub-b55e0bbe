-- Deploy and probe the four-version worker before making DH Pro 4 eligible.
begin;
-- Both the deadline scheduler and a coach locking a sheet acquire the season first.
lock table public.csf_seasons in exclusive mode;
alter table public.csf_fixtures
  drop constraint csf_fixtures_rules_version_check,
  add constraint csf_fixtures_rules_version_check check (rules_version in (1, 2, 3, 4)),
  alter column rules_version set default 4;
alter table public.csf_seasons alter column rules_version set default 4;

update public.csf_fixtures f set rules_version=4
where f.status='scheduled'
  and not exists (select 1 from public.csf_plans p where p.fixture_id=f.id and (p.locked or p.frozen is not null))
  and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id);
-- The public template projection is a whitelist. Carry the boolean pin across
-- sharing without copying any private assignment annotations into the library.
do $migration$
declare
  routine text := pg_get_functiondef('public.csf_personnel_action(uuid,uuid,text,jsonb)'::regprocedure);
  old_projection constant text := $old$('slot','task','x','y','depth','breakX','read')) order by ord$old$;
  shared_projection constant text := $new$('slot','task','x','y','depth','breakX','read')) || case
    when a->'customDuty' = 'true'::jsonb then '{"customDuty":true}'::jsonb else '{}'::jsonb end order by ord$new$;
begin
  if strpos(routine, old_projection) = 0 then
    raise exception 'Unexpected football template projection; review its current whitelist before applying DH Pro 4.';
  end if;
  execute replace(routine, old_projection, shared_projection);
end $migration$;
commit;
