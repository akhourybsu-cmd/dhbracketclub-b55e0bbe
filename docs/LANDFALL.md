# Landfall 8 in DH Games

## Availability

Landfall is active in the catalog and enabled for Dry Horse as of 2026-12-13. Other clubs opt in through the asset library. Enabling the title or opening the map leaves the season clock stopped until a member starts a company. There is no independent local game or public testing route. The server controls access to club data.

## How it works

- The installed asset slug is `landfall`. The protected route is `/landfall`, with a return link to `/dh-games`. The game library and onboarding follow the current club's installation and visibility settings.
- `src/pages/LandfallPage.tsx` checks DH identity and admission before loading the self-contained game in `src/games/landfall/index.html`. The parent checks message origin, frame and session. Switching accounts or clubs discards the previous frame.
- Only an authenticated club session can open the map. The skippable film plays once per browser profile. Reduced motion bypasses automatic playback. Guide can replay it.
- The first company starts a shared season. Each real 24-hour close settles on the next server request, including missed closes. After close 90 the standings freeze. Highest net worth wins. There is no automatic reset. Define an archive plan before another season. Members playing in the same club can see the shared finances and votes.
- The Edge Function verifies the bearer token with Supabase Auth, checks membership in the active club and derives the company name from the profile. It runs the supplied engine on server time and submits only authoritative changes. The service RPC checks membership and installation again, serializes competing updates by club and writes the revision and request receipt together. A repeated order ID can replay the same action without a second charge.
- Subscribers receive the club ID and revision only. Clients fetch the new state through the function and invalidate stale quotes. Polling reconciles roughly every 20 seconds while connected or every five seconds without the subscription. Returning to a visible tab triggers a refresh. The countdown uses the last server timestamp plus elapsed time. Only the server can settle a close. An expired quote must be reviewed again.

## One club season

Each club has one active map, one 90-close clock and one set of standings. Each member has one company. New players choose a free orchard. Returning members open their existing company. Market Lab is a planning tool within that company. All clients share the same economy, including older builds that send a race preference.

On the first authorized sync, the worker runs `unify.mjs` inside the existing revision-checked save workflow. An established original season keeps its map, clock, deeds, cash, mortgages, votes and cup records. Elapsed closes settle under the old rules first. Signed regional contracts remain visible through their agreed close and are graded once before wear. The new market rates determine current appraisals and future revenue, so displayed worth may change. An asking price outside the supported range is withdrawn without selling the property.

When only the newer season has members it becomes the main map. Where both were populated, the upgrade combines holdings, removes duplicate starter grants and adjusts scheduled orders to the original clock. Existing deeds stay in place. An imported deed that conflicts with an existing one moves to a comparable free parcel, with the move recorded in the game log. The original save is retained as a private recovery snapshot in the upgraded world, excluded from sync responses and future simulation.

The upgrade commits once, with no SQL migration or season reset. Racing requests retry against the new revision. Existing receipts remain valid. An order based on an outdated quote must be reviewed again before spending.

### Operating rules

- Choose among three evenly priced orchard sites ranked on a full week of estimated income. Compare two-tier projects and track a mixed neighborhood. A tier costs two crew points. Each new line after the first chosen business costs two more once. The free starter does not pick a line for you.
- Local fill equals buyers divided by available supply, capped at one. Unsold units realize 28% of local price. The site premium tapers through tier two and ends at tier three. Sales, jobs and occupancy inform the next close. Demand shifts every 21 days. The Demand layer highlights the two largest gaps per sector.
- Market → Buyers opens reservations every fifth day, starting at day zero. One in three tiers can be reserved. Each delivered unit earns 82% of the sector base for five closes. Missing units cost $100 each, prorated. Builder yards hold back 40% of receipts until the next multiple-of-five close. Outstanding invoices count toward worth. Club titles award prestige only.
- Review the seven-close outlook before a purchase. It compares holding steady with staged construction and a second scenario adding two competing tiers. Estimates exclude future queued work. The next-cash figure in Empire includes the actual queue. Market Lab is a separate fixed-condition comparison that spends nothing.
- Schedule one tier per close for up to three closes. The selected site fixes the region. Each order rechecks spend, minimum cash, fill after construction, crew, site and permit availability. Rotating first priority settles primary sites before backups. The queue logs each result. A failed order spends nothing.
- A mortgage is limited to 35% of appraisal and operating cover under a 25% receipts shock. Listings cannot exceed appraisal. Direct sales, one-close liquidation and foreclosure account for outstanding debt. Wear reduces terminal appraisal. Net worth breaks ties by cumulative operating profit and then fewer missed deliveries. Equal records share placement.

### Maintenance and evidence

Run `node scripts/sync-landfall.mjs` after editing the four simulation modules or the Market Lab and interface fragments. The client test checks exact synchronization. Deploy the worker with all sibling modules, including the server-only `unify.mjs`, before the new web build. Verify the `X-Landfall-World: 1` and `X-Landfall-Economy: 2` headers. Keep the unified worker in place during a web rollback. An older worker could create a second world again.

The guide's neutral example is retained in tests. For live play, base receipts per healthy tier are $489, $588, $621, $692, $733 and $625 in orchard-to-builder order. Pairing savings are $133 per local home matched to a shop and $80 per remaining home matched to freight. These rates address the initial overperformance of builders and underperformance of freight.

Reproduce the matched-terrain simulations with the following commands.

```sh
node scripts/audit-landfall-market.mjs --seeds=280 --race-only
node scripts/audit-landfall-market.mjs --from=280 --seeds=280 --race-only
node scripts/audit-landfall-market.mjs --seeds=6
```

