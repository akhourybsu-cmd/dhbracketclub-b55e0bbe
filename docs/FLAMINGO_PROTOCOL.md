# The Flamingo Protocol

DH Games uses the existing `narrative-rpg` installation and its visibility rules. The disc opens `/narrative`. Old proposal links lead to the cast. Older campaigns remain accessible by ID. The active Flamingo campaign ID leads back to the shared scene.

## Club Home

Once someone takes the first seat, **The Flamingo Protocol** appears after **For you** on Home. Members can move or hide it in the Home editor. A named turn identifies the member and role. An open floor invites only seated characters in the scene. A spectator can follow along, and a vacant role links to Cast if the viewer can fill it. The card opens the current scene directly.

The read-only `fp_home_turn` projection uses `fp_member` and the same scene spotlight as play. It returns display names and roles, the caller's seat and reservation, the place, current question, cast and focus, and at most 200 characters of the latest public story move in that scene. A change to the campaign refreshes the prompt. Home also checks on focus, on manual refresh and every 30 seconds while visible. Reading or opening the prompt never earns DH Score, sends a turn or acknowledges unread moves. The existing **Story Regular** and **In Character** rules still apply to eligible public contributions.

Apply `supabase/migrations/20270101021100_flamingo_home_turn.sql` (managed mirror `drizzle/migrations/0036_flamingo_home_turn.sql`) after the Flamingo table migrations. Run `node scripts/test-flamingo-home.mjs` and `node scripts/check-flamingo-home.mjs [chromium|webkit]` with disposable members.

## Opening night

The first launch from DH Games plays a 12.4-second drive to the Gilded Horn. A direct visit to the title offers **Start engine** so mobile browsers can use that tap for audio. **Skip intro** or Escape goes to the menu. The clapperboard on the title replays the film. A viewed or skipped intro stays dismissed for that member and club in this tab. Reduced motion and data saving bypass automatic playback. Links straight to the scene and book always bypass the drive.

The console’s mute setting applies at launch. The speaker controls the score, which continues on the title until it fades out. Entering the table, cast or book stops playback. The drive follows a neon Gilded Horn turnoff to a red carpet. Photographers follow the coupe, raise their cameras and shoot in sequence. Each flash comes from the moving camera and reflects on the coupe and wet pavement. Guests turn from their conversations, flinch at the drift, then wave and applaud. The doors open onto the chandelier and stained-glass bull inside the restaurant. Portrait and landscape screens use separately composed entrances. The drive, shutter cues, doors and title all follow the same clock as the original stereo mix. Nothing in the intro writes a campaign record or changes a turn. Watching or replaying earns no DH Score. Story Regular and In Character still count eligible public character contributions.

## Running the table

- Club members can read all eight original chapters and watch the transcript without claiming a part. The reader saves position on the device per club, account and chapter. Night reading and type size follow the device. The novel shows multiple viewpoints. Play to the knowledge in your character’s brief.
- The first claim opens the club's table after *The Pitch*. Three members play the friends. A fourth member runs the room, answers in character for the people they meet and chooses when to move the scene. The turn indicator names the character and their club member. Tap it in Scene to jump to the next action, or from Cast, Case file or Book to return to the table.
- The named player can reply with dialogue, an action or eligible evidence. An open floor invites any character in the scene to go first. Either passes the spotlight to the game master. Others present can chime in without taking that turn. Table talk is public, stays outside the story and never moves the spotlight. Offstage players can only use table talk.
- An empty seat has no player to notify. Take it from Cast if eligible. The game master can pass to another character or open the floor. In a narrated or spoken reply the game master picks the next turn beside Send.
- Each member can see one side of the story. A member can free their own seat. Club admins can free abandoned seats. A returning player can reclaim only their original part, if available. Someone else can take over a freed part.
- The Case file holds ten known cards. Only the game master sees the two held cues, their release conditions and directing notes. Check the prompt before publishing each cue at its location. Boilón decides when to show carried evidence. Reveals are permanent.
- The game master writes each subsequent chapter from play. Publishing requires a new in-character turn since the previous chapter. It keeps the transcript and all earlier chapters intact.

## Narrator review

1. As game master, open **Answer the table → Narrate**. Type or dictate the event in your own words. Include what should stay undecided. Pick who answers next. An interjection keeps the current player's turn by default.
2. With club AI enabled, choose **Refine narration**. Compare **What I understood** with **For the table**. Review name changes and open **Story references** for the source text. If the writer asks a question, clarify the direction and try again. For a continuity warning, revise the text or confirm that the change is intentional.
3. **Edit this version** brings the prose back to the editor for another check. **Back** keeps the direction. **Send narration** posts only the approved prose. If you choose **Use original**, check the exact words before **Send original**. This manual path also works when AI is off or unavailable. If the scene changes, check the new turn before resubmitting.
4. The saved turn appears in the scene, recap and **Book → Story in progress**. The chapter editor shows the same public turns since the last chapter. Publishing a chapter starts the next running record and keeps all previous turns in the transcript. A long run of table talk cannot enable chapter publishing or hide the last story turn. A review alone never changes the table or publishes a chapter.

