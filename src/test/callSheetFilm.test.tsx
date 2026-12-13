import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { startTransition } from "react";
import { broadcastCall, elapsedAt, playbackClock, playbackPhase, positionAt, recordedFrame, snapTiming } from "@/components/callSheet/playback";
import { ballFrame, broadcastCamera } from "@/components/callSheet/broadcastFrame";
import { broadcastResult } from "@/components/callSheet/broadcastResult";
import { FilmRoom } from "@/components/callSheet/FilmRoom";
import { projectLocalFilm } from "@/components/callSheet/localFilm";
import { starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import { Reports } from "@/components/callSheet/Reports";
import {
  downLabel,
  highlights,
  scoutCuts,
  scoutTeam,
  stadiumX,
  successful,
  trackAt,
} from "@/components/callSheet/filmData";
import type { BoardState, FilmGame, PublicSnap } from "@/components/callSheet/filmData";
import { estimate, evaluateHoldout, fitCalibration, playValue } from "@/components/callSheet/calibration";
afterEach(cleanup);
const start: BoardState = {
  period: 1,
  clock: 900,
  offense: "home",
  yard: 37,
  lineToGain: 42,
  down: 3,
  toGo: 5,
  direction: 1,
  score: { home: 0, away: 0 },
  timeouts: { home: 3, away: 3 },
  phase: "snap",
  drive: 1,
};
function snap(seq: number, patch: Partial<PublicSnap> = {}): PublicSnap {
  return {
    version: 1,
    gameId: "first",
    id: "first:" + seq,
    seq,
    driveId: seq,
    before: { ...start },
    after: { ...start },
    outcome: "complete",
    points: 0,
    scoringSide: null,
    turnover: false,
    penalty: null,
    counted: true,
    yards: 8,
    airYards: 6,
    yac: 2,
    returnYards: 0,
    offenseConcept: "mesh",
    defenseConcept: "pressure",
    situation: "thirdMedium",
    rushers: 5,
    protectors: 6,
    pressureTime: 2.3,
    evidence: ["The back picked up the extra rusher."],
    commentary: `Recorded completion ${seq}`,
    participants: { qb: "qb" },
    credits: [
      { side: "home", player: null, stat: "plays", value: 1 },
      { side: "home", player: "qb", stat: "dropbacks", value: 1 },
      { side: "home", player: "qb", stat: "passAttempts", value: 1 },
      { side: "home", player: "qb", stat: "passYards", value: 8 },
      { side: "away", player: "edge", stat: "pressures", value: 1 },
    ],
    actors: [
      {
        id: "qb",
        side: "home",
        number: 12,
        position: "QB",
        role: "pass",
        path: [
          [0, 35, 20],
          [1, 37, 20],
        ],
      },
    ],
    ball: {
      path: [
        [0, 37, 22],
        [1, 45, 30],
      ],
      carrier: null,
    },
    ...patch,
  };
}
function fixture(id: string, week: number, count = 10, final = true): FilmGame {
  const events = Array.from({ length: count }, (_, i) =>
    snap(i + 1, {
      id: id + ":" + (i + 1),
      gameId: id,
      rushers: i === 0 ? 4 : 5,
    }),
  );
  if (final)
    events.push(
      snap(count + 1, {
        id: id + ":final",
        gameId: id,
        actors: [],
        outcome: "gameEnd",
        counted: false,
        credits: [],
        after: { ...start, phase: "final", score: { home: 7, away: 0 } },
      }),
    );
  return {
    id,
    week,
    home: {
      id: "burn",
      name: "Burnside",
      abbreviation: "BRN",
      color: "#984522",
    },
    away: {
      id: "arches",
      name: "The Arches",
      abbreviation: "ARC",
      color: "#204679",
    },
    events,
  };
}
describe("field coordinates and tape", () => {
  it("honors absolute yard coordinates and reproduces recorded anchor positions in either direction", () => {
    expect(stadiumX(start, 36)).toBe(36);
    expect(stadiumX({ ...start, direction: -1 }, 36)).toBe(64);
    expect(
      trackAt(
        [
          [0, 5, 10],
          [0.5, 15, 12],
          [1, 8, 20],
        ],
        0.25,
      ),
    ).toEqual([10, 11]);
    expect(
      trackAt(
        [
          [0.3, 14, 20],
          [0.6, 15, 21],
        ],
        0,
      ),
    ).toEqual([14, 20]);
    expect(trackAt([], 1)).toBeNull();
    expect(downLabel({ ...start, yard: 96, lineToGain: 100 })).toBe("3rd & goal");
  });
  it("excludes overturned plays and limits repeated cuts from one drive", () => {
    const some = [1, 2, 3, 4].map((i) => snap(i, { driveId: 1, turnover: true }));
    some.push(snap(5, { driveId: 2, counted: false, turnover: true }));
    expect(highlights(some).map((p) => p.seq)).toEqual([1, 2, 3]);
    expect(successful(snap(1, { turnover: true }))).toBe(false);
    expect(successful(snap(2, { outcome: "kneel" }))).toBeNull();
  });
  it("derives percentages only from already published matching game tape", () => {
    const own = fixture("first", 2),
      future = fixture("next", 4, 30),
      pending = fixture("unfinished", 1, 40, false),
      league = fixture("league", 2);
    league.away = { ...league.away, id: "other" };
    const r = scoutTeam([own, future, pending, league], "arches", 2, scoutCuts[0]);
    expect(r.observed.length).toBe(10);
    expect(r.hits.length).toBe(9);
    expect(r.misses[0].snap.seq).toBe(1);
    expect(r.baseN).toBe(10);
    expect(r.delta).toBe(0);
    expect(scoutTeam([fixture("small", 1, 5)], "arches", 3, scoutCuts[0]).delta).toBeNull();
  });
});
describe("broadcast tracking", () => {
  it("follows both end zones and sidelines at phone and widescreen aspect ratios", () => {
    for (const aspect of [.66, 1, 2.5, 3.2]) {
      for (const x of [-10, 0, 50, 100, 110]) {
        for (const y of [0, 27, 53.3]) {
          for (const wide of [false, true]) {
            const [left, top, width, height] = broadcastCamera(snap(1), [x, y], aspect, wide);
            expect(x).toBeGreaterThanOrEqual(left);
            expect(x).toBeLessThanOrEqual(left + width);
            expect(y).toBeGreaterThanOrEqual(top);
            expect(y).toBeLessThanOrEqual(top + height);
          }
        }
      }
    }
  });
  it("changes direction only at a recorded interception and rewinds without exposing the returner", () => {
    const intercepted = snap(1, {
      outcome: "interception", turnover: true,
      actors: [...snap(1).actors, { id: "corner", side: "away", position: "CB", number: 24, role: "coverage", path: [] }],
      ball: {
        carrier: "corner", path: [[0, 35, 20], [0.7, 55, 25], [1, 36, 25]],
        control: [
          { t: 0, holder: "qb", kind: "held" }, { t: .3, holder: null, kind: "flight" },
          { t: .7, holder: "corner", kind: "held" },
        ],
      },
    });
    expect(ballFrame(intercepted, .71)).toMatchObject({ direction: -1, holder: { id: "corner" } });
    expect(ballFrame(intercepted, .5)).toMatchObject({ direction: 1, holder: undefined, lift: 1 });
    expect(ballFrame(intercepted, .1)).toMatchObject({ direction: 1, holder: { id: "qb" } });
  });
});

describe("coach playback", () => {
  it("keeps the same paused snap and field when entering and leaving full view", () => {
    const { unmount } = render(<><button>Leave game</button><FilmRoom game={fixture("wide", 1)} /></>);
    const outside = screen.getByText("Leave game");
    const scrub = screen.getByLabelText("Scrub this snap");
    fireEvent.change(scrub, { target: { value: "62" } });
    const enter = screen.getByRole("button", { name: "Full view" });
    fireEvent.click(enter);
    expect(outside).toHaveAttribute("inert");
    expect(document.documentElement.style.overflow).toBe("hidden");
    expect(screen.getByLabelText("Scrub this snap")).toBe(scrub);
    expect(scrub).toHaveValue("62");
    fireEvent.keyDown(enter, { key: "Escape" });
    expect(enter).toHaveFocus();
    expect(outside).not.toHaveAttribute("inert");
    expect(scrub).toHaveValue("62");
    fireEvent.click(enter);
    unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });
  it("reveals a return touchdown only at the whistle and hides it on rewind", () => {
    const game = fixture("return", 1);
    game.events[0] = snap(1, { outcome: "interception", turnover: true, scoringSide: "away", points: 6,
      after: { ...start, phase: "try", offense: "away", score: { home: 0, away: 6 } } });
    render(<FilmRoom game={game} spoilerSafe />);
    const seek = (value: number) => fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value } });
    seek(98);
    expect(screen.queryByText("Touchdown")).toBeNull();
    seek(100);
    expect(screen.getByText("Touchdown")).toBeVisible();
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("6");
    seek(40);
    expect(screen.queryByText("Touchdown")).toBeNull();
  });
  it("uses official credits and rulings instead of raw ball travel", () => {
    expect(broadcastResult(snap(1, { yards: 27 }))).toMatchObject({ label: "+8 yds" });
    expect(broadcastResult(snap(1, { outcome: "interception", yards: 27, turnover: true })).label).toBe("Intercepted");
    expect(broadcastResult(snap(1, { outcome: "penalty", yards: 71 })).tone).toBe("flag");
    expect(broadcastResult(snap(1, { points: 2, scoringSide: "away" })).label).toBe("Safety");
    expect(broadcastResult(snap(1, { before: { ...start, phase: "try" }, points: 2,
      scoringSide: "away" })).label).toBe("Try return");
    expect(broadcastResult(snap(1, { before: { ...start, phase: "try" }, outcome: "twoPoint",
      offenseConcept: "Try kneel" })).label).toBe("Kneel");
  });

  it("distinguishes a return from a touchback or an unfielded kick at the whistle", () => {
    const kick = snap(1, { outcome: "kickoff", credits: [
      { side: "home", player: "k", stat: "kickoffTouchbacks", value: 1 },
    ] });
    expect(broadcastResult(kick).label).toBe("Touchback");
    expect(broadcastResult(snap(1, { outcome: "punt", yards: 48, returnYards: 9 })).label).toBe("9 yd return");
    expect(broadcastResult(snap(1, { outcome: "punt", yards: 48, credits: [] })).label).toBe("Punt");
    expect(broadcastResult(snap(1, { outcome: "onside" })).label).toBe("Recovered");
  });

  it("switches camera on the same snap and returns a saved identifier", () => {
    const save = vi.fn();
    render(<FilmRoom game={fixture("test", 1)} initialSequence={2} spoilerSafe onSaveClip={save} />);
    fireEvent.click(screen.getByRole("button", { name: "Camera" }));
    expect(screen.getByRole("img", { name: /All-22 field/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save clip" }));
    expect(save).toHaveBeenCalledWith(2);
    fireEvent.click(screen.getByRole("button", { name: "Play by play" }));
    expect(screen.queryByText("Recorded completion 8")).toBeNull();
    expect(screen.getByText("At the line")).toBeInTheDocument();
  });
  it("closes an explicitly revealed scorebook when the coach hides results again", () => {
    const game = fixture("privacy", 2);
    const view = render(<FilmRoom game={game} spoilerSafe />);
    fireEvent.click(screen.getByRole("button", { name: "Reveal scorebook" }));
    expect(screen.getByRole("button", { name: /Burnside, Pass attempts.*show snaps/i })).toBeVisible();
    view.rerender(<FilmRoom game={game} spoilerSafe={false} />);
    view.rerender(<FilmRoom game={game} spoilerSafe />);
    expect(
      screen.queryByRole("button", { name: /Burnside, Pass attempts.*show snaps/i }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Reveal scorebook" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Broadcast" })).toHaveAttribute("aria-pressed", "true");
  });
  it("opens scoring cells to their authoritative plays", () => {
    render(<FilmRoom game={fixture("first", 2)} />);
    fireEvent.click(screen.getByRole("button", { name: "Scorebook" }));
    fireEvent.click(
      screen.getByRole("button", {
        name: /Burnside, Pass attempts, 10, show snaps/i,
      }),
    );
    expect(
      within(screen.getByRole("region", { name: "Selected statistic film" })).getAllByRole("button", {
        name: /Watch snap/,
      }),
    ).toHaveLength(10);
  });
  it("previews the exact scout situation before applying either coaching response", () => {
    const game = fixture("recommendations", 1);
    // The same opponent goes on defense on 3rd-and-7 and on offense on 1st-and-10.
    game.events[0].before = { ...start, toGo: 7 };
    game.events[1].before = { ...start, offense: "away", down: 1, toGo: 10 };
    game.events[1].credits = [{ side: "away", player: null, stat: "plays", value: 1 }];
    const apply = vi.fn();
    render(<Reports games={[game]} teamId="arches" throughWeek={1} mode="scout" onOpenClip={vi.fn()} onApply={apply} />);
    for (const cut of scoutCuts.slice(0, 2)) {
      const card = screen.getByText(cut.title).closest("article")!;
      fireEvent.click(within(card).getByText("Coaching response"));
      expect(card.querySelector("details")).toHaveTextContent(cut.label);
      fireEvent.click(within(card).getByRole("button", { name: cut.adjustment.label }));
      expect(apply).toHaveBeenLastCalledWith(cut.adjustment);
    }
  });
  it("opens a counterexample by the same fixture and sequence as its source", () => {
    const open = vi.fn();
    render(
      <Reports
        games={[fixture("first", 1)]}
        mode="scout"
        teamId="arches"
        throughWeek={1}
        onOpenClip={open}
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: /Counterexample/ }));
    expect(open).toHaveBeenCalledWith("first", 1);
  });
});
describe("calibration and perspective", () => {
  it("withholds unsupported cells, scores turnovers from the snap offense, and evaluates independent holdouts", () => {
    const games = [fixture("train-a", 1), fixture("train-b", 2)].map((g) => g.events);
    const model = fitCalibration(games, 2);
    expect(estimate(start, model, "wp")?.mean).toBe(1);
    expect(estimate({ ...start, yard: 92 }, model, "wp")).toBeNull();
    const final = snap(23, {
      after: {
        ...start,
        offense: "away",
        phase: "final",
        score: { home: 7, away: 0 },
      },
    });
    expect(playValue(final, model).wpa).toBe(0);
    const stats = evaluateHoldout([fixture("holdout", 20).events], model);
    expect(stats.all.brier).toBe(0);
    expect(stats.all.wpCoverage).toBe(1);
  });
});

