# Vacancy · Watch from Day 1

Select **Watch from Day 1** on the title screen, in the game menu, in the Journal or in Six Fronts under **The story so far**. You can watch before taking a room. The film always starts with Bob handing over his own key. It includes the colony’s discoveries and adds the viewer’s personal scenes when available.

Use **Chapters** to jump to an unlocked story. Swipe horizontally or use the previous and next buttons to move by caption. The arrow keys work too. Home and End go to the first and last caption. Escape backs out of Chapters or closes the film. The projection pauses when hidden. Closing returns to the same screen. The shared game clock keeps running.

## How the sequence is built

- `story-reel.js` reads one member-filtered snapshot. The film uses the existing story book, outcome text, postcards, signed choices, letters, personal memories and illustrations. It never sends an action. A fresh screening picks up changes made while watching.
- The prologue sets the scene on Day 1. Recorded events use server minutes and the colony calendar. Simultaneous mission receipts follow their numeric sequence. Undated memories use their known story order and a register or narrative label. They do not acquire an invented day. The film is a selection of story moments. The Journal still holds the detailed reports.
- The regular 120-report limit stays in place. As reports roll off, `register.film` can retain the first successful telling of a finite mission, the first water run and garden milestones, North Road milestones and signed guestbook scenes. Repeat trips cannot grow this index indefinitely. Previously discarded reports with no surviving evidence cannot be reconstructed.
- New key, suitcase, staff and road timestamps stay with their owner. Shared Yard 17 files and Six Fronts milestones live with their existing records. A clue plays when discovered and the two switchboard scenes require three and six clues, respectively. Only the viewer’s earned North Road ending pages play. A club member opening Yard 17 does not reveal another member’s correspondence.
- `cinema.js` owns the dialog, one reading timer, the image load fallback, a still and its dissolving predecessor. All captions and chapter titles use text nodes. The game’s existing sound and reduced-motion preferences apply. The dialog closes immediately on access loss.
- Watching does not change energy, sign in a survivor, mark a report read, settle a mission or earn DH Score.

## Release checks

Run `node tests/vacancy-reel.test.mjs` and `node --test --test-concurrency=2 tests/vacancy-*.test.mjs`. Use `node --import tsx scripts/check-vacancy-reel.mjs` and the same command with `webkit` for a disposable two-member game. The browser script exercises the real transport and state handler with an in-memory store. No live account is needed.

Run `deno test --no-lock supabase/functions/vacancy-state/handler_test.ts`, `npm run check:score`, `npm run typecheck` and `npm run build`. Keep each browser rules file byte-for-byte identical to the corresponding shared function dependency.

Deploy the matching `vacancy-state` function and check its `X-Vacancy-Story-Reel: 1` response header. Publish the DH Club build including `public/vacancy`. There is no migration, new permission, replay endpoint, external media service or save reset.
