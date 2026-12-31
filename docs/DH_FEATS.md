# DH Score and Feats

DH Score is an account's permanent achievement total. A club's board compares its current members' lifetime totals; monthly standings compare new, nonhistorical awards earned during the current UTC month. Scores are not spendable and do not replace game currencies, competition points or FORGE fuel.

## Current coverage

With Tiltworks added to the December 28 expansion, the catalog contains **127 families, 597 unlocks and 29 areas**. A family is one goal with one to five milestones. Each tier pays once. The board reads targets and values from the server. Area totals use the actual receipts, including historical points.

| Area | Added families | What earns credit |
|---|---:|---|
| Vacancy | 6 | Survivor development, solved puzzles, donations, raid routes, Lamp Row homes and staff training |
| Landfall | 4 | Construction, industries, reserves and offices |
| Call Sheet Football | 4 | Games coached, wins, team scoring and playoff wins |
| Riftwatch, Bellwake, Chain Rattle | 3 each | Verified arcade runs, wave and score records, survival, dawns, baskets, aces and play days |
| Vaultbound | 3 | Adventure clears, three-star levels and Daily play alongside the original club locks |
| Everlist | 3 | Distinct rated titles, reviews of at least 40 characters and shelf breadth |
| Chat | 2 | Distinct UTC days contributing in General or event channels and days whose messages another member recognized |
| Draft Arena | 2 | Completed lineups and Live podiums |
| Showdown | 3 | Correct placements, perfect scenes and best Afterimage match |
| Nexus Defense | 0 | Existing family extended to Mythic for all nine auxiliary weapons |

Vacancy’s objective markers, Six Fronts compass, map views, menu shortcuts, directories, shift previews, yard duty and cost forecasts, cargo estimates and report labels are read-only. Only the underlying confirmed outcomes count toward the six existing Feat families.

Six Fronts shares Vacancy’s existing families. **Stock the Motel** counts one crate consumed by either a Town donation or a confirmed stockpile donation (`fronts/give`). **Learn by Doing** uses the existing level-point receipt for ranks and energy. The private server validates each transfer and saves a unique request. The same retry cannot earn credit twice. Walking, taking a post and triggering an invasion earn nothing. Group wins stay in the colony journal until there is durable individual evidence for each contributor beyond the rolling reports. See [Six Fronts](VACANCY_SIX_FRONTS.md).

[Watch from Day 1](VACANCY_STORY_REEL.md) lets a member revisit Vacancy stories. Viewing, skipping and replaying are private and award no points. The original qualifying actions retain their existing receipts. Story dates and archived captions are never achievement evidence.

Draft Arena recognizes both `complete` and `completed`. Showdown includes eligible completed opponents across clubs with distinct rivals counted once. Each source keeps its own eligibility rules. A recorded coaching assignment follows the human who locked the plan, excluding automatic, caretaker and ambiguous assignments. Old Chat rows lack reliable authorship and server dates, so only future qualifying messages count. Private metadata stores no message body or reactor identity. A missing source date never supplies an invented active day.

Dead Air keeps its checkpoints locally and Mesomon accepts player-provided saves. Each needs a trustworthy completion record before awards. Feed and Shared Media display other activity that can earn its own awards. Birthdays and Milestones handles personal and administrative information. These exceptions and Tiltworks coverage are reviewed in `src/test/dhScoreCoverage.test.ts`.

**Tiltworks** (`dh-pinball`) uses the existing authenticated arcade verifier. The saved proof is a verified `tiltworks-switchyard-13` run joined to its own arcade score and eligible public club. Station Record pays 5, 10, 15, 25 and 40 DH once at 25k, 75k, 150k, 300k and 600k. Midnight Express pays 40 once after collecting a Super Jackpot and finishing all three balls. The arcade wave column stays zero so the scoreboard compares points. For this cabinet the verifier uses the second counter (`kills`) for a zero or one Super flag. Both fields are checked against the simulation. A positive verified score counts toward a UTC activity day. A qualifying metric adds one category to feature exploration. Device records, practice, private sessions, recovered balls, unverified attempts and replay retries cannot create extra credit. There is no import of prior device bests.

## Earlier releases

The launch collection had **63 families, 314 tier unlocks and 18 areas**. Each family has up to five tiers: Bronze +10, Silver +20, Gold +40, Platinum +80 and Mythic +150. These are individual awards, so a full five-tier family contributes 300 DH. The original four-weapon Nexus family stopped at Platinum. Launch definitions are versioned in `src/lib/feats/catalog.json`; the app displays the deployed server catalog, including for older clients.

Rune extensions increased the collection to **70 families and 347 tier unlocks**. Three Expedition families and the original two puzzle families retain their deployed targets and point values. Two additional connected-adventure families, Beyond the Seal and Secrets of the Hollow, count distinct completed adventures 19–36 and their best mastery stars. Area visits and repeated clears do not add volume. Each of the original and expansion puzzle collections awards at most 135 DH; all existing award receipts remain unchanged. Extension catalogs live beside `catalog.json` and may use smaller point values appropriate to their targets.

