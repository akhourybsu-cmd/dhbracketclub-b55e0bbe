# Call Sheet coaching effects

Ruleset 4, opening quarter, third-and-five from midfield. Each row compares 5,000 paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.

| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |
|---|---|---:|---:|---:|
| Six vs five protectors / nickel pressure | pressure | 3193/5000 | 2170/5000 | -20.46 [-21.59, -19.33] |
| Six vs five protectors / nickel pressure | scramble | 320/5000 | 210/5000 | -2.20 [-2.84, -1.56] |
| Six vs five protectors / nickel pressure | underneath | 165/5000 | 4/5000 | -3.22 [-3.71, -2.73] |
| Six vs five protectors / nickel pressure | conversion | 2068/5000 | 2211/5000 | 2.86 [1.99, 3.73] |
| Six vs five protectors / nickel pressure | backTarget | 342/5000 | 0/5000 | -6.84 [-7.54, -6.14] |
| Six vs five protectors / six-man overload | pressure | 3826/5000 | 2908/5000 | -18.36 [-19.44, -17.28] |
| Six vs five protectors / six-man overload | scramble | 441/5000 | 289/5000 | -3.04 [-3.77, -2.31] |
| Six vs five protectors / six-man overload | underneath | 503/5000 | 17/5000 | -9.72 [-10.55, -8.89] |
| Six vs five protectors / six-man overload | conversion | 2091/5000 | 2105/5000 | 0.28 [-0.73, 1.29] |
| Six vs five protectors / six-man overload | backTarget | 914/5000 | 0/5000 | -18.28 [-19.35, -17.21] |
| Quick outs vs verticals / nickel pressure | pressure | 3193/5000 | 2164/5000 | -20.58 [-21.74, -19.42] |
| Quick outs vs verticals / nickel pressure | scramble | 320/5000 | 202/5000 | -2.36 [-2.96, -1.76] |
| Quick outs vs verticals / nickel pressure | underneath | 165/5000 | 1822/5000 | 33.14 [31.78, 34.50] |
| Quick outs vs verticals / nickel pressure | conversion | 2068/5000 | 2671/5000 | 12.06 [10.96, 13.16] |
| Quick outs vs verticals / nickel pressure | backTarget | 342/5000 | 70/5000 | -5.44 [-6.12, -4.76] |
| Quick outs vs verticals / quarters | pressure | 2632/5000 | 1325/5000 | -26.14 [-27.36, -24.92] |
| Quick outs vs verticals / quarters | scramble | 278/5000 | 133/5000 | -2.90 [-3.49, -2.31] |
| Quick outs vs verticals / quarters | underneath | 22/5000 | 3275/5000 | 65.06 [63.74, 66.38] |
| Quick outs vs verticals / quarters | conversion | 2176/5000 | 3378/5000 | 24.04 [22.74, 25.34] |
| Quick outs vs verticals / quarters | backTarget | 61/5000 | 8/5000 | -1.06 [-1.36, -0.76] |
| Spy vs hook / five-man rush | pressure | 2164/5000 | 2117/5000 | -0.94 [-1.21, -0.67] |
| Spy vs hook / five-man rush | scramble | 202/5000 | 78/5000 | -2.48 [-2.93, -2.03] |
| Spy vs hook / five-man rush | underneath | 1822/5000 | 2065/5000 | 4.86 [4.26, 5.46] |
| Spy vs hook / five-man rush | conversion | 2671/5000 | 2601/5000 | -1.40 [-1.97, -0.83] |
| Spy vs hook / five-man rush | backTarget | 70/5000 | 85/5000 | 0.30 [0.12, 0.48] |
| Spy vs hook / robber | pressure | 1617/5000 | 1545/5000 | -1.44 [-1.78, -1.10] |
| Spy vs hook / robber | scramble | 167/5000 | 49/5000 | -2.36 [-2.78, -1.94] |
| Spy vs hook / robber | underneath | 1883/5000 | 2165/5000 | 5.64 [5.00, 6.28] |
| Spy vs hook / robber | conversion | 2689/5000 | 2673/5000 | -0.32 [-0.94, 0.30] |
| Spy vs hook / robber | backTarget | 285/5000 | 325/5000 | 0.80 [0.51, 1.09] |

The protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility. An earlier throw into that space can beat the rush. Back targets count throws to a running back on the field, and underneath completions travel fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.

Reproduce with `node --import tsx scripts/agency-call-sheet.mts`.
