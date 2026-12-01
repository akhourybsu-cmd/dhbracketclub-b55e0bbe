# Call Sheet coaching effects

Ruleset 1, opening quarter, third-and-five from midfield. Each row compares 5,000 paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.

| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |
|---|---|---:|---:|---:|
| Six vs five protectors / nickel pressure | pressure | 4049/5000 | 3317/5000 | -14.64 [-15.77, -13.51] |
| Six vs five protectors / nickel pressure | scramble | 431/5000 | 353/5000 | -1.56 [-2.61, -0.51] |
| Six vs five protectors / nickel pressure | underneath | 90/5000 | 0/5000 | -1.80 [-2.17, -1.43] |
| Six vs five protectors / nickel pressure | conversion | 1838/5000 | 1880/5000 | 0.84 [-1.02, 2.70] |
| Six vs five protectors / nickel pressure | backTarget | 739/5000 | 0/5000 | -14.78 [-15.76, -13.80] |
| Six vs five protectors / six-man overload | pressure | 4502/5000 | 4007/5000 | -9.90 [-10.86, -8.94] |
| Six vs five protectors / six-man overload | scramble | 566/5000 | 488/5000 | -1.56 [-2.75, -0.37] |
| Six vs five protectors / six-man overload | underneath | 119/5000 | 0/5000 | -2.38 [-2.80, -1.96] |
| Six vs five protectors / six-man overload | conversion | 1735/5000 | 1758/5000 | 0.46 [-1.36, 2.28] |
| Six vs five protectors / six-man overload | backTarget | 1119/5000 | 0/5000 | -22.38 [-23.54, -21.22] |
| Quick outs vs verticals / nickel pressure | pressure | 4049/5000 | 1096/5000 | -59.06 [-60.42, -57.70] |
| Quick outs vs verticals / nickel pressure | scramble | 431/5000 | 117/5000 | -6.28 [-7.16, -5.40] |
| Quick outs vs verticals / nickel pressure | underneath | 90/5000 | 2723/5000 | 52.66 [51.28, 54.04] |
| Quick outs vs verticals / nickel pressure | conversion | 1838/5000 | 2866/5000 | 20.56 [19.08, 22.04] |
| Quick outs vs verticals / nickel pressure | backTarget | 739/5000 | 20/5000 | -14.38 [-15.36, -13.40] |
| Quick outs vs verticals / quarters | pressure | 2891/5000 | 510/5000 | -47.62 [-49.00, -46.24] |
| Quick outs vs verticals / quarters | scramble | 268/5000 | 66/5000 | -4.04 [-4.72, -3.36] |
| Quick outs vs verticals / quarters | underneath | 72/5000 | 2908/5000 | 56.72 [55.35, 58.09] |
| Quick outs vs verticals / quarters | conversion | 2173/5000 | 3052/5000 | 17.58 [16.19, 18.97] |
| Quick outs vs verticals / quarters | backTarget | 470/5000 | 11/5000 | -9.18 [-9.98, -8.38] |
| Spy vs hook / five-man rush | pressure | 1096/5000 | 1096/5000 | 0.00 [0.00, 0.00] |
| Spy vs hook / five-man rush | scramble | 117/5000 | 35/5000 | -1.64 [-1.99, -1.29] |
| Spy vs hook / five-man rush | underneath | 2723/5000 | 2784/5000 | 1.22 [0.92, 1.52] |
| Spy vs hook / five-man rush | conversion | 2866/5000 | 2831/5000 | -0.70 [-1.17, -0.23] |
| Spy vs hook / five-man rush | backTarget | 20/5000 | 20/5000 | 0.00 [0.00, 0.00] |
| Spy vs hook / robber | pressure | 510/5000 | 510/5000 | 0.00 [0.00, 0.00] |
| Spy vs hook / robber | scramble | 66/5000 | 19/5000 | -0.94 [-1.21, -0.67] |
| Spy vs hook / robber | underneath | 2887/5000 | 2951/5000 | 1.28 [0.97, 1.59] |
| Spy vs hook / robber | conversion | 2986/5000 | 2999/5000 | 0.26 [-0.15, 0.67] |
| Spy vs hook / robber | backTarget | 11/5000 | 11/5000 | 0.00 [0.00, 0.00] |

The protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility and trades underneath help for pursuit. Back targets count the feature back’s player ID; underneath completions use fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.

Reproduce with `node scripts/agency-call-sheet.mts`.
