import { supportsRules, type RulesVersion } from "../../../supabase/functions/_shared/call-sheet/state";
import type { SupabaseClient } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { QUERY_TIMEOUT_MS, withTimeout } from "@/lib/asyncGuards";
import type {
  Assignment,
  Player,
  Playbook,
  WeeklyPlan,
} from "../../../supabase/functions/_shared/call-sheet/book";
import type {
  FilmGame,
  FilmOverlay,
  FilmTeam,
  PublicDepthRow,
  PublicSnap,
} from "@/components/callSheet/filmData";

export interface SeasonSummary {
  id: string;
  name: string;
  number: number;
  status: "enrollment" | "active" | "archived";
}
export interface Season extends SeasonSummary {
  week: number;
  regularWeeks: number;
  championId: string | null;
  deadlineHours: number;
  dueAt?: string | null;
}
export interface Team {
  readiness?: { ready: boolean; rosterReady: boolean; bookReady: boolean };
  publicDepth?: PublicDepthRow[];
  id: string;
  name: string;
  city: string;
  abbr: string;
  color: string;
  awayColor: string;
  crest: string;
  stadium: string;
  numberStyle?: string;
  fieldMark?: string;
  crestPath?: string | null;
  crestFrame?: string;
  crestPattern?: string;
  helmetStripe?: string;
  departed?: boolean;
  caretaker?: boolean;
  cpu: boolean;
  ownerId: string | null;
}
export interface Fixture {
  id: string;
  week: number;
  stage: "regular" | "semifinal" | "final" | "decider";
  homeId: string;
  awayId: string;
  status: "preview" | "scheduled" | "queued" | "final";
  homeReady: boolean;
  awayReady: boolean;
  homeScore: number | null;
  awayScore: number | null;
  forfeit: boolean;
  winnerId?: string | null;
  job?: {
    quarter: number;
    chunks: number;
    failures: number;
    retryAt: string | null;
    leaseUntil: string | null;
  };
  progress?: { quarter: number; drives: number } | null;
  wind?: number;
  deadline?: string | null;
  canCaretakeHome?: boolean;
  canCaretakeAway?: boolean;
  canForfeitHome?: boolean;
  canForfeitAway?: boolean;
  canResolveDoubleAbsence?: boolean;
  doubleAbsence?: boolean;
}
export interface Standing {
  seedReason?: string;
  teamId: string;
  wins: number;
  losses: number;
  ties: number;
  pf: number;
  pa: number;
  rank: number;
}
export interface Revision<T> {
  revision: number;
  data: T;
}
export type RosterProfileLocks = Readonly<Record<string, "played" | "frozen">>;
export interface LeagueState {
  /** New coached franchises explicitly sign their roster and install their own calls. */
  manualSetup?: boolean;
  /** A reset starts a new roster, playbook and local coaching draft. */
  franchiseResetAt?: string | null;
  condition?: Record<
    string,
    { stamina: number; development: number; unavailable: boolean; workload: number; week: number }
  >;
  manager: boolean;
  season: Season | null;
  seasons: SeasonSummary[];
  teams: Team[];
  myTeamId: string | null;
  fixtures: Fixture[];
  standings: Standing[];
  roster: (Revision<Player[]> & { profileLocks?: RosterProfileLocks }) | null;
  book: Revision<Playbook> | null;
  plan: (Revision<WeeklyPlan> & { locked: boolean }) | null;
  digests?: {
    week: number;
    data: {
      standings: Standing[];
      games: {
        fixtureId: string;
        homeId: string;
        awayId: string;
        homeScore: number | null;
        awayScore: number | null;
        forfeit: boolean;
        doubleAbsence?: boolean;
        winnerId?: string | null;
      }[];
    };
  }[];
  reports?: { fixtureId: string | null; teamId: string; week: number; data: Record<string, unknown> }[];
  bookmarks?: { fixtureId: string; sequence: number; spoilerSafe: boolean }[];
  audit?: { action: string; reason: string; at: string; teamId?: string | null }[];
  returningTeam?: Team | null;
  eligibleCoaches?: { id: string; name: string }[];
}
const db: SupabaseClient = supabase;
async function request<T>(name: string, args: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
  const builder = db.rpc(name, args);
  const response = await withTimeout(
    signal ? builder.abortSignal(signal) : builder,
    QUERY_TIMEOUT_MS,
    "Call Sheet Football",
  );
  if (response.error) throw new Error(response.error.message || "Could not reach the league office.");
  if (response.data == null) throw new Error("The league office returned an empty response.");
  return response.data as T;
}
export const leagueState = (club: string, season: string | null, signal?: AbortSignal) =>
  request<LeagueState>("csf_state", { p_club: club, p_season: season }, signal);
