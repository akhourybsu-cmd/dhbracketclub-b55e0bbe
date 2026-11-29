# Chain Rattle

Install **Chain Rattle** from the club’s Apps library, then select its cartridge on DH Pocket. A direct link opens the same shell at `/dh-pocket?game=chain-rattle`. Each club controls installation, enablement and visibility. Practice can continue with the network disconnected after the cartridge has loaded.

Left and Right rotate the aim. Hold A to charge and release to throw. B changes the late bend or cancels a charge. Settings also offers tap-to-start, tap-to-release. Start with five throws. Each release spends one and a catch gives two back, including a catch on the last throw. Water and out-of-bounds landings return the disc to the previous lie. Only the first release on a hole can earn an ace.

## Daily competition

The existing arcade start RPC issues an expiring, account-owned ticket after checking club access. A unique course row pins the club, ruleset, Eastern calendar date and seed. The same course remains available through the original ticket across midnight. Scores rank by baskets, then aces, then the earliest verified achievement and stable score ID. The member’s best run represents them on the daily board.

A shot records clockwise aim in whole degrees, integer power from 1 to 100, and left or right bend. The device records the command before drawing the flight. The arcade Edge Function and client import the same fixed-step flight and course rules. The service replays batches of up to 32 shots from its own saved state. Database transactions compare the offset and commands, store the verified checkpoint and opening throws, and settle a terminal game once. A replay lookup selects the leading verified run on the pinned board and its opening shot on the requested or nearest earlier shared tee.

## Disc bag

Each member starts with Park Issue. Open **Disc bag** on the cartridge to inspect a stamp, see its next milestone, or equip it. A disc changes the late bend in Practice. Ranked throws always use the original Standard flight. A member can wear an earned stamp in Daily, and the leader replay uses Park Issue.

| Disc | Earn it by | Practice flight |
| --- | --- | --- |
| Park Issue | Start the game | Standard |
| Windfall | Sink a basket | Touch |
| Tree Swallow | Ace a hole | Hook |
| Lamplighter | Finish one verified Daily run | Standard |
| Quarry Line | Clear 12 baskets across verified Daily runs | Hook |
| Daybreak | Finish verified runs on three different Daily courses | Touch |

Windfall and Tree Swallow can be earned immediately in Practice on this device or through verified Daily play across devices. Daily milestones include previous verified runs for this member and club. Multiple finishes on one course date can contribute baskets but count as one date. Practice progress and the equipped disc are device preferences scoped to the member and club.

Touch finishes closer to the aiming line. Hook turns farther to the selected side. The choice is relative to the direction of the throw. A putt has little lateral movement. The disc and its flight profile are saved when a Practice round starts, so changing equipment prepares the next round. Existing recordings use Standard.

## Release checks

- Apply `20261130120000_chain_rattle_asset.sql` and `20261130121000_arcade_daily_courses.sql` in order. The catalog migration leaves existing club installations as configured. The second migration extends the shared arcade and retains the Riftwatch RPC interfaces.
- Apply `20261130122000_chain_rattle_collection.sql` for the member-only collection RPC. It reads existing verified scores and their course dates. It needs no backfill or new award table.
- Deploy `supabase/functions/arcade-run` with the shared modules. An OPTIONS request to the deployed function includes `chain-rattle-1.0.0` and `riftwatch-1.0.0` in `X-DH-Arcade-Rulesets`.
- Run `node scripts/test-chain-rattle-db.mjs` and `node scripts/test-arcade-db.mjs` for the disposable backend checks. Run `node scripts/check-chain-rattle.mjs` with `CHAIN_BROWSER=chromium` or `webkit` to exercise the assembled handheld, using local club identities and the real verifier.
- The reproducible Orchard commands are ace `[325,79,1]`, outside lane `[306,68,-1]` then `[22,41,1]`, and tree contact `[319,77,1]` then recovery `[321,53,1]`. The flight runs at 60 Hz, with a one-second charge, catch radius 4.25 course units, catch height 0.45–5.2, and maximum catch speed 2.25 units per tick. The versioned tuning table and approved geometry live in the shared arcade modules. Recordings for all 48 layout–wind combinations are in `src/test/fixtures/chainRattleCourseProofs.json`.