Median final values differed by 1.99% in calibration and 1.85% in the independent sample. Grower won 5.36% in the second sample, below the suggested 7% minimum, and 9.11% across both. Monitor this role. The 132-run comparison of queueing, crowded regions, late arrivals and club sizes produced queued median value of 98.61–100% of daily play. These scripted strategies omit elective financing, votes, transfers and offices. Player-funded escrow, fixed-budget tenders and alternative season lengths remain future work.

## Connected developments

The Land map joins lots that share an edge and an owner. A single perimeter and company badge identify each visible group. Tap any lot to inspect it, or use the Owners and Regions layers for individual boundaries. Scenery hides trade and ownership markers.

Orchards share rows, homes share paths, shops share arcades, depots share rails and resorts share lagoons. Different businesses join with walks. Public roads interrupt private links. The same road layout drives traffic and night lights. Four healthy, connected buildings can share a courtyard. Open land, other companies and foreclosures break private connections. The renderer derives these details from the current world snapshot. They never change prices, ownership, bonuses or settlement.

## Blueprints and progression

Open Designs from a developed parcel or Empire. All 13 optional layouts are available immediately. The featured layout changes every seven closes. Freight link connects the starting orchard to a depot. Market lane pairs local homes and shops. Later designs combine tier targets, specific terrain and multiple industries.

The planner compares rotated layouts within a region, prioritizing existing compatible holdings and nearby sites. If the region has no suitable land, it searches other regions in order of proximity. The plan book shows up to twelve candidate sites, their connected art, remaining cost, permits and crews. The daily estimate applies the proposed orders to an isolated copy at today's rates, including administration and changes to the rest of the company. It assumes any of the player's own unfinished listings will be withdrawn before construction.

Tracking is free. It saves only a design number, origin and rotation in this browser, scoped to the member, club and season. All progress is recomputed from the authoritative deeds. Tracking reserves no land, places no orders and awards no money. A competing purchase prompts the player to find a new site. Each purchase or upgrade requires a confirmed order.

Empire links to unfinished regional contracts. Region shows current and projected eligibility until settlement. The deadline check precedes that close's maintenance and wear. For example, a property at 100% with care off will qualify at close five with 80% remaining, then drop to 75%. When the season ends, the planner closes and standings remain available.

## Setup for new environments

The managed Lovable deployment records these migrations as `drizzle/migrations/0006_landfall.sql`, `0007_landfall_access.sql` and `0008_landfall_live.sql`. Apply one set only. The activation for Dry Horse changed catalog and installation settings and required no additional schema changes.

1. Verify the target and its backup, existing Vacancy catalog row, active club helpers, private-account restrictions and `supabase_realtime` publication. Review the target migration ledger. Stop on mismatched versions or unrelated pending changes.
2. Apply the following three files from `supabase/migrations/` in order through the project's migration workflow. Skip recorded versions. On Lovable Cloud use the managed migration process and check its migration history before applying any equivalent SQL a second time.

   | File | Effect |
   | --- | --- |
   | `20261213183000_landfall.sql` | Private club worlds, restricted grants and inactive catalog registration |
   | `20261213183100_landfall_access.sql` | Admission check, private request receipts and service-only transaction function |
   | `20261213183200_landfall_live.sql` | Revision trigger, gated read policy and Realtime publication of signals |

3. Deploy only `supabase/functions/landfall` with its `supabase/config.toml` section using the project's function deployment workflow. With an authorized Supabase CLI the command is `supabase functions deploy landfall --project-ref "$PROJECT_REF"`. The function performs its own Auth check with gateway verification disabled. Keep the service key in the server environment.
4. Check that OPTIONS returns 204 with `X-Landfall-Version: 8` and an unauthenticated POST returns `blocked: true` without a world. Verify the hold before deploying the matching web build. On a fresh install the following queries should show one inactive asset, zero installations, zero worlds and only the signals table in Realtime.

   ```sql
   select a.is_active, count(i.asset_id) as installs
   from public.platform_assets a
   left join public.club_installed_assets i on i.asset_id = a.id
   where a.slug = 'landfall' group by a.is_active;
   select count(*) as worlds from public.landfall_worlds;
   select tablename from pg_publication_tables
   where pubname = 'supabase_realtime' and tablename like 'landfall_%';
   ```

5. Check the inactive title is absent from discovery and the route rejects access. Reserve hosted gameplay checks for a separate authorized staging environment. Use two signed-in members to race for a parcel, compare both balances, trade a building, switch accounts and verify Realtime delivers changes before periodic reconciliation. Never use a production join for a smoke test.
6. For an approved launch, activate the catalog entry and enable the installation and member visibility for the selected club. Confirm the club settings and world count before announcing availability. Leave unrelated club installations unchanged.
7. If a rollout fails, disable access while restoring a compatible single-world function and web build. Preserve worlds and receipts.

## Regression checks

Use the repository dependencies and Node 22 or newer. The browser scripts require Python Playwright and Chromium. Set `CHROME` to an installed Chromium binary if needed.

```sh
npm run test:landfall
npm run test:unit -- --maxWorkers=1
npm run typecheck
npm run lint:member
npm run build
for suite in opening atlas browser environment motion club development progression progress_region market_season
do
  python3 -B "tests/landfall/${suite}_test.py" || exit 1
done
```

The database fixture applies the migrations in isolated PostgreSQL via PGlite and tests the hold before enabling its local fixture. Browser multiplayer uses simulated DH sessions and a local stream of committed revisions. Hosted JWT issuance and Supabase WebSocket delivery require separate checks. Keep the embedded forecast engine and `supabase/functions/landfall/engine.mjs` in sync. The parity test checks that estimates and settlement use the same rules. Test opponents, fast-forwarding and generated cities only exist in the isolated test suite.
