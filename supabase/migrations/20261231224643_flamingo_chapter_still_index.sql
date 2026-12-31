CREATE INDEX IF NOT EXISTS fp_chapter_still_idx ON public.narrative_messages (campaign_id, (metadata->>'number')) WHERE metadata ? 'fp' AND visibility='public' AND message_type='chapter_transition';
