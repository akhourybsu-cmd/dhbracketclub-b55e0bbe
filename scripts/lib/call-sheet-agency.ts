import {
  defaultPlan,
  generateRoster,
  setProtection,
  starterBook,
  validatePlay,
  type Play,
} from "../../supabase/functions/_shared/call-sheet/book.ts";
import {
  ENGINE_VERSION,
  initialGame,
  simulateSnap,
  type GameInput,
  type SnapEvent,
} from "../../supabase/functions/_shared/call-sheet/engine.ts";
import type { RulesVersion } from "../../supabase/functions/_shared/call-sheet/state.ts";

const library = starterBook();
const find = (id: string) => structuredClone(library.plays.find((p) => p.id === id)!);
const offense = generateRoster("agency-offense");
const defense = generateRoster("agency-defense");
const runningBacks = new Set(offense.filter((player) => player.position === "RB").map((player) => player.id));
const flag = (value: boolean) => (value ? 1 : 0);
type Metric = "pressure" | "scramble" | "underneath" | "conversion" | "backTarget";
function observed(e: SnapEvent, metric: Metric): number {
  switch (metric) {
    case "pressure":
      return flag(e.pressureTime !== null);
    case "scramble":
      return flag(e.outcome === "scramble");
    case "underneath":
      return flag(e.outcome === "complete" && e.airYards < 8);
    case "conversion":
      return flag(e.counted && !e.turnover && (e.yards >= 5 || (e.scoringSide === "home" && e.points === 6)));
    case "backTarget":
      return flag(e.participants.target !== undefined && runningBacks.has(e.participants.target));
  }
}
function setup(o: Play, d: Play, rulesVersion: RulesVersion): GameInput {
  for (const p of [o, d]) if (validatePlay(p).length) throw Error("Invalid test call " + p.name);
  const unit = (side: "offense" | "defense", play: Play) => ({
    id: side,
    name: side,
    roster: side === "offense" ? offense : defense,
    book: { version: 1 as const, plays: [play] },
    plan: { ...defaultPlan(), rules: [{ unit: side, situation: "thirdMedium" as const, playId: play.id }] },
  });
  return {
    rulesVersion,
    gameId: "paired-install",
    seed: "",
    home: unit("offense", o),
    away: unit("defense", d),
    postseason: false,
  };
}
function rep(base: GameInput, seed: string) {
  const input = { ...base, seed },
    s = initialGame(input);
  Object.assign(s, {
    phase: "snap",
    down: 3,
    toGo: 5,
    lineToGain: 55,
    yard: 50,
    offense: "home",
    direction: 1,
    period: 1,
    clock: 440,
    drive: 1,
  });
  return simulateSnap(input, s, undefined, false).event;
}
export function agencyScenarios(count: number, prefix = "agency-holdout-v1", rulesVersion: RulesVersion = ENGINE_VERSION) {
  const deep = find("verticals"),
    quick = find("quick-outs"),
    blitz = find("press-one"),
    bear = find("bear"),
    quarters = find("quarters"),
    match = find("one-robber");
  const samples = (
    [
      ["Six vs five protectors / nickel pressure", deep, blitz, setProtection(deep, 6), blitz],
      ["Six vs five protectors / six-man overload", deep, bear, setProtection(deep, 6), bear],
      ["Quick outs vs verticals / nickel pressure", deep, blitz, quick, blitz],
      ["Quick outs vs verticals / quarters", deep, quarters, quick, quarters],
      [
        "Spy vs hook / five-man rush",
        quick,
        blitz,
        quick,
        { ...blitz, assignments: blitz.assignments.map((a) => (a.slot === "W" ? { ...a, task: "spy" } : a)) },
      ],
      [
        "Spy vs hook / robber",
        quick,
        match,
        quick,
        { ...match, assignments: match.assignments.map((a) => (a.slot === "W" ? { ...a, task: "spy" } : a)) },
      ],
    ] as [string, Play, Play, Play, Play][]
  ).map(([name, o, d, treatO, treatD]) => {
    const control = setup(o, d, rulesVersion),
      treatment = setup(treatO, treatD, rulesVersion);
    const keys: Metric[] = ["pressure", "scramble", "underneath", "conversion", "backTarget"];
    const counters = Object.fromEntries(
      keys.map((k) => [k, { control: 0, treatment: 0, discordant: 0 }]),
    ) as Record<Metric, { control: number; treatment: number; discordant: number }>;
    let changedRushCount = 0;
    let changedSharedArrival = 0;
    for (let i = 0; i < count; i++) {
      const seed = prefix + "-" + i,
        baseline = rep(control, seed),
        changed = rep(treatment, seed);
      if (baseline.rushers !== changed.rushers) changedRushCount++;
      if (baseline.pressureTime !== null && changed.pressureTime !== null && baseline.pressureTime !== changed.pressureTime) {
        changedSharedArrival++;
      }
      for (const k of keys) {
        const a = observed(baseline, k),
          b = observed(changed, k);
        counters[k].control += a;
        counters[k].treatment += b;
        counters[k].discordant += Math.abs(a - b);
      }
    }
    const metrics = Object.fromEntries(
      keys.map((k) => {
        const c = counters[k],
          diff = (c.treatment - c.control) / count,
          se = Math.sqrt(Math.max(0, (c.discordant - count * diff * diff) / (count - 1)) / count);
        return [
          k,
          {
            control: c.control,
            treatment: c.treatment,
            deltaPP: diff * 100,
            low95: (diff - 1.96 * se) * 100,
            high95: (diff + 1.96 * se) * 100,
          },
        ];
      }),
    );
    return { name, count, metrics, changedRushCount, changedSharedArrival };
  });
  return samples;
}
