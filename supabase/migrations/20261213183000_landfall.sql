-- One shared, versioned 90-day market per club. Only the authenticated Edge
-- Function's service client can read or commit the authoritative snapshot.
create table public.landfall_worlds (
  club_id uuid primary key references public.clubs(id) on delete cascade,
  rev bigint not null default 0 check (rev >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object')
);
alter table public.landfall_worlds enable row level security;
revoke all on public.landfall_worlds from public, anon, authenticated;
grant select, insert, update on public.landfall_worlds to service_role;

-- Hold this title out of the active catalog pending explicit launch approval.
-- Never install it into any club as a side effect of a migration.
insert into public.platform_assets (
  slug, name, category, placement_area, short_description, full_description,
  icon_name, is_active, is_premium, requires_configuration, default_configuration_json, sort_order
)
select
  'landfall', 'Landfall', category, placement_area, 'Build a property empire across 24 regions.',
  'Compete for land, develop neighborhoods and finance public works in a shared 90-day season.',
  'Map', false, false, false, '{}', sort_order + 1
from public.platform_assets where slug = 'vacancy'
on conflict (slug) do update set is_active = false;

do $$
begin
  if not exists (select from public.platform_assets where slug = 'landfall' and not is_active) then
    raise exception 'Landfall needs the Vacancy catalog template and an inactive asset';
  end if;
end $$;
