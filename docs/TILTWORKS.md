# Tiltworks · Switchyard 13

## Finding the game

The single **Tiltworks** disc in DH Games opens Switchyard 13 directly. Both `/pinball` and `/pinball/switchyard-13` use the protected `dh-pinball` asset. Back to DH Games is available at the title, in Pause and after the third ball. The shelf remembers the selection.

The catalog migration `supabase/migrations/20261228100000_tiltworks_asset.sql` inserts the game once. For a future release, include that file in the normal migration workflow, deploy the matching client, then install and show Tiltworks in the intended club's asset library. Existing installations, hidden settings and every other game are preserved. The local browser fixtures use synthetic accounts and require no production changes.

## First game

- Hold or drag the spring down and release. Try half power for right, three quarters for middle, full for left. A short plunge can roll back. The display then gives a target percentage for the same ball. The first shooter exit starts one eight-second save.
- Hold the lower right edge to catch a right feed. Release and flip again just before the ball reaches the tip. Look for the left Trestle and plate **1**. At the brass fork, tap either side within 0.7 s. Left is the default. Right feeds a repeat ramp attempt.
- Cradle left, release and shoot the right Express orbit for **3**. The opposite route within five seconds of the last return earns a combo. Watch for the payout below the central 13, even with sound off. Either digit can come first. They stay lit across ordinary drains.
- With both plates on, make a slightly earlier flip for the center station. In Midnight Multiball, collect each route once, then Station 13 for Super. Both routes relight. One rescue is available during the first five seconds.
- Two quick nudges give warnings. The third can tilt away the whole ball's bonus. The side pads can move or hide. Settings also cover thumb reach, zone height and outlines, contrast, flashes, motion, sound and supported haptics.
- On a keyboard, use left/right Shift or Z and /, hold Space to charge, A and D to nudge, P or Escape to pause. Resume gives 800 ms to re-hold before the ball moves. Practice offers repeatable left, right, plunge and multiball drills. Each drill ends after its own bonus. Repeat the drill or choose Play standard game to start a fresh three-ball game.

## Design and version 1 tuning

The engine is a local fixed-step simulation. No new runtime dependency. React manages the cabinet lifecycle, menus and changed HUD values. The browser delivers independent pointer and keyboard edges to a 240 Hz tick queue. A down/up inside one tick still energizes the coil for one tick. Frame stalls over 400 ms pause active play. The live loop does no network or persistent storage work.

| Part | Values and choices |
| --- | --- |
| Playfield | 540 × 1,000 mm with a 500 mm main field, 6.5° pitch, 27 mm ball, 81 g. Ideal rolling gravity is 793.23 mm/s² using 5/7 of projected gravity. Rolling loss is 0.11/s. |
| Bats | 200 mm pivot spacing, 81 mm spines, 13/8 mm heel/tip radii. Mirrored 0.49 rad rest and −0.32 rad raised. Tip gaps 41.06 and 30.22 mm respectively. The center can drain even with both bats held. |
| Drive | 735 kg·mm² inertia, 1.62 N·m coil with 46% falloff at full travel, return spring up to 0.39 N·m, damping 18/s and inelastic stops. A free stroke takes eight ticks (33.3 ms). |
| Contacts | Swept capsules and circles, conservative advancement against rotating tapered rubber, normal and friction impulses with spin and bat reaction. Split steps at impacts and stops. Discard residual time at the 24-pass pinch limit. |
| Devices | Plunge speed 930–1,495 mm/s. Height and track distance follow tessellated cubic guides with slope, gravitational work and brush brakes. A second ramp arrival waits for the first return to clear. Station confirms a new gate crossing before releasing the held ball. |

The game models free motion on the playfield and constrained travel along raised paths. This is a 2.5D approximation. It does not simulate an airborne ball leaving the glass or bending wireforms. Drawing uses the same dimensions and bat angles, a cached enamel layer, canvas scaling capped at 2× and 1,660 pixels per side, original SVG art and synthesized local Web Audio effects.

## Shot map

These are **measured input windows** in Switchyard 13 v1. One delay tick is 4.167 ms. Delay zero starts at the inlane feed or at release after 1,200 ticks held. The mapper rejects banks and tests adjacent delays one tick apart. Ranges include both endpoints.

| Setup | Trestle or Express | Station |
| --- | --- | --- |
| Right cradle | Trestle 204–213 (41.7 ms) | 129–137 (37.5 ms), 153–170 (75 ms) |
| Left cradle | Express 204–213 (41.7 ms) | 129–136 (33.3 ms), 154–169 (66.7 ms) |
| Right moving feed | Trestle 228–229, 231–233 (8.3, 12.5 ms) | 199–202 (16.7 ms) |
| Left moving feed | Express 228–229, 231–233 (8.3, 12.5 ms) | 200 (4.2 ms) |

All three shots exceed the 17 ms target from a settled cradle. First-time shots from a moving feed are tighter. The same right cradle gave these results at the 740 mm line. Negative angles point left of vertical.

