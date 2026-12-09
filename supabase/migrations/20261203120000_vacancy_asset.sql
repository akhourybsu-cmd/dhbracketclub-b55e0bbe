-- Register the sample in the catalog. Each club controls installation and visibility.
insert into public.platform_assets (
  name, slug, category, short_description, full_description, icon_name,
  placement_area, requires_configuration, is_premium, default_configuration_json, sort_order
) values (
  'Vacancy', 'vacancy', 'games',
  'Build a home together in a roadside motel after the blackout.',
  'Create a survivor, care for the motel and sign up for timed expeditions with your club. Shared supplies keep the colony running. Recover equipment and read the report when your crew returns.',
  'Shield', 'games', false, false, '{}'::jsonb, 95
)
on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  short_description = excluded.short_description,
  full_description = excluded.full_description,
  icon_name = excluded.icon_name,
  placement_area = excluded.placement_area,
  updated_at = now();
