begin;

-- One score row per verified attempt, including repeat attempts on the same course.
-- The course's pinned Eastern date survives midnight finishes and ruleset changes.
create function public.arcade_chain_collection(p_club_id uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  actor uuid := auth.uid();
begin
  if actor is null or not exists (
    select 1
    from public.arcade_rulesets r
    where r.game_key = 'chain-rattle' and r.is_current
      and public.arcade_member_eligible(actor, p_club_id, r.game_key, r.ruleset_version)
  ) then
    raise exception 'arcade_unavailable' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'userId', actor,
      'clubId', p_club_id,
      'dailyRuns', count(*),
      'dailyBaskets', coalesce(sum(s.score), 0),
      'dailyAces', coalesce(sum(s.aces), 0),
      'dailyDays', count(distinct c.course_date),
      'bestBaskets', coalesce(max(s.score), 0)
    )
    from public.arcade_scores s
    join public.arcade_run_sessions r on r.id = s.run_id and r.status = 'verified'
    join public.arcade_daily_courses c on c.id = s.challenge_id
    where s.club_id = p_club_id and s.game_key = 'chain-rattle' and s.user_id = actor
  );
end;
$$;

revoke all on function public.arcade_chain_collection(uuid) from public, anon, authenticated, service_role;
grant execute on function public.arcade_chain_collection(uuid) to authenticated;

commit;
