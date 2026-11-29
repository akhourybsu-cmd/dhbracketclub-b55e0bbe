import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useClub } from '@/contexts/ClubContext';
import { QUERY_TIMEOUT_MS, withTimeout } from '@/lib/asyncGuards';
import { pickemGameIsOpen } from '../../../supabase/functions/_shared/chainGameRules';
import { ArrowRight, CheckCircle2, ShieldCheck, XCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { TeamLogo } from '@/components/pickem/TeamLogo';
import { useWeekGames } from '@/hooks/usePickem';

interface PickemShareCardProps {
  weekId: string;
  weekNumber: number;
  authorId: string;
  authorName?: string | null;
}

export function PickemShareCard({ weekId, weekNumber, authorId, authorName }: PickemShareCardProps) {
  const navigate = useNavigate();
  const { club } = useClub();
  const { user } = useAuth();
  const slate = useWeekGames(weekId);
  const card = useQuery({
    queryKey: ['nfl-share', club?.id, user?.id, weekId, weekNumber, authorId],
    enabled: !!club && !!user,
    staleTime: 30_000,
    refetchInterval: 30_000,
    queryFn: async ({ signal }) => {
      const [week, picks, tie] = await withTimeout(Promise.all([
        supabase.from('nfl_weeks').select('label,week_number,featured_game_id').eq('id', weekId).eq('week_number', weekNumber).abortSignal(signal).maybeSingle(),
        supabase.from('nfl_picks').select('game_id,picked_team_id,is_correct').eq('club_id', club!.id).eq('week_id', weekId).eq('user_id', authorId).abortSignal(signal),
        supabase.from('nfl_tiebreakers').select('predicted_total').eq('club_id', club!.id).eq('week_id', weekId).eq('user_id', authorId).abortSignal(signal).maybeSingle(),
      ]), QUERY_TIMEOUT_MS, 'Shared NFL pick card');
      if (week.error || picks.error || tie.error) throw new Error('Could not load this pick card.');
      return week.data ? { week: week.data, picks: picks.data ?? [], tiebreaker: tie.data?.predicted_total ?? null } : null;
    },
  });
  const data = card.data;
  if (!club || !user) return null;
  if (card.isLoading || slate.loading) return <div role="status" aria-label="Loading pick card" className="mt-2 h-48 max-w-[330px] motion-safe:animate-pulse rounded-lg border border-border/40 bg-secondary/40" />;
  if (card.isError || slate.error) return <div className="mt-2 flex items-center gap-3 text-sm" onClick={event => event.stopPropagation()}>
    <span>Couldn’t load pick card.</span><Button type="button" size="sm" variant="outline" onClick={() => { void card.refetch(); void slate.refetch(); }}>Retry</Button>
  </div>;
  if (!data) return null;

  const own = authorId === user.id;
  const visibleGames = new Set(slate.games.filter(game => own || !pickemGameIsOpen(game)).map(game => game.id));
  const visiblePicks = data.picks.filter(pick => visibleGames.has(pick.game_id));
  const pickMap = new Map(visiblePicks.map(pick => [pick.game_id, pick]));
  const correct = visiblePicks.filter(pick => pick.is_correct === true).length;
  const settled = visiblePicks.filter(pick => pick.is_correct !== null).length;
  const showTiebreaker = own || (data.week.featured_game_id && visibleGames.has(data.week.featured_game_id));

  return (
    <article className="mt-2 max-w-[330px] overflow-hidden rounded-lg border border-primary/30 bg-background text-foreground shadow-md" onClick={event => event.stopPropagation()}>
      <header className="border-b border-border/40 bg-primary/10 px-3.5 py-3">
        <div className="flex items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 text-[10px] font-extrabold uppercase text-primary">
            <ShieldCheck className="h-3.5 w-3.5" /> Verified Pick’em Card
          </span>
          {settled > 0 && <span className="text-[10px] font-bold tabular-nums text-muted-foreground">{correct}/{settled} correct</span>}
        </div>
        <h3 className="mt-1 text-[15px] font-extrabold">{authorName || 'Club member'} · {data.week.label}</h3>
      </header>
      <div className="divide-y divide-border/25">
        {slate.games.map(game => {
          const pick = pickMap.get(game.id);
          const selected = [game.away_team, game.home_team].find(team => team && team.id === pick?.picked_team_id);
          const concealed = !visibleGames.has(game.id);
          return (
            <div key={game.id} className="flex min-h-11 items-center gap-2 px-3 py-2">
              <span className="w-16 shrink-0 text-[10px] font-semibold text-muted-foreground">
                {game.away_team?.abbr ?? 'AWY'} @ {game.home_team?.abbr ?? 'HME'}
              </span>
              <TeamLogo team={concealed ? undefined : selected} size={24} />
              <span className="min-w-0 flex-1 truncate text-[12px] font-extrabold">{concealed ? 'Reveals at lock' : selected?.abbr ?? 'No pick'}</span>
              {pick?.is_correct === true && <CheckCircle2 className="h-4 w-4 text-primary" />}
              {pick?.is_correct === false && <XCircle className="h-4 w-4 text-destructive" />}
            </div>
          );
        })}
      </div>
      <footer className="space-y-2 border-t border-border/40 px-3 py-3">
        {showTiebreaker && data.tiebreaker !== null && <p className="text-[10px] font-semibold text-muted-foreground">Tiebreaker · {data.tiebreaker} total points</p>}
        <Button type="button" size="sm" variant="secondary" className="w-full" onClick={() => navigate(`/pickem/week/${data.week.week_number}?weekId=${encodeURIComponent(weekId)}`)}>
          View picks <ArrowRight className="ml-auto" />
        </Button>
      </footer>
    </article>
  );
}