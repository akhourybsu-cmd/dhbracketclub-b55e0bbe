# Tiltworks · Switchyard 13

## Finding the game

The single **Tiltworks** disc in DH Games opens Switchyard 13 directly. Both `/pinball` and `/pinball/switchyard-13` use the protected `dh-pinball` asset. Back to DH Games is available at the title, in Pause and after the third ball. The shelf remembers the selection.

The catalog migration `supabase/migrations/20261228100000_tiltworks_asset.sql` inserts the game once. For a new club, install and show Tiltworks through its asset library. Existing installations, hidden settings and every other game are preserved. The local browser fixtures use synthetic accounts and require no production changes.

## First game

- Hold or drag the spring down and release. Try half power for right, three quarters for middle, full for left. A short plunge can roll back. The display then gives a target percentage for the same ball. The first shooter exit starts one eight-second save.
- Hold the lower right edge to catch a right feed. Release and flip again just before the ball reaches the tip. Look for the left Trestle and plate **1**. At the brass fork, tap either side within 0.7 s. Left is the default. Right feeds a repeat ramp attempt.
- Cradle left, release and shoot the right Express orbit for **3**. The opposite route within five seconds of the last return earns a combo. Watch for the payout below the central 13, even with sound off. Either digit can come first. They stay lit across ordinary drains.
- With both plates on, make a slightly earlier flip for the center station. In Midnight Multiball, collect each route once, then Station 13 for Super. Both routes relight. One rescue is available during the first five seconds.
- Two quick nudges give warnings. The third can tilt away the whole ball's bonus. The side pads can move or hide. Settings also cover thumb reach, zone height and outlines, contrast, flashes, motion, sound and supported haptics.
- On a keyboard, use left/right Shift or Z and /, hold Space to charge, A and D to nudge, P or Escape to pause. Resume gives 800 ms to re-hold before the ball moves. Practice offers repeatable left, right, plunge and multiball drills. Each drill ends after its own bonus. Repeat the drill or choose Play standard game to start a fresh three-ball game.

## Club competition

Club scores open from the title, pause, results and DH1 trophy. Each cabinet has a distinct arcade game key and pinned rules. The arcade returns one verified personal best per eligible member and ranks ties by earliest achievement then stable score ID. All Time, This Week and Today use the existing New York period boundaries. Other DH Games discs use [their own metrics](DH_GAME_STANDINGS.md).

Play starts the cabinet immediately and requests a member ticket. If admission fails, play continues locally. A sparse tape records both held flippers, nudge direction, launch strength (millionths of full spring travel) and bonus skips. Pause adds no simulation ticks. Client and Edge import the same engine from `supabase/functions/_shared/tiltworks`. The server replays from the standard three-ball start, checks the input timeline, elapsed time, terminal state, score and Super flag, and rejects recoveries and incomplete games. This verifies possible play, not human authorship. It cannot prevent someone from automating legal control sequences. Maximum ranked recording is 432,000 ticks or 6,000 input changes with a two-hour ticket. Very long games can encounter server CPU limits. Lost responses can be retried using the original run and replay in the same tab, including after a refresh when session storage is available. Practice remains immediate and local. Device records remain versioned and never populate club standings.

### Rollout

1. Apply `20261229090000_tiltworks_club_scores.sql` after the December 28 catalog and Feats migrations. This registers the table, appends two Feats and wires the existing collectors. Apply `20261229093000_game_standings.sql` for the other discs. Neither changes anyone's game installations.
2. Deploy the existing `arcade-run` Edge Function with its shared modules. With the linked CLI use `supabase functions deploy arcade-run --project-ref wnurxuvwljjbwmtoeqnm`. Check the public OPTIONS response header `X-DH-Arcade-Rulesets` includes `switchyard-13-v2` alongside the earlier arcade games.
3. Publish the matching web client. With a regular member, finish a standard game, check the verified rank, then compare the table and DH1 standings. Verify a practice game leaves them unchanged. Preserve existing receipts on rollback. To suspend new ranked starts, retire only the new ruleset by setting its is_current flag false. Do not run a shared arcade teardown.

## Design and version 2 tuning

The engine is a local fixed-step simulation. No new runtime dependency. React manages the cabinet lifecycle, menus and changed HUD values. The browser delivers independent pointer and keyboard edges to a 240 Hz tick queue. A down/up inside one tick still energizes the coil for one tick. Frame stalls over 400 ms pause active play. The live loop does no network or persistent storage work.

