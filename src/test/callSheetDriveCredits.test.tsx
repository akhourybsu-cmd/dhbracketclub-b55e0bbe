import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame, publicSnap, scorebook, simulateGame, simulateSnap,
  type EngineTeam, type GameInput, type GameState, type PublicSnap, type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";
import {
  changedOnDowns, isRedZoneSnap, isTakeaway, netScrimmageYards, teamNetYards,
} from "../../supabase/functions/_shared/call-sheet/scorebook";
import { FilmRoom } from "@/components/callSheet/FilmRoom";
import { broadcastResult } from "@/components/callSheet/broadcastResult";
import { drives, keyMatchup } from "@/components/callSheet/filmData";
import { driveMetrics } from "@/components/callSheet/statistics";
import { snapTiming } from "@/components/callSheet/playback";

afterEach(cleanup);

const team = (id: string): EngineTeam => ({
  id, name: id, roster: generateRoster(id), book: starterBook(), plan: defaultPlan(),
});
const game: GameInput = {
  home: team("Bay"), away: team("Ridge"), gameId: "drive", seed: "film", rulesVersion: 5,
};
function snap(decision: SnapDecision, state: Partial<GameState> = {}, input = game) {
  return simulateSnap(input, {
    ...initialGame(input), phase: "snap", offense: "home", direction: 1, drive: 1, clock: 600,
    yard: 80, lineToGain: 90, ...state,
  }, decision);
}
const filmTeam = (team: EngineTeam) => ({
  id: team.id, name: team.name, abbreviation: team.name, color: "#123654",
  players: Object.fromEntries(team.roster.map((p) => [p.id, p.name])),
});
const film = (events: PublicSnap[]) => ({
  id: game.gameId, home: filmTeam(game.home), away: filmTeam(game.away),
  events, rulesVersion: game.rulesVersion, week: 1,
});

