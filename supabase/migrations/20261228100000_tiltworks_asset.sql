-- Each club chooses whether to install Tiltworks. Local scores have no shared tables.
insert into public.platform_assets (
  name, slug, category, short_description, full_description, icon_name,
  placement_area, requires_configuration, is_premium, default_configuration_json, sort_order
) values (
  'Tiltworks', 'dh-pinball', 'games',
  'Play Switchyard 13 pinball.',
  'Light the ramp and the orbit, then shoot Station 13 for Midnight Multiball. Learn the shots in Practice or play three balls to beat your best on this device.',
  'Orbit', 'games', false, false, '{}'::jsonb, 98
)
on conflict (slug) do nothing;
