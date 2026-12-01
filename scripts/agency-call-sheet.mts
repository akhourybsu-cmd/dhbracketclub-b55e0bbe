import { agencyScenarios } from "./lib/call-sheet-agency.ts";
const sample = 5000,
  rows = agencyScenarios(sample);
console.log(
  "# Call Sheet coaching effects\n\nRuleset 1, opening quarter, third-and-five from midfield. Each row compares " +
    sample.toLocaleString("en-US") +
    " paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.\n",
);
console.log(
  "| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |\n|---|---|---:|---:|---:|",
);
for (const row of rows)
  for (const [key, metric] of Object.entries(row.metrics)) {
    console.log(
      `| ${row.name} | ${key} | ${metric.control}/${sample} | ${metric.treatment}/${sample} | ${metric.deltaPP.toFixed(2)} [${metric.low95.toFixed(2)}, ${metric.high95.toFixed(2)}] |`,
    );
  }
console.log(
  "\nThe protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility and trades underneath help for pursuit. Back targets count the feature back’s player ID; underneath completions use fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.\n\nReproduce with `node scripts/agency-call-sheet.mts`.",
);
