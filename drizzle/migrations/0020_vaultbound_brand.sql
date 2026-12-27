-- Rebrand the existing game. Keep its asset ID, slug, installations, feat keys and scores intact.
update public.platform_assets
set name = 'Vaultbound',
    short_description = 'Crack 60 vaults and collect the 12 relics inside.',
    full_description = 'Trace a path in gold, turn brass dials and light the lanterns. Open three locks for a daily treasure, or build a lock for friends to crack.'
where slug = 'lockbox';

update public.dh_feat_catalog
set description = 'Set a club lock on different days in Vaultbound.'
where key = 'locks_created' and category = 'lockbox';
