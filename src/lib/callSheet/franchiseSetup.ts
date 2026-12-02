import type { LeagueState } from "./api";
import { rosterCoverage } from "./recruitment";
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
  const rooms = rosterCoverage(roster);
  const vacancies = rooms.filter((room) => room.signed < room.capacity);
  const short = rooms.find((room) => room.dressed < room.minimum);
  let rosterIssue: string | undefined;
  if (signed !== 53) {
    const missing = vacancies.length > 0 && vacancies.length <= 3
      ? " Open places: " + vacancies.map((room) => `${room.position} ×${room.capacity - room.signed}`).join(", ") + "."
      : "";
    rosterIssue = `${signed}/53 players signed.${missing}`;
  } else if (short) {
    rosterIssue = `Dress at least ${short.minimum} at ${short.position}. ${short.dressed} dressed.`;
  } else if (dressed !== 48) {
    rosterIssue = `${dressed}/48 dressed. Adjust your game-day lineup.`;
  } else {
    rosterIssue = validateRoster(roster, teamId)[0];
  }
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
