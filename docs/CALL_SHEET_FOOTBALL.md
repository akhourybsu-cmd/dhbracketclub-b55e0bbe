# Call Sheet Football

A club runs its own football league. Each coach owns a franchise, dresses a roster, writes a weekly sheet and watches the game on their own schedule. The official worker runs on the server. Its recorded snaps supply the broadcast, box score, scout desk, weekly reports and record book.

## Coach your first game

1. **Enter the league office.** A club manager installs **Call Sheet Football** from the asset library and makes it visible. Open **Compete → DH Games → Call Sheet Football** or visit `/call-sheet`. A new coach entering from DH Games sees a short kickoff sequence. **Skip intro** goes straight to the office. A season invitation opens its league directly. **Office** brings you back to the league. Select **Menu** beside **Stats** to toggle sound or results, reopen the **First-season guide**, replay the opening or **Return to DH Games**.
2. **Open enrollment.** The commissioner chooses **Open a season**, names the season and sets the weekly planning window. If you’re a member waiting for enrollment, your commissioner takes this step.
3. **Enter your franchise.** Choose **Create your franchise**, name your team, preview its crest and uniforms, then choose **Enter franchise**. Your roster and playbook start empty. As you build your team, your signed players and saved plays carry into future seasons.
4. **Build your roster.** Open **Roster** in the first-season guide. Choose **Create player** to build someone from scratch or **Generate player** to get a prospect you can edit or reroll. Sign the player when you're ready. Fill all 53 spots and dress 48 for game day.
5. **Write your playbook.** Open **Playbook** and draw a call or generate one. You can change the formation and assignments and trace the play before adding it. The template library is available for inspiration. Save at least one run, one pass and one defensive call. The office tracks your saved players and plays in either order.
6. **Set the first matchup.** The commissioner needs at least two teams, including one member coach. Choose **Invite a coach → Copy league link** to invite a club member to this season. **Add CPU opponent** fills a seat with an automated coach. Coaches sign players and build playbooks during enrollment. Choose **Review kickoff** to see which franchises still need players or plays. **Publish and open week one** becomes available when every team is ready.
7. **Lock your sheet.** Open **Call sheet** for your first matchup. Choose your calls and practice allocation, save your changes, then choose **Lock sheet → Confirm lock**. If you open with a bye, the sheet is available for your first scheduled game.
8. **Watch the game.** Once both coaches lock their sheets, the server runs the matchup. You can close the app. Open **Film room** when you return, or follow the film button in the office. Club members without a franchise can watch published games once the week settles.

## Between games

- Open **Locker room** to browse the roster and select a player. Before their first official snap, you can edit their profile. After they play, you can still set their role, depth and game-day status. The position breakdown shows which rooms need signings or dressed players.
- Use **Run**, **Pass** or **Defense** in the playbook or weekly call sheet to browse your calls. In the playbook, **Trace call** shows how the assignments develop. On the weekly sheet, add a run or pass to the opening script, or assign a call to a specific situation.
- A coach can reopen a sheet before the game is claimed. If another device changes the roster, book or weekly plan while you’re locking a sheet, review the updated version and confirm again. Each matchup starts when its two sides are ready.
- In **Film room**, scrub a snap, step through a drive, switch cameras or inspect a statistical credit. Personal cuts start private. Publishing a caption makes a cut available to club members after the week settles. Direct links include the club, season, fixture and snap.
- When the week closes, **Scouting** lets you check a three-week sample, follow a clip and apply an adjustment to an editable sheet. The league office keeps weekly digests, season records and head-to-head series. Scores start hidden for each member and club.
- Open **Stats** or **League office → Franchise statistics** and select a season and franchise. **Team** shows the record, production, opponent totals and game log. Open a played game to see its film and box score. Regular seasons and playoffs have separate totals. Byes and administrative results contribute no yardage, player appearances or scoring statistics.
- In **League**, expand a team to check recent form, streak, home and road records, and the reason for its seed. Select **View team stats** to compare it with its opponents. Regular-season leaders link to the credited snap of their best game when film exists. The weekly digest keeps administrative decisions separate. Head-to-head records include the playoffs and all seasons through the displayed year.
- In **Players**, a coach can look up everyone signed to that franchise during the selected season, including reserves and players released before kickoff. A franchise career combines the same athlete’s credits through the selected season. Appearances, games dressed and games with a snap are distinct. **Rates & opportunities** shows the workload behind each rate. A receiver with one catch on one target and a receiver with ten on ten each caught 100%, but have very different samples.
- Search by jersey number or name and sort by production to find the franchise leaders. Tied players share a rank. Searching keeps the rank within the selected position group. Select a player here or choose **Locker room → Player stats** on a saved roster card. Both surfaces respect hidden results.
- **Game log** charts one stat by week. A trophy marks a positive season high on eligible stats. Select a game to expand its credits and use the Stats desk to open the matching film. **Career** compares seasons for the selected franchise through the chosen year. Switch between totals and efficiency or select any year for its game log. **By stat** compares volume, per-game average and the single-game high for any recorded counter. Only games played with that stat tracked count toward the average and high. **Splits** compares home, road, outcomes, margins within eight and the last three rostered games. **Advanced** shows the measured workload and expands each metric to explain the calculation.
- The history reader uses the same settled-week boundary as the player register. It follows the athlete in each frozen roster, including when a roster slot later changes hands. A coach can resolve a signed player from their own saved roster. Missing credits use complete film when possible. A dash signals an unavailable stat or a rate with no valid sample. Career rates pool the underlying counts across games.

