// Run from the repository root: npx tsx scripts/calibrate-call-sheet.mts
import { writeFile, readFile, readdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import {
  defaultPlan,
  generateRoster,
  starterBook,
  ratingKeys,
} from "../supabase/functions/_shared/call-sheet/book.ts";
import {
  ENGINE_VERSION,
  simulateGame,
} from "../supabase/functions/_shared/call-sheet/engine.ts";
import {
  evaluateHoldout,
  fitCalibration,
  type CalibrationSnap,
} from "../src/components/callSheet/calibration.ts";
const directory = new URL(
  "../supabase/functions/_shared/call-sheet/",
  import.meta.url,
);
const sources = (await readdir(directory))
  .filter((f) => f.endsWith(".ts"))
  .sort();
const hash = createHash("sha256");
for (const source of sources) {
  hash.update(source + "\0");
  hash.update(await readFile(new URL(source, directory)));
  hash.update("\0");
}
const sourceDigest = hash.digest("hex");
const artifact = new URL(
  `../src/components/callSheet/dhProCalibrationV${ENGINE_VERSION}.json`,
  import.meta.url,
);
const report = new URL("../docs/CALL_SHEET_CALIBRATION.json", import.meta.url);
const seedPrefix = `dh-pro-v${ENGINE_VERSION}-calibration-`;
if (process.argv.includes("--check")) {
  const stored = JSON.parse(await readFile(artifact, "utf8"));
  const metrics = JSON.parse(await readFile(report, "utf8"));
  if (
    stored.rulesVersion !== ENGINE_VERSION ||
    metrics.version !== ENGINE_VERSION ||
    metrics.sourceDigest !== sourceDigest ||
    stored.sourceDigest !== sourceDigest
  )
    throw new Error(
      "Football calibration belongs to a different engine snapshot. Regenerate the reference games.",
    );
  console.log("Verified calibration engine digest", sourceDigest);
  process.exit(0);
}
const train: CalibrationSnap[][] = [],
  test: CalibrationSnap[][] = [];
const playbook = starterBook();
const played = [true];
for (let i = 0; i < 400; i++) {
  const team = (side: number) => {
    const id = "calibration-" + side + "-" + i;
    const plan = defaultPlan();
    plan.runRate = 30 + ((i * 19 + side * 27) % 41);
    plan.pressureRate = 15 + ((i * 11 + side * 31) % 46);
    plan.tempo = 35 + ((i * 13 + side * 17) % 41);
    plan.aggression = 35 + ((i * 23 + side * 5) % 41);
    const roster = generateRoster(id);
    for (const [j, player] of roster.entries()) {
      if ((i + j + side) % 3 !== 0) continue;
      const ordered = [...ratingKeys].sort(
        (a, b) => player.ratings[a] - player.ratings[b],
      );
      const low = ordered[0],
        high = ordered[ordered.length - 1];
      const points = Math.min(
        3,
        Math.floor((player.ratings[high] - player.ratings[low]) / 2),
      );
      player.ratings[low] += points;
      player.ratings[high] -= points;
    }
    return {
      id,
      name: "Reference " + side,
      roster,
      book: playbook,
      plan,
    };
  };
  const id = seedPrefix + i;
  const { events } = simulateGame(
    {
      rulesVersion: ENGINE_VERSION,
      gameId: id,
      seed: id,
      home: team(0),
      away: team(1),
      postseason: i % 4 === 0,
      wind: (i * 7) % 16,
    },
    false,
  );
  if (events[events.length - 1]?.after.phase !== "final")
    throw Error("Unfinished calibration game " + i);
  const compact = events.map((s) => ({
    before: s.before,
    after: s.after,
    actors: !["periodEnd", "twoMinute", "timeout", "gameEnd"].includes(
      s.outcome,
    )
      ? played
      : [],
  }));
  (i % 5 === 0 ? test : train).push(compact);
}
const model = fitCalibration(train, 24),
  evaluation = evaluateHoldout(test, model);
await writeFile(
  artifact,
  JSON.stringify({ ...model, rulesVersion: ENGINE_VERSION, sourceDigest }) +
    "\n",
);
await writeFile(
  report,
  JSON.stringify(
    {
      version: ENGINE_VERSION,
      sources,
      sourceDigest,
      trainingGames: train.length,
      holdoutGames: test.length,
      seedPrefix,
      holdoutRule: "index % 5 === 0",
      evaluation,
    },
    null,
    2,
  ) + "\n",
);
console.log(
  JSON.stringify({
    training: train.length,
    holdout: test.length,
    ...evaluation.all,
  }),
);
