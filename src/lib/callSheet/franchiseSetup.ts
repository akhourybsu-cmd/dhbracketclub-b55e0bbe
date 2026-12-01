import type { LeagueState } from "./api";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  validateBook,
  validateRoster,
  type Player,
  type Playbook,
} from "../../../supabase/functions/_shared/call-sheet/book";

/** The legacy empty database values encoded a seeded roster and stock playbook. */
export function resolveFranchiseDesk(
  state: Pick<LeagueState, "myTeamId" | "roster" | "book" | "plan" | "manualSetup">,
) {
  const { manualSetup, myTeamId } = state;
  const savedBook = state.book?.data;
  const savedRoster = state.roster?.data;
  const savedPlan = state.plan?.data;
  const book: Playbook =
    savedBook?.version === 1 && Array.isArray(savedBook.plays)
      ? savedBook
      : manualSetup
        ? { version: 1, plays: [] }
        : starterBook();
  const roster = savedRoster?.length ? savedRoster : !manualSetup && myTeamId ? generateRoster(myTeamId) : [];
  if (savedPlan?.version === 1) return { book, roster, plan: savedPlan };
  const plan = defaultPlan();
  plan.openingScript = manualSetup
    ? []
    : plan.openingScript.filter((id) => book.plays.some((p) => p.id === id));
  return { book, roster, plan };
}

export function franchiseReadiness(teamId: string, roster: Player[], book: Playbook) {
  const calls = { run: 0, pass: 0, coverage: 0 };
  for (const play of book.plays) calls[play.kind]++;
  const signed = roster.length;
  const dressed = roster.filter((p) => p.active).length;
  const rosterIssue =
    signed !== 53
      ? `${signed}/53 players signed.`
      : dressed !== 48
        ? `${dressed}/48 dressed. Adjust your game-day lineup.`
        : validateRoster(roster, teamId)[0];
  const missing = (["run", "pass", "coverage"] as const).filter((kind) => !calls[kind]);
  const bookIssue = missing.length ? "Missing play types · " + missing.join(", ") : validateBook(book)[0];
  return {
    signed,
    dressed,
    calls,
    rosterReady: !rosterIssue,
    bookReady: !bookIssue,
    ready: !rosterIssue && !bookIssue,
    kickoffIssue: rosterIssue || bookIssue,
  };
}
