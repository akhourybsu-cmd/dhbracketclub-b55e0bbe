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

## Connected developments

The Land map joins lots that share an edge and an owner. A single perimeter and company badge identify each visible group. Tap any lot to inspect it, or use the Owners and Regions layers for individual boundaries. Scenery hides trade and ownership markers.

Orchards share rows, homes share paths, shops share arcades, depots share rails and resorts share lagoons. Different businesses join with walks. Public roads interrupt private links. The same road layout drives traffic and night lights. Four healthy, connected buildings can share a courtyard. Open land, other companies and foreclosures break private connections. The renderer derives these details from the current world snapshot. They never change prices, ownership, bonuses or settlement.

## Blueprints and progression

Open Designs from a developed parcel or Empire. All 13 optional layouts are available immediately. The featured layout changes every seven closes. Freight link connects the starting orchard to a depot. Market lane uses the adjacency bonuses between homes and shops. Later designs combine tier targets, specific terrain and multiple industries.

The planner compares rotated layouts within a region, prioritizing existing compatible holdings and nearby sites. If the region has no suitable land, it searches other regions in order of proximity. The plan book shows up to twelve candidate sites, their connected art, remaining cost, permits and crews. The daily estimate applies the proposed orders to an isolated copy at today's rates, including administration and changes to the rest of the company. It assumes any of the player's own unfinished listings will be withdrawn before construction.

Tracking is free. It saves only a design number, origin and rotation in this browser, scoped to the member, club and season. All progress is recomputed from the authoritative deeds. Tracking reserves no land, places no orders and awards no money. A competing purchase prompts the player to find a new site. Each purchase, upgrade and contract still goes through the normal order flow.

Empire highlights cash risks, contract requirements, the next build, regional opportunities and the final standings race. Region shows both current and projected contract eligibility. The deadline check precedes that close's maintenance and wear. For example, a property at 100% with care off will qualify at close five with 80% remaining, then drop to 75%. When the season ends, the planner closes and standings remain available.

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
7. If a rollout fails, disable access and restore the matching function and web build. Preserve worlds and receipts.

## Regression checks

Use the repository dependencies and Node 22 or newer. The seven browser scripts require Python Playwright and Chromium. Set `CHROME` to an installed Chromium binary if needed.

```sh
npm run test:landfall
npm run test:unit -- --maxWorkers=1
npm run typecheck
npm run lint:member
npm run build
for suite in opening atlas browser environment motion club development progression progress_region
do
  python3 -B "tests/landfall/${suite}_test.py" || exit 1
done
```

The database fixture applies the migrations in isolated PostgreSQL via PGlite and tests the hold before enabling its local fixture. Browser multiplayer uses simulated DH sessions and a local stream of committed revisions. Hosted JWT issuance and Supabase WebSocket delivery require separate checks. Keep the embedded forecast engine and `supabase/functions/landfall/engine.mjs` in sync. The parity test checks that estimates and settlement use the same rules. Test opponents, fast-forwarding and generated cities only exist in the isolated test suite.
