# Nexus Defense — Endless Arsenal

## The first two runs · ruleset 7

The pulse cannon fires automatically. During a new endless run, Quick offers a firepower purchase, a defensive purchase and, when fitted, an auxiliary weapon upgrade. The suggested purchase changes as the hull takes damage and the build develops. A tap spends the displayed energy. Experienced players can open the full Attack, Weapons, Defense and Utility categories.

Cleared waves earn credits when the run settles. The first weapon costs six credits and requires two banked career waves. During the run, **Review rewards** pauses the action so the player can choose whether to continue or collect. Returning players can see their next weapon, its price and wave gate. Loadout supports unlocking, fitting and deploying from the same screen. When a replacement is needed, it identifies the weapons coming out.

| New auxiliary | Price | Career waves | Power | Use |
| --- | ---: | ---: | ---: | --- |
| Repulsor ring | 6 | 2 | 1 | Pushes back enemies near the hull. Armor and bosses resist it. After the initial shove, each enemy must travel inward before it can be pushed back again. |
| Finisher cannon | 220 | 22 | 2 | Waits for a target at or below 35% health and fires a high-damage shot. Pair it with a weapon that weakens enemies. |

The field guide and battlefield use the same six enemy hulls. Every ship faces the core at its simulation position. Range, shield charge, target brackets and the cannon recoil come from the live run. The reactor changes its running lights under Overdrive and shows warning brackets below 30% hull. Both the title screen and the battle use the same reactor drawing. The armory has a matching side view for each of the ten guns and auxiliaries. Weapon flashes, projectile trails and mortar targeting follow the engine, including chained hits that start at the preceding enemy. Reduced motion keeps stationary markers for hits and blasts. The impact indicator distinguishes shield absorption from hull damage, and the siege warning follows the incoming enemy list. The dock and shared ship symbols are static, so additional enemies only instantiate their own contacts.

The nine auxiliaries compete for the same two hardpoints and four power. The five support modules, six threat tiers, wave rewards and existing unlocks carry forward. Earlier deployments keep their ticketed ruleset, equipment and upgrade deck. The original seven-weapon career medal retains its earned threshold.

The deterministic starter test runs three seeds without purchases or abilities. On all three, the pulse cannon alone cleared two waves and paid six credits. Launching again with the ring cleared three. In a separate five-seed run with the same automated purchase strategy on both builds, the starter cleared 23 waves and the ring cleared 24. These are combat simulations; progression varies with purchases, abilities and threat tier.

The migration `20261129154000_nexus_counter_weapons.sql` publishes the installed ruleset through `nexus_core_ruleset()`, adds both weapons to the purchase, deployment and settlement checks, and includes rulesets 6 and 7 in each threat leaderboard. Sites awaiting the migration can still deploy under ruleset 6. Existing checkpoints always use the version on their ticket.

Run `node scripts/test-nexus-counter-weapons.mjs` for the PostgreSQL contract. With Vite running, set `NEXUS_QA_URL` to its origin and run `node scripts/check-nexus-counter-weapons.mjs` for the playable first-run loop on phone and desktop. With the same Vite origin, `node scripts/check-nexus-visuals.mjs` renders seeded combat frames for visual inspection.

## Ruleset 6 · long-game progression

Nexus remains **one endless central-core mode**. The six threat tiers change its opening pressure, enemy mechanics and wave-credit multiplier; they do not create separate campaign modes. Choose the threat in Loadout. The title's Play button uses that device/account/club preference. Replay retains the completed run's threat. Active checkpoints always retain the server ticket's immutable threat and ruleset.

Attack, Weapons, Defense and Utility now use a fixed upgrade grid. Every deployed upgrade in a selected category is visible without horizontal or vertical scrolling, with 44px purchase targets. Portrait reserves three rows; short landscape combines abilities and toolbar controls to leave the grid visible. Systems inspection pauses combat and shows exact mechanics. Equipped weapons alone appear in the Weapons category; a support module enables its own upgrade.

Ruleset 6 adds **Prism laser** (strongest-target sustained heat, reaching 3× damage after three seconds), **Corrosive injector** (four-second armor-bypassing damage, refreshed rather than stacked), and **Flak battery** (fastest-target short-range splash). Seven auxiliary weapons still compete for two hardpoints and four power. Five support modules compete for one slot: repair, siphon, stasis, the new **Pulse capacitor** (15% shorter ability cooldowns plus cycling upgrades), or **Retaliation grid** (returns damage on actual enemy attacks, with bounded max-health scaling). The pulse cannon, Nova and Overdrive remain standard equipment. New weapons have their own damage telemetry and visuals.