export const leagueAction = (club: string, action: string, data: Record<string, unknown>) =>
  request<Record<string, unknown>>("csf_action", { p_club: club, p_action: action, p_data: data });
export function filmTeam(team: Team): FilmTeam {
  return {
    ...team,
    id: team.id,
    name: team.city + " " + team.name,
    abbreviation: team.abbr,
    color: team.color,
    venue: team.stadium,
  };
}
// Pre-versioned film uses the original rules. A newer, unknown model must
// never be presented as an older game's win probabilities or scoring profile.
function filmRules(version: number = 1): RulesVersion {
  if (!supportsRules(version)) throw new Error("Update DH Club to view this game's rules.");
  return version;
}
interface FilmChunk {
  rulesVersion?: RulesVersion;
  designs?: Record<string, { assignments: Assignment[]; direction: 1 | -1; unit: "offense" | "defense" }>;
  starterVersion?: 1 | null;
  chunks: number;
  events: PublicSnap[];
  overlay?: FilmOverlay[];
  home?: FilmTeam;
  away?: FilmTeam;
}
export interface FilmReel {
  game: FilmGame;
  overlays: FilmOverlay[];
  loadedChunks: number;
  totalChunks: number;
}
export async function loadFilm(
  club: string,
  fixture: Fixture,
  teams: Team[],
  signal?: AbortSignal,
  existing?: FilmReel,
  onPacket?: (reel: FilmReel) => void,
): Promise<FilmReel> {
  const read = (p_chunk: number) =>
    request<FilmChunk>("csf_film", { p_club: club, p_fixture: fixture.id, p_chunk }, signal);
  const first = await read(0);
  const rulesVersion = filmRules(first.rulesVersion);
  if (!Number.isSafeInteger(first.chunks) || first.chunks < 0 || first.chunks > 256)
    throw new Error("The film reel is incomplete.");
  const identity = (id: string, frozen?: FilmTeam) => {
    const team = teams.find((t) => t.id === id);
    if (!team && !frozen) throw new Error("A team is missing from this game.");
    return { ...(team ? filmTeam(team) : {}), ...frozen } as FilmTeam;
  };
  let reel =
    existing?.game.id === fixture.id && (existing.game.rulesVersion ?? 1) === rulesVersion &&
    existing.loadedChunks > 0 && existing.loadedChunks <= first.chunks
      ? {
          ...existing,
          // Drives are immutable. Packet zero lists every design this coach may see now.
          game: { ...existing.game, designs: first.designs, starterVersion: first.starterVersion },
          totalChunks: first.chunks,
        }
      : {
          game: {
            id: fixture.id,
            week: fixture.week,
            rulesVersion,
            designs: first.designs,
            starterVersion: first.starterVersion,
            postseason: fixture.stage !== "regular",
            home: identity(fixture.homeId, first.home),
            away: identity(fixture.awayId, first.away),
            events: first.events,
          },
          overlays: first.overlay ?? [],
          loadedChunks: Math.min(1, first.chunks),
          totalChunks: first.chunks,
        };
  if (reel.loadedChunks < first.chunks) onPacket?.(reel);
  while (reel.loadedChunks < first.chunks) {
    const n = reel.loadedChunks;
    const parts = await Promise.all(
      Array.from({ length: Math.min(4, first.chunks - n) }, (_, i) => read(n + i)),
    );
    if (parts.some((packet) => filmRules(packet.rulesVersion) !== rulesVersion))
      throw new Error("The drives use different rules. Reload the game film.");
    reel = {
      game: { ...reel.game, events: reel.game.events.concat(parts.flatMap((p) => p.events)) },
      overlays: reel.overlays.concat(parts.flatMap((p) => p.overlay ?? [])),
      loadedChunks: n + parts.length,
      totalChunks: first.chunks,
    };
    if (reel.loadedChunks < first.chunks && !signal?.aborted) onPacket?.(reel);
  }
  return reel;
}