The review uses the submitted direction, next turn, cast, current scene and public case file. It also searches the campaign’s saved turns and the original and subsequent books by content, and retrieves confirmed events independently of recency. As additional local context it searches up to 200 recent messages for the ten latest story turns and up to five relevant earlier ones. It considers up to 12 chapters, prioritizing explicit chapter numbers, the original eight and recent chapters. The model receives selected passages and, when available, the latest chapter context. A separate check flags written numbers that change or disappear, including amounts, dates and times. Chapter references are excluded. This is a selective check. A clean review can still miss a detail. The server excludes table talk, private briefs, account names, hidden cues and directing notes from retrieved context. Only send directions you want the AI service to process.

There is no new DH Score event. **Story Regular** and **In Character** retain their existing eligible public player turns. Drafts, reviews, game master narration and rereading turns never earn credit.

## Continuity during play

**Case file → Continuity record** is the director’s timeline. Follow a specific item and pick an earlier turn to check its holder and confirmed observers then. T6 means the sixth table revision. Administrative changes and table talk can leave gaps in the numbering. A dash means no confirmed observation. Players get a record of their own encounters and reports. That record follows the part when a seat changes hands. Reading the shared book, looking at a still and watching a replay never count as witnessing the event.

1. Use **Show the room** for the first display of carried evidence. The live cast and established people in the room see the front. A caller cannot see it. The ring and the cassette it conceals have separate chains of custody. The personal photograph’s reverse stays private. A later display to a new audience uses **Show again** and preserves the original discovery.
2. On the narrator’s **Narrate** sheet, open **Record a story change**. Choose one material change to accompany the public text. For playback, confirm the actual device and listeners. Someone on the phone must be marked as able to hear it. For a report, choose a firsthand source and recipient. A report does not grant a direct observation. A transfer requires the current holder and recipient to be in the room.
3. To add a new prop, choose **Discover new evidence** and use its exact name in the narration. For an existing item with no established owner use **Confirm a holder**. To track other durable information, use an exact phrase with **Confirm a fact**. **Correct a fact** adds a linked replacement with a private reason. Historical turns and chapters remain intact. The reason and open questions stay out of AI requests.
4. A new scene explicitly changes location and cast. Its optional story clock checks earlier times against shared participants or locations. A disjoint group can pick up earlier. Use the contact controls to establish a person entering, calling, leaving or hanging up. A scene cut closes those contacts. Donnie’s dialogue requires an archival excerpt. Use **Track an open question** for a director reminder. **Resolve a question** links the answer to its original turn.
5. Open **Check chapter sources** in the chapter editor to review material changes since the previous publication alongside Story in progress. A chapter never replays the changes or moves an item again. A rejected submission keeps the draft. Review the cited event or change the text and resubmit.

The story RPC checks the final submitted action under the same lock used for revisions, including AI edits, manual originals, NPC dialogue, shots, scene changes, evidence and chapter publication. The statement, observations, receipt, spotlight, score source and notices commit together. A failed check rolls everything back. The existing table talk and claim/release rules still apply. Duplicate retries return the prior result without adding events. A changed payload on a new-style receipt is rejected. Earlier receipts stay compatible.

The non-AI checks enforce structured events and recognizable conflicts in English. Unrestricted prose can contain subtleties the checks miss. Deliberate dialogue and attempts stay attributed. Use the controls to establish durable changes. With club AI on, the same copy edit request can flag an inconsistency with an actual source. The model receives a limited selection, never every paragraph at once. The editor preserves the original and the writer approves changes. AI warnings guide editorial judgment. No AI response can directly change a record, grant knowledge or bypass a server rule.

## Returning and replaying

- The title names the location and counts new story moves. **Return to the table** opens **While you were away** when you have unread moves. **Recap** reopens the record from the scene. With no reading history, existing players see **Story so far** without guessing what they have missed. A saved reply takes precedence over an automatic recap.
- Read the last exchange and a recent discovery, location change or chapter if one is available. Tap a line for its full text or choose **First new move** to follow a longer absence in order. Move backward and forward with the on-screen buttons or keyboard arrows. A published chapter links to its full text. The turn heading and question refer to the live scene.
- Replays are personal and fixed at the revision where you started watching. **Live scene** returns to the current table. The shared transcript, earlier choices, released evidence, spotlight and published chapters stay intact. Table talk has a separate count and stays in the live transcript.
- On an earlier turn, the director can select **New scene from here**. This opens a draft at that location with its question and the earlier turn for reference. Write an opening, review the current cast and choose who answers next. Opening the scene appends a new scene without rolling back anyone’s contributions or hiding known evidence. Finish an existing scene draft before starting another.
- Reading progress syncs across devices for the same membership in this campaign. Opening the title or reviewing history alone leaves the marker alone. The live scene advances it when visible at the latest turn for two seconds, on explicitly returning to live play or after submitting. Old requests cannot move a newer marker backwards. This marker is separate from the book's local page bookmark.

