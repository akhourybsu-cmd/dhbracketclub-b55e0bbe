# Call Sheet coaching effects

Ruleset 3, opening quarter, third-and-five from midfield. Each row compares 5,000 paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.

| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |
|---|---|---:|---:|---:|
| Six vs five protectors / nickel pressure | pressure | 3379/5000 | 2720/5000 | -13.18 [-14.35, -12.01] |
| Six vs five protectors / nickel pressure | scramble | 357/5000 | 284/5000 | -1.46 [-2.13, -0.79] |
| Six vs five protectors / nickel pressure | underneath | 448/5000 | 0/5000 | -8.96 [-9.75, -8.17] |
| Six vs five protectors / nickel pressure | conversion | 2115/5000 | 2218/5000 | 2.06 [1.09, 3.03] |
| Six vs five protectors / nickel pressure | backTarget | 884/5000 | 0/5000 | -17.68 [-18.74, -16.62] |
| Six vs five protectors / six-man overload | pressure | 3670/5000 | 3232/5000 | -8.76 [-9.99, -7.53] |
| Six vs five protectors / six-man overload | scramble | 414/5000 | 352/5000 | -1.24 [-1.95, -0.53] |
| Six vs five protectors / six-man overload | underneath | 836/5000 | 0/5000 | -16.72 [-17.75, -15.69] |
| Six vs five protectors / six-man overload | conversion | 2210/5000 | 2148/5000 | -1.24 [-2.35, -0.13] |
| Six vs five protectors / six-man overload | backTarget | 1663/5000 | 0/5000 | -33.26 [-34.57, -31.95] |
| Quick outs vs verticals / nickel pressure | pressure | 3379/5000 | 2021/5000 | -27.16 [-28.53, -25.79] |
| Quick outs vs verticals / nickel pressure | scramble | 357/5000 | 234/5000 | -2.46 [-3.13, -1.79] |
| Quick outs vs verticals / nickel pressure | underneath | 448/5000 | 1693/5000 | 24.90 [23.54, 26.26] |
| Quick outs vs verticals / nickel pressure | conversion | 2115/5000 | 2462/5000 | 6.94 [5.73, 8.15] |
| Quick outs vs verticals / nickel pressure | backTarget | 884/5000 | 69/5000 | -16.30 [-17.33, -15.27] |
| Quick outs vs verticals / quarters | pressure | 3102/5000 | 783/5000 | -46.38 [-47.76, -45.00] |
| Quick outs vs verticals / quarters | scramble | 330/5000 | 80/5000 | -5.00 [-5.70, -4.30] |
| Quick outs vs verticals / quarters | underneath | 136/5000 | 3127/5000 | 59.82 [58.44, 61.20] |
| Quick outs vs verticals / quarters | conversion | 2182/5000 | 3457/5000 | 25.50 [24.12, 26.88] |
| Quick outs vs verticals / quarters | backTarget | 270/5000 | 0/5000 | -5.40 [-6.03, -4.77] |
| Spy vs hook / five-man rush | pressure | 2021/5000 | 1841/5000 | -3.60 [-4.12, -3.08] |
| Spy vs hook / five-man rush | scramble | 234/5000 | 59/5000 | -3.50 [-4.01, -2.99] |
| Spy vs hook / five-man rush | underneath | 1693/5000 | 1977/5000 | 5.68 [5.04, 6.32] |
| Spy vs hook / five-man rush | conversion | 2462/5000 | 2355/5000 | -2.14 [-2.82, -1.46] |
| Spy vs hook / five-man rush | backTarget | 69/5000 | 80/5000 | 0.22 [0.06, 0.38] |
| Spy vs hook / robber | pressure | 1483/5000 | 1347/5000 | -2.72 [-3.17, -2.27] |
| Spy vs hook / robber | scramble | 139/5000 | 36/5000 | -2.06 [-2.46, -1.66] |
| Spy vs hook / robber | underneath | 1789/5000 | 2026/5000 | 4.74 [4.15, 5.33] |
| Spy vs hook / robber | conversion | 2495/5000 | 2433/5000 | -1.24 [-1.79, -0.69] |
| Spy vs hook / robber | backTarget | 286/5000 | 333/5000 | 0.94 [0.65, 1.23] |

The protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility. An earlier throw into that space can beat the rush. Back targets count throws to a running back on the field, and underneath completions travel fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.

Reproduce with `node --import tsx scripts/agency-call-sheet.mts`.