| Part | Values and choices |
| --- | --- |
| Playfield | 540 × 1,000 mm with a 500 mm main field, 6.5° pitch, 27 mm ball, 81 g. Ideal rolling gravity is 793.23 mm/s² using 5/7 of projected gravity. Rolling loss is 0.11/s. |
| Bats | 200 mm pivot spacing, 81 mm spines, 13/8 mm heel/tip radii. Mirrored 0.50 rad rest and −0.32 rad raised. Tip gaps 41.83 and 30.22 mm respectively. The center can drain even with both bats held. |
| Drive | 735 kg·mm² inertia, 2.24 N·m coil with 68% quadratic falloff at full travel, return spring up to 0.39 N·m, damping 18/s and inelastic stops. A free stroke takes seven ticks (29.2 ms). Moving rubber is integrated at 960 Hz inside each 240 Hz control tick. |
| Contacts | Swept capsules and circles, conservative advancement against rotating tapered rubber, normal and friction impulses with spin and bat reaction. Pop and sling coils add fixed work along the normal. Split steps at impacts and stops. Discard residual time at the 24-pass pinch limit. |
| Devices | Plunge speed 930–1,495 mm/s. Height and track distance follow tessellated cubic guides with slope, gravitational work and brush brakes. A second ramp arrival waits for the first return to clear. Station confirms a new gate crossing before releasing the held ball. |

The game models free motion on the playfield and constrained travel along raised paths. This is a 2.5D approximation. It does not simulate an airborne ball leaving the glass or bending wireforms. Drawing uses the same dimensions and bat angles, a cached enamel layer, canvas scaling capped at 2× and 1,660 pixels per side, original SVG art and synthesized local Web Audio effects.

## Shot map

These are **measured input windows** in Switchyard 13 v2. One delay tick is 4.167 ms. Delay zero starts at the inlane feed or at release after 1,200 ticks held. The mapper rejects banks and tests adjacent delays one tick apart. Ranges include both endpoints.

| Setup | Trestle or Express | Station |
| --- | --- | --- |
| Right cradle | Trestle 206–213 (33.3 ms) | 142–167 (108.3 ms) |
| Left cradle | Express 206–213 (33.3 ms) | 144–146 (12.5 ms), 148–166 (79.2 ms) |
| Right moving feed | Trestle 229–233 (20.8 ms) | 170, 173–178, 203–207 (4.2, 25, 20.8 ms) |
| Left moving feed | Express 229–233 (20.8 ms) | 170, 173–178, 203–207 (4.2, 25, 20.8 ms) |

All three shots exceed the 17 ms target from a settled cradle. First-time shots from a moving feed are tighter. The same right cradle gave these results at the 740 mm line. Negative angles point left of vertical.

| Flip delay | Contact down bat | Speed | Exit angle | Outcome |
| --- | --- | --- | --- | --- |
| 198 ticks | 57.0 mm | 2,826 mm/s | −15.45° | Hits D |
| 208 ticks | 64.5 mm | 2,609 mm/s | −20.67° | Clears Trestle |
| 218 ticks | 72.4 mm | 2,335 mm/s | −26.11° | Misses wide |

To reproduce, start Right feed. Hold right from tick 0, release at 1200, press at 1408. Press left at 1540 to set the switch. Release left at 2755 and press at 2963, release at 4303 and press at 4463. The regression uses only flippers after the initial feed. It lights both plates, pays the combo and starts Midnight. A second browser pass releases the right bat after the ramp and repeats with one touch at a time.

## Cabinet lighting

The center engine, plunger arrows, signal lamps, pop caps, and Midnight palette read the playfield clock and scoring switches. Releasing a weak shot lets the runway lights follow it back down the lane. The destination sign displays the amount from each award event. Super sends two spark fountains up the signal masts. The camera, bat pivots and hit regions stay fixed. The cabinet score uses seven-segment numerals with a separate text value.

The canvas stores at most 16 simulation samples per ball for the short wake. A new game, discontinuous position, held ball or skipped sample breaks the line. The wake, spark effects and chases turn off for reduced motion or subdued flashes. High contrast also removes the wake. The simulation, version 2 verifier, recorded controls, DH Score thresholds and existing saves are unchanged. No DH Score credit comes from the light show itself.

## Verification and limits

