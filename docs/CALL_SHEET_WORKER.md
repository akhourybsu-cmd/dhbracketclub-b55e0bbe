# Call Sheet Football operations

## Installation and scheduling

Apply the ordered Call Sheet migrations with the club's existing Supabase migration workflow. Deploy the Edge functions from the same revision. The scheduler for the official simulation uses the repository's existing pg_cron, pg_net and Vault infrastructure.

```sh
supabase functions deploy call-sheet-worker --project-ref "$PROJECT_REF"
```

The scheduled job is named `call-sheet-worker`. Each minute it applies disclosed plan deadlines, delivers pending inbox notices, and wakes the Edge worker if an installed league has eligible work. The SQL resolves the project origin from the existing Vault secret named `SUPABASE_URL`. Each outbound request carries a single-use wake ticket valid for one minute. The Edge worker redeems that ticket using its own server role. A missing origin leaves games queued and emits an operational warning. Confirm the Vault name exists without reading its value.

```sql
select name from vault.decrypted_secrets
where name='SUPABASE_URL';

select jobname, schedule, active from cron.job where jobname='call-sheet-worker';
```

Opening enrollment requires an installed and enabled game in the active club. Hiding or disabling the asset pauses the worker and prevents member reads. Re-enabling resumes from the stored input and last drive. Notifications use the club inbox and the member's **Call Sheet Football** preference in Profile. Coaches receive a weekly report link, including a bye report when applicable. Playoff invitations and the optional 12-hour deadline reminder use the same inbox. None of these links includes a score or private call.

### Franchise workshop reset

Apply `20261203104000_csf_empty_franchises.sql` once through the linked project's Supabase migration workflow and publish the matching frontend. The migration also retires open waiver claims against the old rosters and gives an affected timed week a full planning window to rebuild. Queued games retain their original rosters. Subsequent releases and sign-ins retain the coach's new work.

After applying the migration, this count should be zero. It checks whether every human franchise went through the reset and stays valid after coaches start signing new players.

```sql
select count(*) as human_franchises_awaiting_reset
from public.csf_franchises f
where f.roster_reset_at is null
  and (f.owner_id is not null or exists (
    select 1 from public.csf_entries e where e.team_id=f.id and not e.cpu
  ));
```

## Simulation and film

### DH Pro 5 rollout

1. Deploy the release’s film readers and `call-sheet-worker` with all checked-in shared modules. Keep v1–v4 supported. Versions belong to fixtures, so a single season can span several rules profiles.
2. Verify the frontend can load the v5 probability table. Send a GET to the deployed worker. Expect HTTP 405 with `X-Call-Sheet-Engine: 5` and `X-Call-Sheet-Credits: roster-validated`. This read-only probe does not claim or wake a game.
3. Apply `20261216040000_csf_fixture_rules_v5.sql` once. Managed deployments that use the Drizzle journal apply the equivalent `0014_csf_fixture_rules_v5.sql` instead. Both scripts include the same validator and public template projection. A stored receiving route can contain only task, depth, break, read and motion.
4. The managed journal follows activation with `0015_csf_verify_rules_v5.sql`. It verifies both defaults, route validation and projection, and matching versions for jobs with a versioned snapshot. It changes no game records. The postseason database test also runs this check against the canonical migration before and after a complete v5 season.
5. Check the first newly locked game’s version in the authorized film response. The worker uses each fixture’s frozen version for every drive and report repair. The same profile selects the film and scout projections.

Activation updates the default for new schedules. In active seasons only current or future scheduled fixtures qualify. A lock on either side, a frozen plan, a job or a film packet protects the old version. Scores, seed, snapshots, checkpoints and archived games stay intact. If deployment must pause, keep a v5-capable worker available for fixtures that have already frozen.

When both sheets are locked, the league creates one durable job with the official seed, rules version, rosters, books and plans. Each claim issues a new 90-second lease. One packet runs until the current drive or period changes, with a maximum of 24 events. A compare-and-swap on the lease and chunk number publishes the packet, authorizes the next checkpoint and releases the lease in one transaction. The final drive renews its lease while retrieving the scoring evidence. The final packet also writes the scorebook, both coaching packets and the league settlement. The server verifies the aggregate score against the terminal game state.

One invocation processes at most 12 packets and stops starting new packets after 20 seconds. REST requests have a ten-second deadline. A worker that disappears before committing loses its lease. A worker that loses the response after committing cannot append the same events a second time. Failed work retries with backoff from 15 seconds to 15 minutes. Repeated failures are visible through the job counters.

Visible film is paginated by drive. Members of another club cannot fetch any packet. An active matchup's coaches can follow its committed drives and their own rule traces. After the week settles, authorized club spectators can view the public plays. Individual rule traces remain private. Historic team colors and player names are projected from the locked lineup. A forfeit has an official result and no fabricated film.

## Recovery

The commissioner's recovery action calls `csf_recover(club, fixture)`. It clears failed backoff or an expired lease and records a league audit entry. A healthy active lease or a job already ready for the next scan returns `false`. Recovery preserves all accepted inputs and plays.

With project operator access, inspect eligible jobs and their checkpoint without selecting private JSON. In particular, do not paste a frozen snapshot, a lease token or a seed into logs or support messages.

```sql
select f.id, f.week, j.next_chunk, j.checkpoint->>'period' as quarter,
       j.failures, j.last_error, j.ready_at, j.leased_until
from public.csf_fixtures f join public.csf_jobs j on j.fixture_id=f.id
where f.status='queued' order by j.ready_at limit 40;
```

A service-authenticated `POST /functions/v1/call-sheet-worker` with an empty JSON object processes one bounded pass. A member never needs to invoke the worker directly. To rebuild a damaged report for a completed, played fixture, send the following JSON to the same service-only endpoint using the normal secured operator tools.

```json
{"action":"rebuild-report","fixture":"<fixture UUID>"}
```

Rebuild reads the original play evidence, checks for missing sequence numbers and reconciles both final scores. It replaces the two private report rows and the derived scorebook atomically. It preserves standings, week settlement, inbox delivery and the film. Incomplete fixtures and forfeits have no final event log to rebuild. Keep every previously published simulation and scorebook available for old jobs and archived reports when adding a rules version.

## Local verification

```sh
npm test -- src/test/callSheetWorkerHttp.test.ts src/test/callSheetWorkerReplay.test.ts
node --import tsx scripts/test-call-sheet-worker.mts --postseason
node --import tsx scripts/test-call-sheet-player-ledger.mts
```

The HTTP suite exercises scheduler and operator authorization, request validation and failure redaction. The season harness uses a local PostgreSQL-compatible database, the production migrations, the production engine and the actual drive worker. It runs a complete two-coach season and checks permission boundaries, failed and renewed leases, response loss, frozen team identity, disable/re-enable, report repair and notification deduplication. The postseason command also checks every rollout guard independently and plays a v5 season through the championship. The ledger test changes versions during active drives and checks the original snapshots, film, player credits and shared templates. Cron registration uses a local shim. A hosted smoke check additionally needs a deployed Edge function, enabled cron, the project's Vault configuration and an installed club.

The checked-in [season receipt](CALL_SHEET_SEASON_RECEIPT.json) records a local championship, its score lines, and a coach's change from opponent scouting through a credited snap. Run the harness with `--write-receipt` to capture a fresh season. Each new league receives fresh server-generated fixture IDs and seeds. Within each run the harness compares every public event of the uninterrupted first game with the official replay after an interrupted worker checkpoint.

The receipt measures serialized public film and whole-season gzip size. Hosted Postgres storage, individual paginated HTTP transfers, and live Edge latency require measurement on the deployed project.
