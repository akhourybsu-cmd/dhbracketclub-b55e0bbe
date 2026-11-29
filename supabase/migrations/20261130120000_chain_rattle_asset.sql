-- The club installs this cartridge through its existing game catalog.
begin;

insert into public.platform_assets (
  name, slug, category, short_description, full_description, icon_name,
  placement_area, requires_configuration, is_premium, default_configuration_json, sort_order
) values (
  'Chain Rattle', 'chain-rattle', 'games',
  'A disc golf cartridge for DH Pocket. Five throws to keep the round alive.',
  'Shape drives around orchard trees, skip across granite and putt into the chains. Each basket earns two throws. Play the daily course with your club or explore the parks in Practice.',
  'Flag', 'games', false, false, '{}'::jsonb, 50
) on conflict (slug) do update set
  name = excluded.name, category = excluded.category,
  short_description = excluded.short_description, full_description = excluded.full_description,
  icon_name = excluded.icon_name, placement_area = excluded.placement_area, updated_at = now();

commit;