All six research tracks now reach **level 30**, for 180 permanent purchases. First-ten-level prices stay unchanged; subsequent levels use `round(base × 1.35^min(level,10) × 1.16^max(0,level−10))`. The server uses the identical formula. Larger battle caps allow continued in-run investment; `upgradeCap(id, balanceVersion)` preserves archived limits. Armor caps at 60%, stasis at 65%; corrosion and retaliation cannot stack without bound. Ruleset-6 enemy health compounds by 1.07 after wave 15, while archived versions keep their original curves.

| Threat | Lifetime waves required | Wave-credit multiplier | Added pressure (cumulative) |
| --- | ---: | ---: | --- |
| 1 · Frontier | 0 | 1× | Baseline endless ramp |
| 2 · Incursion | 150 | 1.25× | Twin bosses every tenth wave |
| 3 · Onslaught | 600 | 1.6× | Faster runners |
| 4 · Cataclysm | 1,800 | 2.1× | Regenerating armored enemies |
| 5 · Oblivion | 4,200 | 2.8× | Faster boss attacks |
| 6 · Singularity | 9,000 | 3.6× | Additional splitter spawn |

Enemy health, attack damage and speed also rise with threat; exact values live in `difficulty.ts`. Wave credits are `floor(endlessCredits(cleared) × threat.reward)`. One-time personal wave milestones retain their existing values/history and receive no multiplier. Zero-wave runs still pay zero. Career extends to 15,000 lifetime waves and twelve medals; existing medal thresholds stay unchanged. Viewing career grants no currency.

`20261030000000_nexus_long_game.sql` adds bounded difficulty fields to sessions/results, extends atomic research/equipment RPCs, validates all current battle caps and costs, and separates current club records by threat. `nexus_core_begin_endless(..., p_balance_version, p_difficulty)` defaults to legacy ruleset 4 / tier 1 for cached clients. The finish RPC validates tier/version against the stored ticket and computes credits itself. Rulesets 4 and 5 remain settleable; their snapshots exclude new equipment/research beyond their original caps. RLS and private-account restrictions remain in force.

**Checkpoints:** existing version-2 storage keys remain; new checkpoints carry `balanceVersion: 6` and `difficulty: 1..6`, plus weapon cooldown/heat/corrosion state. Unknown versions and invalid tier/loadout/upgrade/research values are rejected. Restores pause. The threat preference uses `nexus_threat_v1:<user>:<club>` and cannot grant access to a locked tier.

See [long-game pacing and validation](NEXUS_LONG_GAME.md) for the measured career model, assumptions and reproduction commands. The balance report for ruleset 5 remains an archived comparison. The following sections describe that release's original protocol; the current release changes above take precedence.

## Archived ruleset-5 reference

Nexus is one endless, mobile-first central-core survival game. Enemies approach directly from every angle at different speeds. The player prepares a permanent equipment loadout, upgrades the core during combat, banks credits and returns with a stronger arsenal. There are no lanes, placed towers, campaign selections or challenge modes in the current player flow.

## Player loop

1. Enter the full-screen title menu. Play launches the saved build directly. New players start with the pulse cannon, zero credits and no other equipment.
2. Equip up to two unlocked auxiliary weapons within **4 power**, plus **one support module**. The pulse cannon is always equipped and uses no power. Empty slots are valid.
3. Deploy. Selected weapons start online at level 1 without costing battle energy. Only equipped weapons and the selected support module can receive their battle upgrades.
4. Earn energy from kills and wave clears. Buy attack, weapon, defense and support upgrades. Trigger Nova (20-second cooldown) and Overdrive (six seconds, 30-second cooldown).
5. End the run when the core falls, or choose **End run & collect** in the pause menu. Spend the permanent credits on equipment or core research. Save & exit preserves an unfinished local defense without collecting it.

If a checkpoint write fails, the defense stays paused and can be saved again. Resuming or collecting from an edited Loadout saves the next deployment’s kit first. The current run keeps the weapons on its original ticket. After settlement, the checkpoint keeps a display copy of the server receipt. Reopening results can display that receipt without submitting the run again. Older checkpoints without a receipt recover it through the existing idempotent settlement call.