## Optional NPC replies

- As the seated game master, open **Answer the table → AI reply** and select a voice. This requests one short line. Try another take, keep your own text, or choose **Use and edit**. **Replace my draft** explicitly replaces existing text. Choose who answers next and press **Send to table** to publish through the standard NPC action. Manual dialogue always works independently.
- The club AI switch and build setting apply. The voice writer receives the selected public description, that character’s confirmed encounters, and up to ten relevant lines after their latest contact. A person present from the start can also receive the opening and scene question. Someone on the phone receives dialogue only. Archived Donnie receives his public description alone. No unpublished player text, table talk, account IDs, private sides, held cues or director notes go into the model prompt. If the recent narration explicitly says a speaker left or hung up, that voice stops receiving later conversations until another arrival or call is established. The game master must review changes to the scene before sending.
- Six requests per minute per campaign. The server records usage through the normal AI usage helper. A suggestion alone never adds a message, moves the spotlight, publishes a chapter or changes the world. The existing **Story Regular** and **In Character** Feats continue to use public player turns and character actions. No points for reading, replay, table talk, AI generation or NPC dialogue.

## Writing and artwork

- Use the quote button to see the scene question and the most recent story action without losing your place in a reply. If the table changes mid-draft, review the change before sending. A character who goes offstage must explicitly choose table talk to speak out of character.
- Each editor keeps its own draft and cursor in the current tab’s session storage, scoped to the account, club, table and seat. Resume a draft after closing the editor or reloading the page. Table talk, narrator directions and each NPC voice keep separate drafts. Say and Act share one player draft. Sending clears only the active draft. When another draft is waiting, **Resume reply** restores it for review against the current scene. A seat change at the table clears the previous seat’s drafts. If storage is blocked, unfinished work stays in memory while the game is open. These drafts never earn DH Score or send notifications.
- Enter starts a new line. For a reply, Ctrl+Enter or Command+Enter activates the main action. In Narrate this always opens review first. Opening scenes and publishing chapters always use the confirmation button.
- In New scene, the two illustrated locations fill the exact place names required for the held cues. The director can still type any other place.
- The original cast, location and chapter sheets remain in use. The ring sound is in `src/games/flamingo/art/horn`. The five supporting portraits open the existing Case file entries. Donnie is a memory. His recorded voice defaults to the recorder.

### The Gilded Horn

- Open **Case file** to inspect evidence, zoom or turn over a two-sided item. Inspection is private. Only Boilón onstage can use **Show the room → Show everyone** to reveal carried evidence. This records one existing character action. The active player keeps their turn if another player interjects.
- The scene uses the saved speaker and handoff. A new single reveal at the live table can play a short cut. **Skip** returns to the same turn. Reading old moves, dictating a draft, changing seats and reconnecting never synthesize a reveal. In **Help** disable automatic cuts or mute the scene and opening. Reduced motion and data saving skip automatic cuts. A missing image leaves all text and controls usable.
- In **Narrate** or **Dialogue**, preview a shot or keep Auto. Narrator review may suggest a subject from the available public list. Only **Use suggested shot** accepts it. Choosing an image never reveals an item. The server checks the seat, scene and released evidence when saving the same turn. Replay uses that turn’s image and location.
- During chapter publication, **Chapter illustration** is optional. The reader uses the chosen still from the chapter receipt or the film icon. The first eight illustrations and the manuscript stay intact.
- DH Score keeps the existing **Story Regular** and **In Character** rules for qualifying saved public contributions. Inspection, replay, framing, previews and illustrations have no independent scoring record.

## Storage and deployment

1. Apply `supabase/migrations/20261231150000_flamingo_protocol.sql` via the usual migration runner. The managed mirror is `drizzle/migrations/0028_flamingo_protocol.sql`. Apply one copy per environment.
2. Obtain the supplied private version 1 manuscript. Run `node scripts/flamingo-edition.mjs /private/Flamingo-Protocol-Campaign.json /private/edition.sql`. The importer validates the shape, roles, cards and chapter continuity and creates a new owner-only file. Keep both files outside Git and the web root. Hex encoding is reversible.
3. Run the generated SQL once as the trusted database owner. It leaves an existing edition intact. Confirm version 1 exists and compare the stored JSONB to the source privately before deploying the frontend. Keep edition 1 immutable for games already in progress.
4. Verify the disc through a club with the original asset installed, enabled and visible.

