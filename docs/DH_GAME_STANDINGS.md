# DH Games club standings

Use the trophy on DH1 to open the selected disc’s standings. The arrows browse other installed games without changing the disc that will launch. Escape or Close returns to the shelf. In-game standings, season titles, currencies and DH Score keep their existing rules.

| Disc | What the standings compare | Source and limits |
|---|---|---|
| Call Sheet Football | Wins as coach | Locked coaching assignments on finished games across seasons, excluding forfeits |
| Nexus Defense | Highest wave on Frontier | Endless runs on difficulty 1 under the same balance versions as the in-game board, 6 and 7 |
| Rune Delve | Different rooms solved | New server-accepted puzzle receipts, one per room |
| Deep Claim | Deepest mine operation in metres | Returned exploration and extraction trips, only for companies that opted into standings |
| Vacancy | Successful puzzle contributions | Accepted front desk and patch actions on the DH Feats allowlist |
| Landfall | Business construction across seasons | Accepted build and project receipts. The in-game season is still decided by net worth |
| DH Showdown | Matches won | Completed duels only. Different games’ raw scores are never compared |
| Vaultbound | Adventure stars | Sum of the member’s best ratings on individual levels |
| READSHIFT | Game wins | Finished game totals in the club’s cumulative records |
| Narrative RPG | UTC days of public character posts | Nonempty player and character actions in active, paused or finished club-public campaigns. Private, invite-only and request-to-join stories are excluded |
| The Splendid Journey | Different campaign endings | New completed runs with an ending, excluding studio tests |
| Tiltworks | Switchyard 13 high score | The same verified all-time arcade board as the cabinet. Practice and pre-release device scores stay local |

## Data boundaries

`dh_game_standings` checks the club, caller, installation, asset visibility and public account status. Its backend-only totals function reads one title per request. It returns the top 100 plus the caller when ranked, with shared ranks for equal totals. A single row holds each member's display label, score, place and self marker. The Tiltworks disc uses `arcade_leaderboard` directly and preserves its own ordering, top 25 and neighbors around the member. The shelf makes no background leaderboard requests. Opening it or switching titles loads a new result.

The original Rune puzzle receipts and Journey saves do not name a club. Historical account totals cannot prove club participation. Two server triggers store a distinct identifier for each new qualifying room or ending in `dh_disc_milestones`, restricted to the single current membership that predates the activity. For Journey, the membership and installation must predate the run start. A private session, test, hidden or disabled installation, ambiguous membership or replay adds no extra credit. Membership deletion clears that membership’s stamps. No client has read or write access to stamps, raw choices or story text through this feature.

This display has no independent point awards. Existing Feats cover the underlying achievements. Leaderboard views and stamps never grant additional DH Score. See [DH Score](DH_FEATS.md) for the separate verified Tiltworks scoring decision.

## Release checks

- Apply `supabase/migrations/20261229093000_game_standings.sql` through the normal project workflow after the December 28 DH Feats source migrations and the shipped games’ schemas. The built-in arcade board and verifier have their own Tiltworks deployment steps.
- Run `node scripts/test-game-standings-db.mjs` with PGlite. It exercises all eleven non-pinball sources, visibility checks, retries, removal, private data and restricted writes.
- Run `npm test -- src/test/DH1Standings.test.tsx src/test/DHGamesPage.test.tsx src/test/gameLibraryNavigation.test.tsx`. The registry contract requires an explained metric for each new disc.
- Verify the trophy as a regular member, switch discs, close, then launch. Check a hidden title and a club switch. Never use a device best as a fallback for a failed leaderboard read.
