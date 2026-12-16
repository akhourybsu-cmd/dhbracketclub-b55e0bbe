// Reproducible competitive audit. Every test keeps real, validated coach inputs.
// Run with Node 22+ and --import tsx. The default is 40 x 200 mirrored pairs.
// --varied uses disjoint seeds, rotating talent gaps and stadium wind.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile, readdir } from "node:fs/promises";
import {
  defaultPlan,
  generateRoster,
  ratingKeys,
  setProtection,
  starterBook,
  validateBook,
  validatePlan,
  validateRoster,
  type Play,
  type Playbook,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import {
  ENGINE_VERSION,
  simulateGame,
  scorebook,
  type Side,
} from "../supabase/functions/_shared/call-sheet/engine.ts";

const root = new URL("../supabase/functions/_shared/call-sheet/", import.meta.url);
const hash = createHash("sha256");
for (const f of (await readdir(root)).filter((name) => name.endsWith(".ts")).sort()) {
  hash
    .update(f + "\0")
    .update(await readFile(new URL(f, root)))
    .update("\0");
}
const sourceDigest = hash.digest("hex");
const varied = process.argv.includes("--varied");
const samples = Number(process.argv.find((a) => a.startsWith("--pairs="))?.slice(8) ?? 200);
assert.ok(Number.isSafeInteger(samples) && samples > 0);
const prefix = varied ? "audit-v5-windy" : "audit-v5-paired";
const stock = starterBook();
const passes = stock.plays.filter((p) => p.kind === "pass");
const defenses = stock.plays.filter((p) => p.kind === "coverage");
const first = (id: string) => stock.plays.find((p) => p.id === id)!;
type Condition = { pass?: Play; protection?: number; runRate?: number; defense?: Play };
const slate: Condition[] = [
  {},
  { runRate: 0 },
  ...passes.flatMap((pass) => [5, 6, 7].map((protection) => ({ pass, protection, runRate: 0 }))),
  ...defenses.map((defense) => ({ pass: first("verticals"), protection: 7, runRate: 0, defense })),
  ...["bear", "quarters"].map((id) => ({
    pass: first("mesh"),
    protection: 7,
    runRate: 0,
    defense: first(id),
  })),
];
assert.equal(slate.length, 40);
const rosters = new Map<string, ReturnType<typeof generateRoster>>();
function roster(id: string, gap: number) {
  const key = id + "-" + gap;
  if (!rosters.has(key)) {
    const squad = generateRoster(id);
    for (const player of squad)
      for (const rating of ratingKeys) player.ratings[rating] = Math.max(45, player.ratings[rating] - gap);
    assert.deepEqual(validateRoster(squad, id), []);
    rosters.set(key, squad);
  }
  return rosters.get(key)!;
}
function test({ pass, protection, runRate, defense }: Condition) {
  const teams = [false, true].map((study) => {
    const plan = defaultPlan();
    plan.openingScript = [];
    if (study && runRate !== undefined) plan.runRate = runRate;
    const book: Playbook = {
      ...stock,
      plays: stock.plays.flatMap((p) => {
        if (study && p.kind === "pass" && pass)
          return p.id === pass.id ? [setProtection(pass, protection!)] : [];
        if (!study && p.kind === "coverage" && defense && p.id !== defense.id) return [];
        return [p];
      }),
    };
    assert.deepEqual(validateBook(book), []);
    assert.deepEqual(validatePlan(plan, book), []);
    return { plan, book };
  });
  let wins = 0,
    ties = 0,
    points = 0,
    allowed = 0,
    pressure = 0,
    sacks = 0,
    dropbacks = 0,
    passAttempts = 0,
    third = 0,
    converted = 0,
    explosives = 0,
    plays = 0;
  for (let i = 0; i < samples; i++)
    for (const side of ["home", "away"] as const) {
      const opp = side === "home" ? "away" : "home";
      const team = (at: Side) => {
        const id = at === "home" ? "Bay" : "Ridge";
        // The weaker side alternates across seeds. Each strategy plays both seats.
        const gap = varied && (at === "home") === Boolean(i % 2) ? 2 * (i % 5) : 0;
        return { id, name: id, ...teams[Number(at === side)], roster: roster(id, gap) };
      };
      const { state, events } = simulateGame(
        {
          gameId: "strategy",
          seed: prefix + i,
          rulesVersion: ENGINE_VERSION,
          wind: varied ? ((i * 7) % 29) - 14 : 0,
          home: team("home"),
          away: team("away"),
        },
        false,
      );
      const book = scorebook(events);
      assert.deepEqual(book.score, state.score);
      const stats = book.teams[side];
      wins += Number(state.score[side] > state.score[opp]);
      ties += Number(state.score[side] === state.score[opp]);
      points += state.score[side];
      allowed += state.score[opp];
      third += stats.thirdDownAttempts ?? 0;
      converted += stats.thirdDownConversions ?? 0;
      sacks += stats.sacksTaken ?? 0;
      dropbacks += stats.dropbacks ?? 0;
      passAttempts += stats.passAttempts ?? 0;
      plays += stats.plays ?? 0;
      for (const e of events)
        if (e.before.offense === side && e.counted) {
          if (e.pressureTime !== null && e.credits.some((c) => c.stat === "dropbacks")) pressure++;
          if (e.credits.some((c) => ["rushYards", "passYards"].includes(c.stat) && c.value >= 20))
            explosives++;
        }
    }
  const games = samples * 2;
  const ratio = (a: number, b: number) => (b ? Number((a / b).toFixed(4)) : null);
  const row = {
    pass: pass?.id ?? (runRate === 0 ? "mixed-pass" : "balanced"),
    protection: protection ?? null,
    defense: defense?.id ?? "mixed",
    games,
    wins,
    ties,
    winRate: ratio(wins, games),
    ppg: ratio(points, games),
    allowed: ratio(allowed, games),
    pressure: ratio(pressure, dropbacks),
    sackRate: ratio(sacks, sacks + passAttempts),
    explosiveRate: ratio(explosives, plays),
    thirdDown: ratio(converted, third),
  };
  console.error(row.pass, row.protection, row.defense, row.winRate, row.ppg);
  return row;
}
// Combine two complete slates without replaying games or modifying scores.
const compare = process.argv.indexOf("--compare");
if (compare >= 0) {
  const load = async (path: string, windy: boolean) => {
    const result = JSON.parse(await readFile(path, "utf8"));
    assert.equal(result.sourceDigest, sourceDigest);
    assert.equal(result.rulesVersion, ENGINE_VERSION);
    assert.equal(result.varied, windy);
    assert.equal(result.samples, samples);
    const rows: ReturnType<typeof test>[] = result.rows;
    assert.equal(rows.length, slate.length);
    return rows;
  };
  const standard = await load(process.argv[compare + 1], false);
  const wind = await load(process.argv[compare + 2], true);
  console.log(["cohort", ...Object.keys(standard[0])].join(","));
  for (const [i, a] of standard.entries()) {
    const b = wind[i];
    assert.deepEqual([a.pass, a.protection, a.defense], [b.pass, b.protection, b.defense]);
    assert.equal(a.games, samples * 2);
    assert.equal(b.games, a.games);
    console.log(["standard", ...Object.values(a)].join(","));
    console.log(["varied", ...Object.values(b)].join(","));
    if (a.protection && a.defense === "mixed" && Math.min(a.wins, b.wins) > 0.7 * a.games)
      console.warn("Review repeated concept", a.pass, a.protection, a.winRate, b.winRate);
  }
  process.exit(0);
}
const rows = slate.map(test);
console.log(
  JSON.stringify({ rulesVersion: ENGINE_VERSION, sourceDigest, prefix, varied, samples, rows }, null, 2),
);
