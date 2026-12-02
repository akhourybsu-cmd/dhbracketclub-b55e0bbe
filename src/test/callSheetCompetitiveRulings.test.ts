import { describe, expect, it } from "vitest";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  type Player,
} from "../../supabase/functions/_shared/call-sheet/book";
import {
  initialGame,
  scorebook,
  simulateSnap,
  type EngineTeam,
  type GameInput,
  type GameState,
  type SnapDecision,
} from "../../supabase/functions/_shared/call-sheet/engine";

const franchise = (id: string): EngineTeam => ({
  id,
  name: id,
  roster: generateRoster(id),
  book: starterBook(),
  plan: { ...defaultPlan(), openingScript: ["inside-zone"], rules: [] },
});
const match: GameInput = {
  gameId: "competitive-rulings",
  seed: "week-one",
  rulesVersion: 3,
  home: franchise("Harbor"),
  away: franchise("Grove"),
};
const state = (extra: Partial<GameState> = {}): GameState => ({
  ...initialGame(match),
  phase: "snap",
  offense: "home",
  direction: 1,
  clock: 500,
  drive: 2,
  yard: 35,
  down: 1,
  lineToGain: 45,
  toGo: 10,
  ...extra,
});
const holding = { name: "Defensive holding", against: "away", yards: 5 } as const;
function ref(decision: SnapDecision, overrides: Partial<GameState> = {}) {
  return simulateSnap(match, state(overrides), { offeredFoul: holding, ...decision });
}

describe("DH Pro 3 penalty elections", () => {
  it("keeps the go-ahead touchdown from the two with 45 seconds left", () => {
    const { event, state: next } = ref(
      { outcome: "run", yards: 2, seconds: 5 },
      {
        period: 4,
        clock: 45,
        score: { home: 14, away: 17 },
        yard: 98,
        lineToGain: 100,
        toGo: 2,
      },
    );
    expect(event.penalty?.disposition).toBe("declined");
    expect(next).toMatchObject({ phase: "try", score: { home: 20, away: 17 } });
    expect(scorebook([event]).teams.home).toMatchObject({ rushAttempts: 1, rushYards: 2, pointsScored: 6 });
    expect(event.credits.some((c) => c.stat === "penalties")).toBe(false);
  });

  it("elects the live foul in a seeded game and replays the frozen v2 ruling", () => {
    const before = state({
      seq: 110,
      period: 4,
      clock: 45,
      warnings: [4],
      score: { home: 14, away: 17 },
      yard: 98,
      lineToGain: 100,
      toGo: 2,
    });
    const current = simulateSnap(match, before).event;
    const archived = simulateSnap({ ...match, rulesVersion: 2 }, before).event;
    expect(current).toMatchObject({
      outcome: "run",
      points: 6,
      penalty: { name: "Defensive holding", disposition: "declined" },
    });
    expect(archived).toMatchObject({
      outcome: "penalty",
      points: 0,
      penalty: { name: "Defensive holding", disposition: "accepted" },
    });
  });

  it("accepts defensive holding on a 23-yard interception and voids every credit from the return", () => {
    const play = { outcome: "interception", yards: 23, returnYards: 17 } as const;
    const actual = ref(play);
    expect(simulateSnap(match, state(), play).state.offense).toBe("away");
    expect(actual.state).toMatchObject({ offense: "home", yard: 40, down: 1, lineToGain: 50 });
    expect(actual.event).toMatchObject({
      outcome: "penalty",
      counted: false,
      turnover: false,
      penalty: { disposition: "accepted" },
    });
    expect(actual.event.credits.map((c) => [c.side, c.stat, c.value])).toEqual([
      ["away", "penalties", 1],
      ["away", "penaltyYards", 5],
    ]);
  });

  it("lets the defense keep possession on fourth down and on a lost fumble", () => {
    const offeredFoul = { name: "Offensive holding", against: "home", yards: 10 } as const;
    for (const play of [
      { outcome: "run", yards: 2 },
      { outcome: "fumble", yards: 8, lost: true },
    ] as const) {
      const { event, state: next } = ref({ ...play, offeredFoul }, { down: 4, toGo: 3, lineToGain: 38 });
      expect(event.penalty?.disposition).toBe("declined");
      expect(next.offense).toBe("away");
      expect(event.counted).toBe(true);
    }
  });

  it("compares the next series: a 14-yard gain can be worse than five and an automatic first", () => {
    const play = { outcome: "complete", yards: 14 } as const;
    expect(ref(play).event.penalty?.disposition).toBe("declined");
    expect(ref(play, { down: 3, toGo: 20, lineToGain: 55 }).event.penalty?.disposition).toBe("accepted");
  });

  it("values a rolling late clock differently when protecting or chasing a lead", () => {
    const play = { outcome: "run", yards: 5, seconds: 5 } as const;
    const late = { period: 4, clock: 45, timeouts: { home: 0, away: 0 } };
    const protect = ref(play, { ...late, score: { home: 17, away: 14 } });
    const chase = ref(play, { ...late, score: { home: 14, away: 17 } });
    expect(protect.event.penalty?.disposition).toBe("declined");
    expect(protect.state.clockRunning).toBe(true);
    expect(chase.event.penalty?.disposition).toBe("accepted");
    expect(chase.state.clockRunning).toBe(false);
  });

  it("preserves an untimed down when a defensive penalty can keep a losing game alive", () => {
    const { event, state: next } = ref(
      { outcome: "complete", yards: 15, seconds: 6 },
      {
        period: 4,
        clock: 5,
        score: { home: 14, away: 17 },
      },
    );
    expect(event.penalty?.disposition).toBe("accepted");
    expect(next).toMatchObject({ clock: 0, untimed: true, offense: "home", phase: "snap" });
  });
});

