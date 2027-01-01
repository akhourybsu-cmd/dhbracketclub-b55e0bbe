-- One read-only Home cue. Keep briefs, held cards, drafts and read receipts at the table.
create or replace function public.fp_home_turn(p_club uuid)
returns jsonb language plpgsql stable security definer set search_path='' as $$
declare
  member_id uuid := public.fp_member(p_club);
  t public.fp_tables%rowtype;
  current_scene uuid;
begin
  if member_id is null then
    raise exception 'This club does not have an open table.' using errcode='42501';
  end if;
  select ft.* into t from public.fp_tables ft
    join public.narrative_campaigns c on c.id=ft.campaign_id and c.club_id=ft.club_id
    where ft.club_id=p_club and c.status='active' and c.slug='flamingo-protocol-v1'
      and c.visibility='club_public';
  if not found then return null; end if;

  select current_scene_id into current_scene from public.narrative_campaigns where id=t.campaign_id;
  return jsonb_build_object(
    'mine',(select s.part from public.fp_seats s where s.campaign_id=t.campaign_id and s.membership=member_id),
    'reserved',(select claimed from public.fp_receipts where campaign_id=t.campaign_id
      and actor=auth.uid() and claimed is not null limit 1),
    'parts',(select jsonb_agg(jsonb_build_object('id',p->>'id','name',p->>'name') order by ord)
      from public.fp_editions e cross join lateral jsonb_array_elements(e.manuscript->'parts') with ordinality a(p,ord)
      where e.version=t.edition),
    'seats',coalesce((select jsonb_object_agg(s.part,coalesce(nullif(pr.display_name,''),'Club member'))
      from public.fp_seats s join public.club_members m on m.id=s.membership and m.club_id=p_club
      left join public.profiles pr on pr.id=m.user_id where s.campaign_id=t.campaign_id and public.dh_public_member(m.user_id)),'{}'),
    'scene',jsonb_build_object('cast',t.scene->'cast','focus',t.scene->>'focus',
      'place',t.scene->>'place','question',t.scene->>'question'),
    'last',(select jsonb_build_object('speaker',m.metadata->>'speaker','body',
        case when length(m.body)>200 then rtrim(left(m.body,199))||'…' else m.body end)
      from public.narrative_messages m
      where m.campaign_id=t.campaign_id and m.scene_id=current_scene and m.visibility='public'
        and m.metadata ? 'fp' and (m.metadata->>'seq')::int>coalesce((t.scene->>'seq')::int,0)
        and m.message_type in ('player','character_action','npc_dialogue','gm_narration','clue_discovered')
      order by m.created_at desc, (m.metadata->>'seq')::int desc limit 1)
  );
end $$;
revoke all on function public.fp_home_turn(uuid) from public, anon, authenticated;
grant execute on function public.fp_home_turn(uuid) to authenticated;
