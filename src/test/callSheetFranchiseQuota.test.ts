import { describe, expect, it } from "vitest";
import { franchiseReadiness, resolveFranchiseDesk } from "@/lib/callSheet/franchiseSetup";
import {
  createAuthoredCall,
  defaultPlan,
  generateRoster,
  starterBook,
  type Playbook,
} from "../../supabase/functions/_shared/call-sheet/book";
import { runDrive, type Lease } from "../../supabase/functions/call-sheet-worker/worker";

const teamId = "harbor";
const roster = generateRoster(teamId);
const book: Playbook = {
  version: 1,
  plays: [
    createAuthoredCall("run", "our-run", "South gate"),
    createAuthoredCall("pass", "our-pass", "Across the bay"),
    createAuthoredCall("coverage", "our-coverage", "Dock patrol"),
  ],
};
const newTeam = { id: teamId, name: "Harbor", roster, book, plan: { ...defaultPlan(), openingScript: [] } };
const lease: Lease = {
  fixtureId: "harbor-game",
  seed: "frametest",
  token: "local",
  chunk: 0,
  state: null,
  input: {
    rulesVersion: 1,
    home: newTeam,
    away: { id: "field", name: "Field", book: {}, roster: [], plan: {} },
    postseason: false,
  },
};

describe("franchise setup and kickoff quotas", () => {
  it("opens new coaching desks empty and keeps system suggestions out of their opening script", () => {
    const inputs = { myTeamId: teamId, manualSetup: true, roster: null, book: null, plan: null };
    expect(resolveFranchiseDesk(inputs)).toEqual({
      roster: [],
      book: { version: 1, plays: [] },
      plan: { ...defaultPlan(), openingScript: [] },
    });
    expect(
      resolveFranchiseDesk({ ...inputs, book: { data: starterBook(), revision: 1 } }).plan.openingScript,
    ).toEqual([]);
  });

  it("preserves a partial roster and the calls and weekly script chosen by the coach", () => {
    const plan = { ...defaultPlan(), openingScript: ["our-pass"] };
    const input = {
      myTeamId: teamId,
      manualSetup: true,
      roster: { data: roster.slice(0, 2), revision: 1 },
      book: { data: book, revision: 7 },
      plan: { data: plan, revision: 1, locked: false },
    };
    expect(resolveFranchiseDesk(input)).toEqual({ roster: roster.slice(0, 2), book, plan });
    expect(franchiseReadiness(teamId, input.roster.data, book)).toMatchObject({
      signed: 2,
      dressed: 2,
      rosterReady: false,
      bookReady: true,
      ready: false,
    });
  });

  it("resolves legacy defaults independently of whether a coach already customized their book", () => {
    const legacy = resolveFranchiseDesk({ myTeamId: teamId, book: null, roster: null, plan: null });
    expect(legacy.roster).toEqual(roster);
    expect(legacy.book).toEqual(starterBook());
    expect(legacy.plan).toEqual(defaultPlan());
    const authored = resolveFranchiseDesk({
      myTeamId: teamId,
      book: { data: book, revision: 3 },
      roster: { data: [], revision: 0 },
      plan: null,
    });
    expect(authored.roster).toEqual(roster);
    expect(authored.book).toEqual(book);
    expect(authored.plan.openingScript).toEqual([]);
  });

  it("counts one run, pass and coverage and validates dressed positions as well as headcounts", () => {
    expect(franchiseReadiness(teamId, roster, book)).toEqual({
      signed: 53,
      dressed: 48,
      calls: { run: 1, pass: 1, coverage: 1 },
      bookReady: true,
      rosterReady: true,
      ready: true,
      kickoffIssue: undefined,
    });
    const missingCoverage = { ...book, plays: book.plays.slice(0, 2) };
    expect(franchiseReadiness(teamId, roster, missingCoverage)).toMatchObject({
      bookReady: false,
      kickoffIssue: "Missing play types · coverage",
      ready: false,
    });
    const invalid = roster.map((p) =>
      p.position === "K"
        ? { ...p, active: false }
        : p.depth === 3 && p.position === "QB"
          ? { ...p, active: true }
          : p,
    );
    expect(franchiseReadiness(teamId, invalid, book)).toMatchObject({
      dressed: 48,
      rosterReady: false,
      ready: false,
      kickoffIssue: "Dress at least 1 at K. 0 dressed.",
    });
    expect(franchiseReadiness(teamId, roster.filter((p) => p.position !== "LS"), book).kickoffIssue).toContain("LS ×1");
  });

  it("keeps every home call on official film in the three-call book frozen by the club", () => {
    const ids = new Set(book.plays.map((p) => p.id));
    const stockIds = new Set(starterBook().plays.map((p) => p.id));
    const called = new Set<string>();
    let job = lease;
    for (let n = 0; n < 60; n++) {
      const drive = runDrive(job);
      expect(drive.home.roster).toEqual(roster);
      expect(drive.home.book).toEqual(book);
      expect(drive.home.plan.openingScript).toEqual([]);
      for (const event of drive.events) {
        const trace = event.privateTrace.home;
        if (!trace) continue;
        expect(ids.has(trace.callId)).toBe(true);
        expect(stockIds.has(trace.callId)).toBe(false);
        called.add(trace.callId);
      }
      if (drive.state.phase === "final") break;
      job = { ...job, chunk: job.chunk + 1, state: drive.state };
    }
    expect(called).toEqual(ids);
  });
});