const assigned = (team: EngineTeam, role: string) => team.roster.find((p) => p.active && p.role === role)!;
const swap = (team: EngineTeam, a: Player, b: Player): EngineTeam => ({
  ...team,
  roster: team.roster.map((p) =>
    p.id === a.id ? { ...p, role: b.role } : p.id === b.id ? { ...p, role: a.role } : p,
  ),
});
const carry = { outcome: "run", yards: 5 } as const;
describe("DH Pro 3 working personnel assignments", () => {
  const feature = assigned(match.home, "Feature back");
  const third = assigned(match.home, "Third-down back");
  const swapped = { ...match, home: swap(match.home, feature, third) };

  it("moves real carries, film and official workload between assigned backs on the same frozen snaps", () => {
    for (const [down, before, after] of [
      [1, feature, third],
      [3, third, feature],
    ] as const) {
      const snap = state({ down });
      for (const [game, back] of [
        [match, before],
        [swapped, after],
      ] as const) {
        const { event } = simulateSnap(game, snap, carry);
        expect(event.participants.runner).toBe(back.id);
        expect(event.ball.carrier).toBe(back.id);
        expect(event.actors.filter((p) => p.side === "home" && p.position === "RB").map((p) => p.id)).toEqual(
          [back.id],
        );
        expect(scorebook([event]).players[back.id]).toMatchObject({
          rushAttempts: 1,
          rushYards: 5,
          offensiveSnaps: 1,
        });
      }
    }
  });

  it("dresses a fullback and a separate deep back for Heavy I and credits the lead block", () => {
    const team = { ...match.home, plan: { ...match.home.plan, openingScript: ["pull-power"] } };
    const { event } = simulateSnap({ ...match, home: team }, state(), carry);
    const fullback = assigned(team, "Fullback");
    expect(event.participants.runner).toBe(feature.id);
    expect(new Set(event.actors.map((p) => p.id)).size).toBe(22);
    expect(scorebook([event]).players[fullback.id]).toMatchObject({ offensiveSnaps: 1, runBlockSnaps: 1 });
  });

  it("fills vacancies by eligible depth after checking assignment, weekly status and in-game injuries", () => {
    const order = match.home.roster
      .filter((p) => p.active && p.position === "RB")
      .sort((a, b) => a.depth - b.depth);
    expect(order.length).toBeGreaterThanOrEqual(4);
    const roster = match.home.roster.map((p) =>
      p.id === order[0].id
        ? { ...p, role: "Third-down back", depth: 54 }
        : p.id === order[1].id
          ? { ...p, role: "Third-down back", active: false }
          : p.position === "RB"
            ? { ...p, role: "Feature back" }
            : p,
    );
    const { event } = simulateSnap(
      { ...match, home: { ...match.home, roster } },
      state({ down: 3, injuries: { [order[2].id]: 3 } }),
      carry,
    );
    expect(event.participants.runner).toBe(order[3].id);
    expect(event.actors.some((p) => order.slice(0, 3).some((unavailable) => unavailable.id === p.id))).toBe(
      false,
    );
    expect(new Set(event.actors.map((p) => p.id)).size).toBe(22);
  });

  it.each(["punt", "kickoff"] as const)(
    "credits the designated returner on a %s and keeps a backfield swap off special teams",
    (outcome) => {
      const returner = assigned(match.away, "Returner"),
        replacement = assigned(match.away, "Gunner");
      const snap = state({
        phase: outcome === "punt" ? "snap" : "kickoff",
        down: outcome === "punt" ? 4 : 1,
      });
      const kick = { outcome, yards: 48, returnYards: 11, fielding: "returned" } as const;
      const original = simulateSnap(match, snap, kick).event;
      const changed = simulateSnap(
        { ...match, away: swap(match.away, returner, replacement) },
        snap,
        kick,
      ).event;
      expect(original.participants.returner).toBe(returner.id);
      expect(changed.participants.returner).toBe(replacement.id);
      expect(scorebook([changed]).players[replacement.id]).toMatchObject({
        [outcome + "Returns"]: 1,
        [outcome + "ReturnYards"]: 11,
        specialTeamsSnaps: 1,
      });
      const backSwap = simulateSnap(swapped, snap, kick).event;
      expect(backSwap.actors).toEqual(original.actors);
      expect(backSwap.credits).toEqual(original.credits);
    },
  );

  it("uses the assigned holder and long snapper on a placekick and replaces an injured kicker", () => {
    const kicker = assigned(match.home, "Placekicker"),
      punter = assigned(match.home, "Punter");
    const { event } = simulateSnap(match, state({ injuries: { [kicker.id]: 10 } }), { outcome: "fieldGoal" });
    expect(event.participants.kicker).toBe(punter.id);
    expect(event.actors.map((p) => p.id)).not.toContain(kicker.id);
    expect(scorebook([event]).players[assigned(match.home, "Holder").id].specialTeamsSnaps).toBe(1);
    expect(scorebook([event]).players[assigned(match.home, "Long snapper").id].longSnaps).toBe(1);
  });
});
