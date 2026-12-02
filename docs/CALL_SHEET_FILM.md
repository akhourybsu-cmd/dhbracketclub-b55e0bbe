# Call Sheet broadcast and scouting

Each play has the durable identity `fixture UUID:sequence`. A bookmark, stat cell, private rule and scout packet all refer to that same sequence. A browser never resolves the result of a competitive play. The recorder supplies the before and after ruling, official stat credits and player/ball coordinates. A coach can play a private exhibition with a separate seed.

## Field and controls

The stadium runs from 0 to 100 yards by 53.3. A board state's spot and line to gain are relative to the current offense. Recorded tracks already use stadium coordinates. The camera interpolates successive anchors and preserves the end points, in both directions. The sideline camera follows the actual ball. All-22 retains both end zones and a fixed orientation. A solid circular uniform identifies the home team and a square uniform identifies the visitors. Jersey numbers and formation traces also work in grayscale.

Player movement follows the display clock up to 60 updates per second. Reduced motion uses three snap diagrams. Pausing, changing the camera or playback speed, and backgrounding a tab preserve the selected snap. Arrows step between snaps and Space toggles playback when the film room has focus. A native range control scrubs the snap with the keyboard or touch. The original two-note sound cues are silent on entry and use the Web Audio API following a user action.

Snap sequences, recorded uniforms, custom labels in an owning coach’s overlay, progress and links survive changes to the current book. The public report exposes observable calls/families and official credits. The owner’s design overlay reads only that game's frozen call and only if the owning coach's trace exists. The server checks whether current opponents or other members may open a fixture. Week scouting requires a settled week.

## Report windows and definitions

A scout packet compares the last three **published team games available in the selected window** against other participants in the same situations and weeks. Home/away and postseason are separate splits. Sides are relative to the unit being scouted. Third-and-medium is third and four through seven yards. Fourth-and-short covers one or two yards to go between the offense’s 40 and opponent’s 35. The three neutral-situation cuts require a score difference of eight or fewer. The packet shows an actual positive clip and, when available, an actual counterexample.

Comparative headlines require eight observations in both samples. Eight through nineteen team observations are labeled early evidence. League efficiency ranking adds an award-specific minimum of league-average opportunities before sorting, and displays the observed rate and denominator. Individual credit totals open the precise credited snaps. A zero denominator is displayed as an em dash. Rules, attempts and clips in the owner’s weekly packet come from the private worker report.

The metric definitions and their numerator, denominator and display precision are in `src/components/callSheet/statistics.ts`. The scorebook preserves the engine’s credited sack losses, return yards and separated attempts. Third- and fourth-down conversion use the official opportunity credit. Situational success ignores kneels, spikes, tries and nullified downs. Collection and chart computation are bounded to the loaded fixtures.

## Versioned DH Pro probability models

Run `node --import tsx scripts/calibrate-call-sheet.mts` after changing competitive engine rules. The scorebook uses the model for the fixture’s frozen rules version. Historical and unversioned games use the original v1 table. The training script plays 400 seeded games with varied legal rosters, run and pressure preferences, tempo, fourth-down aggression, wind and overtime profiles. The renderer is skipped. Every fifth whole game is held out before fitting. A digest of the exact shared engine sources is stored in both artifacts. `node --import tsx scripts/calibrate-call-sheet.mts --check` verifies that digest. The committed holdout evaluation is in `docs/CALL_SHEET_CALIBRATION.json`.

The expected-points target is the remaining score differential through the end of the current half or overtime period, from the snap offense's perspective. EPA credits immediate points once, adds the same-side post-play expectation (reversing its sign for a possession change), and subtracts the pre-play expectation. Expected remaining points reset at the half boundary. Win probability uses the offense's final result, assigning a tie 0.5. WPA compares the same team's probability before and after the snap.

EP groups by phase, time band, field block and down, with a distance cut when supported. WP also accounts for half, score-margin band and field position. A game contributes one mean observation per calibration cell. Cells below 24 distinct training games are suppressed, including thin overtime situations. The full-game scorebook shows quarter markers, scoring plays, actual links to the largest supported swings and rough sampling intervals for bucket means. These are average outcomes from the DH engine; individual skill matchups and the coach’s private plan can differ from that population. The held-out artifact includes coverage, mean prediction and observed win rate, Brier score and EP RMSE by clock, field position and margin.