- In **Coach desk → Training**, split the six weekly periods between offense, defense, special teams and recovery. Use **What would we call?** to preview how the sheet would respond to a specific down and distance. Sampling a call leaves the weekly plan unchanged.

## Data ownership and recovery

The server rechecks installed/visible asset status, club membership, coach ownership and commissioner privileges. A saved team is scoped to its club. A member changing clubs receives a separate query cache, draft and viewing preferences. Official inputs are stored under an immutable match ID with a rules version and seed. The browser receives the owner’s draft and the authorized public or private film projection. A spectator receives published games after settlement.

Drivers commit events and their checkpoint together. Retrying a stale lease cannot append another copy of a drive. Jobs, notices, personal reports, season records, and saved cuts have stable keys. Disabling the asset pauses official work without discarding the league. Returning to an unsettled fixture fetches the next recorded drives. Mobile film starts with the first packet and adds subsequent drives as they arrive.

Season totals aggregate each published fixture once. The game log follows its final score and official team credits. The seasonal player register uses the stable athlete ID captured at signing or kickoff. Archived roster snapshots and game-day rosters supply historical membership. A former signing with no surviving roster or appearance cannot be recovered. The own-coach register can include unpublished signings, while club members can browse the players whose official lineups have already been published.

For future player development, use the official player ID, competition split, production, opportunity count and coverage together. Rates are calculated from summed counts. Zero opportunities yields an unavailable rate. Older rules may have recorded a result before recording its denominator, so an incompatible historical sample is withheld. Blocking and long-snap shares measure workload. This release reads performance evidence without writing player ratings.

The headline records use settled **regular-season** player credits. A tie shares the lead. A record links to the last positive credit in the player’s highest-total game. All-time franchise head-to-head includes settled postseason games and recorded forfeits. The three-week scouting window excludes unsettled games and reports an insufficient sample when the denominator is small.

