import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";
import type { Fixture } from "./api";

export interface TeamBox {
  stats: Record<string, number>;
  opponentStats: Record<string, number>;
}

export interface TeamSeasonSplit extends TeamBox {
  wins: number;
  losses: number;
  ties: number;
  played: number;
  forfeits: number;
  boxScoreGames: number;
  pointsFor: number;
  pointsAgainst: number;
}

export interface TeamGameLine extends TeamBox {
  fixtureId: string;
  week: number;
  stage: Fixture["stage"];
  opponentId: string;
  home: boolean;
  result: "W" | "L" | "T";
  forfeit: boolean;
  doubleAbsence: boolean;
  pointsFor: number | null;
  pointsAgainst: number | null;
  hasBoxScore: boolean;
}

export interface TeamStatisticsData {
  seasonId: string;
  teamId: string;
  regular: TeamSeasonSplit;
  postseason: TeamSeasonSplit;
  games: TeamGameLine[];
  byeWeeks: number[];
}

export async function teamStatistics(club: string, season: string, team: string, signal?: AbortSignal) {
  const db: SupabaseClient = supabase;
  const request = db.rpc("csf_team_statistics", { p_club: club, p_season: season, p_team: team });
  const { data, error } = await withTimeout(
    signal ? request.abortSignal(signal) : request,
    QUERY_TIMEOUT_MS,
    "Football statistics",
  );
  if (error || !data) throw new Error(error?.message || "Team statistics unavailable.");
  return data as TeamStatisticsData;
}
