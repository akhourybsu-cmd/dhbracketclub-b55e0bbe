# The Flamingo Protocol

## Opening a table

In DH Games, open Narrative RPG. Existing Flamingo campaigns use the new edition after approval. New tables can start with the Flamingo cover, which preselects asynchronous play and invitation-only visibility. Other templates keep their current experience.

The GM or campaign creator opens the approved campaign, chooses **Import campaign**, checks the chapter count, names and opening location, then selects **Open campaign**. Use the private version 1 campaign JSON supplied to the host. Keep that file out of the repository. It contains the manuscript and private direction. A new opening without a manuscript is also available. Setup is one-time per campaign.

Use **Invite** to bring in a player or spectator. Players accept the invitation, open **Cast** and claim one available part. The host can release a seat under **Studio → Parts**. Releasing a seat transfers that character’s past scenes and private note to the next player who takes the part. Spectators see the published book. **Original table** keeps the earlier chat, world and character sheets accessible without copying those records into the book.

## Playing and directing

- **Scene** shows a single open decision per group. Write what your character says or tries. An attempt leaves the result open. Pass leaves the decision unanswered. Break away names a destination and opens a separate scene for the departing character when someone else can stay behind.
- The director can resolve the world’s reaction, ask the next eligible character and suggest a cut to the GM. DH sends the named player a short invitation to return, subject to their notification settings. No scene text appears in that notification.
- The 24-hour response window is a check-in cue. The GM can set it to 6, 12, 24, 48 or 72 hours. Silence never authorizes acting for someone. After two consecutive beats in one group, its next reply can wait for a cut to another group, up to two hours or the end of the other group’s window, whichever comes first.
- The reply is saved before model inference. A later action in the other group can wake a queued reply through the Edge background runtime. On return to the table the player's client also checks for an eligible queued turn. There is no always-on timer job. A failed model call leaves the answer intact for a retry or GM resolution.
- **Studio → Plans** creates a person, item, event or scene. Hidden plans stay entirely out of the director prompt. When it fits makes the public material and timing eligible for the selected storyline. Next beat requires the director to stage the opportunity. Introduced adds it to the record immediately. Keep any private instructions in the GM-only field. Story text and timing in released cues are safe-to-use material.
- **Studio → Staging** can split the cast, start a parallel scene, bring selected groups together or ask for a meeting point. The GM-only planner uses the active groups’ scene records. Edit the proposed opening and select the next person before opening the shared scene. Existing private scenes retain their original witnesses. When splitting an existing scene, its targeted plans go back into hiding until assigned.
- A turning point can generate a chapter draft automatically. **Studio → Editor** can also select an earlier cutoff and start a draft manually. Check the source moments, chronology, dialogue, evidence, who learned what and any model invention. Publication deliberately makes the edited prose visible to every campaign reader, including players from other threads. It advances a single publication cursor. Later replies stay available for the next chapter. The reader exports all published chapters as Markdown.

## Deployment and review

1. Apply `supabase/migrations/20261231110000_flamingo_director.sql` after the existing Narrative RPG migrations on the intended Supabase project. The table is separate from the original campaign records. The existing delete-campaign cascade includes this edition.
2. Deploy the `flamingo-director` Edge Function with its shared AI usage helper. Use the existing Supabase URL, anon key, service role and Lovable AI gateway secret on the server. It checks the signed-in user and the campaign club. The AI switch must resolve to the same club and allow generation. Hosts can resolve turns and edit chapters manually when generation is unavailable.
3. Deploy the matching frontend. Verify with a synthetic invitation-only campaign first. Use two different player accounts and a spectator. Verify the actual club switch, a real model turn, notification targeting, a split, a reunion, a failed generation and the approval of one draft. Then let the host import the private book into the intended campaign.
4. To roll back the surface, restore the previous frontend. Retain the private table for recovery. Do not delete a campaign to undo a deployment.

Local checks run without live player data.

```sh
npm run typecheck
npx vitest run src/test/flamingoDirector.test.ts src/test/appNavigation.test.ts src/test/visualNavigation.test.ts src/test/clubSettings.test.tsx src/test/mobileHome.test.tsx
node scripts/test-flamingo-db.mjs
npm run check:score
npm run build
```

## Persistence and limits

The server uses a revisioned JSON document per campaign. A single database compare-and-set operation protects each write. The model receives a bounded set of recent witnessed moments, current continuity notes, common facts, eligible actors and released material. The book editor receives resolved source events and the previous ending. The prompts constrain agency and voice. They cannot verify every inference in generated prose. The GM retains control of handoffs and publication.

The current design is sized for a small club with up to 12 playable characters, four simultaneous groups and 120 cards. The room polls while visible. Unchanged book bodies stay in the reader’s memory between refreshes. Very long campaigns should move historical moments and chapter bodies into a paged archive before the document or editorial context grows too large.

Private replies, prior chapters, retries and publication award no DH Score. The existing public character contribution goals remain on the original table.
