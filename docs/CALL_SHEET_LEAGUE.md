# Call Sheet Football league rules

## Running a season

A DH Club owner installs **Call Sheet Football** from the asset library and leaves member visibility enabled. Members open it from DH Games or `/call-sheet`. Each club has its own league. The commissioner opens enrollment and chooses a season name and planning window. A coach joins explicitly, creates a franchise or brings back their existing franchise. Members without a seat can follow published games. Before kickoff a coach may withdraw from enrollment and keep their franchise for later. The commissioner may remove an optional CPU seat before publishing.

Enrollment previews the same draw used to publish the schedule. The commissioner can add one labeled CPU franchise with the standard roster budget. Kickoff requires two teams, at least one club coach, and a ready roster and playbook for every enrolled franchise. **Review kickoff** shows which team still needs players or calls. Enrollment closes when the schedule is published. A season has up to 32 teams. Disabling or hiding the asset pauses official work. Re-enabling restores the league, including its original deadlines.

| Enrolled teams | Regular season | Title |
| --- | --- | --- |
| 2 | Six games, alternating home field | Best record. Equal records trigger a deciding game. |
| 3–5 | Home and away against each opponent | First seed hosts second seed. |
| 6–8 | Home and away against each opponent | First hosts fourth and second hosts third. Higher surviving seed hosts the final. |
| 9–32 | One game against each opponent | Same four-team playoff. |

Odd fields have rotating byes. The draw balances home dates. A bye produces a recovery packet when the week settles. The next season reopens enrollment and preserves the former season’s identities, end-of-season roster, book, reports and fixtures.

## Planning, absences and settlement

The default week is coach-paced. The optional planning window runs for 24–168 elapsed hours from week opening. After the deadline, a team with a complete roster and book may use its last approved plan or a balanced fallback. An unfinished franchise stays open for its coach to meet the quotas. The CPU submits automatically. A coach can reopen a locked sheet while the other side is preparing. The second lock queues the fixture and commits both frozen inputs.

A commissioner can assign a fallback to a departed coach or an unlocked side after the announced deadline. A departing coach can be replaced by an eligible club member without a seat. A forfeit requires an absent, unlocked side and an opponent whose sheet is locked. If both human teams are absent and neither has a locked sheet or a kickoff-ready franchise, the commissioner can record a **Double absence**. Each team receives a regular-season tie. In an elimination game the higher regular-season seed advances. Both outcomes leave scores and player statistics empty. Every intervention requires a reason visible in the league record. A forfeit records the standings winner and creates no score or player credits.

Each participating coach can follow their game and private call traces. Opponent traces stay private. The result enters the public standings after every fixture in that week is final. A unique settlement receipt protects the digest, progression, waiver cutoff, archive and next-week opening from repeat delivery.

## Seeding

1. Win percentage counts each tie as half a win.
2. Use the tied teams’ head-to-head records when every pair has played the same positive number of games.
3. Compare total point differential with each game capped between −14 and +14. Administrative forfeits add zero points.
4. Compare mean opponent win percentage across the games each team played.
5. Compare the preseason draw in ascending order. Its value is the MD5 digest of the season draw UUID followed by the franchise UUID, both written in their standard lowercase form.

Whenever a criterion separates part of a tied group, the smaller remaining group starts again at head-to-head. Each seed records the criterion that resolved it. The two-team title decider is determined by regular-season record before these seeding procedures.

## Rosters, practice and waivers

Every franchise receives the same position budgets and 53 founding slots. Human teams start empty. A coach can build a player from scratch, edit a generated prospect or sign someone from scouting. Exactly 48 dress for kickoff. Number, active-position minima and depth-chart checks apply on the server. Founding allocations obey a per-slot budget with escalating cost above ratings of 70 and 80. The playbook starts empty and needs one run, one pass and one defensive call for kickoff. Coaches can draw their own calls, edit a generated call or pick one from the template library. CPU teams enter with playable defaults.

The first official snap fixes an athlete’s name, jersey, build, appearance, archetype and base ratings for their franchise career. Coaches can still change depth, assignments and game-day status. The game also freezes the profiles of available, dressed players when a lineup is locked. After the fixture, a coach can edit the profile of a reserve who has yet to play an official snap. Private practice and administrative results do not count as appearances.

New signings and edits must have a unique full name within the team. Names with different capitalization or extra spaces count as the same name. Existing teammates who already share a name keep their records. Waiver claims are checked when filed and again when awarded.

The franchise reset migration clears existing human teams' editable rosters, playbooks and open weekly sheets once. Coaches keep their franchise identity, uniforms and place in the league. Queued games finish with the players and calls that were locked for that game. Settled games, film and player records keep their original credits. Subsequent signings accumulate their own career totals, even when they fill a previously occupied depth-chart slot.

Each game week supplies six practice periods across offense, defense, special teams and recovery. A dressed player earns their unit’s practice periods as progress. Every 12 periods add one development step, up to three. A settled game restores six stamina plus four per recovery period and charges one stamina per three snaps, rounded up. Stamina stays between 55 and 100. A bye or forfeit grants six recovery periods. An unresolved game injury flags the athlete for the next week’s depth selection. The immutable training receipt identifies the week, source, practice allocation and each player’s workload. The game-day model applies bounded condition adjustments after validating the underlying roster.

Waivers offer one player for each position. Each team may have one pending claim per week and sign one player per season. A coach identifies a player at the same position to release. Pending claims resolve at the published regular-season week cutoff, with lower-ranked teams first. Claims close before the final regular-season week. A signing keeps the chosen roster slot and jersey. Its distinct athlete ID keeps subsequent game credits separate from the released player’s career. A completed lock retains its original lineup.

A coach can publish a named copy of a saved play to the club. Other coaches import a copy into their own book. The public template includes its football diagram and the chosen public name. Weekly scripts, private names and unused conditionals stay on the owning desk.

## Player statistics

Open **Player statistics** in the League office, choose a franchise, then choose a position and player. Regular season and postseason have separate totals. **Franchise career** includes published games through the selected season, so opening an archived season shows what its record book contained at that point.

Each played fixture contributes its settled scorebook once. The frozen game-day roster supplies the athlete identity, position and jersey, including reserves with zero snaps. A player dressed when they were on the active list and available at kickoff. A game played requires at least one credited snap. Waiver signings carry their own athlete identities when they take over a jersey or depth-chart slot. Forfeits, byes, exhibitions and training contribute no official player statistics.

Earlier scorebooks retain their recorded credits. On an older player card, a dash identifies a measure the recorder did not yet collect. A mixed-version career shows the number of games covered by the newer participation and return splits.

## Verification and recovery

Run the isolated league checks from the repository root.

```sh
node scripts/test-call-sheet-db.mjs
```

This command creates temporary PostgreSQL-compatible databases, installs the real league, personnel and conditioning migrations, and exercises season closure for 2, 3, 4, 7, 8 and 12 teams. It checks an additional CPU kickoff, founding roster parity, shared forecasts and private plans, revision conflicts, claim resolution, training receipts, seeding, byes, commissioner actions and club boundaries.

A project operator can rebuild a settled week’s digest from the persisted results and the original week cutoff. This service-only procedure updates the digest in place. An unknown or unsettled week returns `false`.

```sql
select public.csf_rebuild_digest(:season_uuid, :week_number);
```

Worker recovery, individual report rebuilding and deployment use the existing service-only job controls. [Worker operations](CALL_SHEET_WORKER.md)
