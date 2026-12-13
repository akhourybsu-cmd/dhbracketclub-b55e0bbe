# Bellwake gameplay review

## Ten minutes to dawn

New Practice watches use simulation revision 2. A keeper starts with Wicklight, six hearts and an eight-shard first upgrade. The first loose formation arrives at 38 seconds. Heavier groups, dashes and ranged attacks layer in as the loadout grows. The three bells and three elite encounters keep their original times. The tide thins just before the Bell Eater at 8:30 and builds again for the last minute.

The shared engine uses the same 60 Hz clock and offscreen spawn boundaries for every screen shape. The schedule in `supabase/functions/_shared/arcade/bellwake/tides.js` includes 13 staggered moth flights or groups of flights. Regular arrivals and flights stop at 111 living foes, reserving four places for elites and the boss. Moth drops are thinned and late ranks cost more to keep the extra action from exhausting upgrades early.

- **Wicklight** picks off nearby threats. Forklight chains up to twice per initial target.
- **Copper Chimes** protects the keeper at close range. Grand Carillon adds a second ring.
- **Cinder Stitch** rewards drawing a crowd through the trail. Afterglow flares 36 ticks after each ember drops, even with Tallow Seal.
- **Sounding Stone** clears a path ahead. Undertow Bell hits again on the way back.

## Reproduce the tuning pass

Run `BELL_SEEDS=24 node scripts/check-bellwake-balance.mjs` from the repository root. The script repeats the same 24 seeds for each strategy with an unmodified lantern. It steers toward glass, bells and chests and samples the 176 × 279 portrait view once a second. The table gives bot clears, median time to level 16 among runs reaching it, and median peak visible foes in minutes one and ten among runs entering each minute. The bot uses supporting equipment, so these figures compare build priorities and cannot predict human win rates.

| Priority | Clears | Level 16 | First minute | Final minute |
| --- | ---: | ---: | ---: | ---: |
| Wicklight | 18/24 | 6:52 | 10 | 49 |
| Copper Chimes | 14/24 | 6:46 | 11 | 53 |
| Cinder Stitch | 14/24 | 6:38 | 11 | 49 |
| Sounding Stone | 13/24 | 6:47 | 10 | 50 |
| First card offered | 6/24 | 6:45 | 10 | 53 |

## Ranked compatibility and saves

Daily keeps the existing `bellwake-1.0.0` input format, scoring and Eastern date boundaries. Deploy the synced `arcade-run` verifier and check its OPTIONS response for `X-DH-Bellwake-Revision: 2`. The server selects revision 2 for tickets started on or after 2026-12-14 at 05:00 UTC, midnight in New York. It derives the revision from database time again on the first submitted batch. Later batches inherit the trusted checkpoint. Old checkpoints and old tickets without a revision use the original rules. The client build suffix lets the verifier detect an outdated client. It cannot choose the simulation.

Reset run removes the active save for the current club and member after confirmation. Restart Practice replaces it with a fresh seed. An abandoned Daily expires without a score. Completed results queued for verification and local lantern progress are preserved. Practice bests are separate across revisions.
