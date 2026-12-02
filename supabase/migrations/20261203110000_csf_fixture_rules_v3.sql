-- Deploy the v1/v2/v3 worker before enabling new competitive rulings.
begin;
-- League actions and the deadline scheduler lock the season before a fixture.
-- Wait for any locking coach before deciding which fixtures may use new rules.
lock table public.csf_seasons in exclusive mode;
alter table public.csf_fixtures
  drop constraint csf_fixtures_rules_version_check,
  add constraint csf_fixtures_rules_version_check check (rules_version in (1, 2, 3)),
  alter column rules_version set default 3;
alter table public.csf_seasons alter column rules_version set default 3;

update public.csf_fixtures f set rules_version=3
where f.status='scheduled'
  and not exists (select 1 from public.csf_plans p where p.fixture_id=f.id and (p.locked or p.frozen is not null))
  and not exists (select 1 from public.csf_jobs j where j.fixture_id=f.id);
commit;
