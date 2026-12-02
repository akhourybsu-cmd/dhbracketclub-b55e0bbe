import { describe, expect, it } from "vitest";
import { defaultPlan, generateRoster, starterBook } from "../../supabase/functions/_shared/call-sheet/book";
import {
  chooseKick,
  fieldGoalProbability,
  headwind,
  resolveKick,
} from "../../supabase/functions/_shared/call-sheet/kicking";
import {
  initialGame,
  simulateSnap,
  type GameInput,
  type GameState,
} from "../../supabase/functions/_shared/call-sheet/engine";
import { stream } from "../../supabase/functions/_shared/call-sheet/state";

const team = (id: string) => ({
  id,
  name: id,
  roster: generateRoster(id),
  plan: defaultPlan(),
  book: starterBook(),
});
const input: GameInput = {
  rulesVersion: 2,
  gameId: "wind-at-the-goalposts",
  seed: "specialists",
  home: team("Bay"),
  away: team("Ridge"),
};
const kicker = input.home.roster.find((p) => p.position === "K")!;
const state = (overrides: Partial<GameState> = {}): GameState => ({
  ...initialGame(input),
  offense: "home",
  direction: 1,
  phase: "snap",
  period: 4,
  clock: 39,
  down: 4,
  toGo: 2,
  yard: 73,
  lineToGain: 75,
  score: { home: 20, away: 23 },
  ...overrides,
});
const choice = (overrides: Partial<GameState>) =>
  chooseKick(state(overrides), input.home.plan, kicker, 0, false, () => 0.5);

describe("DH Pro 2 special teams", () => {
  it("plays the clock, margin and remaining possessions on fourth down", () => {
    expect(choice({})).toBe("fieldGoal");
    expect(choice({ score: { home: 19, away: 23 } })).toBe("play");
    expect(choice({ yard: 30 })).toBe("play");
    expect(choice({ yard: 30, clock: 490, toGo: 9 })).toBe("punt");
    expect(choice({ period: 2, down: 2, clock: 5, score: { home: 3, away: 17 } })).toBe("fieldGoal");
    expect(
      chooseKick(
        state({ period: 5, clock: 510, otPossessions: { home: 0, away: 1 }, score: { home: 20, away: 27 } }),
        input.home.plan,
        kicker,
        0,
        true,
        () => 0.95,
      ),
    ).toBe("play");
  });

  it("makes distance, specialist accuracy and stadium wind affect kick odds", () => {
    const odds = (distance: number, wind: number) => fieldGoalProbability(kicker, distance, wind, 0, 1);
    expect(odds(32, 0)).toBeGreaterThan(odds(45, 0));
    expect(odds(45, 0)).toBeGreaterThan(odds(61, 0));
    expect(odds(55, headwind(12, -1))).toBeGreaterThan(odds(55, headwind(12, 1)));
    expect(odds(55, 0)).toBeGreaterThan(
      fieldGoalProbability({ ...kicker, ratings: { ...kicker.ratings, technique: 60 } }, 55, 0, 0, 1),
    );
  });

  it("uses the specialist who actually dressed on the credited snap", () => {
    const alternate: GameInput = {
      ...input,
      home: {
        ...input.home,
        roster: input.home.roster.map((p) =>
          p.id === kicker.id ? { ...p, ratings: { power: 45, technique: 45, vision: 45, speed: 45 } } : p,
        ),
      },
    };
    const punter = input.home.roster.find((p) => p.position === "P")!;
    for (let seq = 0; seq < 64; seq++) {
      const injured = state({
        seq,
        phase: "try",
        period: 1,
        clock: 600,
        yard: 85,
        score: { home: 6, away: 0 },
        injuries: { [kicker.id]: 8 },
      });
      const one = simulateSnap(input, injured, undefined, false).event;
      const two = simulateSnap(alternate, injured, undefined, false).event;
      expect(one.participants.kicker).toBe(punter.id);
      expect(two.credits).toEqual(one.credits);
    }
  });

  it("can produce a rare full-field return and usually fields a much shorter kick", () => {
    const attack = [kicker, ...input.home.roster.slice(0, 10)];
    const defense = input.away.roster.slice(8, 19);
    let long = 0,
      ordinary = 0;
    for (let game = 0; game < 5000; game++) {
      const kick = resolveKick(
        "kickoff",
        state({ period: 1, yard: 35 }),
        input.home.plan,
        35,
        0,
        attack,
        defense,
        stream(12345, game, 7),
      );
      if ((kick.returnYards ?? 0) >= 95) long++;
      if ((kick.returnYards ?? 0) > 0 && kick.returnYards! <= 40) ordinary++;
    }
    expect(long).toBeGreaterThan(0);
    expect(long).toBeLessThan(80);
    expect(ordinary).toBeGreaterThan(1800);
  });
});
