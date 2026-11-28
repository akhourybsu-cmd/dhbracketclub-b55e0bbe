-- Register the Camera Two opening for opt-in club installation.
begin;

insert into public.platform_assets (
  name, slug, category, short_description, full_description, icon_name,
  placement_area, requires_configuration, is_premium, default_configuration_json, sort_order
) values (
  'Dead Air', 'dead-air', 'games', 'Tune between 1986 and 2026 to find the sign-off master.',
  'Play Camera Two, the opening of Dead Air, on DH Pocket. As archivist Nell Ward, tune between Studio A in 2026 and 1986, cross the studio, and recover the station’s sign-off master. Includes touch and keyboard controls, optional cue assist, and checkpoints on this device.',
  'Gamepad2', 'games', false, false, '{}'::jsonb, 49
) on conflict (slug) do update set
  name = excluded.name,
  category = excluded.category,
  short_description = excluded.short_description,
  full_description = excluded.full_description,
  icon_name = excluded.icon_name,
  placement_area = excluded.placement_area,
  updated_at = now();

commit;