- The 10,000-seed contact suite exercises posts, seams, gate direction, switches, bat tips, faces, heels, ball pairs and pinches. Separate cases cover weak entries, switch queues, the trough, center and outlane drains, drop catch, dead bounce, ten-second cradles, simultaneous drains, save deadlines, failed deliveries, tilt, jackpots, bonuses and replay at 30/60/90/120 Hz with dropped frames.
- A 100-game run with seed 128548 originally found 15 stalls. Extending the two shoulder guides to the wall and matching the gate and backstop radii eliminated all 15. The repeated run completed 1,493,881 ticks, 300 bonuses, 100 results, 8 multiballs and zero searches or forced re-serves. These synthetic inputs measure stability. They do not estimate human difficulty.
- With the locomotive and arcade lighting enabled, Chromium emulation at 390 × 844 captured all 46 inputs on the first available tick. Handler to tick p50/p95 was 6.1/16.1 ms. Handler to changed draw was 10.6/22.7 ms, within the software target of 33.3 ms p95 at 60 Hz. Including browser event delivery, event to draw was 45.4/56.9 ms. Both bats cradling in multiball gave 318 frame intervals with p50/p95 16.8/29.1 ms. One earlier run paused during a long frame gap with both balls still held. The rerun passed. These figures describe the test environment. Physical device latency remains unmeasured.
- The light fixture exercised the same normal and reduced-motion controls in Chromium and WebKit. It captured the launch, impacts, both route jackpots and Super. Paired runs produced identical checked positions, velocities, awards and scores. The reduced title held the same image across the departure sequence.
- The real-time fixture checks touch ownership, holds, cancellation, mixed input, background, rotation, safe-area simulation, releasing both bats after drain, practice-to-standard restart, ten StrictMode exits and settings. Viewports include 320×568, 360×800, 390×844, 412×915, 768×1024, 568×320, 844×390 and 1440×900. The muted browser replay uses a controlled display clock and ordinary controls. Its video shows the practice feed through multiball. A separate three-ball standard game checks short-pull recovery, persistence and Play Again.
- Before release, play on portrait Android then iPhone Safari. Start muted, read the lamps, try both cradles and both return choices, make the combo, verify both balls remain readable with thumbs resting low, pause across an app switch, complete three balls, restart and exit. Repeat with audio on. Check notch, home gestures, installed PWA, sustained frame pacing and whether shots feel learnable. External equipment is needed for touch-to-photon latency.

## Reproduction

Run from the repository root with Node, installed project dependencies and Playwright Chromium and WebKit. The lamp checks render the cabinet directly with legal controls, comparing normal and reduced motion. The full app fixtures use local Vite servers.

```sh
node --import tsx scripts/map-tiltworks.ts --csv > /tmp/tiltworks.csv
node --import tsx scripts/soak-tiltworks.ts
node --import tsx scripts/test-tiltworks-ranked.mjs
node --import tsx scripts/check-tiltworks-parity.mjs
node scripts/test-game-standings-db.mjs
node scripts/check-tiltworks-disc.mjs
node scripts/check-tiltworks.mjs
node scripts/check-tiltworks-sequence.mjs
node scripts/check-tiltworks-lights.mjs
node scripts/check-tiltworks-lights.mjs --webkit
npm run test:unit -- --maxWorkers=3 --testTimeout=60000 --hookTimeout=60000
npm run test:unit -- src/test/tiltworks*.test.ts src/test/gameLibraryNavigation.test.tsx src/test/{dhScoreCoverage,gameLibraries,appNavigation}.test.ts src/test/mesomonHostShell.test.tsx
npm run check:score
npm run typecheck
npx --no-install eslint $(git diff --cached --name-only -- '*.ts' '*.tsx' '*.mjs')
npm run build
```

For a silent capture, set `TILT_OUTPUT` to a fresh directory and append `--frames` to the sequence script. Encode `frame-%04d.jpeg` at 24 fps. Development builds accept `/pinball?tiltdebug=1` for geometry, switch IDs, contacts, velocities, tick and pointer inspection, slow play, stepping and replay from recorded controls. The diagnostic session is excluded from records.

## Adding a cabinet

1. Add a stable ID, title and compatible rules version to `supabase/functions/_shared/tiltworks/registry.ts`. Keep Switchyard's identity stable. Register the React host in `src/pages/TiltworksPage.tsx`. A second entry activates the selector. Keep one disc and asset.
2. Provide that machine's geometry and tuning, implement its own device callbacks, mode transitions, awards, instruction card, camera, effects and sound. Reuse `physics.ts` through `World`, `Table` and `Devices`. `tracks.ts` handles optional raised guides. The three-bat gong fixture in `tiltworksPhysics.test.ts` exercises a separate layout and rule. Keep machine-specific rules outside the contact solver.
3. Reuse the input clock, settings, ownership and record isolation in `src/components/tiltworks/`. Add legal input replays, a shot map and shelf tests. Bump the cabinet version for incompatible tuning.
4. Register the matching server replay and arcade ruleset, include the cabinet in the club selector, and review [DH Score](DH_FEATS.md). Each cabinet needs an independent rank key and eligibility tests. Keep device bests separate.