**Run details** ranks weapons and abilities by the damage they dealt. Each row shows its share of total damage and its kills. The energy summary includes the starting reserve in earned energy.
6. Repeat. Credits, research, equipment ownership and saved loadout sync across devices; active combat checkpoints stay on the current device. Lifetime waves advance eight defender ranks, while permanent achievements fill an eight-medal career collection. The title recommends a milestone, an affordable unlock or an owned weapon to equip. See [career progression](NEXUS_CAREER.md).

## Loadout choices

| Equipment | Role and limitation | Power | Unlock credits | Lifetime waves |
| --- | --- | --- | --- | --- |
| Pulse cannon | Always equipped. Reliable homing shots; multishot and crit are pulse-specific. | 0 | Free | 0 |
| Orbital blades | Repeated close-range collision damage; cannot reach distant threats. | 1 | 90 | 5 |
| Chain arc | Instant chaining through distinct neighbors, 86% damage per subsequent jump. | 2 | 160 | 15 |
| Rail lance | Heavy strongest-target beam, piercing aligned enemies and bypassing armor; slow cycle. | 3 | 300 | 35 |
| Siege mortar | Delayed, stationary splash impact targets the densest cluster; fast enemies can escape. | 2 | 450 | 60 |
| Repair nanites | +20% max hull and 2.5 hull repaired/s at deployment; enables repair upgrades. | Support | 100 | 10 |
| Energy siphon | +10% kill/wave energy at deployment; enables income upgrades. | Support | 180 | 25 |
| Stasis field | 10% inner-ring movement slow at deployment; enables stasis upgrades. | Support | 250 | 40 |

Unlocks are permanent purchases, not consumables. Changing a loadout is free. Rail + orbit fits the power budget; rail + arc does not. Arc + mortar uses both slots and all 4 power. A support module replaces the other two support choices. Starting weapon levels are excluded from settlement spending; subsequent weapon upgrades use their level-1 price, not the installation price from the archived ruleset.

## Endless ramp and combat

Wave 1 is drones only. Runners join at 2, swarms at 3, armored bulwarks at 4, and splitters at 6. Every fifth wave adds a siege boss. Splitters release three swarms. Wave size increases to 100 regular enemies; spawn cadence, movement speed, enemy damage and health increase with waves. Health follows `1 + 0.20(w − 1) + 0.09 max(0, w − 7)^1.3`, then compounds at 1.12 per wave after wave 10. There is no final wave or independent difficulty selector.

Enemies enter at radius 410 and move 30% faster than ruleset 4, producing first fire at about 6.65 seconds. Standard wave breaks last 3.5 seconds; a cleared boss wave gives 6.5 seconds for recovery. Players can pause to make upgrades at any point.

The engine advances in deterministic 50ms steps. Cooldown overshoot carries forward. Pulse projectiles reserve lethal damage and retarget after a target dies. Rails pierce a line; arcs jump to distinct neighbors; orbitals collide with enemies, including hull attackers. Mortars mark a ground location, then hit after 0.65 seconds. All enemies within the blast receive full splash damage before armor mitigation. Armor reduces non-rail/non-Nova damage by 25% on bulwarks and bosses.

Weapon power improves the arsenal; amplifier research improves pulse and auxiliary damage. Nova uses its dedicated permanent research track. Pulse haste, multishot and crit affect only pulse. Overdrive doubles pulse fire rate, arc/rail/mortar recharge speed and orbital damage. Shields wait three seconds after the last hit before recharging. Actual damage, kills, shots, shield absorption and energy budgets are recorded. Fractional siphon income carries forward rather than disappearing to per-kill rounding.

## Currency and pacing

**Energy** is the temporary run budget. Start with 80, plus 12 per reserves research level. Kills and wave clears supply more. It resets at deployment and never converts into permanent credits.

**Credits** belong to the account. Each completed run pays `min(1800, 3 × cleared + floor(cleared² / 8))`. Zero-wave runs pay zero; there is no kill, duration or unused-energy payout. Repeat runs always pay their wave credits.

| Newly cleared personal wave milestone | One-time bonus |
| --- | --- |
| 5 | 20 |
| 10 | 35 |
| 15 | 55 |
| 20 | 85 |
| 25 | 120 |

A first wave-10 run pays 42 + 55 = 97 credits; a repeat pays 42. A first wave-15 run pays 73 + 110 = 183. Lifetime waves accumulate across runs for equipment access. The first auxiliary should be reachable after one solid defense or two shorter active runs. Saving for the whole armory competes with core research; equipment costs 1,530 credits in total. Six research tracks each have 10 levels, with prices growing by 1.35 per level. Level 3 in all tracks costs 878 credits. See [the measured balance report](NEXUS_BALANCE_REPORT.md) for run lengths, survival bands and tuning limitations.