Showdown and Cipher additions bring that baseline to 82 families and 383 tier unlocks. Deep Claim's separate extension defines **seven families, 32 unlocks and 590 possible points**, making the versioned collection **89 families, 415 unlocks and 20 areas**. The deployed catalog remains authoritative; feature release status belongs in its implementation ledger.

## Deep Claim source integration

`20261102061000_deep_claim_dh_integration.sql` extends the existing metric collector, catalog, account dirty flags and permanent unlock receipts. Its definitions are mirrored in `src/lib/feats/deepClaimCatalog.json`; category `deep_claim` uses installed asset `deep-claim` and `/deep-claim`. Existing `/feats?goal=<key>` links, three tracked goals, collection views and score cards remain the same system.

| Stable family | Requirements | Tier points |
|---|---|---|
| `deep_claim_shifts` | 1 / 10 / 40 / 120 / 300 returned mining/exploration shifts | 5 / 10 / 15 / 25 / 40 |
| `deep_claim_depth` | 25 / 100 / 200 / 400 / 599m completed mining depth | 5 / 10 / 15 / 25 / 40 |
| `deep_claim_processed` | 10 / 50 / 250 / 1,000 / 5,000 fully collected processed units | 5 / 10 / 15 / 25 / 40 |
| `deep_claim_research` | 1 / 4 / 8 / 14 completed research nodes | 5 / 10 / 20 / 35 |
| `deep_claim_deliveries` | 1 / 3 / 6 / 12 distinct fulfilled contracts | 5 / 10 / 20 / 35 |
| `deep_claim_infrastructure` | 1 / 5 / 20 / 60 / 128 installed projects | 5 / 10 / 15 / 25 / 40 |
| `deep_claim_club_projects` | 1 / 2 / 4 / 6 completed projects with at least 5% frozen-value participation | 5 / 10 / 20 / 35 |

Statistics aggregate durable source history, including frozen recipe outputs multiplied by batches only after full collection. Neither partial collection nor repeated requests count twice. Project participation qualifies independently of its optional company-credit claim. Previews, dispatch/start clicks, resource transfers and public-listing consent do not grant points.

Legitimate owned company history remains account-lifetime after membership changes or removal of the source installation. Private accounts and registered private testing workspaces are excluded independently of who calls the evaluator. Raw private source records are not returned to other members. Company credits, worker energy and DH Score remain separate.

Only the seven new families import already-recorded completed Deep Claim history as historical receipts. This preserves every older catalog definition, point snapshot, earned timestamp and account setting. Imported awards appear as saved history, with no monthly score or new-unlock reveal. Migration never settles another company's unrecorded private work: an earlier overdue job first recorded later follows normal dedicated-family collector timing. Its pre-cutover completion timestamp remains excluded from notification and general engagement dates. Existing active-day and feature-explorer metrics count Deep Claim only from actual post-integration completion timestamps, using UTC activity dates.

Source completion triggers resolve the owning user from the company before marking the existing account dirty. Shared project completion skips busy contributor account rows rather than waiting across a project lock; the existing five-minute account reconciliation repairs a missed invalidation. Notification events for another company are never inserted under that project lock, because their foreign keys would implicitly lock the other company.

Deep Claim also uses the existing in-app notification inbox and global `deep_claim` preference. Owner synchronization batches real crew returns, ready production, completed research, major recovered finds and completed club projects with a fifteen-minute cooldown and four-per-club-local-day cap. Persistent event receipts survive notification dismissal. Disabled preferences and private/ineligible ownership consume or suppress events, avoiding later floods. Migration history is silent, and project updates queue only during the contributor's own later sync. This integration promises lazy in-app delivery through existing inbox polling/realtime; it does not add unattended cron delivery or device push.

## Member experience

- `/feats` opens an immersive, animated board with Next up, Feats and Club views. It is a core account feature and requires authentication and active club membership, not a separately installed plugin.
- Next up combines up to three cloud-saved tracked goals with nearby unfinished feats. Earned feats remain visible when a club removes the source app. Tracked goals remain available to untrack across club changes; links into uninstalled apps are hidden.
- The collection supports feature and progress filters, search, adaptive pagination, exact tier requirements and progress. The primary screen fits the viewport; only optional details use internal scrolling.
- Club standings offer lifetime/monthly totals and tied ranks. Each member has one row keyed by account ID; Find me jumps to the caller's row, including a caller outside the first 100 ranks. Distinct members with the same display name remain separate. Other members' raw source metrics, workout logs, trades and private narrative content are never returned.
- DH Score cards appear in Profile and Club; the shared Account navigation includes DH Score. The shared shell refreshes the member's score on route changes and every minute. The board refreshes the club's dirty accounts every 45 seconds and on focus/manual refresh.
- New unlocks are grouped into one dismissible reveal. A server-saved viewed timestamp prevents repeated reveals across reloads/devices. Imported history appears as Saved history and is excluded from new-unlock celebrations and monthly standings.

