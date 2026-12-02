import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  publicSnap,
  scorebook,
  simulateSnap,
  type GameInput,
  type GameState,
  type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { Scorebook } from "@/components/callSheet/Reports";

const franchise = (id: string) => ({
  id,
  name: id,
  book: starterBook(),
  roster: generateRoster(id),
  plan: defaultPlan(),
});
const input: GameInput = {
  gameId: "player-lines",
  seed: "club",
  rulesVersion: 2,
  home: franchise("Pilots"),
  away: franchise("Foxes"),
};
function snap(call: SnapDecision, extra: Partial<GameState> = {}, game = input) {
  const before: GameState = {
    ...initialGame(game),
    phase: "snap",
    offense: "home",
    drive: 1,
    yard: 35,
    lineToGain: 45,
    toGo: 10,
    ...extra,
  };
  return simulateSnap(game, before, call).event;
}
function withOpening(kind: "run" | "pass") {
  const play = input.home.book.plays.find((p) => p.kind === kind)!;
  return { ...input, home: { ...input.home, plan: { ...input.home.plan, openingScript: [play.id] } } };
}
afterEach(cleanup);

describe("official individual player credits", () => {
  it("records all 22 players, the center and skill assignments even with tracking off", () => {
    const game = withOpening("pass");
    const before = { ...initialGame(game), phase: "snap" as const, offense: "home" as const };
    const call: SnapDecision = { outcome: "complete", yards: 6, airYards: 4 };
    const e = simulateSnap(game, before, call).event;
    const book = scorebook(
      [e],
      [...game.home.roster, ...game.away.roster].map((p) => p.id),
    );
    expect(Object.keys(book.players)).toHaveLength(106);
    expect(Object.values(book.players).filter((p) => p.snaps === 0)).toHaveLength(84);
    expect(book.teams.home).toMatchObject({ offensiveSnaps: 11, passBlockSnaps: 5, routesRun: 5 });
    expect(book.teams.away.defensiveSnaps).toBe(11);
    expect(book.players[e.participants.target]).toMatchObject({
      targets: 1,
      receptions: 1,
      completedAirYards: 4,
      yac: 2,
    });
    expect(simulateSnap(game, before, call, false).event.credits).toEqual(e.credits);
    const rushing = scorebook([snap({ outcome: "run", yards: 3 }, {}, withOpening("run"))]);
    expect(rushing.teams.home.runBlockSnaps).toBeGreaterThanOrEqual(5);
    expect(rushing.teams.home.passBlockSnaps).toBeUndefined();
  });

  it("credits the scoring receiver once and caps completed air yards at the goal line", () => {
    const e = snap({ outcome: "complete", yards: 9, airYards: 7 }, { yard: 97, lineToGain: 100, toGo: 3 });
    const book = scorebook([e]);
    expect(book.players[e.participants.target]).toMatchObject({
      pointsScored: 6,
      receivingFirstDowns: 1,
      airYards: 3,
      completedAirYards: 3,
      yac: 0,
    });
    expect(book.players[e.participants.qb]).toMatchObject({ passingTD: 1, passingFirstDowns: 1 });
    expect(book.players[e.participants.qb].pointsScored).toBeUndefined();
    expect(book.teams.home.pointsScored).toBe(book.score.home);
  });

  it("handles strip-sacks, a retained fourth-down fumble, voluntary kneels and sack safeties", () => {
    const strip = snap({ outcome: "fumble", basis: "sack", yards: -3, lost: true, returnYards: 4 });
    let book = scorebook([strip]);
    expect(book.players[strip.participants.rusher]).toMatchObject({
      sacks: 1,
      tackles: 1,
      tacklesForLoss: 1,
      forcedFumbles: 1,
    });
    expect(book.players[strip.participants.qb]).toMatchObject({ sacksTaken: 1, fumblesLost: 1 });
    expect(strip.participants.recoverer).toBe(strip.participants.rusher);
    expect(book.players[strip.participants.recoverer].fumbleReturnYards).toBe(4);
    const retained = snap({ outcome: "fumble", basis: "run", yards: 2, lost: false }, { down: 4 });
    expect(retained.turnover).toBe(true);
    expect(retained.credits.some((c) => c.stat === "fumbleReturnYards" || c.player === undefined)).toBe(
      false,
    );
    const safety = snap({ outcome: "sack", yards: -8 }, { yard: 4 });
    book = scorebook([safety]);
    expect(book.players[safety.participants.rusher]).toMatchObject({
      sacks: 1,
      pointsScored: 2,
      safeties: 1,
      tackles: 1,
      tacklesForLoss: 1,
    });
    expect(scorebook([snap({ outcome: "kneel", yards: -1 })]).teams.away.tackles).toBeUndefined();
  });

  it("separates long snaps, returns and tries from ordinary offense", () => {
    const kick = snap({ outcome: "kickoff", yards: 60, touchback: true }, { phase: "kickoff" });
    const punt = snap({ outcome: "punt", yards: 50, fielding: "fair catch" });
    const returned = snap({ outcome: "punt", yards: 45, fielding: "returned", returnYards: 4 });
    const two = snap({ outcome: "twoPoint", made: true }, { phase: "try", yard: 98 });
    expect(scorebook([kick]).teams.home).toMatchObject({
      specialTeamsSnaps: 11,
      kickoffs: 1,
      kickoffTouchbacks: 1,
    });
    expect(scorebook([kick]).teams.home.longSnaps).toBeUndefined();
    expect(scorebook([kick]).teams.away.kickoffReturns).toBeUndefined();
    const longSnapper = punt.actors.find((actor) => actor.position === "LS")!;
    expect(scorebook([punt]).players[longSnapper.id].longSnaps).toBe(1);
    expect(scorebook([punt]).teams.home.puntsInside20).toBe(1);
    expect(scorebook([punt]).teams.away.puntReturns).toBeUndefined();
    expect(scorebook([returned]).players[returned.participants.returner]).toMatchObject({
      puntReturns: 1,
      puntReturnYards: 4,
      returnYards: 4,
    });
    const line = scorebook([two]).players[two.participants.runner];
    expect(line).toMatchObject({
      pointsScored: 2,
      specialTeamsSnaps: 1,
      twoPointAttempts: 1,
      twoPointMade: 1,
    });
    expect(line.rushAttempts).toBeUndefined();
  });

  it("issues no participation on nullified snaps and preserves the historical v1 ledger", () => {
    const flagged = snap({
      outcome: "complete",
      yards: 22,
      penalty: { name: "Offensive holding", against: "home", yards: 10, disposition: "accepted" },
    });
    expect(flagged.counted).toBe(false);
    expect(flagged.credits).toEqual([
      { side: "home", player: null, stat: "penalties", value: 1 },
      { side: "home", player: null, stat: "penaltyYards", value: 10 },
    ]);
    const old = snap({ outcome: "twoPoint", made: true }, { phase: "try" }, { ...input, rulesVersion: 1 });
    expect(scorebook([old]).teams.home.specialTeamsSnaps).toBeUndefined();
    expect(old.credits.find((c) => c.stat === "twoPointMade")?.player).toBeNull();
  });

  it("lets a coach inspect a reserve with no snaps and open a lineman’s blocking film", () => {
    const e = snap({ outcome: "complete", yards: 8, airYards: 6 }, {}, withOpening("pass"));
    const tackle = e.credits.find((c) => c.stat === "passBlockSnaps")!.player!;
    const names = (team: typeof input.home) => ({
      ...team,
      color: "#345634",
      abbreviation: team.name.slice(0, 3),
      players: Object.fromEntries(team.roster.map((p) => [p.id, p.name])),
    });
    const reserve = input.home.roster.find((p) => !p.active)!;
    const film = { ...publicSnap(e), after: { ...e.after, phase: "final" as const } };
    render(
      <Scorebook
        game={{ id: "box", week: 1, home: names(input.home), away: names(input.away), events: [film] }}
        onClip={() => {}}
      />,
    );
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: reserve.id } });
    expect(screen.getByRole("status")).toHaveTextContent(reserve.name + " · Did not play");
    fireEvent.change(screen.getByLabelText("Player"), { target: { value: tackle } });
    fireEvent.click(screen.getByRole("button", { name: "Pilots, Pass-blocking snaps, 1, show snaps" }));
    expect(
      within(screen.getByRole("region", { name: "Selected statistic film" })).getByRole("button", {
        name: /Watch snap/,
      }),
    ).toBeVisible();
  });
});
