# Vaultbound • First edition

Launch from the DH1 library at /vaultbound. Old /lockbox bookmarks and club invites redirect with their lock, level and tab intact. The existing lockbox installation controls all four tabs. The game uses the current club and signed-in member. Switching clubs changes the journey and the daily collection.

## Player experience

- **Journey** has 60 sequential levels across six chapters. The brass route runs right on the top row, then left on the bottom. Use the side arrows to preview the other chests. Every fifth level gives a named relic, and every tenth ends with three mechanisms. A completed level can be replayed for stars.
- **Daily** has a three-lock vault even when no friends have played. Everyone sees the same three boards for the Eastern calendar day. There is one automatic treasure award per member and club per day. Replays can improve today's score. The calendar cycles through all twelve prizes, including pieces the player might already have.
- **Treasures** shows each collected piece, number of copies and the journey level where it can be found. Journey stars and treasures are separate from competitive scores and DH Feats.
- **Club** preserves the daily player-created number, color and maze competition. Build one lock per day or start with a rival. The server checks the whole traced maze path and shows the first triggered mine on a failed route. History and standings stay available here.

Tap a piece to play. Trail also supports dragging from the key. Hint highlights one action or suggests undo. Reset affects the current lock. Undo and reset remove actions from the submitted solution, so experimentation is free. Stars use the final move list across all layers. At or below the displayed target gives three, within half the target rounded down (minimum two extra moves) gives two, and any other solution gives one. The target is an authored solution length, not a claim of mathematical optimality.

## Persistence and rules

The edition generator in src/lib/lockbox/edition.ts is deterministic. The initial 102 journey plates plus 144 daily plates are frozen in the edition-one SQL migration. A daily combines three distinct mechanism families. Three base-eight digits vary their boards across 3,072 combinations. Tests check the entire cycle, hints, SQL seed equality and replays. Do not change shipped seeds or regenerate a released edition. Publish new definition versions for future board changes.

The browser keeps unfinished moves on the current device under a versioned club, account and level key. Daily drafts are also checked against the date. Completed results sync through lockbox_adventure_v1. Postgres verifies membership, installation, prior levels, the current day and the submitted moves against its own plates. It serializes updates on the member book. A repeated claim can improve stars without duplicating a reward. A failed save can be retried from the solved board.

The Club RPCs use the same active membership and installation check. Only the author can read the underlying lock. Rival reads provide their own feedback, plus a mine-free rendering of the maze after reaching it. Turn numbers serialize and deduplicate guesses. Shared reads expose lock metadata, attempt summaries and scores. Settlement runs at both possible UTC offsets for Eastern midnight and also runs lazily on opening a day. Existing completed rounds are preserved.

## Rollout

1. Apply supabase/migrations/20261227100000_lockbox_club_rounds.sql followed by supabase/migrations/20261227110000_lockbox_adventure.sql through the managed migration workflow. The latter depends on lockbox_enabled_v1. Keep the embedded edition rows intact.
2. Apply supabase/migrations/20261227120000_vaultbound_brand.sql for the listing and club feat. This changes no installation settings, game history or scores.
3. Deploy the existing finalize-lockbox-day and lockbox-daily-reminder Edge Functions with their cron configuration preserved. Schedule the web release together with the migration. Old clients cannot make direct writes after the permission change and need to refresh.
4. Verify 204 edition records (60 multi-plate levels and 144 single daily plates). Check the live deployment commit. Use a signed-in installed club to verify personal progress, a two-member lock, the score board and the midnight rollover. Do not create fake live rankings for smoke testing.

Local checks use disposable data.

```
npm test -- src/test/lockboxAdventure.test.ts src/test/lockboxClub.test.tsx
node scripts/test-lockbox-club-db.mjs
node --import tsx scripts/test-lockbox-adventure-db.mjs
node scripts/check-lockbox.mjs
node scripts/check-lockbox.mjs webkit
```
