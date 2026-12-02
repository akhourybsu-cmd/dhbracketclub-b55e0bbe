import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";
import type { Play, Position, Ratings } from "../../../supabase/functions/_shared/call-sheet/book";

export interface ClubTemplate {
  id: string;
  name: string;
  play: Play;
  teamId: string;
}
export interface FreeAgent {
  id: string;
  name: string;
  position: Position;
  number: number;
  ratings: Ratings;
  claimedBy: string | null;
  available: boolean;
}
export interface WaiverClaim {
  candidateId: string;
  slotId: string;
  status: "pending" | "signed" | "outbid" | "ineligible";
  week: number;
}
export interface PersonnelData {
  templates: ClubTemplate[];
  freeAgents: FreeAgent[];
  claims: WaiverClaim[];
  allowance: number;
}
const db: SupabaseClient = supabase;
export async function loadPersonnel(club: string, season: string, signal: AbortSignal) {
  const res = await withTimeout(
    db.rpc("csf_personnel", { p_club: club, p_season: season }).abortSignal(signal),
    QUERY_TIMEOUT_MS,
    "Franchise personnel",
  );
  if (res.error || !res.data) throw new Error(res.error?.message || "Could not load franchise personnel.");
  return res.data as PersonnelData;
}
type PersonnelAction =
  | { action: "claim"; data: { candidateId: string; slotId: string } }
  | { action: "withdraw"; data: { candidateId: string } }
  | { action: "publish"; data: { playId: string; name: string } };
export async function personnelAction(club: string, season: string, command: PersonnelAction) {
  const res = await withTimeout(
    db.rpc("csf_personnel_action", {
      p_club: club,
      p_season: season,
      p_action: command.action,
      p_data: command.data,
    }),
    QUERY_TIMEOUT_MS,
    "Franchise personnel",
  );
  if (res.error || !res.data) throw new Error(res.error?.message || "Could not complete that personnel action.");
}