describe("calls at the line", () => {
  const calls = () => screen.getByRole("group", { name: "Calls at the line" });
  const trace = { callId: "quick-outs", label: "Trestle Switch", reason: "rule: Protect a late lead", decisionClock: 233 };

  it.each([
    ["burn", "Your offense", "ARC defense", "Pressure"],
    ["arches", "Your defense", "BRN offense", "Mesh"],
  ])("shows %s its recorded decision through the whistle", (owner, unit, opponent, publicCall) => {
    const game = fixture("rules", 2);
    game.events[0].before.clock = 249;
    game.events[0].after.clock = 227;
    render(<FilmRoom game={game} ownerTeamId={owner} overlay={[{ seq: 1, trace }]} />);
    const scoreboard = screen.getByLabelText("Broadcast scoreboard");
    expect(scoreboard).toHaveTextContent("3:53");
    expect(calls().firstElementChild).toHaveTextContent(unit);
    expect(calls()).toHaveTextContent("Trestle Switch");
    expect(calls()).toHaveTextContent("Rule · Protect a late lead · 3:53");
    expect(calls()).toHaveTextContent(opponent);
    expect(calls()).toHaveTextContent(publicCall);
    expect(screen.queryByRole("status", { name: "Snap breakdown" })).toBeNull();
    expect(screen.queryByText("Recorded completion 1")).toBeNull();
    fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "66" } });
    expect(calls()).toHaveTextContent("Trestle Switch");
    expect(screen.queryByText("Recorded completion 1")).toBeNull();
    fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "100" } });
    const result = screen.getByRole("status", { name: "Snap breakdown" });
    expect(scoreboard).toHaveTextContent("3:47");
    expect(result).toHaveTextContent("Recorded completion 1");
    expect(result).toHaveTextContent("BRN · 3rd & 5");
    expect(result).toHaveTextContent("The back picked up the extra rusher.");
  });

  it("shows spectators both public concepts even if an old private overlay is supplied", () => {
    render(<FilmRoom game={fixture("public", 2)} ownerTeamId="other-team" overlay={[{ seq: 1, trace }]} />);
    expect(screen.getByLabelText("Broadcast scoreboard")).toHaveTextContent("15:00");
    expect(calls()).toHaveTextContent("BRN offenseMesh");
    expect(calls()).toHaveTextContent("ARC defensePressure");
    expect(screen.queryByText("Trestle Switch")).toBeNull();
    expect(screen.queryByText(/Protect a late lead/)).toBeNull();
    expect(screen.queryByRole("option", { name: "Called vs. actual" })).toBeNull();
  });

  it.each([
    ["kneel", "Quarterback kneel"], ["punt", "Punt"], ["spike", "Clock spike"],
    ["fieldGoal", "Field goal"], ["missedFieldGoal", "Field goal"], ["twoPoint", "Two-point try"],
    ["extraPoint", "Extra-point kick"], ["timeout", "Team timeout"], ["twoMinute", "Two-minute warning"],
    ["periodEnd", "End of Q1"],
  ] as const)("announces the actual %s call on an archived tape", (outcome, label) => {
    const game = fixture("archive", 1);
    game.events = [snap(1, { outcome, offenseConcept: "counter", commentary: "Hidden result" })];
    render(<FilmRoom game={game} />);
    expect(calls()).toHaveTextContent(label);
    expect(calls()).not.toHaveTextContent(/counter/i);
    expect(screen.queryByText("Hidden result")).toBeNull();
  });

  it("draws a saved shell-only edit as called under each fixture’s original rules", () => {
    const book = starterBook();
    const press = book.plays.find((p) => p.id === "press-one")!;
    const disguised = { ...press, shell: "cover2" as const };
    book.plays = [disguised];
    const row = { callId: press.id, label: "Shore patrol", reason: "opening script" };
    const recorded = { ...snap(1), before: { ...start, offense: "away" as const }, privateTrace: { home: row, away: null } };
    const project = (rulesVersion: 3 | 4) => projectLocalFilm({ ...fixture("frozen", 1), rulesVersion }, [recorded], book);
    const film = render(<FilmRoom {...project(3)} />);
    fireEvent.change(screen.getByRole("combobox", { name: "Traces", hidden: true }), { target: { value: "design" } });
    const calledPaths = () => Array.from(film.container.querySelectorAll(".csf-field path title"), (t) => t.textContent);
    const before = calledPaths();
    expect(before.some((s) => s?.includes("CB1 · man"))).toBe(true);
    film.rerender(<FilmRoom {...project(4)} />);
    const after = calledPaths();
    expect(after.some((s) => s?.includes("CB1 · flat"))).toBe(true);
    expect(after.some((s) => s?.includes("FS · deep half"))).toBe(true);
    expect(after).not.toEqual(before);
  });

  it("projects local film into public events and a single coach's frozen designs", () => {
    const header = fixture("scrimmage", 0);
    const recorded = { ...header.events[0], privateTrace: {
      home: trace, away: { callId: "press-one", label: "Opponent's private pressure", reason: "rule: secret" },
    } };
    const owned = projectLocalFilm(header, [recorded], starterBook());
    expect(owned.overlay).toEqual([{ seq: 1, trace }]);
    expect(owned.game.events[0]).not.toHaveProperty("privateTrace");
    expect(Object.keys(owned.game.designs!)).toEqual(["quick-outs"]);
    expect(JSON.stringify(owned)).not.toContain("Opponent's private pressure");
    const spectator = projectLocalFilm(header, [recorded]);
    expect(spectator.overlay).toEqual([]);
    expect(spectator.ownerTeamId).toBeUndefined();
    expect(spectator.game.designs).toEqual({});
    expect(spectator.game.events).toEqual(owned.game.events);
  });
});

