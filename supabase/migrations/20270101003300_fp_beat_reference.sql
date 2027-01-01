create index if not exists fp_beat_reference on public.fp_beats(campaign_id,source_seq,kind) where source_seq is not null;
