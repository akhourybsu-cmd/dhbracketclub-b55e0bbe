import { getArcadeLeaderboard } from '@/lib/arcade/client';
import { withTimeout, QUERY_TIMEOUT_MS } from '@/lib/asyncGuards';
import { supabase } from '@/integrations/supabase/client';
import { CABINETS } from '@/lib/tiltworks/registry';

export const discRecords: Record<string, { metric: string; detail: string }> = {
  'call-sheet-football': { metric: 'Coaching wins', detail: 'Win with a locked plan. Forfeits and automatic plans don’t count.' },
  'nexus-defense': { metric: 'Best wave', detail: 'Survive as long as you can on Frontier in Endless.' },
  'rune-delve': { metric: 'Rooms cleared', detail: 'Clear different puzzle rooms. Only clears since this board opened count.' },
  'deep-claim': { metric: 'Depth · m', detail: 'Turn on club standings in Deep Claim, then finish an exploration or extraction.' },
  vacancy: { metric: 'Puzzles solved', detail: 'Solve front desk and patch puzzles for the motel.' },
  landfall: { metric: 'Businesses built', detail: 'Build businesses across seasons. Net worth decides the season title.' },
  'dh-showdown': { metric: 'Duels won', detail: 'Win completed matches across all Showdown games.' },
  lockbox: { metric: 'Adventure stars', detail: 'Only your best star count per level counts.' },
  readshift: { metric: 'Games won', detail: 'Finish a game at the top of the final standings.' },
  'narrative-rpg': { metric: 'Story days', detail: 'Post in character in a public club campaign. Each UTC day counts once.' },
  'splendid-journey': { metric: 'Endings found', detail: 'Discover different endings with this club. Only finishes since this board opened count.' },
  'dh-pinball': { metric: 'High score', detail: 'Switchyard 13 · Best verified three-ball game. Practice stays off the board.' },
};

interface Standing {
  displayName: string;
  isMe: boolean;
  rank: number;
  score: number;
}
interface Standings {
  entries: Standing[];
  totalMembers: number;
}

function validStandings(data: unknown): data is Standings {
  const board = data as Standings | null;
  return !!board && Number.isSafeInteger(board.totalMembers) && Array.isArray(board.entries)
    && board.totalMembers >= board.entries.length
    && board.entries.every(row => row && typeof row.displayName === 'string'
      && typeof row.isMe === 'boolean' && Number.isSafeInteger(row.rank) && row.rank > 0
      && Number.isSafeInteger(row.score) && row.score >= 0);
}

export async function loadClubStandings(clubId: string, slug: string): Promise<Standings> {
  let board: unknown;
  if (slug === 'dh-pinball') {
    const cabinet = CABINETS[0];
    board = await getArcadeLeaderboard({
      clubId, gameKey: 'tiltworks-' + cabinet.id, rulesetVersion: cabinet.id + '-v' + cabinet.version,
    }, 'all_time');
  } else {
    const response = await withTimeout(supabase.rpc('dh_game_standings' as never,
      { p_club: clubId, p_game: slug } as never), QUERY_TIMEOUT_MS, 'DH Games standings');
    if (response.error) throw response.error;
    board = response.data;
  }
  if (!validStandings(board)) throw new Error('Standings unavailable');
  return board;
}