## Authority and permanence

`20261029040000_dh_feats.sql` adds a read-only catalog, own-account preferences, progress high-water marks and immutable award receipts. Clients have no insert/update/delete access to those tables. Public RPCs validate authentication and club membership before evaluating or returning standings. Internal evaluator, metric and trigger functions have execution revoked from public/anon/authenticated.

Progress comes from saved source tables. Source writes mark affected accounts dirty through small triggers; they do not evaluate the entire app inside a game/workout/post transaction. Refresh evaluates dirty members, stores the greatest observed metric and inserts unique `(user_id, feat_key, tier)` receipts. Each receipt snapshots its point value and target. Retrying refreshes or deploying the catalog again cannot duplicate awards. Removing content or revoking workout logs does not remove an earned feat, and recreating content below a previously observed count does not add that count twice.

The evaluator locks account rows in a consistent order and skips busy account rows, so club refreshes do not wait on source writers. A skipped member is evaluated on a subsequent refresh. Home and the board refresh the same public member cohort before ranking. Source changes normally invalidate immediately; an account is also reconciled after five minutes even if an invalidation was missed. The initial migration imports existing history before the new client rolls out; historical earned timestamps are not invented. A profile-creation trigger initializes new members so their first feats count as new awards. Missing indexes on source owner columns are added while reusing existing leading-owner indexes. Manually logged workouts and other existing honor-system inputs retain their source systems' trust model: saving a log is not independent verification of physical activity.

## Important metric rules

- The Drop counts published contributions and types. Comment volume counts different other-member Drops; appreciation counts a member once per Drop regardless of emoji and excludes self-reactions. Discussion comments likewise count different posts by others. Post edits and vote changes do not create additional source items.
- General active days use stored UTC activity dates, with workout dates/trading dates where those systems supply canonical dates. READSHIFT uses nonempty locked answers and actual guesses, never passive statistics timestamps. Self-solved locks do not add active days, and missing workout dates do not create a FORGE day. General days are a conservative backfill: aggregating existing statistics cannot recreate deleted rows or every past activity date. General feature variety requires saved qualifying participation.
- Draft wins/completions require completed results and at least three scored participants. Podiums require four. Perfect Board requires at least four ratings, all eight or greater.
- Nexus results require endless ruleset 4 or later. Build variety requires five cleared waves; weapon arrays are sorted before comparing builds. Equipment ownership uses saved permanent unlocks.
- Rune Delve uses saved repeat-clear counters and recorded result statistics. Enemies and chains reflect retained result rows rather than reconstructing overwritten per-attempt history.
- FORGE excludes revoked activity and unfinished/empty freeform sessions. Repetitions, seconds/minutes and miles are evaluated independently; lifted weight is not counted as repetitions. Existing canonical distance is miles. Names identify movement variety.
- Portfolio value/profit/return require an executed trade and recorded growth above the season's own starting cash. Value milestones use actual game-dollar equity, so custom starting balances affect that family; percentage return and profit use their own starting balance as baseline.
- Big Day compares recorded value to the previous market day's snapshot, allowing weekends/market holidays but excluding gaps in recorded open market days. Intraday valuation peaks are captured in server triggers even if the next quote reverses. Green Days counts distinct positive completed market dates; it is not a consecutive-day streak. A multi-day gap cannot be passed off as one day's profit.
- Portfolio wins require completed competitions with three participants. Pending orders, starting cash and cash transfers do not count as profitable sales.
- NFL uses settled correct picks and saved Crazy Chain statistics. Brackets exclude draft entries. Lockbox excludes self-solves. Event Going feats measure RSVPs, not verified attendance.
- Flamingo Protocol uses private, witness-scoped replies. The durable record is a resolved moment in `flamingo_rooms.story.history`. It can represent multiple authors and cannot verify an individual public post. There is no new award for those moments, retries, casting, planning, private drafts, publishing, imports or re-reading. The original table retains its public posting goals.
- Narrative counts public player/character-action messages tied to characters; private/GM messages are excluded. Journey excludes studio test runs and counts saved real choices/endings without exposing spoilers.

## Private sessions

`20261029060000_private_sessions.sql` registers the designated private account by ID in a server-only registry with reversible profile/membership snapshots. It masks the display identity and moves the account, its empty pool, and its installed app setup into an isolated private club. Login credentials and global roles are preserved. Restrictive policies hide private identities, clubs and owned activity even under broad platform permissions; write guards reject public-club participation, including service/definer writes and foreign-key child activity. Private play remains available inside that workspace.

