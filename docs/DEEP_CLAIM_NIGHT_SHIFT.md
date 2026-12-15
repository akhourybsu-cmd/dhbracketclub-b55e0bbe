# Deep Claim | The Night Shift

Built against `961f3593c1a5ad275195e83a7d8c6e90618c116d` and merged as `a7627dd2`. This revision already contains the coal-route guidance from the review. It remains a hint for exploration. Only a visible, reachable deposit with a positive balance qualifies for automated extraction.

## What changes for the player

- Pick Ivo or send the whole crew on the opening run. Gus explains who gets experience and who saves energy. Compare a bigger office, a smeltery and more storage after the first haul.
- Use the Shift board after induction. Assign up to three people per crew, follow a specific crew with its numbered tag, and send another through the empty slot. Split two to four crews across different deposits in a single reviewed purchase. Fix a rejected row or explicitly drop blocked rows before reviewing again.
- Save up to six named teams. Review candidates together against available beds and cash. Quarters II adds a rotating specialist. Workers keep individual identity, gear, energy and experience.
- At the loading dock, review the exact amounts that fit. Materials left at the lift stay on their original jobs. A single manual haul can receive advance storage permission when automation is enabled. Tools still need their own review.
- Run a paper comparison at Ruth’s desk after two extractions. Choose specific stops or let her choose among approved seams. Set material and reserve limits. Compare a single longer trip with a Quick run before signing. No draft, saved team, marker or rehearsal pays wages.
- While crews are working, plan rail or ventilation, inspect the Yard, pin prospects and revisit the drift. The Yard estimates the sequence and opens the first real workshop order for review. Each later order still needs approval.
- A shared shift, a survey journal and a deep landing unlock stories from the actual mine. Returning players see the work, spending, storage and any holds in one recap. The Log keeps recent reports after dismissal.

## Rules in this build

| Decision | Cost or limit |
| --- | --- |
| Office II | Existing 90 cr upgrade for a second active crew |
| Ruth | 240 cr once, Office II, first haul collected and three completed mining expeditions including the starter |
| Promotion | 900 cr, Office III, Crew Coordination and three complete orders with at least two departures each |
| Office IV | Separately gated 3,600 cr purchase, Office III, Quarters III and Long Shift Training. Twelve beds remain the maximum |
| Order | One live order. Up to 12 selected deposits, one crew or two after promotion, three starts and six energy per person per signed lane at most, up to six hours |
| Departures | Existing 20, 60 and 180 minute jobs. Ordinary wages on every start. Each crew's first departure has no additional fee. Each later departure costs 2 cr |
| General extraction | Break-even floor enabled for new general drafts. Low yield estimate × sale price less wages and fee. Increase the floor or explicitly allow supply work at a loss |
| Company reserve | Keep 2 cr after new hires and Office IV. New drafts default to keeping 25 cr, one energy per person and five warehouse spaces. Only cash pays bills |
| Evidence | Latest 64 management events in the client snapshot, most recent order and a monotonic read cursor. Full event rows remain server-side |

The long-trip comparison uses the first selected seam for a single crew. It offers a longer preset only if disclosed ore yields more units and a better estimated value after wages. Choosing it replaces the list with one stop and updates the spending limit. The server still checks the proposed shift. No perpetual renewals or automatic sales.

## Ownership, time and recovery

The existing authorization and company lock protect both the existing operations and the two new RPCs. `dc_shift_preview` and `dc_shift_command` receive the expected company ID, checked against the current authenticated club context. Commands use the existing receipt mechanism and a company revision. Quotes bind the reviewed request and financial result. Stale plans require a new review. Stop and report acknowledgement use the order ID or event sequence so stale tabs cannot transfer authority to another order.

New tables have RLS enabled and direct member grants revoked. The browser sends the version marker `X-Client-Info: dh-deep-claim/night-v1` to negotiate the management extension to schema 5. The marker does not authorize access. Existing schemas and snapshots still load. Old clients see their existing envelope or receive an update-required error when current work or capacity cannot be represented safely. An update error rolls the transaction back.

