-- Production writes 'complete'. Older fixtures and imports used 'completed'.
-- Use the same distinct public field for the five original draft goals,
-- both new format goals, Club Regular and All-Rounder.
create or replace function public.dh_feat_draft_finishes(p_user uuid)
returns table(id uuid, draft_format text, num_rounds int, is_live boolean, rank int,
              players bigint, ratings jsonb, finished_at timestamptz)
language sql stable security definer set search_path='' as $$
  select d.id, d.draft_format::text, d.num_rounds::int, d.is_live, r.rank::int,
    (select count(distinct other.user_id) from public.draft_results other where other.draft_id=d.id
      and public.dh_public_member(other.user_id)),
    case when jsonb_typeof(r.pick_ratings)='array' then r.pick_ratings else '[]'::jsonb end, r.created_at
  from public.draft_results r join public.drafts d on d.id=r.draft_id
  where r.user_id=p_user and d.status in ('complete','completed')
    and public.dh_feat_public_source(p_user,d.club_id)
$$;
revoke all on function public.dh_feat_draft_finishes(uuid) from public,anon,authenticated;

-- One row per finished attempt, across every eligible club. Counts and
-- best scores cannot be summed per club (a rival may play in several).
create or replace function public.dh_feat_competition_metrics(p_user uuid)
returns jsonb language sql stable security definer set search_path = '' as $$
with matches as (
  select c.id,c.game_key,c.winner_id,a.total_score,
    case when c.challenger_id=p_user then c.recipient_id else c.challenger_id end rival,
    cs.status,cs.guess_count,other.status opponent_status
  from public.showdown_attempts a
  join public.showdown_challenges c on c.id=a.challenge_id
  left join public.showdown_cipher_states cs on cs.challenge_id=c.id and cs.user_id=p_user
  left join public.showdown_cipher_states other on other.challenge_id=c.id
    and other.user_id=case when c.challenger_id=p_user then c.recipient_id else c.challenger_id end
  where a.user_id=p_user and a.finished_at is not null and c.status='completed' and c.completed_at is not null
    and p_user in (c.challenger_id,c.recipient_id)
    and public.showdown_member_valid(c.club_id,p_user)
    and public.dh_feat_public_source(p_user,c.club_id)
    and public.dh_public_member(c.challenger_id) and public.dh_public_member(c.recipient_id)
    and case when c.game_key='cipher_duel' then cs.guess_count>=1
      and cs.status in ('solved','exhausted','surrendered') and other.status in ('solved','exhausted','surrendered')
      else a.total_score>0 end
), rounds as (
  select m.game_key,s.solved,s.skipped,s.rotations,r.minimum_rotations,s.correct_count,s.perfect
  from matches m join public.showdown_round_states s on s.challenge_id=m.id and s.user_id=p_user and s.submitted
  join public.showdown_challenge_rounds r on r.challenge_id=m.id and r.round_number=s.round_number
), qualified as (
  select * from public.dh_feat_draft_finishes(p_user) where players>=3
)
select case when not public.dh_public_member(p_user) then '{}'::jsonb else
  (select jsonb_build_object(
    'showdown_matches',count(*),'showdown_wins',count(*) filter(where winner_id=p_user),
    'showdown_rivals',count(distinct rival),
    'showdown_prism_best',coalesce(max(total_score) filter(where game_key='prism_break'),0),
    'showdown_afterimage_best',coalesce(max(total_score) filter(where game_key='afterimage'),0)
  ) from matches) ||
  (select jsonb_build_object(
    'showdown_prism_solved',count(*) filter(where game_key='prism_break' and solved and not skipped),
    'showdown_prism_optimal',count(*) filter(where game_key='prism_break' and solved and not skipped and rotations=minimum_rotations),
    'showdown_afterimage_placed',coalesce(sum(correct_count) filter(where game_key='afterimage'),0),
    'showdown_afterimage_perfect',count(*) filter(where game_key='afterimage' and perfect)
  ) from rounds) ||
  (select jsonb_build_object(
    'showdown_cipher_first_break',count(*) filter(where winner_id=p_user),
    'showdown_cipher_code_cracker',count(*) filter(where status='solved' and guess_count<=4),
    'showdown_cipher_master_decoder',count(*) filter(where status='solved' and guess_count<=3),
    'showdown_cipher_unbreakable',count(*) filter(where winner_id=p_user and status='solved' and opponent_status in ('exhausted','surrendered')),
    'showdown_cipher_rivalry',coalesce((select max(n) from (select count(*) n from matches where game_key='cipher_duel' group by rival) pairs),0),
    'showdown_cipher_perfect_read',count(*) filter(where status='solved' and guess_count=1)
  ) from matches where game_key='cipher_duel') ||
  (select jsonb_build_object(
    'drafts_completed',count(distinct q.id),
    'draft_wins',count(distinct q.id) filter(where q.rank=1),
    'draft_podiums',count(distinct q.id) filter(where q.rank between 1 and 3 and q.players>=4),
    'draft_rated_picks',coalesce(sum(jsonb_array_length(q.ratings)),0),
    'draft_perfect_boards',count(distinct q.id) filter(where jsonb_array_length(q.ratings)>=4 and not exists
      (select from jsonb_array_elements(q.ratings) x where public.dh_feat_number(x->>'score')<8)),
    'draft_lineups',count(distinct q.id) filter(where q.draft_format='lineup' and q.players>=3 and q.num_rounds>0
      and q.num_rounds=(select count(distinct p.lineup_slot_id) from public.draft_picks p where p.draft_id=q.id and p.user_id=p_user)),
    'draft_live_podiums',count(distinct q.id) filter(where q.is_live and q.players>=4 and q.rank between 1 and 3)
  ) from qualified q)
end
$$;
revoke all on function public.dh_feat_competition_metrics(uuid) from public,anon,authenticated;