describe("official possessions and replay", () => {
  it("uses the first counted snap in the zone and preserves previously recorded trips", () => {
    const before = { yard: 79, lineToGain: 89 };
    const score = { outcome: "run", yards: 21 } as const;
    const td = snap(score, before);
    expect(td.event.points).toBe(6);
    expect(isRedZoneSnap(td.event)).toBe(false);
    expect(scorebook([td.event]).teams.home.redZoneTrips).toBeUndefined();
    expect(driveMetrics([td.event], "home")).toMatchObject({ redTrips: 0, redTDs: 0 });
    const archive = snap(score, before, { ...game, rulesVersion: 4 });
    expect(scorebook([archive.event]).teams.home.redZoneTrips).toBe(1);
    expect(driveMetrics([archive.event], "home")).toMatchObject({ redTrips: 1, redTDs: 1 });

    const enter = snap({ outcome: "run", yards: 1 }, before);
    const slip = snap({ outcome: "run", yards: -1 }, enter.state);
    const back = snap({ outcome: "run", yards: 13 }, slip.state);
    const finish = snap(score, back.state);
    const tryKick = snap({ outcome: "extraPoint", made: true }, finish.state);
    const events = [enter, slip, back, finish, tryKick].map((step) => step.event);
    expect(events.map(isRedZoneSnap)).toEqual([false, true, false, true, false]);
    expect(scorebook(events).teams.home.redZoneTrips).toBe(1);
    expect(driveMetrics(events, "home")).toMatchObject({ redTrips: 1, redTDs: 1, total: 1 });
  });

  it("counts a red-zone kicker or turnover on the first play, excluding erased snaps", () => {
    const f = snap({ outcome: "fieldGoal" }).event;
    const i = snap({ outcome: "interception", yards: 4, airYards: 4 }, { drive: 2 }).event;
    const penalty = { name: "False start", disposition: "accepted", against: "home", yards: 5 } as const;
    const p = snap({ outcome: "penalty", penalty }, { drive: 3 }).event;
    expect([f, i, p].map(isRedZoneSnap)).toEqual([true, true, false]);
    expect(scorebook([f, i, p]).teams.home.redZoneTrips).toBe(2);
    expect(driveMetrics([f, i, p], "home")).toMatchObject({ redTrips: 2, redTDs: 0, turnovers: 1 });
  });

  it.each(["Offside", "Defensive holding", "Pass interference"])(
    "credits a team first down on %s without crediting the erased play", (name) => {
      const penalty = { name, disposition: "accepted", against: "away", yards: 5 } as const;
      const d = name === "Offside" ? 5 : 9;
      const { event, state } = snap({ outcome: "penalty", penalty }, { down: 3, toGo: d, lineToGain: 80 + d });
      expect(state.down).toBe(1);
      expect(event.counted).toBe(false);
      expect(scorebook([event]).teams.home).toEqual({ firstDowns: 1, firstDownsByPenalty: 1 });
      expect(scorebook([event]).players).toEqual({});
      expect(broadcastResult(event).label).toBe("1st by flag");
    },
  );

  it("separates a stop on downs, including a self-recovery, from a true takeaway", () => {
    const fourth = { down: 4, toGo: 8, lineToGain: 88 };
    const fumble = { outcome: "fumble", basis: "run", yards: 3 } as const;
    const events = [
      snap({ outcome: "run", yards: 3 }, fourth),
      snap({ ...fumble, lost: false }, { ...fourth, drive: 2 }),
      snap({ ...fumble, lost: true }, { ...fourth, drive: 3 }),
      snap({ outcome: "interception", yards: 5, airYards: 5 }, { ...fourth, drive: 4 }),
    ].map(({ event }, i) => ({ ...publicSnap(event), commentary: "Film clip " + i, seq: i + 1, id: "clip" + i }));
    expect(events.map(isTakeaway)).toEqual([false, false, true, true]);
    expect(events.map(changedOnDowns)).toEqual([true, true, false, false]);
    expect(driveMetrics(events, "home").turnovers).toBe(2);
    expect(drives(events).map((d) => d.result)).toEqual(["On downs", "On downs", "Fumble lost", "Intercepted"]);
    expect(events.every((e) => snapTiming(e, 4, false).recap === 5000)).toBe(true);

    render(<FilmRoom game={film(events)} />);
    fireEvent.click(screen.getByRole("button", { name: "Find a snap" }));
    const picker = screen.getByRole("combobox", { name: "Result" });
    const clips = () => screen.getAllByText(/^Film clip/).map((el) => el.textContent);
    fireEvent.change(picker, { target: { value: "takeaway" } });
    expect(clips()).toEqual(["Film clip 2", "Film clip 3"]);
    fireEvent.change(picker, { target: { value: "downs" } });
    expect(clips()).toEqual(["Film clip 0", "Film clip 1"]);
  });

  it("draws the actual target and defender in a clean pocket, then names them at the whistle", () => {
    const snap = simulateGame(game).events.find((s) =>
      s.outcome === "complete" && s.pressureTime === null && !s.turnover && s.before.down < 4 && !s.points,
    )!;
    const { target, cover } = snap.participants;
    expect(keyMatchup(snap)).toEqual({ attack: target, defense: cover, kind: "coverage" });
    expect(snapTiming(snap, 1, false).recap).toBe(3500);
    const tape = film([publicSnap(snap)]);
    const { container } = render(<FilmRoom game={tape} />);
    fireEvent.click(screen.getByText("Viewing controls"));
    fireEvent.change(screen.getByRole("combobox", { name: "Traces" }), { target: { value: "duel" } });
    const names = [target, cover].map((id) => {
      const actor = snap.actors.find((a) => a.id === id)!;
      return tape[actor.side].players[id];
    });
    const marked = [...container.querySelectorAll('.csf-field circle[r="1.72"]')];
    expect(marked).toHaveLength(2);
    for (const name of names) expect(marked.some((el) => el.parentElement?.textContent?.includes(name))).toBe(true);
    expect(screen.queryByLabelText("Snap breakdown")).toBeNull();
    fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "100" } });
    const recap = screen.getByLabelText("Snap breakdown");
    for (const name of names) expect(recap).toHaveTextContent(name);
  });

  it("attributes a muff to the return team even when the kicker's side still has the ball", () => {
    const punt = { outcome: "punt", yards: 46, muffed: true } as const;
    const start = { down: 4, yard: 30, lineToGain: 40 };
    const { event } = snap({ ...punt, lost: true }, start);
    expect(event.after.offense).toBe("home");
    expect(isTakeaway(event)).toBe(true);
    expect(changedOnDowns(event)).toBe(false);
    expect(broadcastResult(event).label).toBe("Muff lost");
    expect(driveMetrics([event], "home").turnovers).toBe(0);
    expect(driveMetrics([event], "away").turnovers).toBe(1);
    const saved = snap({ ...punt, lost: false }, start).event;
    expect(isTakeaway(saved)).toBe(false);
    expect(broadcastResult(saved).label).toBe("Muff secured");
  });

  it("preserves a teammate’s legal advance in drive, team and per-play yards", () => {
    const play = { outcome: "fumble", basis: "run", yards: 4, lost: false } as const;
    const qb = snap(play).event.participants.qb;
    const { event } = snap({ ...play, advance: 7, recoveryId: qb });
    const stats = scorebook([event]);
    expect(stats.teams.home.rushYards).toBe(4);
    expect(stats.players[qb].fumbleRecoveryYards).toBe(7);
    expect(netScrimmageYards(event, "home")).toBe(11);
    expect(teamNetYards(stats.teams.home)).toBe(11);
    expect(drives([event])[0].yards).toBe(11);
  });

  it("reconciles both sides of a series with the official scorebook in each rules version", () => {
    for (const rulesVersion of [1, 2, 3, 4, 5] as const) {
      const { events } = simulateGame({ ...game, rulesVersion }, false);
      const stats = scorebook(events);
      for (const side of ["home", "away"] as const) {
        const box = stats.teams[side], metrics = driveMetrics(events, side);
        expect(metrics.redTrips).toBe(box.redZoneTrips ?? 0);
        expect(metrics.turnovers).toBe((box.fumblesLost ?? 0) + (box.interceptionsThrown ?? 0));
        expect(events.reduce((sum, s) => sum + netScrimmageYards(s, side), 0)).toBe(teamNetYards(box));
      }
    }
  });
});
