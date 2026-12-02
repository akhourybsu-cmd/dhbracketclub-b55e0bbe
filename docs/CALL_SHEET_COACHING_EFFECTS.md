# Call Sheet coaching effects

Ruleset 2, opening quarter, third-and-five from midfield. Each row compares 5,000 paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.

| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |
|---|---|---:|---:|---:|
| Six vs five protectors / nickel pressure | pressure | 3429/5000 | 2775/5000 | -13.08 [-14.24, -11.92] |
| Six vs five protectors / nickel pressure | scramble | 338/5000 | 277/5000 | -1.22 [-1.91, -0.53] |
| Six vs five protectors / nickel pressure | underneath | 451/5000 | 0/5000 | -9.02 [-9.81, -8.23] |
| Six vs five protectors / nickel pressure | conversion | 2053/5000 | 2182/5000 | 2.58 [1.60, 3.56] |
| Six vs five protectors / nickel pressure | backTarget | 891/5000 | 0/5000 | -17.82 [-18.88, -16.76] |
| Six vs five protectors / six-man overload | pressure | 3627/5000 | 3291/5000 | -6.72 [-7.89, -5.55] |
| Six vs five protectors / six-man overload | scramble | 390/5000 | 372/5000 | -0.36 [-1.08, 0.36] |
| Six vs five protectors / six-man overload | underneath | 848/5000 | 0/5000 | -16.96 [-18.00, -15.92] |
| Six vs five protectors / six-man overload | conversion | 2157/5000 | 2115/5000 | -0.84 [-1.94, 0.26] |
| Six vs five protectors / six-man overload | backTarget | 1663/5000 | 0/5000 | -33.26 [-34.57, -31.95] |
| Quick outs vs verticals / nickel pressure | pressure | 3429/5000 | 2035/5000 | -27.88 [-29.25, -26.51] |
| Quick outs vs verticals / nickel pressure | scramble | 338/5000 | 217/5000 | -2.42 [-3.11, -1.73] |
| Quick outs vs verticals / nickel pressure | underneath | 451/5000 | 1686/5000 | 24.70 [23.36, 26.04] |
| Quick outs vs verticals / nickel pressure | conversion | 2053/5000 | 2412/5000 | 7.18 [5.96, 8.40] |
| Quick outs vs verticals / nickel pressure | backTarget | 891/5000 | 72/5000 | -16.38 [-17.41, -15.35] |
| Quick outs vs verticals / quarters | pressure | 3076/5000 | 777/5000 | -45.98 [-47.36, -44.60] |
| Quick outs vs verticals / quarters | scramble | 323/5000 | 93/5000 | -4.60 [-5.32, -3.88] |
| Quick outs vs verticals / quarters | underneath | 133/5000 | 3140/5000 | 60.14 [58.77, 61.51] |
| Quick outs vs verticals / quarters | conversion | 2210/5000 | 3515/5000 | 26.10 [24.69, 27.51] |
| Quick outs vs verticals / quarters | backTarget | 262/5000 | 1/5000 | -5.22 [-5.84, -4.60] |
| Spy vs hook / five-man rush | pressure | 2035/5000 | 1871/5000 | -3.28 [-3.77, -2.79] |
| Spy vs hook / five-man rush | scramble | 217/5000 | 79/5000 | -2.76 [-3.22, -2.30] |
| Spy vs hook / five-man rush | underneath | 1686/5000 | 1934/5000 | 4.96 [4.36, 5.56] |
| Spy vs hook / five-man rush | conversion | 2412/5000 | 2313/5000 | -1.98 [-2.59, -1.37] |
| Spy vs hook / five-man rush | backTarget | 72/5000 | 81/5000 | 0.18 [0.04, 0.32] |
| Spy vs hook / robber | pressure | 1450/5000 | 1281/5000 | -3.38 [-3.88, -2.88] |
| Spy vs hook / robber | scramble | 158/5000 | 45/5000 | -2.26 [-2.68, -1.84] |
| Spy vs hook / robber | underneath | 1703/5000 | 1975/5000 | 5.44 [4.81, 6.07] |
| Spy vs hook / robber | conversion | 2519/5000 | 2456/5000 | -1.26 [-1.84, -0.68] |
| Spy vs hook / robber | backTarget | 261/5000 | 299/5000 | 0.76 [0.48, 1.04] |

The protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility. An earlier throw into that space can beat the rush. Back targets count throws to the feature back, and underneath completions travel fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.

Reproduce with `node --import tsx scripts/agency-call-sheet.mts`.