`dc_reconcile_v1` runs bounded chronological settlement inside the existing lock. It advances through due boundaries before settling through current server time. Each boundary settles work first, then approved material transfers in due-time and ID order, then eligible lanes in signed order. Each additional departure runs the same v7 work executor at the historical boundary. This is lazy catch-up on the next authorized read or action. There is no continuously running browser worker or new scheduler. An idle company may not generate a notification or affect a displayed standing until it is reconciled.

Storage grants identify specific jobs. Unapproved loads and completed equipment block new starts. A paid job can finish after the window closes. The stop action honors work already due and lets the owner withdraw remaining storage. A held lane needs a fresh signature. Removing membership, private-account restrictions, disabling the asset or switching automation off invalidates authority. Restoring access does not restart the order.

A manual crew's exact paid roster is matched at launch, using the matching job preference then the oldest tag on a tie. The temporary assignment is consumed at return. Splits and orders use the selected team ID. Patch recipients come from frozen participants even if a team is edited. Dated patches recognize a cleared seam, a completed installation or a deep haul. Saved crews, purchases, orders, economic changes and the recap cursor are server records. Cosmetic names, map pins, local plan choices and journal read markers stay on this device, scoped by the current club, company and member.

## Managed deployment

Following release approval, the DH Lovable Cloud database recorded the three changes as Drizzle migrations 0011, 0012 and 0013 in commit `661ec650`. All three file hashes matched the production migration ledger. All 182 Deep Claim function bodies matched the local PostgreSQL 17 reference. The generated types required a shallow return type in the Crazy Chain RPC adapter (`438d43c5`), with no runtime behavior change.

**Apply one migration set per database.** On this installation, never replay the Supabase copies against the already migrated database. They contain the same SQL with explicit transaction boundaries for standalone use. The table below describes initial switch defaults, not the current live values. Inspect the actual row when operating the release.

## Installation and fallback for an authorized test

Use an isolated project containing the nine released Deep Claim migrations through the Training Journal. Preserve a backup and confirm the installed v7 functions match this baseline. The forward migrations depend on those bodies and abort if required fragments are absent. Apply these files through the existing migration runner in lexical order.

1. `supabase/migrations/20261216010000_deep_claim_shift_engine.sql` extracts a time-aware private v7 executor and collection path. It keeps the existing public manual RPCs and reward sources.
2. `supabase/migrations/20261216020000_deep_claim_shift_teams.sql` adds crew templates, rotating candidates, gated new purchases and the fourth office slot.
3. `supabase/migrations/20261216030000_deep_claim_shift_orders.sql` adds orders, legs, grants, events, manual launch tags, patches, reconciliation, compatibility checks and the authenticated command and preview interface.

Install the client and its atlas together. Verify a new and existing company through PostgREST, including header forwarding and a return on another device, before spending. Check a manual dispatch and collection before enabling any experimental purchase. The checks in this workspace used disposable PostgreSQL and Chromium with an isolated fixture transport.

The singleton `public.dc_shift_flags` applies to the whole database. Test in an isolated database, not a shared production pilot. Authenticated members cannot edit it. Manual split, crew naming, manual collection and journal are available on a compatible client after installation. The default controls are below.

| Control | Default | Effect |
| --- | --- | --- |
| purchases | off | Gates new hires through the shift tools, promotion and Office IV |
| automation | off | Gates new managed starts and advance storage. Turning it off revokes outstanding orders and grants |
| office4 | off | Gates purchase of the extra slot separately. Previously purchased capacity remains |
| art | on | Enables the added map layer. Missing atlas pixels fall back to source geometry |

On the disposable database only, a privileged operator can use the following sequence. Verify active grants and matching storage between steps. Enable Office IV separately only after four-crew testing and club balance review.

```sql
select * from public.dc_shift_flags;
update public.dc_shift_flags set purchases=true, automation=true where singleton;
-- Optional four-crew trial
update public.dc_shift_flags set office4=true where singleton;
-- Emergency stop and return to the original scene layer
update public.dc_shift_flags set automation=false, purchases=false, office4=false, art=false where singleton;
```