| Flip delay | Contact down bat | Speed | Exit angle | Outcome |
| --- | --- | --- | --- | --- |
| 198 ticks | 55.8 mm | 2,352 mm/s | −18.64° | Hits D |
| 208 ticks | 63.1 mm | 2,422 mm/s | −19.96° | Clears Trestle |
| 218 ticks | 70.9 mm | 1,834 mm/s | −28.67° | Misses wide |

To reproduce, start Right feed. Hold right from tick 0, release at 1200, press at 1408. Press left at 1540 to set the switch. Release left at 2755 and press at 2963, release at 4303 and press at 4463. The regression uses only flippers after the initial feed. It lights both plates, pays the combo and starts Midnight. A second browser pass releases the right bat after the ramp and repeats with one touch at a time.

## Verification and limits

- The 10,000-seed contact suite exercises posts, seams, gate direction, switches, bat tips, faces, heels, ball pairs and pinches. Separate cases cover weak entries, switch queues, the trough, center and outlane drains, drop catch, dead bounce, ten-second cradles, simultaneous drains, save deadlines, failed deliveries, tilt, jackpots, bonuses and replay at 30/60/90/120 Hz with dropped frames.
- A 100-game run with seed 128548 originally found 15 stalls. Extending the two shoulder guides to the wall and matching the gate and backstop radii eliminated all 15. The repeated run completed 1,376,049 ticks, 300 bonuses, 100 results, 6 multiballs and zero searches or forced re-serves. These synthetic inputs measure stability. They do not estimate human difficulty.
- Chromium emulation at 390 × 844, with the TypeScript compiler also active, gave 46 input samples. Handler to tick p50/p95 was 10.1/13.4 ms. Handler to first changed draw was 12.8/20.1 ms. Both bats cradling in multiball gave 361 frame intervals with p50/p95 16.5/23.4 ms. Heavy concurrent test load produced much worse tails. The software target is 33.3 ms p95 at 60 Hz. Physical device latency remains unmeasured.
- The real-time fixture checks touch ownership, holds, cancellation, mixed input, background, rotation, safe-area simulation, releasing both bats after drain, practice-to-standard restart, ten StrictMode exits and settings. Viewports include 320×568, 360×800, 390×844, 412×915, 768×1024, 568×320, 844×390 and 1440×900. The muted browser replay uses a controlled display clock and ordinary controls. Its video shows the practice feed through multiball. A separate three-ball standard game checks short-pull recovery, persistence and Play Again.
- Before release, play on portrait Android then iPhone Safari. Start muted, read the lamps, try both cradles and both return choices, make the combo, verify both balls remain readable with thumbs resting low, pause across an app switch, complete three balls, restart and exit. Repeat with audio on. Check notch, home gestures, installed PWA, sustained frame pacing and whether shots feel learnable. External equipment is needed for touch-to-photon latency.

## Reproduction

Run from the repository root with Node, installed project dependencies and Chromium available. Each browser script starts and closes its own local Vite server.

```sh
node --import tsx scripts/map-tiltworks.ts --csv > /tmp/tiltworks.csv
node --import tsx scripts/soak-tiltworks.ts
node scripts/check-tiltworks-disc.mjs
node scripts/check-tiltworks.mjs
node scripts/check-tiltworks-sequence.mjs
npm run test:unit -- --maxWorkers=3 --testTimeout=60000 --hookTimeout=60000
npm run test:unit -- src/test/tiltworks*.test.ts src/test/gameLibraryNavigation.test.tsx src/test/{dhScoreCoverage,gameLibraries,appNavigation}.test.ts src/test/mesomonHostShell.test.tsx
npm run check:score
npm run typecheck
npx --no-install eslint $(git diff --cached --name-only -- '*.ts' '*.tsx' '*.mjs')
npm run build
```

For a silent capture, set `TILT_OUTPUT` to a fresh directory and append `--frames` to the sequence script. Encode `frame-%04d.jpeg` at 24 fps. Development builds accept `/pinball?tiltdebug=1` for geometry, switch IDs, contacts, velocities, tick and pointer inspection, slow play, stepping and replay from recorded controls. The diagnostic session is excluded from records.

## Adding a cabinet

1. Add a stable ID, title and compatible rules version to `src/lib/tiltworks/registry.ts`. Keep Switchyard's identity stable. Register the React host in `src/pages/TiltworksPage.tsx`. A second entry activates the selector. Keep one disc and asset.
2. Provide that machine's geometry and tuning, implement its own device callbacks, mode transitions, awards, instruction card, camera, effects and sound. Reuse `physics.ts` through `World`, `Table` and `Devices`. `tracks.ts` handles optional raised guides. The three-bat gong fixture in `tiltworksPhysics.test.ts` exercises a separate layout and rule. Keep machine-specific rules outside the contact solver.
3. Reuse the input clock, settings, ownership and record isolation in `src/components/tiltworks/`. Add legal input replays, a shot map and shelf tests. Bump the cabinet version for incompatible tuning.
4. Review [DH Score](DH_FEATS.md) again. Only completed standard games can set a device best, scoped to member, club, cabinet and version. Practice, abandoned, diagnostic and forced-recovery runs are excluded. A future Super Jackpot Feat needs a server-issued run and a trusted 240 Hz replay verifier. The existing 60 Hz arcade format cannot verify this input stream.