describe("film controls and scorer reconciliation", () => {
  it("supports paused, keyboard-operable scrubbing and owner-only called-route overlays", () => {
    const game = fixture("play", 1);
    game.starterVersion = 1;
    render(
      <FilmRoom
        game={game}
        ownerTeamId="burn"
        overlay={[
          {
            seq: 1,
            trace: {
              callId: "quick-outs",
              label: "My out package",
              reason: "Third and medium",
            },
          },
        ]}
      />,
    );
    fireEvent.click(screen.getByText("Viewing controls"));
    fireEvent.change(screen.getByRole("combobox", { name: "Traces" }), {
      target: { value: "design" },
    });
    expect(screen.getByText(/Gold dashes/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Scrub this snap"), {
      target: { value: "87" },
    });
    expect(screen.getByRole("slider", { name: "Scrub this snap" })).toHaveValue("87");
  });
  it("does not offer private designs without an authorized trace", () => {
    render(<FilmRoom game={fixture("play", 1)} />);
    fireEvent.click(screen.getByText("Viewing controls"));
    expect(screen.queryByRole("option", { name: "Called vs. actual" })).toBeNull();
  });
  it("keeps the scrubber in place when a later drive brings a coach's new design", () => {
    const game = { ...fixture("live", 1), events: [snap(1)] };
    const build = vi.fn();
    const viewer = render(<FilmRoom game={game} ownerTeamId="burn" onBuildVariation={build} />);
    fireEvent.click(screen.getByText("Viewing controls"));
    fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "68" } });
    viewer.rerender(
      <FilmRoom
        ownerTeamId="burn"
        game={{
          ...game, events: [...game.events, snap(2)],
          designs: { harbor: { assignments: [], direction: 1, unit: "offense" } },
        }}
        overlay={[{ seq: 2, trace: { callId: "harbor", label: "Harbor cross", reason: "Third down" } }]}
        onBuildVariation={build}
      />,
    );
    expect(screen.getByLabelText("Scrub this snap")).toHaveValue("68");
    expect(screen.queryByRole("option", { name: "Called vs. actual" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Next snap" }));
    expect(screen.getByRole("option", { name: "Called vs. actual" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Build variation" }));
    expect(build).toHaveBeenCalledWith("harbor");
  });
  it("opens compact scouting events without rendering animation paths", () => {
    const game = fixture("compact", 2);
    const compact = game.events.map(({ actors, ball, ...s }) => s) as PublicSnap[];
    render(
      <Reports
        teamId="burn"
        mode="review"
        games={[{ ...game, events: compact }]}
        throughWeek={2}
        onOpenClip={() => {}}
      />,
    );
    expect(screen.getByRole("heading", { name: "Turning points" })).toBeInTheDocument();
    expect(screen.getByText("Red-zone touchdowns")).toBeInTheDocument();
  });
});

describe("published player guide and zero denominators", () => {
  it("does not invent a third-down percentage with no attempts", async () => {
    const { measures, projectMeasure } = await import("@/components/callSheet/statistics");
    const third = measures.find((m) => m.key === "third")!;
    expect(projectMeasure([], "home", third).formatted).toBe("—");
    const s = snap(1, {
      credits: [
        { side: "home", stat: "thirdDownAttempts", player: null, value: 1 },
        { side: "home", stat: "thirdDownConversions", player: null, value: 1 },
      ],
    });
    expect(projectMeasure([s], "home", third)).toMatchObject({
      formatted: "100%",
      sum: 1,
      n: 1,
      clips: [s],
    });
  });
  it("places turnover points and the probability change on the prior offense", () => {
    const model = fitCalibration([fixture("one", 1).events, fixture("two", 1).events], 2);
    const take = snap(1, {
      turnover: true,
      points: 6,
      scoringSide: "away",
      after: {
        ...start,
        offense: "away",
        phase: "final",
        score: { home: 0, away: 6 },
      },
    });
    expect(playValue(take, model)).toMatchObject({ epa: -13, wpa: -1 });
  });
  it("shows announced depth, strengths and availability before the first game", async () => {
    const { TeamGuide } = await import("@/components/callSheet/TeamGuide");
    const { rerender } = render(<TeamGuide week={1} name="Branch County" rows={[]} />);
    expect(screen.getByRole("region", { name: "Depth chart pending" })).toHaveTextContent("Week 1");
    rerender(
      <TeamGuide
        week={1}
        name="Branch County"
        rows={[
          {
            name: "May Calder",
            position: "QB",
            number: 4,
            role: "Quarterback",
            depth: 1,
            strength: "vision",
            available: true,
          },
          {
            name: "Kit Moss",
            position: "P",
            number: 16,
            role: "Punter",
            depth: 1,
            strength: "power",
            available: false,
          },
        ]}
      />,
    );
    expect(screen.queryByRole("region", { name: "Depth chart pending" })).not.toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "#4 May Calder" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Special teams" }));
    expect(screen.getByText("Out")).toBeInTheDocument();
    expect(screen.queryByText("May Calder")).toBeNull();
  });
});

it.each([undefined, 1, 2, 3, 4] as const)("opens the matching probability model for a rules-%s reel", async (rulesVersion) => {
  render(<FilmRoom game={{ ...fixture("model", 3), rulesVersion }} />);
  fireEvent.click(screen.getByRole("button", { name: "Scorebook" }));
  fireEvent.click(screen.getByText("Win probability & expected points"));
  // The first opening imports four versioned calibration tables. Wait for the actual module
  // to load even on a busy runner, then verify the version chosen by the real scorebook.
  await act(async () => { await vi.dynamicImportSettled(); });
  expect(await screen.findByText(new RegExp(`DH Pro v${rulesVersion ?? 1} uses 320 reference games`), {}, { timeout: 5000 })).toBeInTheDocument();
  expect(screen.queryByText(/NaN/)).toBeNull();
});

describe("broadcast motion clock", () => {
  function setupClock(reduced = false, game = fixture("motion", 1), isGrowing = false) {
    vi.useFakeTimers({
      toFake: ["setTimeout", "clearTimeout", "performance", "requestAnimationFrame", "cancelAnimationFrame"],
    });
    const preference = window.matchMedia("(prefers-reduced-motion: reduce)");
    vi.spyOn(window, "matchMedia").mockReturnValue({ ...preference, matches: reduced });
    return render(<FilmRoom game={game} isGrowing={isGrowing} spoilerSafe />);
  }
  const elapse = (ms: number) =>
    act(() => {
      vi.advanceTimersByTime(ms);
    });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it("holds the coach's scrubbed diagram until the next reduced-motion cue without animating frames", () => {
    setupClock(true);
    const dial = screen.getByRole("slider", { name: "Scrub this snap" });
    const frames = vi.spyOn(window, "requestAnimationFrame");
    fireEvent.change(dial, { target: { value: "73" } });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    elapse(500);
    expect(dial).toHaveValue("73");
    elapse(370);
    expect(dial).toHaveValue("100");
    expect(screen.getByText("Recorded completion 1")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next snap" }));
    expect(dial).toHaveValue("0");
    elapse(3_250);
    expect(dial).toHaveValue("54");
    expect(frames).not.toHaveBeenCalled();
  });

  it("stops under the scrubber and on backgrounding, then resumes the same snap", () => {
    setupClock();
    const dial = screen.getByRole("slider", { name: "Scrub this snap" });
    const play = () => fireEvent.click(screen.getByRole("button", { name: "Play" }));
    play();
    elapse(1_800);
    const first = Number(dial.getAttribute("value"));
    expect(first).toBeGreaterThan(0);
    fireEvent.pointerDown(dial);
    elapse(5_000);
    expect(dial).toHaveValue(String(first));
    play();
    elapse(300);
    const second = Number(dial.getAttribute("value"));
    expect(second).toBeGreaterThan(first);
    const visibility = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    elapse(10_000);
    visibility.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(dial).toHaveValue(String(second));
    play();
    elapse(200);
    expect(Number(dial.getAttribute("value"))).toBeGreaterThan(second);
    expect(screen.getByText("#1")).toBeVisible();
  });

  it("keeps the visible frame paused when a queued animation update lands later", () => {
    setupClock();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    elapse(2000);
    const dial = screen.getByRole<HTMLInputElement>("slider", { name: "Scrub this snap" });
    const lastVisible = dial.value;
    act(() => {
      startTransition(() => { vi.advanceTimersByTime(160); });
      fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    });
    expect(screen.getByRole("button", { name: "Play" })).toBeVisible();
    expect(dial).toHaveValue(lastVisible);
    elapse(160);
    expect(dial).toHaveValue(lastVisible);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(dial).toHaveValue(lastVisible);
    elapse(160);
    expect(Number(dial.value)).toBeGreaterThan(Number(lastVisible));
  });

  it.each([1, 2, 4])("announces and holds a normal play at %s×, with manual and background pauses", (speed) => {
    setupClock();
    const room = screen.getByRole("region", { name: "Game film" });
    for (let n = 1; n < speed; n *= 2) fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    const toggle = (name: string) => fireEvent.click(screen.getByRole("button", { name }));
    toggle("Play");
    elapse(700);
    toggle("Pause");
    elapse(4000);
    expect(room).toHaveAttribute("data-phase", "intro");
    toggle("Play");
    elapse(799);
    expect(room).toHaveAttribute("data-phase", "intro");
    elapse(1);
    expect(room).toHaveAttribute("data-phase", "action");
    elapse(3200 / speed + 16);
    expect(room).toHaveAttribute("data-phase", "recap");
    expect(screen.getByText("Recorded completion 1")).toBeVisible();
    elapse(984);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    fireEvent(document, new Event("visibilitychange"));
    elapse(20_000);
    hidden.mockReturnValue(false);
    fireEvent(document, new Event("visibilitychange"));
    expect(screen.getByText("#1")).toBeVisible();
    toggle("Play");
    elapse(2499);
    expect(screen.getByText("#1")).toBeVisible();
    elapse(18);
    expect(screen.getByText("#2")).toBeVisible();
  });

  it("starts the full recap hold when a delayed render shows the result", () => {
    setupClock();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    elapse(1500);
    // Hold React's commit until 400 ms after the expected whistle.
    elapse(3600);
    expect(screen.getByRole("region", { name: "Game film" })).toHaveAttribute("data-phase", "recap");
    expect(screen.getByText("Recorded completion 1")).toBeVisible();
    elapse(3499);
    expect(screen.getByText("#1")).toBeVisible();
    elapse(1);
    expect(screen.getByText("#2")).toBeVisible();
  });

  it("preserves the current frame when speed changes and keeps the recap at its remaining duration", () => {
    setupClock();
    const scrubber = screen.getByLabelText("Scrub this snap");
    fireEvent.change(scrubber, { target: { value: "50" } });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    elapse(320);
    expect(Number(scrubber.getAttribute("value"))).toBeCloseTo(60, 0);
    fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    elapse(656);
    expect(screen.getByText("Recorded completion 1")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    elapse(3483);
    expect(screen.getByText("#1")).toBeVisible();
    elapse(18);
    expect(screen.getByText("#2")).toBeVisible();
  });

  it("follows new drives only after the recap and after the viewer resumes a paused live edge", () => {
    const game = fixture("queued", 1, 1, false);
    const viewer = setupClock(false, game, true);
    const room = screen.getByRole("region", { name: "Game film" });
    const replay = (count: number) => viewer.rerender(<FilmRoom game={fixture("queued", 1, count, false)} isGrowing spoilerSafe />);
    const playWhistle = () => {
      fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "100" } });
      fireEvent.click(screen.getByRole("button", { name: "Play" }));
    };
    playWhistle();
    elapse(1000);
    replay(2);
    elapse(2499);
    expect(screen.getByText("#1")).toBeVisible();
    elapse(1);
    expect(screen.getByText("#2")).toBeVisible();
    playWhistle();
    elapse(3500);
    expect(room).toHaveAttribute("data-waiting", "true");
    expect(screen.getByText("Awaiting next drive")).toBeVisible();
    elapse(60_000);
    expect(screen.getByText("#2")).toBeVisible();
    replay(3);
    expect(screen.getByText("#3")).toBeVisible();
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
    playWhistle();
    elapse(3500);
    fireEvent.click(screen.getByRole("button", { name: "Pause" }));
    replay(4);
    elapse(60_000);
    expect(screen.getByText("#3")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByText("#4")).toBeVisible();
    expect(room).toHaveAttribute("data-phase", "intro");
  });

  it("keeps five seconds for important plays and allows Next to cut straight to the new formation", () => {
    const game = fixture("important", 2);
    game.events[0].points = 6;
    setupClock(true, game);
    const room = screen.getByRole("region", { name: "Game film" });
    fireEvent.change(screen.getByLabelText("Scrub this snap"), { target: { value: "100" } });
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    elapse(4999);
    expect(screen.getByText("#1")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Next snap" }));
    expect(screen.getByText("#2")).toBeVisible();
    expect(room).toHaveAttribute("data-phase", "intro");
    expect(screen.getByRole("button", { name: "Pause" })).toBeVisible();
  });

  it("keeps the tape still in the play feed when its container receives a transport shortcut", () => {
    setupClock();
    fireEvent.click(screen.getByRole("button", { name: "Play by play" }));
    fireEvent.keyDown(screen.getByRole("region", { name: "Game film" }), { key: " " });
    elapse(4_200);
    fireEvent.click(screen.getByRole("button", { name: "Broadcast" }));
    expect(screen.getByText("#1")).toBeVisible();
    expect(screen.getByRole("button", { name: "Play" })).toBeVisible();
    expect(screen.getByRole("slider", { name: "Scrub this snap" })).toHaveValue("0");
  });
});

describe("broadcast timing and transport", () => {
  it("maps announcement, action and recap independently and preserves a seek at every speed", () => {
    for (const skip of [false, true]) {
      for (const speed of [1, 2, 4]) {
        const timing = snapTiming(snap(1), speed, skip);
        expect(timing).toEqual({ intro: skip ? 300 : 1500, action: 3200 / speed, recap: 3500 });
        const position = (ms: number) => positionAt(ms, timing);
        expect(playbackPhase(position(timing.intro - 1))).toBe("intro");
        expect(playbackPhase(position(timing.intro))).toBe("action");
        expect(playbackPhase(position(timing.intro + timing.action))).toBe("recap");
        for (const t of [0, 0.13, 0.72, 1]) {
          expect(recordedFrame(position(elapsedAt(playbackClock(t), timing)), false)).toBeCloseTo(t);
        }
      }
    }
    const fourth = snap(1, { before: { ...start, down: 4 }, credits: [{ side: "home", player: null, stat: "fourthDownAttempts", value: 1 }] });
    expect(snapTiming(fourth, 4, false).recap).toBe(5000);
    expect(snapTiming(snap(1, { turnover: true }), 2, true).recap).toBe(5000);
  });

  it("offers stable formation, action and whistle diagrams with reduced motion", () => {
    const diagrams = Array.from({ length: 100 }, (_, i) => recordedFrame(3 * i / 99, true));
    expect([...new Set(diagrams)]).toEqual([0, 0.54, 1]);
  });

  it("reads possession and movement cues only after their recorded transitions", () => {
    const play = snap(1);
    play.ball.control = [
      { t: 0, holder: null, kind: "snap" },
      { t: 0.12, holder: "qb", kind: "held" },
      { t: 0.48, holder: null, kind: "flight" },
      { t: 0.77, holder: null, kind: "dead" },
    ];
    expect(broadcastCall(play, 0)).toBe("At the line");
    expect(broadcastCall(play, 0.47)).toBe("#12 · QB");
    expect(broadcastCall(play, 0.48)).toBe("In flight");
    expect(broadcastCall(play, 0.78)).toBe("Dead ball");
  });

  it("puts the seek control on the monitor, preserves a paused frame across controls, and resets on cutting", () => {
    const game = fixture("spot", 1);
    render(<FilmRoom game={game} spoilerSafe />);
    const dial = screen.getByRole("slider", { name: "Scrub this snap" });
    expect(dial.closest("details")).toBeNull();
    fireEvent.change(dial, { target: { value: "73" } });
    fireEvent.click(screen.getByRole("button", { name: "Camera" }));
    fireEvent.click(screen.getByRole("button", { name: "Playback speed" }));
    expect(dial).toHaveValue("73");
    expect(screen.getByRole("img", { name: /All-22 field/ })).toBeInTheDocument();
    fireEvent.change(dial, { target: { value: "100" } });
    expect(screen.getByText("Recorded completion 1")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next snap" }));
    expect(dial).toHaveValue("0");
    expect(screen.queryByText("Recorded completion 2")).not.toBeInTheDocument();
  });

  it("expands supporting clips directly under the selected stat and collapses on a second tap", () => {
    render(<FilmRoom game={fixture("evidence", 1, 15)} />);
    fireEvent.click(screen.getByRole("button", { name: "Scorebook" }));
    const stat = screen.getByRole("button", { name: /Burnside, Pass attempts/i });
    fireEvent.click(stat);
    const details = screen.getByRole("region", { name: "Selected statistic film" });
    expect(stat).toHaveAttribute("aria-controls", details.id);
    expect(stat.closest("tr")?.nextElementSibling).toContainElement(details);
    expect(within(details).getAllByRole("button", { name: /Watch snap/ })).toHaveLength(12);
    fireEvent.click(within(details).getByRole("button", { name: "Show 3 more" }));
    expect(within(details).getAllByRole("button", { name: /Watch snap/ })).toHaveLength(15);
    fireEvent.click(stat);
    expect(stat).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("region", { name: "Selected statistic film" })).toBeNull();
  });
});