A duplicate cost, unauthorized start, missing cargo or cross-company leak ends the trial. Disable automation first, retain the compatible collector and review receipts and outstanding cargo. Do not delete orders, remove paid capacity, edit prior migrations or restore an incompatible client over Office IV. Use forward corrections. Existing paid work still settles and can be collected manually.

## Local evidence

| Exercise | Verified result |
| --- | --- |
| Baseline | 126 opening quotes in the supplied balance probe. The sandbox did not permit its nested process, so the same simulator output was saved first and read from disk |
| PostgreSQL-compatible fixtures | 158 prior game checks, 19 DH Feats and inbox groups, 20 Training Journal groups, 56 new checks across the engine, teams, orders, safety and four-crew scripts |
| PostgreSQL 17.9 | Both earlier 14-group native harnesses passed. Five new concurrent cases passed using independent sessions. The test adapter passes serialized JSON through a text parameter to avoid double encoding |
| Chromium | 299 session, 308 production and exploration, 57 cavern/runtime, 57 deep and 62 publisher and Night Shift checks. No unhandled browser errors. Two older fallback cases deliberately refused their respective atlas requests |
| Small phones | Mine canvas measured 320 × 275 in a 320 × 568 viewport and 390 × 544 at 390 × 844. Also exercised 844 × 390 and 1440 × 900 |
| Reference return | All three starters, Office II and the split left 78 cr, then 52 stored units. Selling the copper and tin and hiring Ruth left 102 cr. One signed order, 90 simulated minutes away and a return produced 89 cr, 61 stored units, four credits of fees and one energy for Mara. Reading every minute and settling late matched |
| Balance | All 100 paired active-owner seeds kept identical route and per-job quantities. In the modeled twice-daily case, 30 days yielded 60 manual, 120 mixed or 180 managed starts. A 72-hour absence never renewed an order |
| Regression | All 4,259 tests passed in 436 files with three workers and a 20-second timeout. Both TypeScript commands, member lint, changed-file ESLint, the production build, the source atlas generator check, the historical Phase 8 baseline and the Phase 9 preservation check passed. Vite reported a large client chunk and the repository’s aging Browserslist database |

## Reproduction and remaining gates

Use the repository runtime and lockfile from its root. Browser commands use the existing local Chromium harness. Supply the environment’s Chromium path if necessary.

```sh
npm run typecheck
npx tsc --noEmit
npm run lint:member
npm run test:unit -- --maxWorkers=3 --testTimeout=20000
npm run build
node scripts/build-deep-claim-night.mjs --check
node scripts/check-deep-claim-presentation.mjs --phase=9
node scripts/simulate-deep-claim.mjs
node scripts/simulate-deep-claim-night.mjs
for name in db feats-db tutorial-db shift-engine shift-teams night-orders night-safety night-capacity
do
  node "scripts/test-deep-claim-$name.mjs" || exit 1
done
DEEP_CLAIM_QA_NIGHT=1 DEEP_CLAIM_QA_SECTION=publisher,night node scripts/check-deep-claim.mjs
for group in session,moments,navigation prospecting,journey,industry,field,presentation caverns,runtime deep
do
  DEEP_CLAIM_QA_SECTION="$group" node scripts/check-deep-claim.mjs || exit 1
done
```

For multi-connection verification follow [native QA](DEEP_CLAIM_NATIVE_QA.md) with the marker-checked disposable PostgreSQL 17 instance only. The original Phase 8 source gate runs at the archived base revision. Phase 9 keeps both legacy manifests intact, pins the three intentionally extended modules and verifies the complete twelve-migration list and three atlases.

The simulator compares 100 deterministic developed mines at 1, 7 and 30 days. It measures legal job counts and conditional value, not member retention or a complete fresh-player economy. Real phone frame pacing, screen-reader use, live PostgREST compatibility, long-term club standings and the complete two-manager-lane scenario matrix remain release checks. The optional survey desk, extra beds, custom Assay board themes and recurring automation are outside this build.
