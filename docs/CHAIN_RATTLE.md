# Chain Rattle

Install **Chain Rattle** from the club’s Apps library, then select its cartridge on DH Pocket. A direct link opens the same shell at `/dh-pocket?game=chain-rattle`. Each club controls installation, enablement and visibility. Practice can continue with the network disconnected after the cartridge has loaded.

Left and Right rotate the aim. Hold A to charge and release to throw. B changes the late bend or cancels a charge. Settings also offers tap-to-start, tap-to-release. Daily and Practice start with five throws. Each release spends one and a catch gives two back, including a catch on the last throw. The nine- and eighteen-hole courses use stroke play. Water and out-of-bounds landings return the disc to the previous lie in every mode. Only the first release on a hole can earn an ace.

## Daily competition

The existing arcade start RPC issues an expiring, account-owned ticket after checking club access. A unique course row pins the club, ruleset, Eastern calendar date and seed. The same course remains available through the original ticket across midnight. Scores rank by baskets, then aces, then the earliest verified achievement and stable score ID. The member’s best run represents them on the daily board.

A shot records clockwise aim in whole degrees, integer power from 1 to 100, and left or right bend. The device records the command before drawing the flight. The arcade Edge Function and client import the same fixed-step flight and course rules. The service replays batches of up to 32 shots from its own saved state. Database transactions compare the offset and commands, store the verified checkpoint and opening throws, and settle a terminal game once. A replay lookup selects the leading verified run on the pinned board and its opening shot on the requested or nearest earlier shared tee.

## Disc bag

Each member starts with Park Issue. Open **Disc bag** to inspect any disc, check its unlock requirement, or equip one you own. **Test flight** lets you try all six at 25%, 65% and 100% power, with either finish direction. Use the arrows beside the disc name to compare another disc with the same power, direction and scale. The range shows the actual ground track on flat grass in calm air. Carry measures the distance to first ground contact. Lie shows where the disc stops relative to the dashed aim line. Trying a disc leaves your equipped disc and rounds alone.

| Disc | Earn it by | Flight numbers¹ | When to use it |
| --- | --- | --- | --- |
| Park Issue | Start the game | 5 / 5 / −1 / 2 | A midrange for gentle S-shaped drives and controlled approaches. |
| Windfall | Sink a basket | 2 / 3 / 0 / 1 | A putter for short approaches and a soft finish. |
| Tree Swallow | Ace a hole | 7 / 6 / −3 / 1 | A gliding fairway driver that holds its early turn across the aiming line. |
| Lamplighter | Finish one verified Daily run | 7 / 5 / 0 / 2 | A fairway driver that holds its initial line before fading. |
| Quarry Line | Clear 12 baskets across verified Daily runs | 9 / 3 / 0 / 4 | A low-glide driver for a strong hook around a corner. |
| Daybreak | Finish verified runs on three different Daily courses | 11 / 5 / −2 / 2 | A distance driver for a powered S-curve in open space. |

¹ The numbers are speed, glide, turn and fade. Speed describes the power the disc wants on a drive. Glide affects how long it carries. More negative turn gives a fast throw more movement away from the chosen finish side. Higher fade gives it a stronger hook back as it slows. A disc can finish moving right and still land left of where you aimed. The **Finish left/right** control mirrors both phases. Soft putts show little curve with any disc. The four-number convention follows the [Innova flight ratings guide](https://www.innovadiscs.com/home/disc-golf-faq/flight-ratings-system/).

The short on-course guide shows release direction, turn and finish at 88% power while aiming and at the actual meter value while charging. It includes wind. It describes the path through open air. Trees, ground contact and the basket can change the result.

New Practice and stroke-play rounds pin the equipped disc's versioned flight model at the start. Previously saved rounds and their replays keep their original physics. Ranked Daily uses one shared Standard flight for everyone. The selected stamp is cosmetic there.

Windfall and Tree Swallow can be earned in casual play on this device or through verified Daily play across devices. Daily milestones include previous verified runs for this member and club. Multiple finishes on one course date can contribute baskets but count as one date. Casual progress and the equipped disc are scoped to the member and club on the device.

## Nine and eighteen holes

Choose **Courses** for two authored stroke-play rounds. Alderbrook Park has nine holes and a par of 33. Kestrel Ridge has eighteen holes and a par of 71. Each has its own tees, landing areas, hazards and greens. The equipped disc keeps its flight profile for the whole round.

The camera follows a drive across the fairway. The pin indicator gives the direction and remaining distance when the basket is offscreen. **Hole map** or D-pad Up shows the whole hole, including the tee, lie and pin. Open the scorecard from the pause menu or press D-pad Down while aiming.

On these courses a low-power putt stays close to the aiming line. A full drive gets more height and fades toward the selected side as it loses speed. A high drive can carry a low rock or cross water. Rough slows the disc quickly, while hard ground can give it a skip.

Every release counts as a stroke. Water or out of bounds costs one extra stroke and returns the player to the previous lie. The hole closes at par plus four. **Pick up hole** in the pause menu lets a player take that maximum and play on. Scorecards distinguish baskets, pickups and capped holes.

The member's current round, last completed card and best total are saved separately for each course and club on this device. Each shot commits before the flight animation plays. The two courses work offline once the cartridge has loaded. Course baskets and aces count toward the first-basket and first-ace discs. The club Daily continues to use its own tickets, reserve scoring and original course physics.

## Release checks

- Apply `20261130120000_chain_rattle_asset.sql` and `20261130121000_arcade_daily_courses.sql` in order. The catalog migration leaves existing club installations as configured. The second migration extends the shared arcade and retains the Riftwatch RPC interfaces.
- Apply `20261130122000_chain_rattle_collection.sql` for the member-only collection RPC. It reads existing verified scores and their course dates. It needs no backfill or new award table.
- Deploy `supabase/functions/arcade-run` with the shared modules. An OPTIONS request to the deployed function includes `chain-rattle-1.0.0` and `riftwatch-1.0.0` in `X-DH-Arcade-Rulesets`.
- Run `node scripts/test-chain-rattle-db.mjs` and `node scripts/test-arcade-db.mjs` for the disposable backend checks. Run `node scripts/check-chain-rattle.mjs` with `CHAIN_BROWSER=chromium` or `webkit` to exercise the assembled handheld, using local club identities and the real verifier.
- In the original ranked model, the reproducible Orchard commands are ace `[325,79,1]`, outside lane `[306,68,-1]` then `[22,41,1]`, and tree contact `[319,77,1]` then recovery `[321,53,1]`. The flight runs at 60 Hz, with a one-second charge, catch radius 4.25 course units, catch height 0.45–5.2, and maximum catch speed 2.25 units per tick. The versioned tuning table and approved geometry live in the shared arcade modules. Recordings for all 48 layout–wind combinations are in `src/test/fixtures/chainRattleCourseProofs.json`.
- The current Park Issue has recorded routes across all 48 compact layouts and winds and all 27 stroke-play holes in `src/test/fixtures/chainParkRetunedProofs.json`. At the Orchard opening, keep the initial 325° aim, choose a left finish and release at 83% for an ace. The original park routes remain in `src/test/fixtures/chainParkCourseProofs.json` to check pre-update saves. Course and round-save tests play both generations of recordings through the game engine. Use `CHAIN_QA_SUITE=courses` for the course-only browser checks.