type ScoutRow = {
  rulesVersion?: RulesVersion;
  id: string;
  week: number;
  home?: FilmTeam;
  away?: FilmTeam;
  homeId: string;
  awayId: string;
  postseason: boolean;
  events: PublicSnap[];
};
export async function scoutWeek(
  club: string,
  season: string,
  week: number,
  teams: Team[],
  signal?: AbortSignal,
): Promise<FilmGame[]> {
  const rows = await request<ScoutRow[]>(
    "csf_scout_week",
    { p_club: club, p_season: season, p_week: week },
    signal,
  );
  const teamById = new Map(teams.map((t) => [t.id, filmTeam(t)]));
  return rows.flatMap((row) => {
    const home = row.home ?? teamById.get(row.homeId),
      away = row.away ?? teamById.get(row.awayId);
    if (!home || !away || !row.events.length) return [];
    const events = row.events.map((s) => ({
      ...s,
      actors: [],
      ball: { path: [], carrier: null },
      evidence: s.evidence ?? [],
    }));
    return [
      {
        id: row.id,
        week: row.week,
        rulesVersion: filmRules(row.rulesVersion),
        home,
        away,
        postseason: row.postseason,
        events,
      },
    ];
  });
}

export interface SavedClip {
  fixtureId: string;
  sequence: number;
  caption: string | null;
  own: boolean;
}
export const filmCuts = (
  club: string,
  season: string,
  fixture: string | null,
  seq?: number,
  caption?: string,
) =>
  request<SavedClip[]>("csf_cuts", {
    p_club: club,
    p_season: season,
    p_fixture: fixture,
    p_seq: seq ?? null,
    p_caption: caption ?? null,
  });
export const recoverFixture = (club: string, fixture: unknown) =>
  request<boolean>("csf_recover", { p_club: club, p_fixture: fixture });
export interface FootballRecords {
  awards: {
    stat: string;
    name: string;
    teamId: string;
    total: number;
    best: number;
    fixtureId: string;
    sequence: number | null;
  }[];
  rivalries: { home: string; away: string; homeWins: number; awayWins: number; ties: number }[];
}
export const recordBook = (club: string, season: string, signal?: AbortSignal) =>
  request<FootballRecords>("csf_record_book", { p_club: club, p_season: season }, signal);

export interface PlayerStatLine {
  creditedGames?: number;
  gamesOnRoster: number;
  gamesDressed: number;
  gamesPlayed: number;
  detailedGames: number;
  stats: Record<string, number>;
}
export interface PlayerRecord {
  id: string;
  name: string;
  number: number;
  position: Player["position"];
  regular: PlayerStatLine;
  postseason: PlayerStatLine;
}

export const playerRecords = (
  club: string,
  season: string,
  team: string,
  career: boolean,
  signal?: AbortSignal,
) =>
  request<PlayerRecord[]>(
    "csf_player_records",
    {
      p_club: club,
      p_season: season,
      p_team: team,
      p_career: career,
    },
    signal,
  );

export type PlayerHistoryTarget = { athlete: string } | { slot: string };

export const playerHistory = (
  club: string,
  season: string,
  team: string,
  target: PlayerHistoryTarget,
  signal?: AbortSignal,
) =>
  request<import("./playerHistory").PlayerHistory>(
    "csf_player_history",
    {
      p_club: club,
      p_season: season,
      p_team: team,
      p_athlete: "athlete" in target ? target.athlete : null,
      p_roster_slot: "slot" in target ? target.slot : null,
    },
    signal,
  );
