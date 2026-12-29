-- The existing arcade owns admission, replay leases, verified receipts, RLS,
-- per-club boards and expiry. No device bests are imported or awarded.
begin;

insert into public.arcade_rulesets(game_key,ruleset_version,asset_slug,is_current,tick_rate,max_ticks)
values ('tiltworks-switchyard-13','switchyard-13-v2','dh-pinball',true,240,432000)
on conflict (game_key,ruleset_version) do nothing;

insert into public.dh_feat_catalog
select * from jsonb_populate_recordset(null::public.dh_feat_catalog,$tiltworks$
[
  {"key":"tiltworks_best","category":"tiltworks","title":"Station Record","description":"Set a high score in a verified three-ball game on Switchyard 13.","thresholds":[25000,75000,150000,300000,600000],"points":[5,10,15,25,40],"kind":"mastery","unit":"count","sort_order":175},
  {"key":"tiltworks_super","category":"tiltworks","title":"Midnight Express","description":"Collect both route jackpots, shoot Station 13 for Super and finish a verified game.","thresholds":[1],"points":[40],"kind":"mastery","unit":"count","sort_order":176}
]
$tiltworks$::jsonb) on conflict (key) do nothing;

-- Extend the previous collectors without replacing other games' qualifying
-- rules. Fail the transaction if a newer collector changed a required anchor.
do $extend$
declare
  change record;
  def text;
begin
  for change in select * from (values
    ('public.dh_feat_arcade_runs(uuid)'::regprocedure,
      $a$r.game_key in ('chain-rattle','bellwake','riftwatch')$a$,
      $a$r.game_key in ('chain-rattle','bellwake','riftwatch','tiltworks-switchyard-13')$a$),
    ('public.dh_feat_arcade_metrics(uuid)'::regprocedure,
      $a$'riftwatch_kills',coalesce$a$,
      $a$'tiltworks_best',coalesce(max(score) filter(where game='tiltworks-switchyard-13'),0),
      -- The arcade's second integer counter holds the server's Super flag.
      'tiltworks_super',coalesce(max(kills) filter(where game='tiltworks-switchyard-13' and kills=1),0),
      'riftwatch_kills',coalesce$a$),
    ('public.dh_feat_arcade_days(uuid)'::regprocedure,
      $a$(game='chain-rattle' and score>0)$a$,
      $a$(game in ('chain-rattle','tiltworks-switchyard-13') and score>0)$a$),
    ('public.dh_feat_metrics(uuid)'::regprocedure,
      $a$'bellwake','chain_rattle','riftwatch','chat','everlist'$a$,
      $a$'bellwake','chain_rattle','riftwatch','chat','everlist','tiltworks'$a$)
    ) as changes(procedure_id,anchor,replacement)
  loop
    def := pg_get_functiondef(change.procedure_id);
    if strpos(def, change.replacement)>0 then continue; end if;
    if strpos(def, change.anchor)=0 then raise exception 'Check the current DH Score collector %',change.procedure_id; end if;
    execute replace(def,change.anchor,change.replacement);
  end loop;
end
$extend$;

drop trigger if exists dh_feat_tiltworks_settled on public.arcade_run_sessions;
create trigger dh_feat_tiltworks_settled after update of status on public.arcade_run_sessions
for each row when (new.status='verified' and old.status<>'verified' and new.game_key='tiltworks-switchyard-13')
execute function public.dh_feat_arcade_changed();

commit;
