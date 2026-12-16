# Call Sheet coaching effects

Ruleset 5, opening quarter, third-and-five from midfield. Each row compares 5,000 paired snaps with identical seed, game ID, roster and field context. Seeds are `agency-holdout-v1-0` through `agency-holdout-v1-4999`. Offsetting or nullified outcomes remain in the opportunity denominator. Intervals use the paired binary difference standard error across seeds. All values describe the simulator.

| Installation | Measured outcome | Baseline | Adjustment | Change (percentage points, 95% interval) |
|---|---|---:|---:|---:|
| Six vs five protectors / nickel pressure | pressure | 3124/5000 | 2391/5000 | -14.66 [-15.71, -13.61] |
| Six vs five protectors / nickel pressure | scramble | 323/5000 | 256/5000 | -1.34 [-1.92, -0.76] |
| Six vs five protectors / nickel pressure | underneath | 126/5000 | 2/5000 | -2.48 [-2.91, -2.05] |
| Six vs five protectors / nickel pressure | conversion | 2059/5000 | 2075/5000 | 0.32 [-0.55, 1.19] |
| Six vs five protectors / nickel pressure | backTarget | 241/5000 | 0/5000 | -4.82 [-5.41, -4.23] |
| Six vs five protectors / six-man overload | pressure | 3743/5000 | 3548/5000 | -3.90 [-4.55, -3.25] |
| Six vs five protectors / six-man overload | scramble | 403/5000 | 401/5000 | -0.04 [-0.56, 0.48] |
| Six vs five protectors / six-man overload | underneath | 481/5000 | 40/5000 | -8.82 [-9.62, -8.02] |
| Six vs five protectors / six-man overload | conversion | 2096/5000 | 1993/5000 | -2.06 [-2.90, -1.22] |
| Six vs five protectors / six-man overload | backTarget | 943/5000 | 0/5000 | -18.86 [-19.94, -17.78] |
| Quick outs vs verticals / nickel pressure | pressure | 3124/5000 | 1811/5000 | -26.26 [-27.51, -25.01] |
| Quick outs vs verticals / nickel pressure | scramble | 323/5000 | 206/5000 | -2.34 [-2.97, -1.71] |
| Quick outs vs verticals / nickel pressure | underneath | 126/5000 | 2633/5000 | 50.14 [48.73, 51.55] |
| Quick outs vs verticals / nickel pressure | conversion | 2059/5000 | 2671/5000 | 12.24 [10.85, 13.63] |
| Quick outs vs verticals / nickel pressure | backTarget | 241/5000 | 855/5000 | 12.28 [11.32, 13.24] |
| Quick outs vs verticals / quarters | pressure | 2417/5000 | 1109/5000 | -26.16 [-27.38, -24.94] |
| Quick outs vs verticals / quarters | scramble | 266/5000 | 131/5000 | -2.70 [-3.29, -2.11] |
| Quick outs vs verticals / quarters | underneath | 207/5000 | 3549/5000 | 66.84 [65.53, 68.15] |
| Quick outs vs verticals / quarters | conversion | 2145/5000 | 3580/5000 | 28.70 [27.31, 30.09] |
| Quick outs vs verticals / quarters | backTarget | 391/5000 | 6/5000 | -7.70 [-8.44, -6.96] |
| Spy vs hook / five-man rush | pressure | 1811/5000 | 1733/5000 | -1.56 [-1.95, -1.17] |
| Spy vs hook / five-man rush | scramble | 206/5000 | 55/5000 | -3.02 [-3.50, -2.54] |
| Spy vs hook / five-man rush | underneath | 2633/5000 | 2834/5000 | 4.02 [3.34, 4.70] |
| Spy vs hook / five-man rush | conversion | 2671/5000 | 2855/5000 | 3.68 [2.81, 4.55] |
| Spy vs hook / five-man rush | backTarget | 855/5000 | 503/5000 | -7.04 [-7.78, -6.30] |
| Spy vs hook / robber | pressure | 1211/5000 | 1151/5000 | -1.20 [-1.51, -0.89] |
| Spy vs hook / robber | scramble | 153/5000 | 55/5000 | -1.96 [-2.36, -1.56] |
| Spy vs hook / robber | underneath | 3097/5000 | 3292/5000 | 3.90 [3.31, 4.49] |
| Spy vs hook / robber | conversion | 2688/5000 | 2905/5000 | 4.34 [3.49, 5.19] |
| Spy vs hook / robber | backTarget | 988/5000 | 715/5000 | -5.46 [-6.16, -4.76] |

The protection comparison keeps the back in and uses the same downfield progression. Quick outs change route timing and available depth. The spy replaces the Will linebacker’s hook responsibility. An earlier throw into that space can beat the rush. Back targets count throws to a running back on the field, and underneath completions travel fewer than eight air yards. The reference offense starts with balanced founding personnel. These controlled installation reps complement the full-game distribution.

Reproduce with `node --import tsx scripts/agency-call-sheet.mts`.