- [League rules, deadlines, league sizes and waivers](CALL_SHEET_LEAGUE.md)
- [Worker deployment, authorization and report repair](CALL_SHEET_WORKER.md)
- [Officiating model and supported rulings](CALL_SHEET_RULES.md)
- [Film, scouting, and expected-points models](CALL_SHEET_FILM.md)
- [End-to-end championship receipt](CALL_SHEET_SEASON_RECEIPT.json)
- [Professional football aggregate reference](CALL_SHEET_PRO_REFERENCE.json)
[Official 2026 professional football rulebook](https://operations.nfl.com/rules-officiating/2026-nfl-rulebook)

## Install and verify

Deploy film readers, the worker and its shared modules before enabling a new rules version. Follow the [DH Pro 5 release sequence](CALL_SHEET_WORKER.md#dh-pro-5-rollout) and apply each migration once. Use the linked DH backend. Confirm the public functions origin against the deployed client. The cron job needs the public backend origin in Vault under `SUPABASE_URL` and the installed `pg_cron`, `pg_net`, and Vault extensions. The ticket-based scheduler never places a service credential into a job command.

| Migration | Purpose |
| --- | --- |
| `20261203090000_csf_league.sql` | Opt-in game catalog entry, seasons, franchises, schedules, frozen weekly locks, standings, settlement and archives |
| `20261203091000_csf_personnel.sql` | Finite replacement pool, waiver claims and club-published play templates |
| `20261203091500_csf_conditioning.sql` | Traced practice, availability, roster development and public positional depth |
| `20261203092000_csf_worker.sql` | Leases, drive checkpoints, authorized broadcasts, report repair, wake tickets and notification delivery |
| `20261203093000_csf_crests.sql` | Private normalized franchise artwork and scoped storage permissions |
| `20261203094000_csf_scouting.sql` | Lightweight settled-week film for scouts and personal or club-shared cuts |
| `20261203095000_csf_record_book.sql` | Season leaders, record-linked snaps and club franchise series |
| `20261203100000_csf_lock_revisions.sql` | Verify that the three reviewed revisions still match when the coach locks a fixture |
| `20261203101000_csf_franchise_workshop.sql` | Empty new human franchises, saveable roster and playbook drafts, server-checked kickoff quotas and preservation of returning teams |
| `20261203102000_csf_fixture_rules_v2.sql` | Pin each fixture to its simulation rules. Previously locked games keep their engine and new fixtures use DH Pro 2. Deploy the version-aware worker before applying this migration. |
| `20261203103000_csf_player_records.sql` | Club-authorized season and franchise-career player totals derived from each published, played fixture's final scorebook |
| `20261203104000_csf_empty_franchises.sql` | One-time reset of editable human rosters, playbooks and open weekly sheets. Existing official results keep the original athletes. Next-generation signings receive distinct career identities. |
| `20261203105000_csf_competitive_readiness.sql` | Checks every enrolled roster and playbook, publishes Week 1 starters, and records commissioner rulings for two absent teams. |
| `20261203105500_csf_scout_rules.sql` | Allows a coach to save the exact first-down and third-down situations shown on the scouting cards. |
| `20261203105700_csf_report_links.sql` | Links each report notification to its franchise, week and applicable fixture, including postseason results and byes. |
| `20261203110000_csf_fixture_rules_v3.sql` | Uses DH Pro 3 for new fixtures and scheduled games with two editable sheets. Deploy and verify the three-version worker first. |
| `20261203111000_csf_roster_profiles.sql` | Records first official appearances, protects player identities and checks roster and waiver names for duplicates. |
| `20261203112000_csf_fixture_rules_v4.sql` | Enables DH Pro 4 for new and still-editable fixtures after the four-version worker is deployed. |
| `20261203114000_csf_team_statistics.sql` | Season and game team/opponent statistics from published results, scorebooks and complete archived film. |
| `20261203115000_csf_player_season_register.sql` | Private season roster membership, historical backfill and the season/career player projection. |
| `20261214050000_csf_player_history.sql` | Read-only player game history through one season, restricted to the club and franchise, with coach-only roster slot resolution. |
| `20261216040000_csf_fixture_rules_v5.sql` | Enables DH Pro 5 for new and eligible scheduled games. Validates saved receiver routes and restricts what shared templates contain. |

The database checks run in disposable local PostgreSQL instances. Identity fixtures, cron and notification transport are isolated. They do not enroll real clubs or write real member records.

```sh
npm run typecheck
npm run test:unit -- --maxWorkers=2 --testTimeout=30000
node --import tsx scripts/test-call-sheet-db.mjs
node --import tsx scripts/test-call-sheet-worker.mts --postseason
node --import tsx scripts/test-call-sheet-player-ledger.mts
node scripts/test-call-sheet-lock-db.mjs
node scripts/test-call-sheet-crests-db.mjs
node scripts/test-call-sheet-records.mjs
node --import tsx scripts/test-call-sheet-team-statistics.mts
node --import tsx scripts/test-call-sheet-player-seasons.mts
node --import tsx scripts/test-call-sheet-reset-db.mjs
node --import tsx scripts/test-call-sheet-competitive-db.mts
node --import tsx scripts/test-call-sheet-roster-profiles.mts
npm run build
```

With Vite running at `127.0.0.1:8187`, run `node --import tsx scripts/check-call-sheet-browser.mts`. Set `CSF_BROWSER=webkit` to exercise WebKit. The test uses two members, the production page and an isolated database with the official worker. It exercises the office, coaching, scouting, first-drive playback, cuts, reload links, and the exit to DH Games. Browser screenshots are written to a temporary directory printed in the output.

The DH Games cover shows the same night-stadium artwork as the game's lettered title screen. Returning coaches can replay the opening from Game menu. Direct links open their destination immediately. The phone dock and desktop navigation use a pennant, clipboard, binoculars, camera and scoreboard for the five destinations. The artwork uses locally served WebPs and SVGs. Franchise and field visuals are drawn in vector geometry from versioned team designs and official film coordinates. Players can use readable play-by-play, keyboard controls, reduced motion and muted playback.

## Release evidence

The browser run exercised 360 × 740, 393 × 873 and 1366 × 850 CSS pixels in Chromium and WebKit, with light and dark themes and reduced motion. Each run opened week two, loaded the prior week's official film, saved a private cut, returned directly to snap three, confirmed the cut persisted on the second device, and locked and reopened the next week's sheet against the database. Testing exposed an initialization bug that could select kickoff before a bookmarked drive arrived. The screen now waits for the requested snap.

The postseason command runs the original rules and DH Pro 5 in separate local leagues. Each league takes four franchises through six doubleheaders and a championship with the official worker. It checks that a partially settled week stays open, then re-enrolls a franchise and compares the previous championship film and scorebooks with the archive.

[Phone league office](media/call-sheet/phone-office.webp) · [Desktop film room](media/call-sheet/desktop-film.webp)

The release sweep plays 10,000 official-rules games across four cohorts. Another 3,584 games measure home-side fairness and the effects of a three-, six-, or ten-point roster advantage. Each unequal matchup is played in both directions with the same seed. The scorebook uses a probability table fitted to 320 games of its recorded rules version and evaluated against 80 separate complete games. The professional benchmark covers the 2024 regular season, including 272 games and 544 team performances. Raw professional playbooks and club member data are outside the training set.

| Measured per team in 4,000 balanced games | DH Pro 1 | DH Pro 2 | DH Pro 3 | DH Pro 4 | DH Pro 5 | NFL 2024 |
|---|---:|---:|---:|---:|---:|---:|
| Points per game | 21.06 | 21.67 | 21.94 | 22.03 | 22.45 | 22.91 |
| Offensive plays per game | 59.91 | 59.09 | 59.20 | 58.96 | 59.98 | 62.15 |
| Net yards per offensive play | 5.59 | 5.64 | 5.66 | 5.64 | 5.65 | 5.43 |
| Passes completed per attempt | 62.01% | 64.66% | 64.79% | 62.96% | 67.86% | 65.29% |
| Sacks per pass attempt or sack | 5.29% | 7.10% | 7.12% | 8.15% | 7.09% | 6.87% |

Under DH Pro 5, the home team won 49.8% of 512 equal-roster games and tied 1.2%. With sides reversed under the same seeds, a team facing a three-, six- or ten-point ratings disadvantage won 31.9%, 15.5% or 6.6% of its games, respectively.

The release sweep checked 93,704,930 player credits against frozen rosters. It reconciled passing with receiving, points with the final score, and participation across both units. The 80 held-out calibration games supplied 12,740 snaps. The model covered 94.8% of them with a Brier score of 0.166.

[DH Pro 5 audit and repeatable checks](CALL_SHEET_AUDIT.md) · [Balance results](CALL_SHEET_BALANCE.json) · [Coaching treatment comparisons](CALL_SHEET_COACHING_EFFECTS.md) · [Model validation](CALL_SHEET_CALIBRATION.json)

```sh
node --import tsx scripts/balance-call-sheet.mts --preview
node --import tsx scripts/balance-call-sheet.mts
node --import tsx scripts/agency-call-sheet.mts
node --import tsx scripts/calibrate-call-sheet.mts --check
```