`20261029070000_dh_score_reconciliation.sql` excludes registered private accounts from both DH leaderboards, member counts and ranks. A private session can inspect its own progress without receiving a public rank. The presence directory also excludes private accounts; clients ignore unknown broadcasters and use saved directory names. When adding member-facing tables, include equivalent restrictive visibility and write guards; do not rely on frontend name filters.

## Adding a feature or feat

1. During design identify a member accomplishment, why it matters, how the server can prove it and whether a current family already covers it. Review every mode and expansion. For a deferred feature, give the reason and the evidence that would allow future scoring. Document the decision in the change summary.
2. Prefer an attainable first goal and a longer skill or sustained contribution goal. Two to four families usually fit a game, with extra families for independent systems. Typical five-tier budgets are 95 DH (5/10/15/25/40) for volume and 115 DH (5/10/20/30/50) for harder mastery. Check real caps and solo paths before choosing targets. Use fewer tiers for finite content. Keep game currencies independent.
3. Add stable keys to a new extension catalog alongside `catalog.json`. Append a forward migration with matching definitions. Leave shipped seeds and receipt snapshots intact. Check the actual status strings, ownership at the time of play, private sessions, historical records and UTC dates. Never trust client totals. Scope source helpers to the backend and mark the affected accounts dirty.
4. Update the metric collector, qualifying active days and feature variety. Count a feature only once across its modes. Import proven prior outcomes as historical so neither the monthly race nor new-unlock celebrations change. Exercise retries and existing tracked goals.
5. Wire art, installed asset and the exact playable destination in the Feats components and `progression.ts`. Add or review the automated contract in `src/test/dhScoreCoverage.test.ts`. It discovers asset routes, navigation, onboarding, game libraries, cartridges and Showdown games. Changes inside an existing feature also need a human review of source semantics.
6. Extend database fixtures and test eligibility, thresholds, idempotency, private activity, cross-club credit, profile/board agreement and the real destination. Run `npm run check:score` before shipping. CI runs this check on pull requests and main pushes.

## December 28 database sequence

Apply these source migrations in order through the project's tracked database workflow. The last step activates the new definitions and imports only affected goals. A collector mismatch must stop the release for review. Keep previous migrations in place and never apply both the source files and a managed copy to the same database.

1. `20261228085000_dh_feat_member_flag.sql` — public eligibility and dirty-account helper.
2. `20261228090000_dh_feat_world_sources.sql` — world receipts and frozen coaching attribution.
3. `20261228091000_dh_feat_arcade_sources.sql` — arcade and Vaultbound records.
4. `20261228092000_dh_feat_social_sources.sql` — Everlist and verified Chat metadata.
5. `20261228093000_dh_feat_competition_sources.sql` — completed Draft and Showdown results.
6. `20261228094000_dh_score_coverage.sql` — append 36 families, extend Nexus and reconcile lifetime awards.

Verify catalog counts, existing receipts and monthly totals before and after deployment. Check for missing qualifying tiers, and compare Home, Profile and both standings with the same member cohort. Never log private source rows.

## Validation

- `npm run check:score` runs the release contract and four isolated PostgreSQL tests. `node scripts/check-dh-score-coverage.mjs` exercises the updated board in Chromium at desktop, phone and landscape sizes.
- `npx tsc -p tsconfig.app.json --noEmit`, scoped ESLint, `npm run test:unit`, `npm run build`.
- `node scripts/test-dh-feats-db.mjs` uses optional `@electric-sql/pglite` and the real migration against isolated source-table shapes captured from the deployed schema. Set `PGLITE_MODULE` to an installed module path if installing outside the repo. It covers repeatable deployment, all source metrics, RLS/RPC privileges, duplicate awards, thresholds, market gaps/peaks, historical import, monthly totals, tracking and receipt persistence.
- `node scripts/test-dh-private-scores-db.mjs` applies the current forward migrations and verifies reversible private isolation, broad-policy/anonymous privacy, private/public writes, child activity, presence, exact ledger totals, shared Home/board ranks, missed invalidation repair, UTC month boundaries and canonical activity dates.
- `scripts/audit-dh-scores.sql` checks every public club membership against its receipts, summary, Home, both standings periods, unique identities and shared ranks. The live reconciliation on 2026-10-29 checked 10 accounts across four clubs: no missing source/peak awards, incorrect award values, duplicate receipts, or pending accounts. All existing legitimate totals were preserved.
- `node scripts/check-dh-feats.mjs` against Vite on :8080 uses production components/hooks and actual PostgreSQL RPCs in isolated PGlite. It verifies eight viewport sizes, card/control visibility, tracking and rollback, real award reveals, reload persistence, offline retry, themes, keyboard navigation, removed-app gating and exit cleanup. No live account writes occur in QA.
