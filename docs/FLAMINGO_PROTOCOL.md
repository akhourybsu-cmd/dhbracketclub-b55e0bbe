# The Flamingo Protocol

DH Games uses the existing `narrative-rpg` installation and its visibility rules. The disc opens `/narrative`. Old proposal links lead to the cast. Older campaigns remain accessible by ID. The active Flamingo campaign ID leads back to the shared scene.

## Running the table

- Club members can read all eight original chapters and watch the transcript without claiming a part. The reader saves position on the device per club, account and chapter. Night reading and type size follow the device. The novel shows multiple viewpoints. Play to the knowledge in your character’s brief.
- The first claim opens the club's table after *The Pitch*. Three members play the friends. A fourth member runs the room, answers in character for the people they meet and chooses when to move the scene. The spotlight invites a reply. Other characters present may still speak or act. Offstage players can use table talk.
- Each member can see one side of the story. A member can free their own seat. Club admins can free abandoned seats. A returning player can reclaim only their original part, if available. Someone else can take over a freed part.
- The Case file holds ten known cards. Only the game master sees the two held cues, their release conditions and directing notes. Check the prompt before publishing each cue at its location. Boilón decides when to show carried evidence. Reveals are permanent.
- The game master writes each subsequent chapter from play. Publishing requires a new in-character turn since the previous chapter. It keeps the transcript and all earlier chapters intact.

## Writing and artwork

- Close a reply, scene or chapter to check the other tabs. Reopening the same editor restores the draft in memory. The draft belongs to the current member, club, table and seat. Sending clears it. Reloading, leaving the game or changing seats discards it. A newer turn requires a review before sending.
- Enter starts a new line. For a reply, Ctrl+Enter or Command+Enter also activates Send. Opening scenes and publishing chapters always use the confirmation button.
- In New scene, the two illustrated locations fill the exact place names required for the held cues. The director can still type any other place.
- The artwork in `src/games/flamingo/art` uses three WebP sheets. The cast sheet reads left to right from Klassic and Taco to Boilón and Tony. Locations cover the Gilded Horn and drive-in, with the city for other places. The two-column chapter sheet follows the original eight chapters in order. Later chapters use the film icon. These are public illustrations. Keep private directions and manuscript text out of images and filenames.

## Storage and deployment

1. Apply `supabase/migrations/20261231150000_flamingo_protocol.sql` via the usual migration runner. The managed mirror is `drizzle/migrations/0028_flamingo_protocol.sql`. Apply one copy per environment.
2. Obtain the supplied private version 1 manuscript. Run `node scripts/flamingo-edition.mjs /private/Flamingo-Protocol-Campaign.json /private/edition.sql`. The importer validates the shape, roles, cards and chapter continuity and creates a new owner-only file. Keep both files outside Git and the web root. Hex encoding is reversible.
3. Run the generated SQL once as the trusted database owner. It leaves an existing edition intact. Confirm version 1 exists and compare the stored JSONB to the source privately before deploying the frontend. Keep edition 1 immutable for games already in progress.
4. Verify the disc through a club with the original asset installed, enabled and visible. No new credentials or Edge Function are required.

`fp_view` returns a membership-filtered table with up to 50 recent turns, or older turns before a sequence number. `fp_chapter` returns one chapter. `fp_act` verifies membership, locks the table, deduplicates the request, checks the revision and enforces casting, scene and reveal rules. The private tables deny direct client access. The existing Narrative tables carry public turns and chapter history. The existing DH Feats and standings use public in-character contributions. Spotlight notices honor Narrative preferences.

## Verification

Run `node scripts/test-flamingo.mjs` for an isolated database test. Pass the private JSON path as an argument to exercise the supplied edition. Run `node scripts/check-flamingo.mjs chromium /private/Flamingo-Protocol-Campaign.json` and repeat with `webkit` for the responsive four-member playthrough. Browser checks use disposable membership fixtures and the real SQL in a local database. Keep screenshots containing private briefs outside the repository.
