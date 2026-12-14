import { createContext } from "react";
import { useQuery } from "@tanstack/react-query";
import { playerHistory, type PlayerHistoryTarget, type Season, type Team } from "@/lib/callSheet/api";

export type ProfileScope = {
  club: string;
  member: string;
  season: Season;
  team: Team;
  rosterRevision?: number;
  onOpen?: (fixtureId: string, seasonId: string) => void;
};

export const PlayerProfileContext = createContext<
  (ProfileScope & { hidden: boolean; reveal: () => void }) | null
>(null);

export function usePlayerHistory(scope: ProfileScope, target: PlayerHistoryTarget, enabled = true) {
  const { club, member, season, team, rosterRevision } = scope;
  return useQuery({
    queryKey: [
      "call-sheet",
      club,
      member,
      "player-history",
      season.id,
      season.week,
      season.status,
      team.id,
      target,
      rosterRevision,
    ],
    queryFn: ({ signal }) => playerHistory(club, season.id, team.id, target, signal),
    enabled,
    staleTime: 60_000,
    retry: 1,
  });
}