## Implementation and persistence

| Concern | Source |
| --- | --- |
| Engine and telemetry | `src/lib/nexus/core/engine.ts` |
| Versioned combat rules | `src/lib/nexus/core/rules.ts` |
| Weapon values, upgrade previews, research prices | `src/lib/nexus/core/systems.ts` |
| Career ranks, medals and contextual goals | `src/lib/nexus/core/career.ts`, `CoreCareer.tsx`, `CoreUnlockReveal.tsx`, `career.css` |
| Equipment, loadout validation, upgrade gates, milestones | `src/lib/nexus/core/progression.ts` |
| Enemy/upgrade/research catalog and archived scenarios | `src/lib/nexus/core/catalog.ts` |
| Checkpoint validation and migration | `src/lib/nexus/core/persistence.ts` |
| Account RPCs and ledger | `src/hooks/useNexusCore.ts` |
| Shared loadout editor | `src/components/nexus/core/CoreLoadoutEditor.tsx` |
| Animated menu presentation | `CoreMotion.tsx`, `CoreSelectionDeck.tsx`, `game-feel.css` in `src/components/nexus/core/` |
| Full-viewport combat and thumb controls | `src/pages/NexusBattlePage.tsx`, `src/components/nexus/core/battle.css` |
| Database migrations | `supabase/migrations/20261029020000_nexus_endless_loadouts.sql`, `20261029030000_nexus_combat_pacing.sql` |

Current checkpoints retain `version: 2`, `balanceVersion: 5` and `nexus_core_run_v2:<user-id>:<club-id>`. They include the deployed loadout, mortar cooldown and in-flight ground-impact shells. Invalid loadouts, hidden unequipped upgrades, unknown future rulesets and missing starting weapons are rejected on restore. Ruleset-4 checkpoints continue using their original weapon values, enemy ramp, approach speed and breaks. Restores pause. The game pauses on blur/tab hide, and checkpoints flush on exit, backgrounding, purchases, abilities and completion. An unclaimed result must sync before another local deployment can overwrite it.

All game menus and combat own the dynamic viewport through portals to `document.body`, escaping page-transition transforms. `menus.css` defines the persistent game frame, animated SVG title core, compact item cards, bottom navigation and fixed deployment/replay actions. The title offers Play, Arsenal and Research without an introductory essay. Moving nebulae, particles and scan lines establish the game scene; screen and item transitions use Framer Motion with reduced-motion support. Loadout and lab use `CoreSelectionDeck`: one animated equipment/research bay, all item selectors visible, keyboard arrows/Home/End and a nearby equip/unlock/upgrade action. Purchased equipment deep-links to its loadout selection. Wave milestones, credit history, item mechanics and run telemetry open in focused dialogs. The guide keeps one accordion group open at a time. Records adapt their page size to the available height. Results animate wave, score and reward counts, with replay always visible. The field guide starts folded. Title, loadout, lab, results and records fit inside the viewport without vertical scrolling. Long reference material and dialogs scroll internally. Document scrolling is restored when Nexus unmounts.

Play, Deploy and Play Again use a fresh server ticket and launch intent to enter wave one directly. Restoring an existing checkpoint always pauses. Fresh launch intent is accepted only for its matching ready checkpoint, so refreshing an active run cannot bypass pause. The ready-screen intro remains available for previously saved pre-launch checkpoints.

Combat fills the screen. The app header is hidden, document scrolling is locked, and the lower portrait command deck contains 44px controls, abilities, speed, pause, systems and swipeable upgrades. Inspection pauses combat. Intro, pause and systems panels adapt to portrait, landscape, safe areas and dynamic browser height. Reduced motion suppresses the entry reveal. Wave entrances, siege announcements/health, impact edges, ready abilities, Overdrive glow and successful upgrade feedback reinforce combat events. These cues do not change simulation timing or pause behavior. `useCoreFeedback` expires notices and replaces the previous notice when an action succeeds. Leaving Nexus restores normal document scrolling.

## Server boundary

The four core tables use RLS. Clients cannot directly write progression, sessions, runs or the credit ledger. Profile row locks serialize equipment purchases, research, loadout changes, deployments and settlement. Equipment prices, ownership and lifetime requirements are checked server-side. New deployments receive an immutable seed, research snapshot, loadout and ruleset version; only one active deployment exists per account. Retries reuse the original ticket even if the player changes equipment afterward.