`fp_view` returns a membership-filtered table with up to 50 recent turns, or older turns before a sequence number. `fp_chapter` returns one chapter. `fp_act` verifies membership, locks the table, deduplicates the request, checks the revision and enforces casting, scene and reveal rules. The private tables deny direct client access. The existing Narrative tables carry public turns and chapter history. The existing DH Feats and standings use public in-character contributions. Spotlight notices honor Narrative preferences.

### Return and NPC update

1. After the base tables exist, apply `supabase/migrations/20261231171500_flamingo_return.sql` via the normal runner or its managed mirror `drizzle/migrations/0029_flamingo_return.sql` once. No backfill. The membership-scoped `fp_read_marks` and campaign-scoped `fp_npc_limits` deny direct client access. `fp_reel` reads twelve public story turns per page, and `fp_mark_read` only advances the caller’s position. Neither increments the table revision.
2. Verify that `supabase/migrations/20261231180000_flamingo_voices.sql` is installed. Narration reuses `fp_authorize_edit`, `fp_view`, `fp_chapter`, `fp_act` and `fp_reel`. No additional migration is needed.
3. Deploy `narrative-ai` together with its `flamingo.ts`, `narrator.ts` and `_shared/aiUsage.ts` imports. Keep the existing project gateway secret and session settings. Flamingo checks the member’s JWT before any model request. Verify the `X-Flamingo-NPC: 6` and `X-Flamingo-Narrator: 3` response headers. Deploy the web bundle after the RPCs and function. Set `VITE_NARRATIVE_AI_ENABLED=0` to disable AI in a build. Club AI settings govern actual access.

### Artwork storage

Apply the managed migrations `0031_flamingo_frames`, `0032_fp_chapter_still_index` and `0033_flamingo_portraits` after the existing game migrations. A standalone Supabase install uses the corresponding `20261231224500`, `20261231224643` and `20261231225630` mirrors once. The chapter lookup is indexed by campaign and chapter number.

The owner loads eight WebP files into `fp_illustrations` with the edition number, still key, image bytes (up to 256 KiB), front caption and optional reverse text. Eight separate cast close-ups live in `fp_portraits` by edition and actor ID. Keep the files, transcripts and inserts out of Git. Use only the membership-checked `fp_illustration` and `fp_portrait` RPCs from the app. Direct reads and anonymous calls are denied. The reverse of the personal photograph stays with its onstage owner even after the front is shown. Do not cache these responses in a service worker or persist them across accounts.

### Continuity storage

Apply the managed migration `0034_flamingo_continuity` after 0033, followed by the linked-source index. A standalone install uses the matching Supabase files `20270101002000_flamingo_continuity.sql` and `20270101003300_fp_beat_reference.sql` instead. Keep the old writer and reader helpers private. The migration imports existing public story receipts as incomplete records with no guessed witnesses. No chapter or turn is rewritten. New changes are stored in the private campaign-scoped `fp_beats` relation. Access is projected by the current seat.

Deploy the narrative-ai function and its local imports after the migration and confirm the `X-Flamingo-Continuity` response header reports 1. The voice service uses the restricted witness projection. Narrator and copy checks use `fp_story_sources`. This RPC validates membership, role, campaign, AI setting and revision. It searches all eligible public turns and chapter paragraphs for a director and supplies only role-specific observations for a player. Only stored citations may appear in warnings. Run `npm run check:flamingo`, the Edge test, both camera browser checks and `npm run check:score` before release.

## Verification

Run `node scripts/check-flamingo-camera.mjs chromium` and repeat with `webkit`. The default uses a public test image. An optional second argument supplies an owner-only folder of WebP files. The script uses fictional text, verifies the live handoff, reveal, privacy, replay, narrator and chapter controls, and writes private screenshots to a temporary directory.


To check an authorized gateway with fictional directions only, run `deno run --allow-env=LOVABLE_API_KEY --allow-net=ai.gateway.lovable.dev supabase/functions/narrative-ai/narrator_test.ts` from a configured environment. It needs no campaign or member credentials.

Run `node scripts/test-flamingo.mjs` for an isolated database test. Pass the private JSON path as an argument to exercise the supplied edition. Run `node scripts/check-flamingo.mjs chromium /private/Flamingo-Protocol-Campaign.json` and repeat with `webkit` for the responsive four-member playthrough. Browser checks use disposable membership fixtures and the real SQL in a local database. Keep screenshots containing private briefs outside the repository. Run `deno run --allow-env scripts/test-flamingo-ai.mjs` to verify the Edge request and response with isolated provider, auth and database transports. The browser test uses real local PostgreSQL permissions and a simulated model response.