`nexus_core_begin_endless(p_id, p_club_id, p_loadout, p_balance_version)`, `nexus_core_finish_endless`, `nexus_core_unlock` and `nexus_core_loadout` implement the new protocol. Settlement validates membership, session ownership, phase, integer bounded counters, duration, upgrade eligibility/caps/prices, free starting levels and energy conservation. The server calculates wave pay and newly crossed milestone bonuses. New clients request ruleset 5 and simulate the returned ticket version. The version parameter defaults to 4 for cached clients. Settlement accepts registered versions 4 and 5, requires matching version claims for version 5 and persists the ticket version on the result. Run UUIDs make duplicate claims idempotent. Every purchase and positive payout writes an account-scoped ledger receipt.

Combat is client-simulated. The settlement checks are consistency checks, not authoritative anti-cheat. Club records select each member's best ruleset-5 Endless run by waves, then score, before limiting to 50 members.

## Archived compatibility

Existing credit balances and research are retained. Earlier campaign/challenge data, path-game tables and old Endless records remain archived. `best_wave` is historical; `endless_best` and `total_waves` retain account-wide Endless Arsenal progress across rulesets 4 and 5, so milestones cannot pay again after a balance release. Old registered runs can finish with their prior receipt rules; older accounts retain their one legacy checkpoint import. The old deployment RPC rejects new non-import starts, and the old reward RPC rejects ruleset-4/5 sessions. Mortars cannot be installed in archived runs.

Campaign/challenge and old numeric loadout URLs redirect to the Endless loadout. Legacy battle/result URLs can finish existing local checkpoints. Keep the installed-asset gate on every active player route. The scoped game skin remains dark in both app themes.

## Verification

- `npx tsc -p tsconfig.app.json --noEmit`
- `npm run test:unit`
- `npm run build`
- `node --import tsx scripts/balance-nexus-core.ts --all --output=/tmp/nexus-balance.json` — 3,456 actual-engine runs across all 36 legal weapon/support combinations, six policies, four seeds and four research tiers. `--version=4` reproduces archived tuning; the default six-build sweep remains available without `--all`.
- Against Vite on port 8080: `node scripts/check-nexus-core-ui.mjs`, `node scripts/check-nexus-mobile.mjs` and `node scripts/check-nexus-menus.mjs`. These use production pages, hooks, CSS and engine with an isolated account backend, never live account mutations.
- Run `node scripts/check-nexus-phone-layout.mjs` to rotate a touch session through Loadout, Lab, Records, battle and rewards. Chromium emulates an asymmetric cutout and home indicator. Run the same session with `NEXUS_QA_BROWSER=webkit` for WebKit. Set `NEXUS_QA_URL` to use another local Vite port.
- Generate `node --import tsx scripts/nexus-endless-contract.ts > /tmp/nexus-endless-contract.json`, then run `scripts/test-nexus-endless.mjs` with optional `@electric-sql/pglite` available. It applies the real loadout and pacing migrations twice and exercises real PostgreSQL constraints, all 103 upgrade-level points, 60 research prices, seven unlocks, free starting levels, loadout ownership/power, reward retries, milestones, archived-protocol isolation, ledger RLS and club records.

The older database scripts reproduce historical migrations only. Use the Endless contract for the current protocol.

The dedicated menu browser check covers eight viewport sizes, a direct body portal, concise title copy, 44px controls, fixed Deploy/Play Again actions, modal geometry, safe areas, viewport resizing, one-tap fresh starts, replay, paused restores, exit cleanup and centered SVG animation with reduced-motion support.

The game-feel browser check, `node scripts/check-nexus-game-feel.mjs`, verifies no vertical scrolling on the primary screens at all eight viewport sizes. It visits every equipment and research selection, checks 44px targets, keyboard focus, adaptive record pages, result dialogs, exclusive guide expansion, reduced motion, moving equipment/backgrounds and actual purchase/equip/combat feedback. `check-nexus-core-ui.mjs` follows the same selection workflow for economy and saved-loadout regression checks.

`node scripts/check-nexus-career.mjs` covers ranks, medals, contextual objectives, acquisition reveals and direct equip links at all eight screen sizes. It checks zero credit grants from viewing career, failed purchases without acquisition feedback, promotion only after reward settlement, and receipt refresh without duplicate progression or celebrations. Career uses saved `total_waves`, `endless_best`, `unlocks` and `research`; ranks and medals grant no additional currency and require no new database schema.
